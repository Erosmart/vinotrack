import type { ChainStatus } from "../lib/appApi";

export function shortStellarAccount(pubkey: string): string {
  const s = pubkey.trim();
  if (s.length <= 10) return s;
  return `${s.slice(0, 4)}…${s.slice(-4)}`;
}

export function stellarAccountExplorerUrl(pubkey: string): string {
  return `https://stellar.expert/explorer/testnet/account/${encodeURIComponent(pubkey.trim())}`;
}

export function stellarTxExplorerUrl(chain: ChainStatus): string | null {
  if (chain.explorer) return chain.explorer;
  if (chain.txHash) {
    return `https://stellar.expert/explorer/testnet/tx/${encodeURIComponent(chain.txHash)}`;
  }
  return null;
}

export function ChainBadge({
  chain,
  size = "sm",
}: {
  chain?: ChainStatus | null;
  size?: "sm" | "lg";
}) {
  if (!chain) return null;

  const sizeClass = size === "lg" ? " chain-badge--lg" : "";

  if (chain.status === "pending" || chain.status === "submitted") {
    return (
      <span
        className={`chain-badge chain-badge--pending${sizeClass}`}
        title="Anclaje en curso en Stellar Testnet"
      >
        anclando…
      </span>
    );
  }

  if (chain.status === "confirmed") {
    const ledgerSuffix =
      size === "lg" && chain.ledger != null ? ` · ledger ${chain.ledger}` : "";
    const label = `anclado en testnet${ledgerSuffix}`;
    const href = chain.txHash ? stellarTxExplorerUrl(chain) : null;

    if (href) {
      return (
        <a
          className={`chain-badge chain-badge--confirmed${sizeClass}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={
            chain.txHash
              ? `Ver transacción ${chain.txHash} en Stellar Expert`
              : "Ver en Stellar Expert"
          }
        >
          {label} <span aria-hidden="true">↗</span>
        </a>
      );
    }

    return (
      <span className={`chain-badge chain-badge--confirmed${sizeClass}`}>
        {label}
      </span>
    );
  }

  if (chain.status === "failed") {
    return (
      <span
        className={`chain-badge chain-badge--failed${sizeClass}`}
        title="No se pudo confirmar el anclaje en Stellar Testnet"
      >
        error de anclaje
      </span>
    );
  }

  return null;
}
