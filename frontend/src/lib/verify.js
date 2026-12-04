// Public verification (Verify page). Uses ONLY the read-only contract: works with MetaMask disabled.
import { readContract, toBatch, getHistory } from "./read";

// The four results. Only ACTIVE and RECALLED are stored on the batch; the others are calculated by the contract.
export const RESULTS = {
  0: { key: "NOT_REGISTERED", colour: "grey", title: "Not registered",
       message: "This serial number is not in the system. It may be a counterfeit or a typing mistake. Check the serial." },
  1: { key: "ACTIVE", colour: "green", title: "Registered and active",
       message: "This serial number is registered, its batch is not recalled and the expiry date has not passed." },
  2: { key: "RECALLED", colour: "red", title: "RECALLED - do not use",
       message: "The regulator recalled this batch. Do not use this medicine." },
  3: { key: "EXPIRED", colour: "orange", title: "Expired",
       message: "This serial number is registered, but the expiry date has passed. Do not use this medicine." },
};

/** @returns {{key, colour, title, message, batch|null, history[]}} */
export async function verifySerialPublic(serial) {
  const s = String(serial || "").trim();
  if (!s) throw new Error("Please enter or scan a serial number.");
  const c = readContract();                         // read call: free, no wallet
  const [code, batchRaw] = await c.verifySerial(s);
  const result = RESULTS[Number(code)];
  if (Number(code) === 0) return { ...result, serial: s, batch: null, history: [] };
  const batch = toBatch(batchRaw);
  const history = await getHistory(batch.batchId);
  const holder = await c.actorName(batch.currentOwner);
  return { ...result, serial: s, batch: { ...batch, currentHolder: holder || batch.currentOwner }, history };
}

/** The QR code content: a link that opens the Verify page with the serial filled in. */
export function verifyUrl(serial, baseUrl = window.location.origin) {
  return `${baseUrl}/verify?serial=${encodeURIComponent(serial)}`;
}
