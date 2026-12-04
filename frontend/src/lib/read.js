// READ-ONLY access to the contract. No MetaMask, no signer, no window.ethereum anywhere in this file.
// The public Verify page imports ONLY from this file (and verify.js).
import { JsonRpcProvider, Contract } from "ethers";
import data from "../contracts/PharmaChain.json"; // { address, abi } written by scripts/deploy.js

export const CHAIN_ID = 31337;
export const RPC_URL = import.meta.env.VITE_RPC_URL || "http://127.0.0.1:8545";
export const ROLE_NAMES = ["none", "administrator", "manufacturer", "distributor", "pharmacy"];

export const readContract = () => new Contract(data.address, data.abi, new JsonRpcProvider(RPC_URL));

// ethers returns structs as special "Result" objects with BigInt numbers. Convert them to plain JS.
export function toBatch(r) {
  return {
    batchId: r.batchId,
    medicineName: r.medicineName,
    dosage: r.dosage,
    manufacturer: r.manufacturer,
    manufacturerName: r.manufacturerName,
    quantity: Number(r.quantity),
    serialCount: Number(r.serialCount),
    manufacturingDate: Number(r.manufacturingDate), // seconds, UTC midnight
    expiryDate: Number(r.expiryDate),
    registeredAt: Number(r.registeredAt),
    currentOwner: r.currentOwner,
    status: Number(r.status) === 1 ? "RECALLED" : "ACTIVE", // only these two are stored
    recallReason: r.recallReason,
    recalledAt: Number(r.recalledAt),
    exists: r.exists,
  };
}

/** 0 none, 1 administrator, 2 manufacturer, 3 distributor, 4 pharmacy */
export async function getRole(address) {
  return Number(await readContract().getRole(address));
}

export async function getBatch(batchId) {
  return toBatch(await readContract().getBatch(batchId));
}

/** All batches (fine for a demo with a few batches). */
export async function listBatches() {
  const c = readContract();
  const count = Number(await c.getBatchCount());
  const ids = await Promise.all(Array.from({ length: count }, (_, i) => c.getBatchIdAt(i)));
  return Promise.all(ids.map(async (id) => toBatch(await c.getBatch(id))));
}

export async function getPendingTransfer(batchId) {
  const p = await readContract().getPendingTransfer(batchId);
  return { active: p.active, from: p.from, to: p.to, proposedAt: Number(p.proposedAt) };
}

/** Pending transfers addressed to this wallet (what the receiver sees as "incoming"). */
export async function listIncoming(address) {
  const batches = await listBatches();
  const out = [];
  for (const b of batches) {
    const p = await getPendingTransfer(b.batchId);
    if (p.active && p.to.toLowerCase() === address.toLowerCase()) out.push({ batch: b, transfer: p });
  }
  return out;
}

/** Custody timeline with organisation names (falls back to a short address). */
export async function getHistory(batchId) {
  const c = readContract();
  const records = await c.getOwnershipHistory(batchId);
  const nameOf = async (addr) => {
    if (addr === "0x0000000000000000000000000000000000000000") return null;
    const n = await c.actorName(addr);
    return n || addr.slice(0, 6) + "..." + addr.slice(-4);
  };
  return Promise.all(records.map(async (r) => ({
    from: r.from, to: r.to, fromName: await nameOf(r.from), toName: await nameOf(r.to), timestamp: Number(r.timestamp),
  })));
}

/** Organisations that currently hold a role (for recipient drop-downs and the Admin page). */
export async function listActors() {
  const c = readContract();
  const logs = await c.queryFilter(c.filters.ActorAuthorized(), 0); // past ActorAuthorized events
  const seen = new Set();
  const actors = [];
  for (const l of logs) {
    const address = l.args.actor;
    if (seen.has(address)) continue;
    seen.add(address);
    const role = Number(await c.getRole(address));      // 0 if the role was revoked later
    if (role >= 2) actors.push({ address, name: await c.actorName(address), role, roleName: ROLE_NAMES[role] });
  }
  return actors;
}
