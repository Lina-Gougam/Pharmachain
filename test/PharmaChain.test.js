// PharmaChain contract tests (Hardhat 2 + Chai). Run: npx hardhat test
// Test ids (T1..T14) match the checklist in the guide.
const { expect } = require("chai");
const { ethers } = require("hardhat");
const { loadFixture, time } = require("@nomicfoundation/hardhat-network-helpers");

const DAY = 86400;
const ACTIVE = 1, RECALLED = 2, EXPIRED = 3, NOT_REGISTERED = 0; // Verification enum
const MANUFACTURER_ROLE = ethers.id("MANUFACTURER_ROLE");
const DISTRIBUTOR_ROLE = ethers.id("DISTRIBUTOR_ROLE");
const PHARMACY_ROLE = ethers.id("PHARMACY_ROLE");
const BATCH = "PCM500-2026-001";
const serialsOf = (id, n, from = 1) =>
  Array.from({ length: n }, (_, i) => `${id}-${String(from + i).padStart(4, "0")}`);

// Deploy once, then every test starts from this same clean state (fast).
async function deployFixture() {
  const [admin, manufacturer, distributor, pharmacy, outsider, manufacturer2, pharmacy2] =
    await ethers.getSigners();
  const c = await ethers.deployContract("PharmaChain");
  const now = await time.latest();
  const today = now - (now % DAY);        // 00:00:00 UTC of today
  const mfg = today - 30 * DAY;            // manufactured 30 days ago
  const exp = today + 730 * DAY;           // expires in about 2 years
  return { c, admin, manufacturer, distributor, pharmacy, outsider, manufacturer2, pharmacy2, today, mfg, exp };
}

// Fixture with the three companies authorized.
async function actorsFixture() {
  const f = await deployFixture();
  await f.c.authorizeActor(f.manufacturer.address, MANUFACTURER_ROLE, "AlphaPharma");
  await f.c.authorizeActor(f.distributor.address, DISTRIBUTOR_ROLE, "DistriMed");
  await f.c.authorizeActor(f.pharmacy.address, PHARMACY_ROLE, "SantePlus");
  return f;
}

// Fixture with a registered batch (quantity 25) and 20 serials, still owned by the manufacturer.
async function batchFixture() {
  const f = await actorsFixture();
  await f.c.connect(f.manufacturer).registerBatch(BATCH, "Paracetamol", "500 mg", 25, f.mfg, f.exp);
  await f.c.connect(f.manufacturer).registerSerials(BATCH, serialsOf(BATCH, 20));
  return f;
}

// Fixture: batch already at the distributor.
async function atDistributorFixture() {
  const f = await batchFixture();
  await f.c.connect(f.manufacturer).proposeTransfer(BATCH, f.distributor.address);
  await f.c.connect(f.distributor).confirmTransfer(BATCH);
  return f;
}

describe("PharmaChain", function () {
  describe("Roles (access control)", function () {
    it("admin authorizes an actor: role, name and event", async function () {
      const { c, admin, manufacturer } = await loadFixture(deployFixture);
      await expect(c.connect(admin).authorizeActor(manufacturer.address, MANUFACTURER_ROLE, "AlphaPharma"))
        .to.emit(c, "ActorAuthorized").withArgs(manufacturer.address, MANUFACTURER_ROLE, "AlphaPharma");
      expect(await c.hasRole(MANUFACTURER_ROLE, manufacturer.address)).to.equal(true);
      expect(await c.actorName(manufacturer.address)).to.equal("AlphaPharma");
      expect(await c.getRole(manufacturer.address)).to.equal(2);
    });

    it("deployer is the administrator", async function () {
      const { c, admin } = await loadFixture(deployFixture);
      expect(await c.getRole(admin.address)).to.equal(1);
    });

    it("blocks inherited role methods from bypassing actor management", async function () {
      const { c, manufacturer } = await loadFixture(actorsFixture);
      await expect(c.grantRole(DISTRIBUTOR_ROLE, manufacturer.address))
        .to.be.revertedWithCustomError(c, "RoleManagementMustUseActorFunctions");
      await expect(c.revokeRole(MANUFACTURER_ROLE, manufacturer.address))
        .to.be.revertedWithCustomError(c, "RoleManagementMustUseActorFunctions");
      await expect(c.connect(manufacturer).renounceRole(MANUFACTURER_ROLE, manufacturer.address))
        .to.be.revertedWithCustomError(c, "RoleManagementMustUseActorFunctions");

      expect(await c.hasRole(MANUFACTURER_ROLE, manufacturer.address)).to.equal(true);
      expect(await c.hasRole(DISTRIBUTOR_ROLE, manufacturer.address)).to.equal(false);
      expect(await c.actorName(manufacturer.address)).to.equal("AlphaPharma");
    });

    it("non-admin cannot authorize or revoke", async function () {
      const { c, outsider, manufacturer } = await loadFixture(actorsFixture);
      await expect(c.connect(outsider).authorizeActor(outsider.address, PHARMACY_ROLE, "Evil"))
        .to.be.revertedWithCustomError(c, "AccessControlUnauthorizedAccount");
      await expect(c.connect(manufacturer).revokeActor(manufacturer.address))
        .to.be.revertedWithCustomError(c, "AccessControlUnauthorizedAccount");
    });

    it("rejects invalid role, zero address, empty name and a second role", async function () {
      const { c, admin, outsider, manufacturer } = await loadFixture(actorsFixture);
      const ADMIN = await c.DEFAULT_ADMIN_ROLE();
      await expect(c.authorizeActor(outsider.address, ADMIN, "X")).to.be.revertedWith("Invalid role");
      await expect(c.authorizeActor(ethers.ZeroAddress, PHARMACY_ROLE, "X")).to.be.revertedWith("Invalid address");
      await expect(c.authorizeActor(admin.address, MANUFACTURER_ROLE, "Regulator"))
        .to.be.revertedWith("Administrator cannot be an actor");
      await expect(c.authorizeActor(outsider.address, PHARMACY_ROLE, "")).to.be.revertedWith("Invalid name");
      await expect(c.authorizeActor(manufacturer.address, PHARMACY_ROLE, "X"))
        .to.be.revertedWith("Address already has a role");
    });

    it("revokeActor removes role and name; revoking a non-actor fails", async function () {
      const { c, manufacturer, outsider } = await loadFixture(actorsFixture);
      await expect(c.revokeActor(manufacturer.address)).to.emit(c, "ActorRevoked");
      expect(await c.hasRole(MANUFACTURER_ROLE, manufacturer.address)).to.equal(false);
      expect(await c.actorName(manufacturer.address)).to.equal("");
      await expect(c.revokeActor(outsider.address)).to.be.revertedWith("Address has no actor role");
    });
  });

  describe("T1-T4 Batch and serial registration", function () {
    it("T1 manufacturer registers a batch: stored, ACTIVE, owner, first history record, event", async function () {
      const { c, manufacturer, mfg, exp } = await loadFixture(actorsFixture);
      await expect(c.connect(manufacturer).registerBatch(BATCH, "Paracetamol", "500 mg", 20, mfg, exp))
        .to.emit(c, "BatchRegistered").withArgs(BATCH, manufacturer.address);
      const b = await c.getBatch(BATCH);
      expect(b.batchId).to.equal(BATCH);
      expect(b.medicineName).to.equal("Paracetamol");
      expect(b.dosage).to.equal("500 mg");
      expect(b.manufacturer).to.equal(manufacturer.address);
      expect(b.manufacturerName).to.equal("AlphaPharma");
      expect(b.quantity).to.equal(20n);
      expect(b.manufacturingDate).to.equal(BigInt(mfg));
      expect(b.expiryDate).to.equal(BigInt(exp));
      expect(b.currentOwner).to.equal(manufacturer.address);
      expect(b.status).to.equal(0); // ACTIVE
      expect(b.registeredAt).to.be.gt(0n);
      const h = await c.getOwnershipHistory(BATCH);
      expect(h.length).to.equal(1);
      expect(h[0].from).to.equal(ethers.ZeroAddress);
      expect(h[0].to).to.equal(manufacturer.address);
      expect(await c.getBatchCount()).to.equal(1n);
      expect(await c.getBatchIdAt(0)).to.equal(BATCH);
      expect(await c.batchExists(BATCH)).to.equal(true);
    });

    it("T2 admin, distributor, pharmacy and outsider cannot register a batch", async function () {
      const { c, admin, distributor, pharmacy, outsider, mfg, exp } = await loadFixture(actorsFixture);
      for (const s of [admin, distributor, pharmacy, outsider]) {
        await expect(c.connect(s).registerBatch(BATCH, "P", "500 mg", 1, mfg, exp))
          .to.be.revertedWithCustomError(c, "AccessControlUnauthorizedAccount");
      }
    });

    it("T3 duplicate batch ID is rejected, also from another manufacturer", async function () {
      const { c, manufacturer, manufacturer2, mfg, exp } = await loadFixture(batchFixture);
      await c.authorizeActor(manufacturer2.address, MANUFACTURER_ROLE, "BetaLabs");
      await expect(c.connect(manufacturer).registerBatch(BATCH, "P", "5 mg", 5, mfg, exp))
        .to.be.revertedWith("Batch ID already used");
      await expect(c.connect(manufacturer2).registerBatch(BATCH, "P", "5 mg", 5, mfg, exp))
        .to.be.revertedWith("Batch ID already used");
    });

    it("T3 duplicate serial is rejected (same batch, other batch, same call)", async function () {
      const { c, manufacturer, mfg, exp } = await loadFixture(batchFixture);
      await c.connect(manufacturer).registerBatch("IBU400-2026-002", "Ibuprofen", "400 mg", 20, mfg, exp);
      await expect(c.connect(manufacturer).registerSerials(BATCH, [serialsOf(BATCH, 1)[0]]))
        .to.be.revertedWith("Serial already registered");
      await expect(c.connect(manufacturer).registerSerials("IBU400-2026-002", [serialsOf(BATCH, 1)[0]]))
        .to.be.revertedWith("Serial already registered");
      await expect(c.connect(manufacturer).registerSerials("IBU400-2026-002", ["A-1", "A-1"]))
        .to.be.revertedWith("Serial already registered");
    });

    it("T4 invalid batch data is rejected", async function () {
      const { c, manufacturer, mfg, exp, today } = await loadFixture(actorsFixture);
      const m = c.connect(manufacturer);
      await expect(m.registerBatch("", "P", "5 mg", 5, mfg, exp)).to.be.revertedWith("Invalid batch ID");
      await expect(m.registerBatch("X".repeat(101), "P", "5 mg", 5, mfg, exp)).to.be.revertedWith("Invalid batch ID");
      await expect(m.registerBatch("B1", "", "5 mg", 5, mfg, exp)).to.be.revertedWith("Invalid medicine name");
      await expect(m.registerBatch("B1", "P", "", 5, mfg, exp)).to.be.revertedWith("Invalid dosage");
      await expect(m.registerBatch("B1", "P", "5 mg", 0, mfg, exp)).to.be.revertedWith("Quantity must be above 0");
      await expect(m.registerBatch("B1", "P", "5 mg", 5, mfg + 1, exp))
        .to.be.revertedWith("Dates must be UTC midnight");
      await expect(m.registerBatch("B1", "P", "5 mg", 5, mfg, exp + 1))
        .to.be.revertedWith("Dates must be UTC midnight");
      await expect(m.registerBatch("B1", "P", "5 mg", 5, mfg, mfg)).to.be.revertedWith("Expiry must be after manufacturing");
      await expect(m.registerBatch("B1", "P", "5 mg", 5, mfg, mfg - DAY)).to.be.revertedWith("Expiry must be after manufacturing");
      await expect(m.registerBatch("B1", "P", "5 mg", 5, today + 10 * DAY, today + 20 * DAY))
        .to.be.revertedWith("Manufacturing date is in the future");
    });

    it("T4 invalid serial data is rejected", async function () {
      const { c, manufacturer, manufacturer2, outsider } = await loadFixture(batchFixture);
      const m = c.connect(manufacturer);
      await expect(m.registerSerials("NOPE", ["S1"])).to.be.revertedWith("Batch not found");
      await expect(m.registerSerials(BATCH, [])).to.be.revertedWith("No serials given");
      await expect(m.registerSerials(BATCH, [""])).to.be.revertedWith("Invalid serial");
      await expect(m.registerSerials(BATCH, serialsOf("X", 6, 100)))
        .to.be.revertedWith("More serials than the batch quantity"); // quantity 25, already 20
      await expect(c.connect(outsider).registerSerials(BATCH, ["Z"]))
        .to.be.revertedWithCustomError(c, "AccessControlUnauthorizedAccount");
      await c.authorizeActor(manufacturer2.address, MANUFACTURER_ROLE, "BetaLabs");
      await expect(c.connect(manufacturer2).registerSerials(BATCH, ["Z"]))
        .to.be.revertedWith("Not the batch manufacturer");
    });

    it("original manufacturer cannot add serials after the batch is transferred", async function () {
      const { c, manufacturer } = await loadFixture(atDistributorFixture);
      await expect(c.connect(manufacturer).registerSerials(BATCH, [`${BATCH}-0021`]))
        .to.be.revertedWith("Batch already transferred");
    });

    it("T4 at most 50 serials per call and never more than the quantity", async function () {
      const { c, manufacturer, mfg, exp } = await loadFixture(actorsFixture);
      const m = c.connect(manufacturer);
      await m.registerBatch("BIG-1", "P", "5 mg", 120, mfg, exp);
      await expect(m.registerSerials("BIG-1", serialsOf("BIG-1", 51))).to.be.revertedWith("Too many serials in one call");
      await m.registerSerials("BIG-1", serialsOf("BIG-1", 50, 1));
      await m.registerSerials("BIG-1", serialsOf("BIG-1", 50, 51));
      await expect(m.registerSerials("BIG-1", serialsOf("BIG-1", 21, 101)))
        .to.be.revertedWith("More serials than the batch quantity");
      await expect(m.registerSerials("BIG-1", serialsOf("BIG-1", 20, 101)))
        .to.emit(c, "SerialsRegistered").withArgs("BIG-1", 20, 120);
      expect((await c.getBatch("BIG-1")).serialCount).to.equal(120n);
    });

    it("registered serials map to their batch", async function () {
      const { c } = await loadFixture(batchFixture);
      expect(await c.getSerialBatch(`${BATCH}-0007`)).to.equal(BATCH);
      expect(await c.getSerialBatch("UNKNOWN")).to.equal("");
    });
  });

  describe("T5-T7 Two-step transfers", function () {
    it("T5 owner proposes: pending stored, owner unchanged, event", async function () {
      const { c, manufacturer, distributor } = await loadFixture(batchFixture);
      await expect(c.connect(manufacturer).proposeTransfer(BATCH, distributor.address))
        .to.emit(c, "TransferProposed").withArgs(BATCH, manufacturer.address, distributor.address);
      const p = await c.getPendingTransfer(BATCH);
      expect(p.active).to.equal(true);
      expect(p.from).to.equal(manufacturer.address);
      expect(p.to).to.equal(distributor.address);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);
    });

    it("T5 non-owners cannot propose", async function () {
      const { c, distributor, pharmacy, outsider, admin } = await loadFixture(batchFixture);
      for (const s of [distributor, pharmacy, outsider, admin]) {
        await expect(c.connect(s).proposeTransfer(BATCH, pharmacy.address)).to.be.revertedWith("Not the owner");
      }
      await expect(c.connect(distributor).proposeTransfer("NOPE", pharmacy.address)).to.be.revertedWith("Batch not found");
    });

    it("T6 wrong receiver, self-transfer and double proposal are rejected", async function () {
      const { c, manufacturer, distributor, pharmacy, outsider } = await loadFixture(batchFixture);
      const m = c.connect(manufacturer);
      await expect(m.proposeTransfer(BATCH, pharmacy.address)).to.be.revertedWith("Receiver does not have the required role"); // skips distributor
      await expect(m.proposeTransfer(BATCH, outsider.address)).to.be.revertedWith("Receiver does not have the required role");
      await expect(m.proposeTransfer(BATCH, manufacturer.address)).to.be.revertedWith("Cannot transfer to yourself");
      await m.proposeTransfer(BATCH, distributor.address);
      await expect(m.proposeTransfer(BATCH, distributor.address)).to.be.revertedWith("A transfer is already pending");
    });

    it("T6 distributor can only send to a pharmacy; a pharmacy cannot send further", async function () {
      const { c, distributor, pharmacy, manufacturer, manufacturer2 } = await loadFixture(atDistributorFixture);
      await c.authorizeActor(manufacturer2.address, MANUFACTURER_ROLE, "BetaLabs");
      await expect(c.connect(distributor).proposeTransfer(BATCH, manufacturer.address)).to.be.revertedWith("Receiver does not have the required role");
      await c.connect(distributor).proposeTransfer(BATCH, pharmacy.address);
      await c.connect(pharmacy).confirmTransfer(BATCH);
      await expect(c.connect(pharmacy).proposeTransfer(BATCH, distributor.address)).to.be.revertedWith("This owner cannot transfer the batch");
    });

    it("T7 only the chosen receiver confirms; owner changes only after confirmation", async function () {
      const { c, manufacturer, distributor, pharmacy, outsider } = await loadFixture(batchFixture);
      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      for (const s of [manufacturer, pharmacy, outsider]) {
        await expect(c.connect(s).confirmTransfer(BATCH)).to.be.revertedWith("Not the chosen receiver");
      }
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);
      await expect(c.connect(distributor).confirmTransfer(BATCH))
        .to.emit(c, "TransferConfirmed").withArgs(BATCH, manufacturer.address, distributor.address);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(distributor.address);
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
      const h = await c.getOwnershipHistory(BATCH);
      expect(h.length).to.equal(2);
      expect(h[1].from).to.equal(manufacturer.address);
      expect(h[1].to).to.equal(distributor.address);
      await expect(c.connect(distributor).confirmTransfer(BATCH)).to.be.revertedWith("No pending transfer");
    });

    it("sender and chosen receiver can cancel pending transfers, including after revocation", async function () {
      const { c, manufacturer, distributor } = await loadFixture(batchFixture);
      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      await expect(c.connect(distributor).cancelTransfer(BATCH))
        .to.emit(c, "TransferCancelled")
        .withArgs(BATCH, manufacturer.address, distributor.address, distributor.address);
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);

      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      await expect(c.connect(manufacturer).cancelTransfer(BATCH))
        .to.emit(c, "TransferCancelled")
        .withArgs(BATCH, manufacturer.address, distributor.address, manufacturer.address);
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
      await expect(c.connect(manufacturer).cancelTransfer(BATCH)).to.be.revertedWith("No pending transfer");

      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      await c.revokeActor(distributor.address);
      await c.connect(distributor).cancelTransfer(BATCH);
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
    });

    it("administrator can cancel a pending transfer, but unrelated accounts cannot", async function () {
      const { c, admin, manufacturer, distributor, outsider } = await loadFixture(batchFixture);
      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      await expect(c.connect(outsider).cancelTransfer(BATCH))
        .to.be.revertedWith("Not authorized to cancel transfer");
      await expect(c.connect(admin).cancelTransfer(BATCH))
        .to.emit(c, "TransferCancelled")
        .withArgs(BATCH, manufacturer.address, distributor.address, admin.address);
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);
    });

    it("expired batches cannot start or complete transfers", async function () {
      const { c, admin, today, manufacturer, distributor } = await loadFixture(actorsFixture);
      const expiredAt = today - DAY;
      await c.connect(manufacturer).registerBatch(
        "OLD-TRANSFER",
        "Paracetamol",
        "500 mg",
        1,
        expiredAt - 30 * DAY,
        expiredAt
      );
      await expect(c.connect(manufacturer).proposeTransfer("OLD-TRANSFER", distributor.address))
        .to.be.revertedWith("Batch expired");

      const futureExpiry = today + 2 * DAY;
      await c.connect(manufacturer).registerBatch(
        "EXPIRING-TRANSFER",
        "Paracetamol",
        "500 mg",
        1,
        today - 30 * DAY,
        futureExpiry
      );
      await c.connect(manufacturer).proposeTransfer("EXPIRING-TRANSFER", distributor.address);
      await time.increaseTo(futureExpiry + DAY);
      await expect(c.connect(distributor).confirmTransfer("EXPIRING-TRANSFER"))
        .to.be.revertedWith("Batch expired");
      expect((await c.getPendingTransfer("EXPIRING-TRANSFER")).active).to.equal(true);
      await c.connect(admin).cancelTransfer("EXPIRING-TRANSFER");
      expect((await c.getPendingTransfer("EXPIRING-TRANSFER")).active).to.equal(false);
    });

    it("full chain manufacturer -> distributor -> pharmacy builds a 3-record history", async function () {
      const { c, distributor, pharmacy } = await loadFixture(atDistributorFixture);
      await c.connect(distributor).proposeTransfer(BATCH, pharmacy.address);
      await c.connect(pharmacy).confirmTransfer(BATCH);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(pharmacy.address);
      expect((await c.getOwnershipHistory(BATCH)).length).to.equal(3);
    });

    it("transfers move the whole batch: serials still verify after the transfer", async function () {
      const { c } = await loadFixture(atDistributorFixture);
      const [r, b] = await c.verifySerial(`${BATCH}-0001`);
      expect(r).to.equal(BigInt(ACTIVE));
      expect(b.batchId).to.equal(BATCH);
    });
  });

  describe("T8-T9 Recall", function () {
    it("T8 admin recalls: status, reason, time, event", async function () {
      const { c, admin } = await loadFixture(batchFixture);
      const recallTx = await c.connect(admin).recallBatch(BATCH, "Contamination found");
      await expect(recallTx).to.emit(c, "BatchRecalled").withArgs(BATCH, "Contamination found");
      await expect(recallTx).not.to.emit(c, "TransferCancelledByRecall");
      const b = await c.getBatch(BATCH);
      expect(b.status).to.equal(1); // RECALLED
      expect(b.recallReason).to.equal("Contamination found");
      expect(b.recalledAt).to.be.gt(0n);
    });

    it("T8 non-admins cannot recall; second recall, empty reason and unknown batch fail", async function () {
      const { c, admin, manufacturer, distributor, pharmacy, outsider } = await loadFixture(batchFixture);
      for (const s of [manufacturer, distributor, pharmacy, outsider]) {
        await expect(c.connect(s).recallBatch(BATCH, "x")).to.be.revertedWithCustomError(c, "AccessControlUnauthorizedAccount");
      }
      await expect(c.connect(admin).recallBatch(BATCH, "")).to.be.revertedWith("Recall reason required");
      await expect(c.connect(admin).recallBatch("NOPE", "x")).to.be.revertedWith("Batch not found");
      await c.connect(admin).recallBatch(BATCH, "x");
      await expect(c.connect(admin).recallBatch(BATCH, "y")).to.be.revertedWith("Batch already recalled");
    });

    it("T9 a recalled batch cannot be transferred or get new serials", async function () {
      const { c, admin, manufacturer, distributor } = await loadFixture(batchFixture);
      await c.connect(admin).recallBatch(BATCH, "Defect");
      await expect(c.connect(manufacturer).proposeTransfer(BATCH, distributor.address)).to.be.revertedWith("Batch recalled");
      await expect(c.connect(manufacturer).registerSerials(BATCH, ["S1"])).to.be.revertedWith("Batch recalled");
    });

    it("T9 recall cancels a waiting transfer, so confirm fails", async function () {
      const { c, admin, manufacturer, distributor } = await loadFixture(batchFixture);
      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      const recallTx = await c.connect(admin).recallBatch(BATCH, "Defect");
      await expect(recallTx)
        .to.emit(c, "TransferCancelledByRecall")
        .withArgs(BATCH, manufacturer.address, distributor.address, admin.address);
      await expect(recallTx).to.emit(c, "BatchRecalled").withArgs(BATCH, "Defect");
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
      await expect(c.connect(distributor).confirmTransfer(BATCH)).to.be.revertedWith("No pending transfer");
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);
    });
  });

  describe("T10 Public verification", function () {
    it("unknown serial -> NOT_REGISTERED with an empty batch", async function () {
      const { c } = await loadFixture(batchFixture);
      const [r, b] = await c.verifySerial("FAKE-0001");
      expect(r).to.equal(BigInt(NOT_REGISTERED));
      expect(b.exists).to.equal(false);
    });

    it("registered serial of a valid batch -> ACTIVE with the batch details", async function () {
      const { c, manufacturer } = await loadFixture(batchFixture);
      const [r, b] = await c.verifySerial(`${BATCH}-0007`);
      expect(r).to.equal(BigInt(ACTIVE));
      expect(b.medicineName).to.equal("Paracetamol");
      expect(b.manufacturerName).to.equal("AlphaPharma");
      expect(b.currentOwner).to.equal(manufacturer.address);
    });

    it("anyone (no role, no signer) can verify", async function () {
      const { c, outsider } = await loadFixture(batchFixture);
      const [r] = await c.connect(outsider).verifySerial(`${BATCH}-0001`);
      expect(r).to.equal(BigInt(ACTIVE));
    });

    it("recalled batch -> RECALLED for every serial", async function () {
      const { c, admin } = await loadFixture(batchFixture);
      await c.connect(admin).recallBatch(BATCH, "Defect");
      for (const s of serialsOf(BATCH, 20)) {
        const [r, b] = await c.verifySerial(s);
        expect(r).to.equal(BigInt(RECALLED));
        expect(b.recallReason).to.equal("Defect");
      }
    });

    it("expiry boundary (UTC): ACTIVE through the whole printed date, EXPIRED from the next day", async function () {
      const { c, today, manufacturer } = await loadFixture(actorsFixture);
      const expiry = today + 10 * DAY; // printed expiry date, 00:00:00 UTC
      await c.connect(manufacturer).registerBatch("EXP-1", "P", "5 mg", 2, today - 5 * DAY, expiry);
      await c.connect(manufacturer).registerSerials("EXP-1", ["EXP-1-0001"]);
      await time.increaseTo(expiry);                  // 00:00:00 on the expiry date itself
      expect((await c.verifySerial("EXP-1-0001"))[0]).to.equal(BigInt(ACTIVE));
      await time.increaseTo(expiry + DAY - 10);       // 23:59:50 on the expiry date
      expect((await c.verifySerial("EXP-1-0001"))[0]).to.equal(BigInt(ACTIVE));
      await time.increaseTo(expiry + DAY);            // 00:00:00 the next day
      expect((await c.verifySerial("EXP-1-0001"))[0]).to.equal(BigInt(EXPIRED));
    });

    it("a batch registered with a past expiry shows EXPIRED (demo case)", async function () {
      const { c, today, manufacturer } = await loadFixture(actorsFixture);
      await c.connect(manufacturer).registerBatch("OLD-1", "P", "5 mg", 1, today - 400 * DAY, today - 30 * DAY);
      await c.connect(manufacturer).registerSerials("OLD-1", ["OLD-1-0001"]);
      expect((await c.verifySerial("OLD-1-0001"))[0]).to.equal(BigInt(EXPIRED));
    });

    it("a recalled and expired batch shows RECALLED (recall wins)", async function () {
      const { c, admin, today, manufacturer } = await loadFixture(actorsFixture);
      await c.connect(manufacturer).registerBatch("OLD-2", "P", "5 mg", 1, today - 400 * DAY, today - 30 * DAY);
      await c.connect(manufacturer).registerSerials("OLD-2", ["OLD-2-0001"]);
      await c.connect(admin).recallBatch("OLD-2", "Defect");
      expect((await c.verifySerial("OLD-2-0001"))[0]).to.equal(BigInt(RECALLED));
    });

    it("read helpers reject out-of-range or unknown ids", async function () {
      const { c } = await loadFixture(batchFixture);
      await expect(c.getBatch("NOPE")).to.be.revertedWith("Batch not found");
      await expect(c.getBatchIdAt(5)).to.be.revertedWith("Index out of range");
      expect(await c.batchExists("NOPE")).to.equal(false);
    });
  });

  describe("T14 Roles revoked while a transfer is pending", function () {
    it("receiver revoked before confirming -> re-authorizing receiver lets transfer complete", async function () {
      const { c, manufacturer, distributor } = await loadFixture(batchFixture);
      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      await c.revokeActor(distributor.address);
      await expect(c.connect(distributor).confirmTransfer(BATCH))
        .to.be.revertedWith("Receiver is no longer authorized");
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);
      await c.authorizeActor(distributor.address, DISTRIBUTOR_ROLE, "DistriMed");
      await c.connect(distributor).confirmTransfer(BATCH);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(distributor.address);
      expect((await c.getPendingTransfer(BATCH)).active).to.equal(false);
    });

    it("sender revoked before confirming -> confirm rejected (team rule); works again after re-authorizing", async function () {
      const { c, manufacturer, distributor } = await loadFixture(batchFixture);
      await c.connect(manufacturer).proposeTransfer(BATCH, distributor.address);
      await c.revokeActor(manufacturer.address);
      await expect(c.connect(distributor).confirmTransfer(BATCH))
        .to.be.revertedWith("Sender is no longer authorized");
      await c.authorizeActor(manufacturer.address, MANUFACTURER_ROLE, "AlphaPharma");
      await c.connect(distributor).confirmTransfer(BATCH);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(distributor.address);
    });

    it("a revoked sender cannot start a new proposal", async function () {
      const { c, manufacturer, distributor } = await loadFixture(batchFixture);
      await c.revokeActor(manufacturer.address);
      expect((await c.getBatch(BATCH)).currentOwner).to.equal(manufacturer.address);
      await expect(c.connect(manufacturer).proposeTransfer(BATCH, distributor.address))
        .to.be.revertedWith("This owner cannot transfer the batch");
      await c.authorizeActor(manufacturer.address, MANUFACTURER_ROLE, "AlphaPharma");
      await expect(c.connect(manufacturer).proposeTransfer(BATCH, distributor.address))
        .to.emit(c, "TransferProposed")
        .withArgs(BATCH, manufacturer.address, distributor.address);
    });
  });
});
