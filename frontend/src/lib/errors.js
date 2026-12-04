// Turns ethers / MetaMask / contract errors into short messages a user can understand.
export function friendlyError(e) {
  const text = [e?.reason, e?.shortMessage, e?.message, e?.info?.error?.message, e?.error?.message]
    .filter(Boolean).join(" | ");

  // 1) user pressed Reject in MetaMask
  if (e?.code === "ACTION_REJECTED" || e?.info?.error?.code === 4001 || /user rejected/i.test(text)) {
    return "Transaction cancelled in MetaMask.";
  }
  // 2) require("...") message from our contract
  const reason = e?.reason || (text.match(/reverted with reason string '([^']+)'/) || [])[1];
  if (reason) return reason;
  // 3) custom error from OpenZeppelin AccessControl
  if (e?.revert?.name === "AccessControlUnauthorizedAccount" || /AccessControlUnauthorizedAccount/.test(text)) {
    return "Your account does not have the role required for this action.";
  }
  // 4) infrastructure problems
  if (/could not detect network|failed to fetch|ECONNREFUSED|network error/i.test(text)) {
    return "Cannot reach the blockchain. Is the Hardhat node running (npx hardhat node)?";
  }
  if (/nonce/i.test(text)) {
    return "MetaMask transaction counter is out of sync. After restarting the node: MetaMask Settings > Advanced > Clear activity tab data.";
  }
  if (/no ethereum|window\.ethereum|MetaMask is not installed/i.test(text)) {
    return "MetaMask not found. Install the MetaMask extension to use this page.";
  }
  return e?.shortMessage || e?.message || "Unknown error";
}
