// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/access/AccessControl.sol";

error RoleManagementMustUseActorFunctions();

/// @title PharmaChain - pharmaceutical anti-counterfeit registry (university mini-project)
/// @notice Medicine batches and serial numbers are registered on-chain, ownership moves
///         manufacturer -> distributor -> pharmacy in two steps, the administrator can recall a batch,
///         and anybody can verify a serial number. No money, no tokens, no personal data.
contract PharmaChain is AccessControl {
    // ---------------------------------------------------------------- roles
    // The administrator (regulator) is DEFAULT_ADMIN_ROLE: the account that deploys the contract.
    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");
    bytes32 public constant PHARMACY_ROLE = keccak256("PHARMACY_ROLE");

    uint256 public constant MAX_SERIALS_PER_CALL = 50; // keeps every transaction small
    uint256 public constant MAX_TEXT_LENGTH = 100;     // IDs, names, serials (bytes)
    uint256 public constant MAX_REASON_LENGTH = 300;   // recall reason (bytes)

    // ---------------------------------------------------------------- types
    /// Only these two are STORED. EXPIRED is calculated when someone verifies.
    enum BatchStatus { ACTIVE, RECALLED }
    /// Calculated result of verifySerial (never stored).
    enum Verification { NOT_REGISTERED, ACTIVE, RECALLED, EXPIRED }

    struct Batch {
        string batchId;
        string medicineName;
        string dosage;
        address manufacturer;
        string manufacturerName;
        uint256 quantity;
        uint256 serialCount;
        uint64 manufacturingDate; // 00:00:00 UTC of the printed date
        uint64 expiryDate;        // 00:00:00 UTC of the printed date
        uint64 registeredAt;
        address currentOwner;
        BatchStatus status;
        string recallReason;
        uint64 recalledAt;
        bool exists;
    }

    struct PendingTransfer {
        address from;
        address to;
        bytes32 fromRole; // role the sender must still hold when the receiver confirms
        bytes32 toRole;   // role the receiver must still hold when confirming
        uint64 proposedAt;
        bool active;
    }

    struct OwnershipRecord {
        address from; // address(0) for the first record (registration)
        address to;
        uint64 timestamp;
    }

    // -------------------------------------------------------------- storage
    mapping(string => Batch) private batches;                  // batchId => batch
    mapping(string => string) private serialToBatch;           // serial  => batchId ("" = not registered)
    mapping(string => PendingTransfer) private pending;        // batchId => open transfer proposal
    mapping(string => OwnershipRecord[]) private history;      // batchId => custody trail
    mapping(address => string) public actorName;               // wallet  => organisation name
    string[] private batchIds;                                 // list used by dashboards

    // --------------------------------------------------------------- events
    event ActorAuthorized(address indexed actor, bytes32 role, string name);
    event ActorRevoked(address indexed actor, bytes32 role);
    event BatchRegistered(string batchId, address indexed manufacturer);
    event SerialsRegistered(string batchId, uint256 added, uint256 total);
    event TransferProposed(string batchId, address indexed from, address indexed to);
    event TransferConfirmed(string batchId, address indexed from, address indexed to);
    event TransferCancelled(string batchId, address indexed from, address indexed to, address indexed cancelledBy);
    event TransferCancelledByRecall(
        string batchId,
        address indexed from,
        address indexed to,
        address indexed recalledBy
    );
    event BatchRecalled(string batchId, string reason);

    constructor() {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender); // deployer = administrator / regulator
    }

    // ============================================================ role management
    /// @notice Give an organisation its role. One role per address.
    function authorizeActor(address actor, bytes32 role, string calldata name)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        require(actor != address(0), "Invalid address");
        require(!hasRole(DEFAULT_ADMIN_ROLE, actor), "Administrator cannot be an actor");
        require(
            role == MANUFACTURER_ROLE || role == DISTRIBUTOR_ROLE || role == PHARMACY_ROLE,
            "Invalid role"
        );
        require(_validText(name, MAX_TEXT_LENGTH), "Invalid name");
        require(_actorRole(actor) == bytes32(0), "Address already has a role");

        _grantRole(role, actor);
        actorName[actor] = name;
        emit ActorAuthorized(actor, role, name);
    }

    /// @notice Remove the role of an organisation.
    function revokeActor(address actor) external onlyRole(DEFAULT_ADMIN_ROLE) {
        bytes32 role = _actorRole(actor);
        require(role != bytes32(0), "Address has no actor role");
        _revokeRole(role, actor);
        delete actorName[actor];
        emit ActorRevoked(actor, role);
    }

    /// @dev Actor roles must use authorizeActor/revokeActor to preserve role and name invariants.
    function grantRole(bytes32, address) public pure override {
        revert RoleManagementMustUseActorFunctions();
    }

    function revokeRole(bytes32, address) public pure override {
        revert RoleManagementMustUseActorFunctions();
    }

    function renounceRole(bytes32, address) public pure override {
        revert RoleManagementMustUseActorFunctions();
    }

    /// @notice Helper for the front-end: 0 none, 1 admin, 2 manufacturer, 3 distributor, 4 pharmacy.
    function getRole(address account) external view returns (uint8) {
        if (hasRole(DEFAULT_ADMIN_ROLE, account)) return 1;
        if (hasRole(MANUFACTURER_ROLE, account)) return 2;
        if (hasRole(DISTRIBUTOR_ROLE, account)) return 3;
        if (hasRole(PHARMACY_ROLE, account)) return 4;
        return 0;
    }

    // ========================================================== batch management
    /// @notice A manufacturer registers a new batch. Dates are UTC midnight timestamps of the printed dates.
    /// Proposed rule: expiry may already be in the past, so we can demo the EXPIRED result.
    function registerBatch(
        string calldata batchId,
        string calldata medicineName,
        string calldata dosage,
        uint256 quantity,
        uint64 manufacturingDate,
        uint64 expiryDate
    ) external onlyRole(MANUFACTURER_ROLE) {
        require(_validText(batchId, MAX_TEXT_LENGTH), "Invalid batch ID");
        require(!batches[batchId].exists, "Batch ID already used");
        require(_validText(medicineName, MAX_TEXT_LENGTH), "Invalid medicine name");
        require(_validText(dosage, MAX_TEXT_LENGTH), "Invalid dosage");
        require(quantity > 0, "Quantity must be above 0");
        require(
            manufacturingDate % 1 days == 0 && expiryDate % 1 days == 0,
            "Dates must be UTC midnight"
        );
        require(manufacturingDate <= block.timestamp, "Manufacturing date is in the future");
        require(expiryDate > manufacturingDate, "Expiry must be after manufacturing");

        Batch storage b = batches[batchId];
        b.batchId = batchId;
        b.medicineName = medicineName;
        b.dosage = dosage;
        b.manufacturer = msg.sender;
        b.manufacturerName = actorName[msg.sender];
        b.quantity = quantity;
        b.manufacturingDate = manufacturingDate;
        b.expiryDate = expiryDate;
        b.registeredAt = uint64(block.timestamp);
        b.currentOwner = msg.sender;
        b.status = BatchStatus.ACTIVE;
        b.exists = true;

        batchIds.push(batchId);
        history[batchId].push(OwnershipRecord(address(0), msg.sender, uint64(block.timestamp)));
        emit BatchRegistered(batchId, msg.sender);
    }

    /// @notice The administrator recalls a whole batch. All its serials inherit the recall.
    function recallBatch(string calldata batchId, string calldata reason)
        external
        onlyRole(DEFAULT_ADMIN_ROLE)
    {
        Batch storage b = batches[batchId];
        require(b.exists, "Batch not found");
        require(b.status == BatchStatus.ACTIVE, "Batch already recalled");
        require(_validText(reason, MAX_REASON_LENGTH), "Recall reason required");

        b.status = BatchStatus.RECALLED;
        b.recallReason = reason;
        b.recalledAt = uint64(block.timestamp);
        PendingTransfer storage transfer = pending[batchId];
        if (transfer.active) {
            emit TransferCancelledByRecall(batchId, transfer.from, transfer.to, msg.sender);
            delete pending[batchId];
        }
        emit BatchRecalled(batchId, reason);
    }

    // ========================================================= serial management
    /// @notice The batch manufacturer registers serial numbers (max 50 per call).
    function registerSerials(string calldata batchId, string[] calldata serials)
        external
        onlyRole(MANUFACTURER_ROLE)
    {
        Batch storage b = batches[batchId];
        require(b.exists, "Batch not found");
        require(b.manufacturer == msg.sender, "Not the batch manufacturer");
        require(b.status == BatchStatus.ACTIVE, "Batch recalled");
        require(b.currentOwner == msg.sender, "Batch already transferred");
        require(serials.length > 0, "No serials given");
        require(serials.length <= MAX_SERIALS_PER_CALL, "Too many serials in one call");
        require(b.serialCount + serials.length <= b.quantity, "More serials than the batch quantity");

        for (uint256 i = 0; i < serials.length; i++) {
            require(_validText(serials[i], MAX_TEXT_LENGTH), "Invalid serial");
            require(bytes(serialToBatch[serials[i]]).length == 0, "Serial already registered");
            serialToBatch[serials[i]] = batchId;
        }
        b.serialCount += serials.length;
        emit SerialsRegistered(batchId, serials.length, b.serialCount);
    }

    // ======================================================= transfer management
    /// @notice Step 1 of 2: the current owner proposes to give the WHOLE batch to the next organisation.
    function proposeTransfer(string calldata batchId, address to) external {
        Batch storage b = batches[batchId];
        require(b.exists, "Batch not found");
        require(b.currentOwner == msg.sender, "Not the owner");
        require(b.status == BatchStatus.ACTIVE, "Batch recalled");
        require(!_isExpired(b.expiryDate), "Batch expired");
        require(!pending[batchId].active, "A transfer is already pending");
        require(to != msg.sender, "Cannot transfer to yourself");

        bytes32 fromRole;
        bytes32 toRole;
        if (hasRole(MANUFACTURER_ROLE, msg.sender)) {
            fromRole = MANUFACTURER_ROLE;
            toRole = DISTRIBUTOR_ROLE;
        } else if (hasRole(DISTRIBUTOR_ROLE, msg.sender)) {
            fromRole = DISTRIBUTOR_ROLE;
            toRole = PHARMACY_ROLE;
        } else {
            revert("This owner cannot transfer the batch");
        }
        require(hasRole(toRole, to), "Receiver does not have the required role");

        pending[batchId] = PendingTransfer(msg.sender, to, fromRole, toRole, uint64(block.timestamp), true);
        emit TransferProposed(batchId, msg.sender, to);
    }

    /// @notice Step 2 of 2: only the chosen receiver confirms. Ownership changes only now.
    /// Both sides must STILL hold their role at this moment (checked again here).
    function confirmTransfer(string calldata batchId) external {
        PendingTransfer storage t = pending[batchId];
        require(t.active, "No pending transfer");
        require(t.to == msg.sender, "Not the chosen receiver");
        Batch storage b = batches[batchId];
        require(b.status == BatchStatus.ACTIVE, "Batch recalled");
        require(!_isExpired(b.expiryDate), "Batch expired");
        require(hasRole(t.toRole, msg.sender), "Receiver is no longer authorized");
        require(hasRole(t.fromRole, t.from), "Sender is no longer authorized");

        address from = t.from;
        b.currentOwner = msg.sender;
        history[batchId].push(OwnershipRecord(from, msg.sender, uint64(block.timestamp)));
        delete pending[batchId];
        emit TransferConfirmed(batchId, from, msg.sender);
    }

    /// @notice Cancel an open proposal. Only its sender, receiver, or the administrator may cancel.
    function cancelTransfer(string calldata batchId) external {
        PendingTransfer storage t = pending[batchId];
        require(t.active, "No pending transfer");
        require(
            msg.sender == t.from || msg.sender == t.to || hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
            "Not authorized to cancel transfer"
        );

        address from = t.from;
        address to = t.to;
        delete pending[batchId];
        emit TransferCancelled(batchId, from, to, msg.sender);
    }

    // ================================================== public verification (read)
    /// @notice Public check of one box. Order: not found, recalled, expired, active.
    /// A batch stays valid through the whole printed expiry date (UTC).
    function verifySerial(string calldata serial)
        external
        view
        returns (Verification result, Batch memory batch)
    {
        string memory batchId = serialToBatch[serial];
        if (bytes(batchId).length == 0) {
            Batch memory empty;
            return (Verification.NOT_REGISTERED, empty);
        }
        Batch memory b = batches[batchId];
        if (b.status == BatchStatus.RECALLED) return (Verification.RECALLED, b);
        if (_isExpired(b.expiryDate)) return (Verification.EXPIRED, b);
        return (Verification.ACTIVE, b);
    }

    // ------------------------------------------------------------- read helpers
    function batchExists(string calldata batchId) external view returns (bool) {
        return batches[batchId].exists;
    }

    function getBatch(string calldata batchId) external view returns (Batch memory) {
        require(batches[batchId].exists, "Batch not found");
        return batches[batchId];
    }

    function getBatchCount() external view returns (uint256) {
        return batchIds.length;
    }

    function getBatchIdAt(uint256 index) external view returns (string memory) {
        require(index < batchIds.length, "Index out of range");
        return batchIds[index];
    }

    function getSerialBatch(string calldata serial) external view returns (string memory) {
        return serialToBatch[serial]; // "" = not registered
    }

    function getPendingTransfer(string calldata batchId) external view returns (PendingTransfer memory) {
        return pending[batchId];
    }

    function getOwnershipHistory(string calldata batchId) external view returns (OwnershipRecord[] memory) {
        return history[batchId];
    }

    // ----------------------------------------------------------------- internals
    function _validText(string memory s, uint256 maxLen) internal pure returns (bool) {
        uint256 len = bytes(s).length;
        return len > 0 && len <= maxLen;
    }

    function _isExpired(uint64 expiryDate) internal view returns (bool) {
        return block.timestamp >= uint256(expiryDate) + 1 days;
    }

    /// Returns the actor role of an address (0 if none).
    function _actorRole(address a) internal view returns (bytes32) {
        if (hasRole(MANUFACTURER_ROLE, a)) return MANUFACTURER_ROLE;
        if (hasRole(DISTRIBUTOR_ROLE, a)) return DISTRIBUTOR_ROLE;
        if (hasRole(PHARMACY_ROLE, a)) return PHARMACY_ROLE;
        return bytes32(0);
    }
}
