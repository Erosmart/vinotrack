// Freighter wallet — actors sign attestation txs; fees are sponsored so
// they never need to hold XLM (SPEC §5/§11).
// API v3: isConnected()/getAddress() devuelven objetos; signTransaction
// devuelve { signedTxXdr, signerAddress }.
import { isConnected, getAddress, signTransaction } from "@stellar/freighter-api";

export async function connectWallet(): Promise<string> {
  const conn = await isConnected();
  if (!conn.isConnected) throw new Error("Freighter no instalado");
  const addr = await getAddress();
  if (!addr.address) throw new Error("Freighter sin dirección");
  return addr.address;
}

export async function signAttestationTx(xdr: string): Promise<string> {
  // TODO: firmar con la red correcta según STELLAR_NETWORK → signedTxXdr
  const res = await signTransaction(xdr, {
    networkPassphrase: "Test SDF Network ; September 2015",
  });
  if (res.error) throw new Error(res.error.message ?? "firma rechazada");
  return res.signedTxXdr;
}
