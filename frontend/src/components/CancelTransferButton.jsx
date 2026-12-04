import { useState } from "react";
import { useWallet } from "../context/WalletContext";
import { useTransaction } from "../hooks/useTransaction";
import { cancelTransfer } from "../lib/contract";

export default function CancelTransferButton({ batchId, from, to, onCancelled }) {
  const { account, role } = useWallet();
  const { run, loading, error } = useTransaction();
  const [refreshError, setRefreshError] = useState(null);

  const canCancel =
    Number(role) === 1 ||
    account?.toLowerCase() === from?.toLowerCase() ||
    account?.toLowerCase() === to?.toLowerCase();

  if (!canCancel) return null;

  async function handleCancel() {
    setRefreshError(null);
    const succeeded = await run(() => cancelTransfer(batchId));
    if (!succeeded) return;

    try {
      if (typeof onCancelled !== "function") {
        throw new Error("A refresh callback is required after cancelling a transfer.");
      }
      await onCancelled();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setRefreshError(`Transfer was cancelled, but the view could not refresh: ${message}`);
    }
  }

  return (
    <div>
      <button type="button" disabled={loading} onClick={handleCancel}>
        {loading ? "Cancelling..." : "Cancel transfer"}
      </button>
      {error && <p role="alert">{error}</p>}
      {refreshError && <p role="alert">{refreshError}</p>}
    </div>
  );
}
