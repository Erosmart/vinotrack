// Freighter wallet — actors sign attestation txs; fees are sponsored so
// they never need to hold XLM (SPEC §5/§11).
import { isConnected, getPublicKey, signTransaction } from "@stellar/freighter-api";

export async function connectWallet(): Promise<string> {
  if (!(await isConnected())) throw new Error("Freighter no instalado");
  return getPublicKey();
}

export async function signAttestationTx(xdr: string): Promise<string> {
  // TODO: signTransaction(xdr, { network: "TESTNET" }) → return signed XDR
  return signTransaction(xdr, { networkPassphrase: "Test SDF Network ; September 2015" });
}
