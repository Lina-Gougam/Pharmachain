// WRITE access: every function here opens a MetaMask popup. Public pages must NOT import this file.
import { BrowserProvider, Contract, id } from "ethers";
import data from "../contracts/PharmaChain.json"; // { address, abi } written by scripts/deploy.js
import { friendlyError } from "./errors";
import { toUnix } from "./dates";

export * from "./read"; // also re-export the read helpers for the dashboards

export const ROLE_HASH = {
  manufacturer: id("MANUFACTURER_ROLE"),
  distributor: id("DISTRIBUTOR_ROLE"),
  pharmacy: id("PHARMACY_ROLE"),
};

/** Contract connected to the MetaMask account (the signer). */
export async function writeContract() {
  if (typeof window === "undefined" || !window.ethereum) throw new Error("MetaMask not found");
  const signer = await new BrowserProvider(window.ethereum).getSigner();
  return new Contract(data.address, data.abi, signer);
}

// Sends one transaction, waits until it is mined, and turns any error into a readable message.
async function send(call) {
  try {
    const c = await writeContract();
    const tx = await call(c);       // MetaMask popup appears here
    return await tx.wait();         // receipt: the block was mined
  } catch (e) {
    throw new Error(friendlyError(e));
  }
}

// ---- administrator
export const authorizeActor = (address, roleKey, name) =>
  send((c) => c.authorizeActor(address, ROLE_HASH[roleKey], name));
export const revokeActor = (address) => send((c) => c.revokeActor(address));
export const recallBatch = (batchId, reason) => send((c) => c.recallBatch(batchId, reason));

// ---- manufacturer
/** dates are "YYYY-MM-DD" strings from the date pickers */
export const registerBatch = (f) =>
  send((c) => c.registerBatch(f.batchId, f.medicineName, f.dosage, BigInt(f.quantity), toUnix(f.manufacturingDate), toUnix(f.expiryDate)));

/** batchId + "-" + 4-digit counter, e.g. PCM500-2026-001-0007 */
export function generateSerials(batchId, quantity, startAt = 1) {
  return Array.from({ length: quantity }, (_, i) => `${batchId}-${String(startAt + i).padStart(4, "0")}`);
}

/** Sends serials in chunks of at most 50 (one MetaMask confirmation per chunk). */
export async function registerSerials(batchId, serials, onProgress) {
  const CHUNK = 50;
  for (let i = 0; i < serials.length; i += CHUNK) {
    await send((c) => c.registerSerials(batchId, serials.slice(i, i + CHUNK)));
    if (onProgress) onProgress(Math.min(i + CHUNK, serials.length), serials.length);
  }
}

// ---- manufacturer and distributor (current owner) / receiver
export const proposeTransfer = (batchId, to) => send((c) => c.proposeTransfer(batchId, to));
export const confirmTransfer = (batchId) => send((c) => c.confirmTransfer(batchId));
export const cancelTransfer = (batchId) => send((c) => c.cancelTransfer(batchId));
