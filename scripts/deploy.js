// Deploys PharmaChain from account #0 (administrator) and writes address + ABI for the React app.
// Run: npx hardhat run scripts/deploy.js --network localhost
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const [admin] = await hre.ethers.getSigners();
  const contract = await hre.ethers.deployContract("PharmaChain");
  await contract.waitForDeployment();
  const address = await contract.getAddress();

  const artifact = await hre.artifacts.readArtifact("PharmaChain");
  const out = path.join(__dirname, "..", "frontend", "src", "contracts", "PharmaChain.json");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ address, abi: artifact.abi }, null, 2));

  console.log("PharmaChain deployed to:", address);
  console.log("Administrator (account #0):", admin.address);
  console.log("Address + ABI written to:", out);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
