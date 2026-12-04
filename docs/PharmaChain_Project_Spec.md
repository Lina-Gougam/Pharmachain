# PharmaChain: Project Specification and Team Rules

**Project 2: Pharmaceutical Anti-Counterfeit Verification**
Introduction to Blockchain Lab, ENSIA 2026/2027
Team of 4 (M1, M2, M3, M4). Written on Thursday 3 December 2026. **Deadline: Sunday 6 December 2026.**

> **How to use this file.** This is the single source of truth. Every member reads sections 1 to 8 once (about 30 minutes). After that, read your own part in section 10 and the rules in sections 11 and 12. If something in your code disagrees with this file, this file wins, unless all four members agree to change it (section 17).

---

## Table of contents

1. Project summary and scope
2. Actors and roles
3. The frozen rules (R1 to R17)
4. Smart contract specification
5. Verification results and the expiry rule
6. Frontend specification
7. Architecture, tools and versions
8. Files, folders and demo data
9. Setup and daily commands
10. Team organization (who builds what, in what order)
11. Team working rules
12. Code standards
13. Test checklist (T1 to T17)
14. Security notes and honest limitations
15. Report, README, slides and demo
16. Schedule and fallback plan
17. Change control and open decisions
18. Final checklist
19. Glossary

---

## 1. Project summary and scope

### 1.1 What we build

A small web application (a **DApp**, a decentralized application) where medicine batches are recorded on a **local blockchain**. A manufacturer registers a batch and a unique serial number for every box. The batch is handed from company to company in two steps. The regulator can recall a faulty batch. **Anyone** (a patient, with no wallet and no login) can check a medicine by typing a serial number or scanning its QR code.

### 1.2 Why it exists (the problem)

A counterfeit medicine is a fake: it may contain no active ingredient, the wrong dose, or harmful substances. Expired, recalled or stolen medicines are dangerous too. A patient cannot tell by looking, because the box, the label and a printed code can all be copied. The real question is: **"Did this box really come from the manufacturer, and is it still safe to use?"**

### 1.3 Why a blockchain and not a normal database

A normal database is controlled by one organization. If it is hacked or someone inside is bribed, fake batches can be added or real ones erased, and nobody outside can detect it. This is a **single point of failure**.

A blockchain is a shared record book that many computers keep. Every action is signed by the person who did it, so everyone can see who did what and when. Manufacturer, distributor, pharmacy and regulator all read the same record without having to trust one owner.

### 1.4 What the blockchain can and cannot guarantee

| It guarantees | It cannot guarantee (say this honestly in the report) |
|---|---|
| An authorized address registered this batch at this time, and the record was not silently changed. Everyone sees the same recall status. | That the physical box matches the record. A real QR code can be copied onto a fake box. |
| The rules (who may do what) are enforced by the contract, even if someone skips our web page. | That the manufacturer typed true data. |
| | That repeated scans mean counterfeiting (many people scan legitimately). |

### 1.5 Scope: what we DO and DO NOT do

| We DO | We DO NOT |
|---|---|
| Use a **local Hardhat blockchain** on our laptops | Use real money, cryptocurrency payments, tokens or any financial reward |
| Use fictional companies and sample medicines | Use Ethereum mainnet or any public test network |
| Use Hardhat's fake ETH only to simulate gas | Build a separate backend server or a database |
| Transfer ownership of the **whole batch** | Transfer a single box or part of a batch |
| Make public verification work **without MetaMask** | Add features beyond this file (for example a "dispensed" flag, statistics beyond simple counters) |
| Keep it a university mini-project | Pretend it is a commercial pharmaceutical platform |

### 1.6 Batch, box and serial number

| Word | Meaning | Example |
|---|---|---|
| **Batch (lot)** | All boxes made in one production run: same batch ID, manufacturing date and expiry date | `PCM500-2026-001` Paracetamol 500 mg, 20 boxes in our demo |
| **Box** | One physical package a patient buys | |
| **Serial number** | A unique code for one box | `PCM500-2026-001-0007` |

A counterfeiter can copy a printed batch number, but cannot make an invented serial number appear as registered, because only the manufacturer can register serials on the blockchain.

### 1.7 One batch from factory to patient (the story we must demo)

1. The **administrator** authorizes three companies. Each gets a role.
2. **AlphaPharma** (manufacturer) registers the batch. Status ACTIVE, owner AlphaPharma.
3. AlphaPharma registers the **serial numbers**. Each serial gets a QR code printed on the box.
4. AlphaPharma **proposes** a transfer to **DistriMed**. Nothing changes yet.
5. DistriMed **confirms**. Only now does the owner change and a history record is added.
6. DistriMed repeats both steps with **SantePlus** (pharmacy).
7. A **patient** scans a QR code. The Verify page shows one of four results.

At any time the administrator can **recall** the batch: status becomes RECALLED, a waiting transfer is cancelled, and every screen shows a red warning.

---

## 2. Actors and roles

A **role** is a permission label attached to a wallet address. The contract checks the role before every action, so a pharmacy cannot register a batch even if it calls the contract directly.

| Actor | Fictional name | Wallet (Hardhat account) | What they can do |
|---|---|---|---|
| Administrator (regulator) | Regulator | #0 (the account that deploys) | Give or remove roles. Recall a batch. |
| Manufacturer | AlphaPharma | #1 | Register batches and serials. Propose a transfer to a distributor. |
| Distributor | DistriMed | #2 | Confirm receipt. Propose a transfer to a pharmacy. |
| Pharmacy | SantePlus | #3 | Confirm receipt. The end of the chain. |
| Outsider (for testing) | none | #4 | Has no role. Used to prove that unauthorized calls fail. |
| Public (patient) | anyone | no wallet needed | Verify a serial. View batch details and history. |

### 2.1 Permission matrix

| Action | Admin | Manufacturer | Distributor | Pharmacy | Public |
|---|---|---|---|---|---|
| Authorize or revoke an actor | Yes | - | - | - | - |
| Register batch and serials | - | Yes (own batch) | - | - | - |
| Propose a transfer (current owner only) | - | Yes, to a distributor | Yes, to a pharmacy | - | - |
| Confirm a transfer (the chosen receiver only) | - | - | Yes | Yes | - |
| Recall a batch | Yes | - | - | - | - |
| Verify, view batch, history, actor list (read only) | Yes | Yes | Yes | Yes | Yes |

Any other combination is rejected **inside the contract**. Hiding a button in React is only for convenience. The contract is the real guard.

---

## 3. The frozen rules (R1 to R17)

These decisions are built into the contract and tests. **Changing one breaks someone else's work**, so a change needs all four members to agree (section 17).

| # | Rule | Decision |
|---|---|---|
| R1 | Ownership unit | The **whole batch**. No transfer of a single box or part of a batch. |
| R2 | Transfers | Two steps. The owner **proposes** (nothing changes). Only the chosen receiver **confirms**. Only then the owner changes and a history record is added. While pending, the original sender, chosen receiver, or administrator may cancel. |
| R3 | Path | Manufacturer to distributor to pharmacy. The pharmacy is the end of the chain. The contract checks the receiver has the next role. |
| R4 | Revoked roles (test T14) | At confirmation, **both** the receiver and the sender must still hold their role, otherwise the confirmation is rejected. If the receiver is revoked, the administrator must re-authorize the receiver before confirmation can succeed. If the sender is revoked, the administrator must re-authorize the sender before confirmation can succeed. Revoking an owner does not change batch ownership; that address cannot propose until the administrator restores its required role. The original sender, chosen receiver, or administrator may cancel a pending transfer, even if a participant has since lost their role. |
| R5 | Recall | Administrator only. Whole batch. A reason is required. It cannot be undone. It cancels a waiting transfer, emits `TransferCancelledByRecall` for that proposal before `BatchRecalled`, and blocks new transfers and new serials. |
| R6 | Stored vs calculated | Only `ACTIVE` and `RECALLED` are **stored** on the batch. `NOT_REGISTERED` and `EXPIRED` are **calculated** each time someone verifies. |
| R7 | Order of the checks | Serial unknown: NOT_REGISTERED. Else batch recalled: RECALLED. Else expiry over: EXPIRED. Else ACTIVE. **Recall wins over expiry.** |
| R8 | Dates (UTC everywhere) | A date is stored as 00:00:00 UTC of the printed date. See section 5.2. Never use local-time conversions. |
| R9 | Serials | Format `batchId + "-" + 4 digits` (example `PCM500-2026-001-0007`). Generated in the browser. Sent in chunks of **at most 50** per transaction. Unique across all batches. The total never exceeds the batch quantity. The manufacturer cannot register more serials after the first transfer is confirmed. |
| R10 | Roles | **One role per address.** The administrator is the deployer (#0). The contract rejects assigning an actor role to an administrator. Demo accounts: #1 manufacturer, #2 distributor, #3 pharmacy, #4 outsider. |
| R11 | Versions | **Hardhat 2** for everybody (do not mix with Hardhat 3 instructions). ethers v6. Solidity 0.8.24. OpenZeppelin 5. Node.js 20 or 22 LTS. |
| R12 | No extras | No real money, tokens or payments. No mainnet or public network. No backend or database. No features beyond this file. |
| R13 | Public pages | The Verify page imports **only** `lib/read.js` and `lib/verify.js`. It must never touch `window.ethereum`, `contract.js` or the wallet context. It must work with MetaMask disabled. |
| R14 | Pages never call ethers directly | Pages call the functions in `frontend/src/lib/` only. |
| R15 | Transfer cancellation | The original sender, chosen receiver, or administrator may cancel an active pending transfer. Ownership does not change; the pending proposal is deleted and `TransferCancelled` is emitted. |
| R16 | Expired transfers | A batch cannot be transferred after it becomes EXPIRED. Both proposal and confirmation use the verification expiry boundary: `block.timestamp >= expiryDate + 1 days`. |
| R17 | Serial registration closes after transfer | The original manufacturer can register serials only while they remain the batch's current owner. After the first transfer is confirmed, no more serials can be added. |

---

## 4. Smart contract specification

The contract is `contracts/PharmaChain.sol`, written in **Solidity 0.8.24**, inheriting OpenZeppelin `AccessControl`. **It is finished and tested. Nobody edits it without the agreement of all four members.**

### 4.1 Constants

| Name | Value | Meaning |
|---|---|---|
| `MANUFACTURER_ROLE` | `keccak256("MANUFACTURER_ROLE")` | Role id |
| `DISTRIBUTOR_ROLE` | `keccak256("DISTRIBUTOR_ROLE")` | Role id |
| `PHARMACY_ROLE` | `keccak256("PHARMACY_ROLE")` | Role id |
| `DEFAULT_ADMIN_ROLE` | OpenZeppelin default | The administrator |
| `MAX_SERIALS_PER_CALL` | 50 | Keeps every transaction small |
| `MAX_TEXT_LENGTH` | 100 bytes | IDs, names, serials, medicine, dosage |
| `MAX_REASON_LENGTH` | 300 bytes | Recall reason |

### 4.2 Data model

**Enums**

| Enum | Values | Stored? |
|---|---|---|
| `BatchStatus` | `ACTIVE` (0), `RECALLED` (1) | Yes, in the batch |
| `Verification` | `NOT_REGISTERED` (0), `ACTIVE` (1), `RECALLED` (2), `EXPIRED` (3) | **No**, calculated by `verifySerial` |

**Batch**

| Field | Type | Meaning |
|---|---|---|
| `batchId` | string | Batch ID, for example `PCM500-2026-001` |
| `medicineName` | string | For example Paracetamol |
| `dosage` | string | For example 500 mg |
| `manufacturer` | address | Who registered it |
| `manufacturerName` | string | Name taken from the actor registry at registration time |
| `quantity` | uint256 | Number of boxes in the batch |
| `serialCount` | uint256 | Serials registered so far |
| `manufacturingDate` | uint64 | Unix seconds, 00:00:00 UTC of the printed date |
| `expiryDate` | uint64 | Unix seconds, 00:00:00 UTC of the printed date |
| `registeredAt` | uint64 | Block time of registration |
| `currentOwner` | address | Changed only by `confirmTransfer` |
| `status` | BatchStatus | ACTIVE or RECALLED |
| `recallReason` | string | Empty unless recalled |
| `recalledAt` | uint64 | 0 unless recalled |
| `exists` | bool | True once registered |

**PendingTransfer** (at most one per batch): `from`, `to`, `fromRole`, `toRole`, `proposedAt`, `active`.
The roles are saved at proposal time so the contract can check at confirmation that both sides still hold them.

**OwnershipRecord** (a list per batch): `from`, `to`, `timestamp`. The first record has `from = address(0)` (registration).

**Other storage**

| Name | Meaning |
|---|---|
| `serialToBatch` | serial to batch ID. An empty string means "not registered" |
| `actorName` | wallet address to organization name (public) |
| `batchIds` | ordered list of batch IDs, used by dashboards |

**Relationships.** A serial belongs to exactly one batch. A batch has many serials (at most its quantity), exactly one current owner, at most one pending transfer and an ordered list of ownership records. The recall is a field of the batch, so every serial inherits it with no extra writes.

### 4.3 Write functions (transactions: need a wallet and gas)

| Function | Who may call | What it does | Reverts with (exact message) |
|---|---|---|---|
| `authorizeActor(address, bytes32 role, string name)` | Administrator | Gives the role, saves the name, emits `ActorAuthorized`. | `AccessControlUnauthorizedAccount` (not admin); `Invalid address`; `Administrator cannot be an actor`; `Invalid role`; `Invalid name`; `Address already has a role` |
| `revokeActor(address)` | Administrator | Removes the role, **deletes the stored name**, emits `ActorRevoked`. Batch ownership remains assigned to the address; restore its required role to let it act as owner again. | `AccessControlUnauthorizedAccount`; `Address has no actor role` |
| `registerBatch(batchId, medicineName, dosage, quantity, manufacturingDate, expiryDate)` | Manufacturer | Creates the batch: ACTIVE, owner = caller, first history record, emits `BatchRegistered`. Both dates must be Unix timestamps for UTC midnight. | `AccessControlUnauthorizedAccount`; `Invalid batch ID`; `Batch ID already used`; `Invalid medicine name`; `Invalid dosage`; `Quantity must be above 0`; `Dates must be UTC midnight`; `Manufacturing date is in the future`; `Expiry must be after manufacturing` |
| `registerSerials(batchId, string[] serials)` | Manufacturer **of that batch** | Registers 1 to 50 serials before the first transfer is confirmed, emits `SerialsRegistered`. | `AccessControlUnauthorizedAccount`; `Batch not found`; `Not the batch manufacturer`; `Batch recalled`; `Batch already transferred`; `No serials given`; `Too many serials in one call`; `More serials than the batch quantity`; `Invalid serial`; `Serial already registered` |
| `proposeTransfer(batchId, to)` | Current owner (manufacturer or distributor) | Stores a pending transfer for an ACTIVE, unexpired batch. **Owner does not change.** Emits `TransferProposed`. | `Batch not found`; `Not the owner`; `Batch recalled`; `Batch expired`; `A transfer is already pending`; `Cannot transfer to yourself`; `This owner cannot transfer the batch`; `Receiver does not have the required role` |
| `confirmTransfer(batchId)` | The chosen receiver | Both sides still authorized and batch ACTIVE and unexpired: owner changes, history record added, pending deleted, emits `TransferConfirmed`. | `No pending transfer`; `Not the chosen receiver`; `Batch recalled`; `Batch expired`; `Receiver is no longer authorized`; `Sender is no longer authorized` |
| `cancelTransfer(batchId)` | Original sender, chosen receiver, or administrator | Deletes the pending proposal, leaves ownership unchanged, emits `TransferCancelled`. | `No pending transfer`; `Not authorized to cancel transfer` |
| `recallBatch(batchId, reason)` | Administrator | Status RECALLED, reason and time stored. If a transfer is pending, emits `TransferCancelledByRecall` and deletes it; then emits `BatchRecalled`. | `AccessControlUnauthorizedAccount`; `Batch not found`; `Batch already recalled`; `Recall reason required` |

### 4.4 Read functions (free, no wallet, no gas)

| Function | Returns |
|---|---|
| `verifySerial(serial)` | `(Verification result, Batch batch)`: the result is calculated at the current block time |
| `getRole(address)` | 0 none, 1 administrator, 2 manufacturer, 3 distributor, 4 pharmacy |
| `getBatch(batchId)` | The batch (reverts with `Batch not found`) |
| `batchExists(batchId)` | true or false |
| `getBatchCount()` | Number of batches |
| `getBatchIdAt(index)` | Batch ID at that position (reverts with `Index out of range`) |
| `getSerialBatch(serial)` | Batch ID of a serial, or an empty string |
| `getPendingTransfer(batchId)` | The pending transfer (`active` false if none) |
| `getOwnershipHistory(batchId)` | The ordered custody trail |
| `actorName(address)` | Organization name (empty if none or revoked) |
| `hasRole(role, address)` | OpenZeppelin check |

### 4.5 Events

`ActorAuthorized`, `ActorRevoked`, `BatchRegistered`, `SerialsRegistered`, `TransferProposed`, `TransferConfirmed`, `TransferCancelled`, `TransferCancelledByRecall`, `BatchRecalled`.
When a recall cancels a pending proposal, clients should clear that proposal on `TransferCancelledByRecall`; `BatchRecalled` is also emitted in the same transaction.
**State** is data kept in the contract (costly to change, readable by anyone). An **event** is a log in the transaction receipt (cheaper, readable only off-chain). The frontend uses `ActorAuthorized` events to list actors.

The inherited `grantRole`, `revokeRole`, and `renounceRole` entry points are disabled and revert with `RoleManagementMustUseActorFunctions`. Actor roles must be added or removed through `authorizeActor` and `revokeActor`, which maintain one-role-per-address and organization-name rules. The deployer remains the only administrator; role renunciation is not supported.

### 4.6 Rules checked by each function (validation list)

| # | Rule | Function |
|---|---|---|
| V1 | The caller holds the required role (or is the owner, the batch manufacturer, or the chosen receiver) | Every write |
| V2 | Batch ID, medicine name and dosage not empty (at most 100 bytes). Batch ID not used before. Quantity above 0 | `registerBatch` |
| V3 | Manufacturing date not in the future. Expiry after manufacturing. **A past expiry is allowed** so we can demo EXPIRED | `registerBatch` |
| V4 | Serial not empty and unused anywhere. At most 50 per call. Total not above quantity. Batch ACTIVE and not transferred. Caller is the batch manufacturer | `registerSerials` |
| V5 | Caller is the owner. Batch ACTIVE and unexpired. No open proposal. Receiver is not the caller and has the next role | `proposeTransfer` |
| V6 | Caller is the chosen receiver. Receiver and sender still hold their roles. Batch ACTIVE and unexpired | `confirmTransfer` |
| V7 | Administrator only. Batch exists and is ACTIVE. Reason not empty (at most 300 bytes) | `recallBatch` |
| V8 | Role must be manufacturer, distributor or pharmacy. Address not zero and not an administrator. Name not empty. Address has no role yet | `authorizeActor` |
| V9 | A pending transfer exists. Caller is its sender, receiver, or administrator | `cancelTransfer` |

---

## 5. Verification results and the expiry rule

### 5.1 The four results

| Result | Colour | When it appears | Message to show |
|---|---|---|---|
| `NOT_REGISTERED` | Grey | The serial is not in the system | "Possible counterfeit or a typing mistake. Check the serial." |
| `ACTIVE` | Green | Serial exists, batch not recalled, expiry date not passed | "Registered and active." |
| `RECALLED` | Red | The administrator recalled the batch | "Recalled. Do not use this medicine." |
| `EXPIRED` | Orange | Serial exists, batch not recalled, expiry date passed | "Expired. Do not use this medicine." |

A recalled batch is **always** shown as RECALLED, even if it is also expired, because the recall warning is the most urgent.

Every result except NOT_REGISTERED also shows: medicine, dosage, batch ID, manufacturer, manufacturing and expiry dates, current holder and the custody timeline.

### 5.2 The expiry rule, exactly (UTC everywhere)

- The expiry date is saved as a Unix timestamp (seconds since 1 January 1970) for **00:00:00 UTC** of the printed date.
- The contract says EXPIRED when `block.timestamp >= expiryDate + 1 days`.
- A box printed "2028-10-01" is ACTIVE through **23:59:59 UTC on 1 October** and EXPIRED from **00:00:00 UTC on 2 October**.
- JavaScript converts a date-picker text `YYYY-MM-DD` with `Date.UTC(year, month - 1, day) / 1000` (this is `toUnix` in `dates.js`) and displays dates in the UTC time zone (`formatDate`, `formatDateTime`).
- **Never** use `new Date(year, month, day)` or other local-time conversions: the answer would change with the computer's time zone.
- Expiry is **never stored as a status**. It is computed from the expiry timestamp and the block time each time.

### 5.3 Repeated scans are not proof of counterfeiting

A QR code can be scanned many times legitimately (pharmacist, nurse, patient, student testing). The Verify page only reads, and nothing records scans. A copied QR on a fake box would still show ACTIVE, because the blockchain cannot see the box.

---

## 6. Frontend specification

### 6.1 Routes and pages

| Route | Page | Who | Contents |
|---|---|---|---|
| `/` | Home | Everyone | Short explanation, link to Verify, connect button, current role |
| `/admin` | Admin | Administrator | Authorize form (address, role drop-down, name). Actor table with Revoke button. All batches table, including a cancel action for pending transfers. Recall form (batch drop-down, required reason). Counters (total, active, recalled) |
| `/manufacturer` | Manufacturer | Manufacturer | Register-batch form. Table of own batches. "Generate serials" button per batch before transfer. QR cards of the serials (download and print). Propose-transfer form with a distributor drop-down. "Waiting for confirmation" label and cancel action |
| `/distributor` | Distributor | Distributor | Incoming transfers with Confirm and Cancel actions. "My stock" table. Propose-transfer form with a pharmacy drop-down. Pending outgoing transfer cancel action. Ownership timeline |
| `/pharmacy` | Pharmacy | Pharmacy | Incoming transfers with Confirm and Cancel actions. "My stock" table. Ownership timeline |
| `/verify` | Verify (public) | **Anyone, no wallet** | Serial text box and Check button. Scan tab (webcam). Coloured result card. Details and custody timeline. Reads `?serial=` from the URL |

### 6.2 Shared components

`Layout` with navigation by role, `ConnectButton`, `NetworkBanner` ("Wrong network" with a switch button), `RequireRole` (shows a page only for the right role; comfort only), `BatchTable`, `StatusBadge` (green ACTIVE, red RECALLED), `Timeline`, `CancelTransferButton`, form fields, message box, `QRCodeCard`, `QRPrintSheet`.

### 6.3 The helper library (already written: use it, do not rewrite it)

| Function | What it does | File |
|---|---|---|
| `useWallet()` gives `connect`, `account`, `role`, `roleName`, `isConnected`, `isWrongNetwork`, `switchNetwork`, `error`, `hasMetaMask` | Wallet state. Role: 0 none, 1 admin, 2 manufacturer, 3 distributor, 4 pharmacy | `context/WalletContext.jsx` |
| `useTransaction()` gives `{ run, loading, error, receipt }` | Wraps any write: loading flag and a friendly error | `hooks/useTransaction.js` |
| `listBatches()`, `getBatch(id)`, `getHistory(id)`, `getPendingTransfer(id)`, `listIncoming(address)`, `listActors()`, `getRole(address)` | Read data as plain JS objects (dates in seconds, status "ACTIVE" or "RECALLED") | `lib/read.js` |
| `authorizeActor(address, "manufacturer", name)`, `revokeActor(address)`, `recallBatch(id, reason)` | Administrator transactions | `lib/contract.js` |
| `registerBatch({batchId, medicineName, dosage, quantity, manufacturingDate, expiryDate})` with `"YYYY-MM-DD"` dates; `generateSerials(id, n)`; `registerSerials(id, serials, onProgress)` | Manufacturer transactions (serials go in chunks of 50, one MetaMask confirmation per chunk) | `lib/contract.js` |
| `proposeTransfer(batchId, toAddress)`, `confirmTransfer(batchId)`, `cancelTransfer(batchId)` | Two-step handover and cancellation by the sender, receiver, or administrator | `lib/contract.js` |
| `verifySerialPublic(serial)` gives `{key, colour, title, message, serial, batch, history}`; `verifyUrl(serial)` | Public check (read only) and the link inside the QR code | `lib/verify.js` |
| `toUnix`, `formatDate`, `formatDateTime`, `todayUtc` | UTC date helpers | `lib/dates.js` |
| `friendlyError(e)` | Turns MetaMask, network and contract errors into readable text | `lib/errors.js` |

**Usage pattern for every button that writes:**

```js
const { run, loading, error } = useTransaction();

async function onRegister(form) {          // form dates look like "2028-10-01"
  const ok = await run(() => registerBatch(form));   // MetaMask popup, waits for the block
  if (ok) {
    await run(() => registerSerials(form.batchId, generateSerials(form.batchId, form.quantity)));
    reload();                                         // refresh the table after the block is mined
  }
}
```

### 6.4 Wallet situations the app MUST handle (test T12)

| Situation | How the app notices | What the app does |
|---|---|---|
| Account changed in MetaMask | `accountsChanged` event | Re-read the role, refresh the dashboard and menu |
| Wallet disconnected | The account list is empty, or the user never connected | Show "Connect wallet", disable write buttons. **The Verify page still works.** |
| Wrong network | `chainChanged` event, chain ID is not 31337 | Show a "Wrong network" banner with a switch button, block transactions |
| Rejected signature | ethers throws `ACTION_REJECTED` | Show "Transaction cancelled in MetaMask." and do not crash |
| MetaMask not installed | `window.ethereum` is missing | Show "MetaMask not found. Install the extension." (not on the Verify page) |

### 6.5 UI rules

1. Validate forms **before** sending: nothing empty, quantity above 0, expiry after manufacturing, a valid address format. Do not offer transfer actions for expired batches or serial registration after transfer.
2. **Disable buttons** while a transaction is waiting. Show a clear message after success or failure.
3. After every finished transaction, **reload the data** (await the service function, then reload).
4. Show dates with `formatDate` and `formatDateTime` only (UTC).
5. Colours: green ACTIVE, red RECALLED, orange EXPIRED, grey NOT_REGISTERED.
6. Plain CSS is enough. No heavy UI library needed.

### 6.6 QR codes

- **Content:** `verifyUrl(serial)` which gives `BASE_URL/verify?serial=PCM500-2026-001-0007`.
- **Draw:** `QRCodeSVG` from `qrcode.react`, with a download button and a print view with the serial under each QR.
- **Scan:** `Scanner` from `@yudiel/react-qr-scanner` in a Scan tab on `/verify`. When it reads text, take the serial with `new URL(text).searchParams.get("serial")` (fall back to the raw text), then call `verifySerialPublic`. **Always keep the typed-serial box** because the camera permission can be denied. If the library props differ from this description, check the README of the installed version.
- **QR codes are never stored on the blockchain.** They are drawn from the serial.
- **Localhost warning:** a QR with `http://localhost:5173/...` works only on the laptop that runs the app (on a phone, localhost is the phone itself). **Our demo scans with the laptop webcam**, which is enough. Phone scanning is an optional extra: start Vite with `npm run dev -- --host`, the node with `npx hardhat node --hostname 0.0.0.0`, and put the laptop's Wi-Fi address (for example `192.168.1.20`) in `VITE_RPC_URL` and in the QR base URL.

---

## 7. Architecture, tools and versions

### 7.1 How the parts talk

```
 Browser (React + Vite)                         Local node (Hardhat)
 +---------------------------+                 +----------------------------+
 | Pages (Admin, Verify...)  |                 | http://127.0.0.1:8545      |
 |   |                       |                 | chain ID 31337             |
 |   v                       |   reads (free)  | 20 test accounts, fake ETH |
 | lib/read.js, verify.js ---+---------------->|   PharmaChain contract     |
 |                           |                 |   (roles, batches, serials,|
 | lib/contract.js           |   writes        |    transfers, recall)      |
 |   |                       |   (signed)      |                            |
 |   v                       |                 |                            |
 | MetaMask popup -----------+---------------->|                            |
 +---------------------------+                 +----------------------------+
```

- **Read path (no wallet):** a page calls `lib/read.js` or `lib/verify.js`. ethers asks the node (`eth_call`). The contract answers. Free, instant, nothing is saved. **The Verify page uses ONLY this path.**
- **Write path (wallet):** a page calls `lib/contract.js`. ethers asks MetaMask. The user clicks Confirm. MetaMask signs. The node mines the transaction. The contract checks the rules and saves or reverts. ethers returns the receipt. The page refreshes its data.

### 7.2 On the blockchain and off it

| On the blockchain (contract) | Off the blockchain (our files) |
|---|---|
| Roles and organization names | The React app |
| Batches and status | `PharmaChain.json` (address and ABI) written by `deploy.js` |
| Serial-to-batch links | Serial generation (in the browser) |
| Pending transfers and ownership history | QR pictures (drawn from the serial) |
| Recall reason and time | Expiry calculation (done when reading) |
| Events | No backend, no database |
| No personal data about patients | |

### 7.3 Tools and versions (R11: everybody uses the same)

| Tool | Version | Role |
|---|---|---|
| Node.js | 20 or 22 LTS | Runs everything |
| Hardhat | **2.x** (with `@nomicfoundation/hardhat-toolbox` 5) | Compiles, tests, runs the local chain, deploys |
| Solidity | 0.8.24, optimizer enabled (200 runs) | Contract language and bytecode optimization |
| OpenZeppelin Contracts | 5.x | `AccessControl` (error `AccessControlUnauthorizedAccount`) |
| ethers.js | 6.x | JavaScript to blockchain bridge (Provider = read, Signer = writes) |
| React + Vite | current | Front-end (dev server http://localhost:5173) |
| react-router-dom | current | Routes |
| MetaMask | browser extension | Wallet. Holds the key, asks the user to approve |
| qrcode.react, @yudiel/react-qr-scanner | current | Draw and read QR codes |
| Git and GitHub | | Version control |

---

## 8. Project Structure and Documentation Organization

### 8.1 Repository Structure

All team members must follow the same repository structure. Do not create personal folders or use different naming conventions.

```text
pharmachain/
├── contracts/
│   └── PharmaChain.sol
│
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── context/
│       ├── hooks/
│       ├── lib/
│       └── ...
│
├── scripts/
│   ├── deploy.js
│   └── seed.js
│
├── test/
│   └── PharmaChain.test.js
│
├── docs/
│   ├── README.md
│   ├── interface.md
│   ├── technical/
│   │   ├── M1-smart-contract.md
│   │   ├── M2-frontend.md
│   │   ├── M3-blockchain-integration.md
│   │   └── M4-verification-qr-testing.md
│   │
│   ├── report/
│   │   ├── common.md
│   │   ├── M1-report.md
│   │   ├── M2-report.md
│   │   ├── M3-report.md
│   │   ├── M4-report.md
│   │   └── images/
│   │
│   ├── diagrams/
│   │   ├── architecture/
│   │   ├── workflows/
│   │   └── data-model/
│   │
│   └── screenshots/
│       ├── M1/
│       ├── M2/
│       ├── M3/
│       └── M4/
│
├── artifacts/
├── cache/
├── coverage/
├── README.md
├── package.json
├── package-lock.json
├── hardhat.config.js
└── .gitignore
```

Some folders contain generated files, such as `artifacts/`, `cache/`, and `coverage/`. These are created by Hardhat and should not be manually edited.

The React folders will be populated as frontend development progresses. Do not create unnecessary empty files.

### 8.2 Documentation Responsibilities

The `docs/` folder is the central location for all project documentation.

Each member is responsible for documenting their own implementation. Documentation must be written progressively while developing, not postponed until the end.

There are two types of documentation:

- **Technical documentation:** explains how the implementation works so another team member can understand, test, and maintain it.
- **Final report contribution:** presents the member's work in an academic project-report format.

Each member maintains both contributions for their assigned area.

### 8.3 Technical Documentation Template

All four members MUST use the same structure in their technical documentation files.

1. **Introduction**
   - What is this part of the project?
   - Why is it needed?
   - How does it contribute to PharmaChain?

2. **Files and Folder Structure**
   - List the files created or modified.
   - Explain the responsibility of each file.

3. **Technologies and Concepts**
   - Explain the technologies used.
   - Explain why they are needed.
   - Define important technical terms in simple language.

4. **Implementation**
   - Explain the main functions, components, and modules.
   - Describe how they work step by step.
   - Include relevant code examples when useful.

5. **Rules and Validation**
   - Explain the conditions that must be satisfied.
   - Describe permission checks and input validation.
   - Explain what happens when an operation is rejected.

6. **Communication with Other Parts**
   - Explain what information this part receives and produces.
   - Identify dependencies on other members' work.
   - Explain how the different modules communicate.

7. **Testing**
   - List the tests performed.
   - Describe expected and actual results.
   - Include screenshots or test evidence where appropriate.

8. **Problems and Solutions**
   - Describe important problems encountered.
   - Explain how they were solved.

9. **How to Run and Use**
   - Include necessary commands and setup instructions.
   - Explain how another member can test the implementation.

10. **Screenshots and Diagrams**
    - Include relevant screenshots and diagrams.
    - Add a short explanation for each one.

Write in clear, simple English. Explain concepts rather than only listing technical names. Another team member should be able to understand the implementation without having to ask its author to explain every file.

### 8.4 Individual Documentation Files

| Member | File | Main content |
|---|---|---|
| M1 | `technical/M1-smart-contract.md` | Solidity, roles, data structures, functions, validations, deployment, contract tests |
| M2 | `technical/M2-frontend.md` | React structure, pages, components, forms, dashboards, navigation, styling |
| M3 | `technical/M3-blockchain-integration.md` | ethers.js, MetaMask, wallet context, providers, signers, transactions, errors |
| M4 | `technical/M4-verification-qr-testing.md` | QR generation, QR scanning, public verification, verification results, end-to-end testing |

### 8.5 Shared Interface Documentation

`docs/interface.md` is the agreement between all members.

It must describe:
- Smart contract function names and parameters.
- Data structures and returned values.
- Events.
- Role permissions.
- Frontend-to-contract communication.
- Shared file locations and expected exports.

A member must not silently change a shared function signature, returned data structure, or agreed behavior. Any change must follow the change-control rules in section 17.

### 8.6 Diagrams and Screenshots

Store diagrams according to their purpose:

- `diagrams/architecture/`: overall system architecture.
- `diagrams/workflows/`: registration, transfer, recall, and verification workflows.
- `diagrams/data-model/`: batch, serial, actor, and ownership relationships.

Store implementation screenshots in the corresponding member folder under `screenshots/`.

Use descriptive file names, for example:

- `M1-contract-tests.png`
- `M2-manufacturer-dashboard.png`
- `M3-wallet-connection.png`
- `M4-verification-active.png`

Do not save temporary screenshots or unrelated images in the documentation folders.

---

## 15. Report and Final Documentation

### 15.1 Individual Report Contributions

Every member must write the report section corresponding to their own implementation.

Use the following files:

- `docs/report/M1-report.md`
- `docs/report/M2-report.md`
- `docs/report/M3-report.md`
- `docs/report/M4-report.md`

Each individual report section must contain:

1. A short introduction to the implemented part.
2. Its role in the overall system.
3. An explanation of the implementation and important design decisions.
4. Relevant diagrams or screenshots.
5. Testing methodology and results.
6. Problems encountered and solutions.
7. Limitations or possible improvements.

Members must document what they actually implemented and tested. Do not claim that a feature works if it has not been implemented and verified.

### 15.2 Common Report Sections

The common sections are maintained in `docs/report/common.md`.

They include:

- Project introduction and objectives.
- Problem description and proposed solution.
- Project scope and requirements.
- Overall architecture.
- Technologies used.
- Complete system workflow.
- General security considerations.
- Project limitations.
- Conclusion and future improvements.

All four members must review the common sections before finalization.

### 15.3 Combining the Final Report

At the end of development:

1. Each member completes their individual report section.
2. Each member checks that screenshots and diagrams are included and correctly referenced.
3. All members review the other contributions.
4. The team combines the individual sections with the common sections.
5. One consistent format, heading hierarchy, numbering system, and figure-caption style is applied.
6. The final document is exported to PDF and checked by all members.

M1 coordinates the final formatting and merging, but is not responsible for writing the other members' contributions.

### 15.4 Documentation Rules

- Write documentation while implementing, not only at the end.
- Use the same technical documentation template.
- Explain technical concepts in clear language.
- Keep documentation synchronized with the actual code.
- Update documentation whenever an agreed implementation change is made.
- Use screenshots and diagrams as evidence, not decoration.
- Do not duplicate the same detailed explanation in multiple files; link to the relevant technical document instead.
- Every member must be able to explain their own contribution.
- The final report must describe the actual implemented system, not only the original plan.

---

## 9. Setup and daily commands

### 9.1 First time (every member)

1. Install Node.js 20 or 22 LTS, Git, VS Code and the MetaMask extension.
2. Clone the repository, then run these in the repository root:

```bash
npm install            # contract side (installs Hardhat 2 and OpenZeppelin)
npm test               # must show 40 passing. If not, tell the team immediately.
cd frontend
npm install            # React side (after the Vite app exists)
cp .env.example .env   # VITE_RPC_URL=http://127.0.0.1:8545
```

3. **Create the React app (done once, by M3, see section 10):**

```bash
npm create vite@latest frontend -- --template react   # when asked about the non-empty folder: Ignore files and continue
cd frontend && npm install && npm i ethers react-router-dom qrcode.react @yudiel/react-qr-scanner
```

The `lib/`, `context/` and `hooks/` files already in `frontend/src/` must stay.

### 9.2 Every working session (three terminals)

```bash
# Terminal 1 (keep it open): the blockchain at http://127.0.0.1:8545, chain ID 31337
npm run chain

# Terminal 2: put the contract on it and create the demo data
npm run setup          # = deploy:local + seed

# Terminal 3:
cd frontend && npm run dev     # http://localhost:5173
```

> **When you restart the node, the blockchain is ERASED.** After every restart run `npm run setup` again, then in MetaMask: Settings > Advanced > **Clear activity tab data** (otherwise MetaMask remembers old transaction numbers and fails with a "nonce" error). If the address in `PharmaChain.json` changed, restart the React dev server.

### 9.3 MetaMask setup (every member)

1. Add a network manually: **RPC URL** `http://127.0.0.1:8545`, **Chain ID** `31337`, **symbol** `ETH`.
2. Import the development accounts: Account menu, Import account, paste a private key printed by `npm run chain`. Import #0 to #4.
3. **These keys are public. Never use them with real money.** Never import a real wallet's key into the project.

### 9.4 Other commands

| Command | What it does |
|---|---|
| `npm test` | Runs the 40 contract tests |
| `npm run coverage` | Coverage report (target 90%; the other guide reports 97% of lines for the starter) |
| `npm run compile` | Compiles the contract |
| `npm run deploy:local` / `npm run seed` | The two halves of `setup` |

---

## 10. Team organization

### 10.1 What the starter code already contains

| Already done | Still to build |
|---|---|
| Contract + 40 tests + `deploy.js` + `seed.js` (M1's work) | Vite app, routes, layout, shared components |
| `read.js`, `contract.js`, `errors.js`, `WalletContext`, `useTransaction` (M3's helper layer) | Wallet banners (connect button, wrong network) |
| `dates.js`, `verify.js` (M4's logic layer) | Admin, Manufacturer, Distributor, Pharmacy pages |
| README draft | Verify page design, QR drawing, camera scanning |
| | End-to-end tests, bug list, report, README final, slides, demo, backup video |

**Because the code is already written, the rule is stronger: whoever owns a part must be able to explain every line of it.** The instructors may ask any member about any line.

### 10.2 One at a time (the working order)

Each member starts when the previous one has handed over a **working system**. Nobody works against fake data and nobody waits for a promised function name.

| Order | Member | Area | Starts with | Hands over when |
|---|---|---|---|---|
| 1 | **M1** | Contract and blockchain logic | The starter zip | `npm install` and `npm test` give 40 passing. `npm run chain` and `npm run setup` work. `docs/interface.md` is committed. M1 has read the whole contract and can explain it |
| 2 | **M3** | Integration: Vite app, wallet, transactions | M1's repository and a running seeded chain | App runs at localhost:5173 with routes. Connect button shows account and role. Wrong-network banner works. A temporary test page calls every service function against the seeded chain. Rejected signature shows a clear message |
| 3 | **M2** | Frontend pages | M3's app, services and hooks | Admin, Manufacturer, Distributor and Pharmacy pages work with real transactions: authorize, register, serials, propose, confirm, recall, all through the screens |
| 4 | **M4** | Verification, QR and testing | M2's layout and components, M3's read functions | Verify page shows all 4 results. QR cards and the scanner work. Full end-to-end run (T10 to T13) passes on a clean chain. Bug list closed |

**Overlap allowed (time is short):** once M3 hands over, **M2 and M4 may work at the same time**. M4's Verify page needs only `read.js`, `verify.js` and `dates.js`. Only the QR cards inside the Manufacturer page need M4's component and M2's page to meet at the end.

### 10.3 Each member in detail

#### M1: Smart contract and blockchain logic
- **Does:** creates the GitHub repository and unzips the starter into it. Runs `npm install`, `npm test` (40 passing), `npm run chain` and `npm run setup`. Reads `PharmaChain.sol` top to bottom with the tables of section 4. Writes `docs/interface.md` (copy the tables of section 4, plus the result format and the revoked-actor rule R4). Runs `npm run coverage` and keeps a screenshot. After handover: reviews pull requests, answers questions about revert messages, fixes contract bugs fast.
- **Deliverables:** green tests and coverage screenshot, `interface.md`, a working deploy and seed.
- **Report section:** contract design, data model, roles table, lifecycle diagram, key decisions (batch-level ownership, two-step transfer, calculated expiry, R4), test and coverage results.
- **Also:** drafts "Introduction and objectives" and "Our extensions". Formats the final report.

#### M3: Blockchain integration and transactions
- **Does:** creates the Vite app inside `frontend/` (section 9.1), adds the routes `/`, `/admin`, `/manufacturer`, `/distributor`, `/pharmacy`, `/verify` with empty pages and a layout with navigation. Wraps the app in `WalletProvider`. Builds `ConnectButton`, `NetworkBanner` and `RequireRole`. Builds a temporary Debug page that calls every function of the library. Checks the three wallet situations and the rejected signature. Improves unclear messages in `errors.js`. Writes the MetaMask part of the README.
- **Deliverables:** running app skeleton, wallet components, Debug page, MetaMask instructions.
- **Report section:** the wallet and transaction flow (sequence diagram of one write), the service layer, an error-handling table, MetaMask screenshots, why read and write connections are separate.
- **Also:** drafts "System architecture".

#### M2: Frontend and interfaces
- **Does:** shared components (`BatchTable`, `StatusBadge`, `Timeline`, `CancelTransferButton`, form fields, message box). The four role pages of section 6.1 with form validation. The propose-transfer drop-downs from `listActors()`. "Waiting for confirmation" label and cancellation actions for authorized pending-transfer parties. A free slot in the Manufacturer page for the QR cards. Refresh after every transaction.
- **Deliverables:** all role pages, components, screen map.
- **Report section:** screen map, screenshots of each dashboard and form, role-based menus, validation rules, why buttons are disabled while waiting.
- **Also:** drafts "Why blockchain instead of a central database" and the first part of "Security, limitations and future work".

#### M4: Verification, QR and application testing
- **Does:** the Verify page (text box, Check button, `?serial=` from the URL, four coloured result cards, details, timeline). QR cards with download and print. The camera scanner tab with the typed-serial fallback. QR cards inside the Manufacturer page. The end-to-end run (section 13). The bug list in GitHub Issues. The test evidence (screenshots and a table with pass or fail).
- **Deliverables:** Verify page, QR components, end-to-end test table with results, screenshots of the four outcomes.
- **Report section:** public verification without a wallet, order of the checks (R7), UTC expiry rule (R8), QR flow, screenshots of the four results, the end-to-end test table.
- **Also:** drafts the "Conclusion".

### 10.4 Waiting is not idle

| Member | While waiting |
|---|---|
| M1 | After handover: review M3's pull requests. Prepare the report merge (M1 formats the final report). |
| M3 | Install the tools, set up MetaMask with the Hardhat network, import accounts #0 to #4. Read sections 4 and 6. Learn ethers basics (Provider, Signer, Contract). Draft the report template. |
| M2 | Install the tools. Read section 6. Draw the screen map on paper: which pages exist, which role sees what, which components repeat. Draft the report template. |
| M4 | Install the tools and QR libraries. Read section 5. Write the end-to-end test plan (T10 to T13) as an empty table. Prepare the screenshots folder. |

---

## 11. Team working rules

1. **"Done" means the next person can run it.** The next member clones the repository fresh and follows the README. If that fails, the previous member is not done.
2. **15-minute handover call.** The giver shows the work on screen. The receiver then runs the reset (restart the node, `npm run setup`) alone and confirms it works.
3. **A bug in an earlier layer goes back to its owner**, who fixes it before the next member continues. Write it as a GitHub Issue with an owner. Bugs between two layers: both owners fix it together.
4. **Git:** one branch per task (for example `feat/manufacturer-page`), a pull request, a review by another member. **Nobody commits directly to `main`.** The next member reviews the previous member's pull request.
5. **15-minute daily check-in:** what I finished, what I do today, what blocks me. If you are blocked for more than 2 hours, say it in the group.
6. **Save screenshots and test results the day a feature works.** Do not leave this for the last day.
7. **Write your report section the day you finish your part.**
8. **Everyone writes real code.** Nobody is only "the documentation person".
9. **Understand before you commit.** If Copilot or anyone else wrote code for you, read it, run it and be able to explain it. Remove code you do not understand.
10. **Ask early.** Ask the instructors how and where to submit, and whether using a starter codebase is allowed, **today**.

---

## 12. Code standards

1. **Comment everything for students.** Explain what each function and each non-obvious line does, in plain English. The documentation level is "student level".
2. **Pages never call ethers directly** (R14). They call the library functions.
3. **The Verify page imports only** `lib/read.js` and `lib/verify.js` (R13). No `window.ethereum`, no `contract.js`.
4. **Dates:** always `toUnix`, `formatDate`, `formatDateTime` (UTC). Never `new Date(y, m, d)` or `toLocaleDateString()` without `timeZone: "UTC"`.
5. **After a write, reload the data** (`await run(...)` then reload).
6. **Disable buttons while loading.** Show errors with the message from `useTransaction` (already friendly).
7. **No secrets in the repository.** Only the public Hardhat development keys may ever appear, and only in instructions, never in code. No `node_modules`, no `.env`, no `PharmaChain.json` in Git.
8. **Naming:** components in `PascalCase.jsx`, helpers in `camelCase.js`, one component per file.
9. **Do not edit files owned by another member** without telling them. Ask for a change in the group or open an Issue.
10. **Do not edit `PharmaChain.sol`, the tests or the helper library behaviour** without section 17.
11. **Keep it simple.** Plain CSS, no extra libraries unless the guide lists them.

---

## 13. Test checklist (T1 to T17)

"Hardhat" tests run with `npm test` (the starter already contains them). "UI manual" means a person tests in the browser. Fill the last column with pass or fail and keep screenshots for the report. **Tests prove the rules inside the contract**: a user can skip the web page and call the contract with a script, so hiding buttons is never enough.

| # | What to test | Type | Expected result | Owner | Result |
|---|---|---|---|---|---|
| T1 | Authorized manufacturer registers a batch | Hardhat | Saved, ACTIVE, owner = manufacturer, event emitted | M1 | |
| T2 | Unauthorized user registers a batch | Hardhat | Rejected | M1 | |
| T3 | Duplicate batch ID; duplicate serial | Hardhat | Both rejected | M1 | |
| T4 | Invalid data: empty fields, quantity 0, expiry before manufacturing, more serials than quantity, more than 50 per call | Hardhat | Rejected | M1 | |
| T5 | Owner proposes a transfer; a non-owner tries | Hardhat | Owner succeeds, pending saved; others rejected | M1 | |
| T6 | Wrong receiver role (manufacturer straight to pharmacy) | Hardhat | Rejected | M1 | |
| T7 | Only the chosen receiver confirms; owner unchanged before confirmation | Hardhat | Others rejected; owner changes only after confirm; history grows | M1 | |
| T8 | Admin recalls; non-admin tries; second recall | Hardhat | Admin succeeds; others rejected; reason and time saved | M1 | |
| T9 | Transfer of a recalled batch; recall while a proposal is pending | Hardhat | Transfers rejected; pending proposal cleared with `TransferCancelledByRecall` and `BatchRecalled` events | M1 | |
| T10 | Verify: registered, unknown, recalled, expired, and the expiry boundary (ACTIVE through 23:59:59 UTC of the expiry date, EXPIRED from 00:00:00 UTC the next day) | Hardhat + UI | ACTIVE, NOT_REGISTERED, RECALLED, EXPIRED; boundary exact | M1 + M4 | |
| T11 | Public page works with no wallet (MetaMask disabled); recall warning and expired status are shown | UI manual | Right colour and message | M4 | |
| T12 | Rejected signature, account change, disconnected wallet, wrong network | UI manual | Clear message, no crash | M3 | |
| T13 | Full lifecycle with all roles on a clean chain; QR scan to verification | UI manual | Runs without console commands | M4 | |
| T14 | Admin revokes the receiver or the sender while a transfer is pending, then the receiver confirms | Hardhat | Rejected in both cases, owner unchanged. If the receiver was revoked, the administrator re-authorizes the receiver and confirmation works again. If the sender was revoked, the administrator re-authorizes the sender and confirmation works again | M1 | |
| T15 | Original sender, chosen receiver, and administrator cancel pending transfers; unrelated account tries | Hardhat | Each permitted party can cancel; unrelated caller and missing pending transfer are rejected; owner remains unchanged and event is emitted | M1 | |
| T16 | Expired batch proposal and a pending transfer that reaches expiry before confirmation | Hardhat | Proposal and confirmation both rejected at the verification expiry boundary; the pending transfer can still be cancelled | M1 | |
| T17 | Original manufacturer tries registering serials after confirmed handoff | Hardhat | Rejected; existing serials remain verifiable | M1 | |

### 13.1 End-to-end script (M4 leads, repeat until it is boring)

1. Reset: restart the node, `npm run setup`, clear MetaMask activity data.
2. As admin, authorize companies (or use the seeded ones).
3. As AlphaPharma, register a batch and its serials.
4. Propose to DistriMed, switch account, confirm.
5. Propose to SantePlus, confirm.
6. As a public visitor (MetaMask disabled), verify a serial: ACTIVE with the timeline.
7. As admin, recall the batch. Verify again: RECALLED in red. Try a transfer: refused.
8. Verify a made-up serial (grey) and the seeded expired batch (orange).
9. Change account, disconnect the wallet, choose the wrong network, and check the messages.

**Coverage target 90%.** Complete tests of access control come before the percentage: a project with 92% coverage and an untested restriction is worse than one with 85% and all restrictions tested. Role assignment must also reject the administrator as an actor, inherited role mutation entry points must not bypass `authorizeActor`/`revokeActor`, and both sender and receiver re-authorization paths in T14 must be covered.

---

## 14. Security notes and honest limitations

### 14.1 Security notes (put them in the report)

- Access control is **inside the contract** (tests T2, T5 to T9, T14-T15). The UI only helps.
- No payable functions and no token logic. Fake ETH only pays simulated gas.
- No personal data on the blockchain.
- Loops are bounded (50 serials per call) so a transaction cannot grow without limit.
- Inputs are validated (length limits, non-empty, dates).
- Every state change emits an event.
- One administrator key is very powerful. Using several approvers (multi-signature) is future work.

### 14.2 Honest limitations (say them in the report)

- A copied QR code on a fake box still shows a registered serial. Repeated scans prove nothing.
- A dishonest manufacturer can register false data.
- The blockchain cannot see the real medicine. We verify the digital record, not the box.
- A pending transfer can be cancelled only by its original sender, chosen receiver, or administrator. Once confirmed, it cannot be cancelled.
- Expired batches cannot be proposed or confirmed for transfer. Their EXPIRED verification result remains available for the demo.
- Serial registration is permanently closed after the first transfer is confirmed.
- A **revoked sender blocks a transfer** until the administrator re-authorizes them.
- Revoking the current owner's role does not move the batch to another address. The owner cannot initiate a transfer until restored with the required role. A proposal already pending when either participant is revoked remains pending but cannot be confirmed until both recorded roles are restored; it may still be cancelled by its sender, receiver, or administrator.
- `revokeActor` deletes the stored organization name, so in old timelines a revoked actor appears as a short address (like `0x7099...79C8`) instead of a name. This is cosmetic.
- `listActors()` reads past `ActorAuthorized` events (the contract has no actor list). It is fine for the demo.
- `listIncoming()` loops over all batches. Fine with demo-sized data.
- Our demo runs on **one local node**, so decentralization is only simulated.

---

## 15. Report, README, slides and demo

### 15.1 Report (short but complete)

Four **individual sections** (about 1 to 2 pages each) and the **common sections**. Each member writes about what they actually built.

**Template for every individual section**

1. What I developed (short list, with screenshots)
2. How it works (a plain explanation with one small diagram)
3. Important technical decisions (what we chose, why, what we did not choose)
4. A real problem and its solution
5. Testing and results (a table: what, expected, result, plus screenshots)
6. How it connects to the other members' parts

| Part | First draft by | Content |
|---|---|---|
| Contract section | M1 | Section 10.3 (M1) |
| Interface section | M2 | Section 10.3 (M2) |
| Integration section | M3 | Section 10.3 (M3) |
| Verification and testing section | M4 | Section 10.3 (M4) |
| Introduction and objectives | M1 | Problem, scope, objectives, fictional scenario |
| **Our extensions** (the use case we chose and what we added beyond the starting idea) | M1, with M4 | See the starter list below |
| Why blockchain instead of a central database | M2 | Comparison table below. State honestly where blockchain does not help |
| System architecture | M3 | Section 7 diagram and the read and write paths |
| Security, limitations, future work | M2 + M3 | Section 14. Each member adds limits of their own area |
| Conclusion | M4 | What was built and learned |

**Starter text for "Our extensions".** Use case: a fictional supply chain (manufacturer AlphaPharma, distributor DistriMed, pharmacy SantePlus) for medicines such as Paracetamol 500 mg, with the regulator as administrator. Added beyond the starting idea: a serial number and QR code for every box; two-step transfer (propose then confirm) with sender/receiver/admin cancellation; expired batches blocked from transfers; serial registration closed after handoff; whole-batch recall that shows a red warning on every serial; a calculated expiry result with an exact UTC rule; public verification without a wallet; revocation rules (R4) with test T14; a custody timeline; seed data with an active, a recalled and an expired batch.

**Comparison table for "Why blockchain"**

| Question | Central database | PharmaChain on a blockchain |
|---|---|---|
| Who can quietly rewrite history? | The operator, a hacker or a bribed insider | Nobody: every change is a signed, visible transaction and event |
| Single point of failure? | Yes: one server, one admin | No single owner of the record in a real network |
| Can an outsider check without trusting the operator? | No | Yes: anyone reads the contract state and the rules |
| Where is it weaker? | Cheaper, faster, private by default | Cannot see the physical box, more complex, key management, our demo runs on one local node |

**Report process**

| Step | Rule |
|---|---|
| Write as you go | Screenshots and test results the day your part works |
| One file per member | `docs/report/report-M1.md` to `report-M4.md` (or Word files), plus `common.md`. Images in `docs/report/images/` |
| Merge session | All four, about 2 hours: same fonts, numbering, figure captions, one table of contents. M1 does the final formatting |
| Cross-reading | M1 reads M2, M2 reads M3, M3 reads M4, M4 reads M1 |
| Final PDF | Export and check it |

### 15.2 README must contain

Requirements and the Hardhat version; install commands; start the network; deploy; seed and which account has which role; MetaMask network and the imported development accounts (public keys, never real money); restarting the node erases the chain, then redeploy, reseed and clear MetaMask activity data; start the frontend; run tests and coverage; optional phone scanning. The starter has a draft. Each member finalizes their part, and **someone who did not write it follows it on a fresh clone**.

### 15.3 Deliverables

| Deliverable | Content | Owner |
|---|---|---|
| Working React application | Dashboards and forms, wallet and transactions, public verification, QR generation and scanning | M2, M3, M4 |
| Contract, deployment and tests | `PharmaChain.sol`, tests with coverage, `deploy.js`, `seed.js` | M1 |
| GitHub repository and README | Everything above, release `v1.0` tagged, no secrets, `node_modules` not committed | All |
| Diagrams | Data model and lifecycle (M1), screen map (M2), write-transaction sequence (M3), verification flow (M4), architecture (together) | All |
| Technical report (PDF) | Four individual sections plus common sections | All |
| Presentation and demo | Maximum 8 slides (2 per member), script below, 3-minute backup video | All |

### 15.4 Demo script (8 minutes or less)

| Min | What we show | Who talks |
|---|---|---|
| 1.5 | The problem, why a blockchain helps, the architecture, the contract rules, tests and coverage (`npm test` on screen) | M1 |
| 2 | Admin authorizes the three companies. Manufacturer registers a batch and serials. Two-step transfer to distributor and pharmacy | M2 |
| 1.5 | MetaMask approvals, a rejected signature, account change and wrong network handled politely | M3 |
| 3 | Public verification with no wallet: all four results, QR scan with the webcam, the recall warning. Limits of the system | M4 |

Before every rehearsal: restart the node, `npm run setup`, clear MetaMask activity data, open `/verify` in a second tab, keep the backup video ready.

---

## 16. Schedule and fallback plan

> Today is **Thursday 3 December** (late evening). Three working days remain. The plan is compressed. The exact times are suggestions; the **order** and the **freeze** are the rules.

| When | Who | Goal | Working at the end |
|---|---|---|---|
| **Thu 3 Dec, tonight** | M1 (others install tools and set up MetaMask) | Repo created, starter unzipped, `npm install`, `npm test` (40 passing), `npm run chain`, `npm run setup`. Read the contract. Write `interface.md` | Everybody can pull the repo. Handover call to M3 |
| **Fri 4 Dec, morning** | M3 | Vite app, routes, layout, `WalletProvider`, connect button, wrong-network banner, Debug page | Every service works from the Debug page. Wallet situations handled. Handover to M2 and M4 |
| **Fri 4 Dec, afternoon to Sat morning** | M2 and M4 in parallel (overlap rule) | M2: the four role pages with real transactions and pending-transfer cancellation. M4: Verify page, QR cards, scanner | Whole story through the screens: authorize, register, serials, transfer/cancel, verify, recall |
| **Sat 5 Dec, morning** | All four, same room or call | Reset the chain, run the full story once on one screen. Every problem goes into the bug list with its owner. Cross-testing: M1 tests M2's screens, M2 tests M4's Verify page, M4 tests M3's wallet handling, M3 tests the contract through the UI. **Feature freeze at the end of the morning** | No critical bug open. Screenshots collected |
| **Sat 5 Dec, afternoon** | All four | Test checklist T1 to T17 filled. Report sections merged. README tested by someone else on a fresh clone. Slides (max 8). Rehearse twice with a timer. Backup video. Tag `v1.0` | Submission-ready |
| **Sun 6 Dec** | All four | Last check of the repository, README, report PDF and slides. **Submit** by the method confirmed with the instructor and keep the proof (screenshot or sent email). **No new code today** | Submitted. Confirm the deadline time with the instructors |

### 16.1 If you fall behind, cut in this order

1. Phone scanning
2. The webcam scanner (keep the QR images and the typed-serial box)
3. The QR print sheet
4. Dashboard counters
5. Visual polish
6. Coverage-report polish and extra non-critical coverage. Coverage must remain at least 90%, as required in section 18; never cut critical or access-control tests (including T14-T17)

### 16.2 Never cut

Roles, batch and serials, two-step transfers and cancellation, expired-transfer restrictions, public verification without a wallet, the access-control tests (including T14-T17), the README and the report.

---

## 17. Change control and open decisions

**To change any frozen rule (R1 to R17), the contract, the tests or a library function used by others:** tell the group, all four agree, update this file and `docs/interface.md`, then notify the owners.

**Open decisions the team should settle on day one** (write the answer here):

| Question | Options | Decision |
|---|---|---|
| Is using a starter codebase allowed? | Ask the instructors | |
| How and where do we submit, and by what time on 6 December? | Ask the instructors | |
| Is the group and topic recorded in the instructors' sheet? | Confirm | |
| Who formats the final report? | Suggested: M1 | |

---

## 18. Final checklist

- [ ] A fresh clone follows the README and runs from zero.
- [ ] `npm test` is all green (40 passing), coverage 90% or more, T14-T17 present.
- [ ] The full demo works twice in a row in 8 minutes or less.
- [ ] All four verification results work, with and without a wallet.
- [ ] The Verify page works with MetaMask disabled.
- [ ] Access-control tests are present, including both parts of T14.
- [ ] No secrets or real keys in the repository. `node_modules` removed.
- [ ] Report PDF has four individual sections with screenshots and test results, plus: introduction, our extensions, architecture, security and limitations, why blockchain, conclusion.
- [ ] Slides (max 8) and the backup video are ready. `v1.0` is tagged.
- [ ] Submitted by the method confirmed with the instructor. Proof saved.

---

## 19. Glossary

| Term | Meaning |
|---|---|
| **ABI** | JSON "menu" of the contract's functions and events, so ethers.js knows how to call it |
| **Actor registry** | The organizations that hold a role, with their names (read from events in this project) |
| **Address / wallet** | Public account number (starts with 0x) / the app that holds the private key and signs |
| **Batch (lot)** | Boxes made in one production run, sharing batch ID and dates |
| **Block** | A group of transactions added to the blockchain together |
| **Chain ID 31337** | The number that identifies the Hardhat local network |
| **DApp** | Decentralized application: a web app whose data and rules live in a smart contract |
| **Deploy** | Put the compiled contract on a blockchain; it gets an address |
| **Event** | A log message written by a contract, used for history and live updates |
| **Gas / fake ETH** | The fee for a transaction. On Hardhat it is paid with worthless test ETH. No real payments |
| **Private key** | The secret that proves you own a wallet. Never share a real one |
| **Provider / Signer** | ethers.js objects: a read connection to the chain / an account that can sign |
| **Revert** | The contract refuses a call and cancels it with an error message |
| **Role** | A permission label (for example `MANUFACTURER_ROLE`) attached to an address |
| **Serial number** | A unique code for one box |
| **Smart contract** | A small program on the blockchain that stores data and enforces rules, like a vending machine |
| **Transaction / receipt** | A signed request that changes data / the proof that it was mined into a block |
| **UTC** | One universal time zone for all dates so Solidity and JavaScript agree |
