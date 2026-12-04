// Wraps any write call: loading flag, error text, and "done" so the page can refresh its data afterwards.
// Usage:  const { run, loading, error } = useTransaction();
//         const ok = await run(() => registerBatch(form));   if (ok) reloadTable();
import { useCallback, useState } from "react";

export function useTransaction() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const run = useCallback(async (fn) => {
    setLoading(true); setError(null); setReceipt(null);
    try {
      const r = await fn();      // our service functions already await tx.wait()
      setReceipt(r || true);
      return true;
    } catch (e) {
      setError(e.message);       // already a friendly message
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  return { run, loading, error, receipt };
}
