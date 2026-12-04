// Wallet state for the whole app: account, network, role, and the three situations the app must handle:
// account changed, wallet disconnected, wrong network.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CHAIN_ID, ROLE_NAMES, getRole } from "../lib/read";

const WalletContext = createContext(null);
export const useWallet = () => useContext(WalletContext);

export function WalletProvider({ children }) {
  const [account, setAccount] = useState(null);   // null = not connected
  const [chainId, setChainId] = useState(null);
  const [role, setRole] = useState(0);            // 0 none, 1 admin, 2 manufacturer, 3 distributor, 4 pharmacy
  const [error, setError] = useState(null);
  const hasMetaMask = typeof window !== "undefined" && !!window.ethereum;

  // Re-read the role every time the account changes. (Comfort only: the CONTRACT is the real guard.)
  const loadRole = useCallback(async (acc) => {
    try { setRole(acc ? await getRole(acc) : 0); } catch { setRole(0); }
  }, []);

  const applyAccounts = useCallback((accounts) => {
    const acc = accounts && accounts.length ? accounts[0] : null; // empty list = disconnected
    setAccount(acc);
    loadRole(acc);
  }, [loadRole]);

  const connect = useCallback(async () => {
    if (!hasMetaMask) { setError("MetaMask not found. Install the extension."); return; }
    try {
      setError(null);
      applyAccounts(await window.ethereum.request({ method: "eth_requestAccounts" }));
      setChainId(parseInt(await window.ethereum.request({ method: "eth_chainId" }), 16));
    } catch (e) {
      setError(e?.code === 4001 ? "Connection cancelled." : e.message);
    }
  }, [hasMetaMask, applyAccounts]);

  // On load: reuse an already-authorized account without opening a popup, then listen for changes.
  useEffect(() => {
    if (!hasMetaMask) return;
    window.ethereum.request({ method: "eth_accounts" }).then(applyAccounts).catch(() => {});
    window.ethereum.request({ method: "eth_chainId" }).then((h) => setChainId(parseInt(h, 16))).catch(() => {});
    const onAccounts = (accs) => applyAccounts(accs);                 // account changed or disconnected
    const onChain = (hex) => setChainId(parseInt(hex, 16));           // network changed
    window.ethereum.on("accountsChanged", onAccounts);
    window.ethereum.on("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener("accountsChanged", onAccounts);
      window.ethereum.removeListener("chainChanged", onChain);
    };
  }, [hasMetaMask, applyAccounts]);

  // Ask MetaMask to switch to the Hardhat network (adds it if it is missing).
  const switchNetwork = useCallback(async () => {
    const hex = "0x" + CHAIN_ID.toString(16); // 0x7a69
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] });
    } catch (e) {
      if (e?.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [{ chainId: hex, chainName: "Hardhat Local", rpcUrls: ["http://127.0.0.1:8545"],
                     nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 } }],
        });
      } else { setError(e.message); }
    }
  }, []);

  const value = useMemo(() => ({
    account, chainId, role, roleName: ROLE_NAMES[role], error, hasMetaMask,
    isConnected: !!account,
    isWrongNetwork: chainId !== null && chainId !== CHAIN_ID,
    connect, switchNetwork,
  }), [account, chainId, role, error, hasMetaMask, connect, switchNetwork]);

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
