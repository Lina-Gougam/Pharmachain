// Fills the local chain with demo data. Run AFTER deploy.js:
//   npx hardhat run scripts/seed.js --network localhost
// Accounts: #0 admin, #1 AlphaPharma (manufacturer), #2 DistriMed (distributor), #3 SantePlus (pharmacy), #4 outsider.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

const DAY = 86400;
const serials = (id, n) => Array.from({ length: n }, (_, i) => `${id}-${String(i + 1).padStart(4, "0")}`);

async function main() {
  const file = path.join(__dirname, "..", "frontend", "src", "contracts", "PharmaChain.json");
  const { address } = JSON.parse(fs.readFileSync(file, "utf8"));
  const [admin, manu, dist, pharm] = await hre.ethers.getSigners();
  const c = await hre.ethers.getContractAt("PharmaChain", address);

  const MAN = hre.ethers.id("MANUFACTURER_ROLE");
  const DIS = hre.ethers.id("DISTRIBUTOR_ROLE");
  const PHA = hre.ethers.id("PHARMACY_ROLE");

  // dates are UTC midnight timestamps (what the contract expects), computed from the chain clock
  const block = await hre.ethers.provider.getBlock("latest");
  const today = block.timestamp - (block.timestamp % DAY);

  await (await c.connect(admin).authorizeActor(manu.address, MAN, "AlphaPharma")).wait();
  await (await c.connect(admin).authorizeActor(dist.address, DIS, "DistriMed")).wait();
  await (await c.connect(admin).authorizeActor(pharm.address, PHA, "SantePlus")).wait();

  const m = c.connect(manu);
  const batches = [
    // id, name, dosage, manufactured, expires
    ["PCM500-2026-001", "Paracetamol", "500 mg", today - 60 * DAY, today + 730 * DAY],  // stays at the manufacturer: transfer it live in the demo
    ["AMX500-2026-002", "Amoxicillin", "500 mg", today - 60 * DAY, today + 730 * DAY],  // goes all the way to the pharmacy
    ["IBU400-2026-003", "Ibuprofen", "400 mg", today - 60 * DAY, today + 730 * DAY],    // will be RECALLED
    ["VTC250-2024-004", "Vitamin C", "250 mg", today - 700 * DAY, today - 30 * DAY],    // already EXPIRED
  ];
  for (const [id, name, dose, mfg, exp] of batches) {
    await (await m.registerBatch(id, name, dose, 20, mfg, exp)).wait();
    await (await m.registerSerials(id, serials(id, 20))).wait();
  }

  // AMX500-2026-002: manufacturer -> distributor -> pharmacy (custody timeline demo)
  await (await m.proposeTransfer("AMX500-2026-002", dist.address)).wait();
  await (await c.connect(dist).confirmTransfer("AMX500-2026-002")).wait();
  await (await c.connect(dist).proposeTransfer("AMX500-2026-002", pharm.address)).wait();
  await (await c.connect(pharm).confirmTransfer("AMX500-2026-002")).wait();

  // IBU400-2026-003: recalled by the administrator
  await (await c.connect(admin).recallBatch("IBU400-2026-003", "Quality defect found in a laboratory test")).wait();

  console.log("Seed done. Contract:", address);
  console.log("Try these serials on the Verify page:");
  console.log("  ACTIVE       PCM500-2026-001-0007 (at the manufacturer)   AMX500-2026-002-0003 (at the pharmacy)");
  console.log("  RECALLED     IBU400-2026-003-0001");
  console.log("  EXPIRED      VTC250-2024-004-0001");
  console.log("  NOT_REGISTERED  FAKE-0001");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
