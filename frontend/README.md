# PharmaChain Frontend

This directory contains the React and Vite frontend for PharmaChain.

## Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

The frontend communicates with the local Hardhat blockchain through ethers.js and MetaMask.

## Source Structure

- `src/pages/`: route-level React pages
- `src/components/`: shared reusable UI components
- `src/context/`: wallet and application context
- `src/hooks/`: reusable React hooks
- `src/lib/`: blockchain read, write, verification, date, and error helpers
- `src/contracts/`: generated deployment address and ABI

Public verification must remain usable without MetaMask. Pages must use the helpers in `src/lib/` and must not call ethers directly.