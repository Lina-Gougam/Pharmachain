# PharmaChain (Introduction to Blockchain Lab, ENSIA 2026/2027)

Pharmaceutical anti-counterfeit verification on a LOCAL Hardhat blockchain. Fictional companies, fake ETH only.
No real money, no tokens, no public network, no backend, no database.

## Requirements
- Node.js 20 or 22 (LTS), npm, Git, MetaMask browser extension
- **Hardhat 2** (everybody uses the same version: `npm install` takes it from package.json)

## 1. Install
```bash
npm install                 # contract side (root folder)
cd frontend && npm install  # React side (after the Vite app exists, see the guide, step 1)
```

## 2. Test the contract
```bash
npm test                    # 35 tests, must be all green
npm run coverage            # coverage report
```

## 3. Start the local blockchain (keep this terminal open)
```bash
npm run chain               # http://127.0.0.1:8545, chain ID 31337, 20 test accounts
```
Every restart ERASES the chain: redeploy and reseed (step 4) and clear MetaMask activity data
(MetaMask > Settings > Advanced > Clear activity tab data).

## 4. Deploy and seed demo data (second terminal)
```bash
npm run setup               # = deploy:local + seed
```
deploy writes the contract address and ABI to `frontend/src/contracts/PharmaChain.json`.
Accounts: #0 administrator, #1 AlphaPharma (manufacturer), #2 DistriMed (distributor), #3 SantePlus (pharmacy), #4 outsider.

## 5. MetaMask (development accounts only)
Add network: RPC `http://127.0.0.1:8545`, chain ID `31337`, symbol `ETH`.
Import the private keys printed by `npm run chain` for accounts #0 to #4.
These keys are PUBLIC. Never use them with real money.

## 6. Start the frontend
```bash
cd frontend
cp .env.example .env
npm run dev                 # http://localhost:5173
```

## Demo serials
ACTIVE `PCM500-2026-001-0007`, `AMX500-2026-002-0003` / RECALLED `IBU400-2026-003-0001` / EXPIRED `VTC250-2024-004-0001` / NOT_REGISTERED `FAKE-0001`

## Optional: scan with a phone on the same Wi-Fi
Start Vite with `npm run dev -- --host`, the node with `npx hardhat node --hostname 0.0.0.0`, and set
`VITE_RPC_URL` and the QR base URL to the laptop address (for example http://192.168.1.20:5173).
