import {
  Address, BASE_FEE, Contract, FeeBumpTransaction, Networks, StrKey,
  TransactionBuilder, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { batchIdHash, payloadHash } from "./hash.js";

const hex32 = /^[0-9a-f]{64}$/;
const mismatch = (field: string): never => {
  throw new Error(`No coincide: ${field}`);
};

export interface ExpectedBatch {
  batchId: string;
  dataHash: string;
  merkleRoot: string;
  winery: string;
  contract: string;
}

export function expectedBatch(sheet: unknown, contract: string, winery: string, merkleRoot: string): ExpectedBatch {
  if (!StrKey.isValidContract(contract) || !StrKey.isValidEd25519PublicKey(winery) || !hex32.test(merkleRoot)) {
    throw new Error("Se requiere contrato C..., cuenta G... y una raíz Merkle de 32 bytes en hex minúsculo.");
  }
  const record = sheet as {payload?: {lot?: unknown}; dataHash?: unknown} | null;
  if (!record?.payload) throw new Error("Falta el snapshot de la ficha.");
  const lot = record.payload.lot;
  if (typeof lot !== "string" || !/^L-\d{4}-\d{4}$/.test(lot)) throw new Error("Snapshot sin lote válido.");
  const dataHash = payloadHash(record.payload);
  if (record.dataHash !== dataHash) mismatch("huella del snapshot local");
  return {
    batchId: batchIdHash(winery, lot),
    dataHash, merkleRoot, contract, winery,
  };
}

function bytes32(v: xdr.ScVal | undefined, hex: string): boolean {
  if ((v as { type?: string } | undefined)?.type !== "scvBytes") return false;
  const native = scValToNative(v as xdr.ScVal);
  return native instanceof Uint8Array && Buffer.from(native).equals(Buffer.from(hex, "hex"));
}

// A successful unrelated transaction, including a fee-bump with the wrong
// inner invocation, is not evidence for this snapshot.
export function checkInvocation(envelope: xdr.TransactionEnvelope, txHash: string, e: ExpectedBatch) {
  const outer = TransactionBuilder.fromXDR(envelope, Networks.TESTNET);
  if (Buffer.from(outer.hash()).toString("hex") !== txHash) mismatch("hash del sobre Testnet");
  const tx = outer instanceof FeeBumpTransaction ? outer.innerTransaction : outer;
  const [op] = tx.operations;
  if (tx.operations.length !== 1 || op.type !== "invokeHostFunction") {
    throw new Error("La transacción no es una invocación directa del contrato.");
  }
  // sdk 17: las uniones XDR son clases variante — .type discrimina y el payload es propiedad
  const func = op.func as unknown as {
    type: string;
    invokeContract: {
      contractAddress: Parameters<typeof Address.fromScAddress>[0];
      functionName: unknown;
      args: xdr.ScVal[];
    };
  };
  if (func.type !== "hostFunctionTypeInvokeContract") {
    throw new Error("La transacción no es una invocación directa del contrato.");
  }
  const fn = func.invokeContract;
  if (String(fn.functionName) !== "register_batch" ||
      Address.fromScAddress(fn.contractAddress).toString() !== e.contract) mismatch("función o contrato");
  const args = fn.args;
  if (args.length !== 4 || !bytes32(args[0], e.batchId) ||
      !bytes32(args[1], e.dataHash) || !bytes32(args[2], e.merkleRoot) ||
      (args[3] as { type?: string }).type !== "scvAddress" || Address.fromScVal(args[3]).toString() !== e.winery) {
    mismatch("argumentos de register_batch");
  }
}

export function checkBatchRead(value: xdr.ScVal, expected: ExpectedBatch) {
  if ((value as unknown as { type?: string }).type !== "scvMap") throw new Error("Respuesta get_batch incompatible con la ABI.");
  const batch = scValToNative(value) as Record<string, unknown>;
  for (const [key, hex] of Object.entries({
    id: expected.batchId, data_hash: expected.dataHash, merkle_root: expected.merkleRoot,
  })) {
    const bytes = batch[key];
    if (!(bytes instanceof Uint8Array) || Buffer.from(bytes).toString("hex") !== hex) mismatch(key);
  }
  if (batch.winery !== expected.winery) mismatch("bodega del registro");
  // BatchState es enum de variantes unitarias: el ABI lo serializa como u32
  // (1=Anchored, 2=Exported, 3=Recalled). Compat: lecturas viejas podían
  // venir como vec de símbolo — se aceptan ambas formas.
  const state = batch.state;
  const STATE_NAMES: Record<number, string> = { 1: "Anchored", 2: "Exported", 3: "Recalled" };
  const name = typeof state === "number"
    ? STATE_NAMES[state]
    : Array.isArray(state) && state.length === 1
      ? String(state[0])
      : undefined;
  if (!name || !["Anchored", "Exported"].includes(name)) {
    throw new Error("El estado actual no es Anchored ni Exported; el lote puede estar retirado.");
  }
  return name as "Anchored" | "Exported";
}

// Read-only handoff for G1. There is deliberately no signer or send method
// on the port; get_batch is simulated, and never submitted, at the RPC.
type ReadPort = Pick<rpc.Server, "getNetwork" | "getTransaction" | "getAccount" | "simulateTransaction">;
export async function readTestnetReceipt(server: ReadPort, txHash: string, expected: ExpectedBatch) {
  if (!hex32.test(txHash)) throw new Error("Hash de transacción inválido.");
  if ((await server.getNetwork()).passphrase !== Networks.TESTNET) throw new Error("La red no es Testnet.");
  const receipt = await server.getTransaction(txHash);
  if (receipt.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
    throw new Error(`RPC: ${receipt.status}. Sin evidencia confirmada para este comprobante.`);
  }
  checkInvocation(receipt.envelopeXdr, txHash, expected);
  const account = await server.getAccount(expected.winery);
  const read = new TransactionBuilder(account, {fee: BASE_FEE, networkPassphrase: Networks.TESTNET})
    .addOperation(new Contract(expected.contract).call("get_batch", xdr.ScVal.scvBytes(Buffer.from(expected.batchId, "hex"))))
    .setTimeout(30).build();
  const sim = await server.simulateTransaction(read);
  if (!rpc.Api.isSimulationSuccess(sim) || rpc.Api.isSimulationRestore(sim) || !sim.result ||
      sim.latestLedger < receipt.ledger) throw new Error("No se pudo leer el estado actual del contrato.");
  const state = checkBatchRead(sim.result.retval, expected);
  return {network: "testnet", contract: expected.contract, txHash, registeredAtLedger: receipt.ledger,
    readAtLedger: sim.latestLedger, state, explorer: `https://stellar.expert/explorer/testnet/tx/${txHash}`};
}
