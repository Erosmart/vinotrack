// Stellar RPC — llamadas al contrato batch_registry (spec §4) con fee
// patrocinado (fee-bump): las cuentas de actores son custodiadas (spec §11).
import { rpc, Networks } from "@stellar/stellar-sdk";

const network = process.env.STELLAR_NETWORK ?? "testnet";

export const server = new rpc.Server(
  process.env.STELLAR_RPC_URL ?? "https://soroban-testnet.stellar.org",
);

export const networkPassphrase =
  network === "pubnet" ? Networks.PUBLIC : Networks.TESTNET;

export async function registerBatch(
  _batchId: string,
  _dataHash: string,
  _merkleRoot: string,
  _wineryAccount: string,
): Promise<string> {
  // TODO: build register_batch tx → simular → firmar sponsor → fee-bump → tx hash
  throw new Error("not implemented");
}

export async function addEvent(
  _batchId: string,
  _eventHash: string,
  _kind: string,
): Promise<string> {
  throw new Error("not implemented");
}

export async function submitAttestation(
  _batchId: string,
  _eventHash: string,
  _signedXdr: string,
): Promise<string> {
  // TODO: adjuntar inner tx firmada por el actor en fee-bump → submit
  throw new Error("not implemented");
}

export async function revoke(_batchId: string, _eventHash: string): Promise<string> {
  throw new Error("not implemented");
}

export async function getOnChainBatch(_batchId: string) {
  // TODO: get_batch read-only (data_hash, merkle_root, state)
  throw new Error("not implemented");
}
