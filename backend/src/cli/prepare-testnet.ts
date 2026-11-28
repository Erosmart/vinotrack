import { readFile } from "node:fs/promises";
import { Address, BASE_FEE, Contract, Networks, TransactionBuilder, rpc, xdr } from "@stellar/stellar-sdk";
import { checkInvocation, expectedBatch } from "../services/testnet-receipt.js";

// Read the account sequence and simulate against G1's deployed ABI.
// Deliberately stop before signing: no seed, friendbot, sponsor or submit.
const [file, contract, winery, root] = process.argv.slice(2);
if (process.argv.length !== 6) {
  console.error("Uso: node dist/cli/prepare-testnet.js snapshot.json CONTRATO_C BODEGA_G MERKLE_ROOT");
  process.exitCode = 2;
} else {
  try {
    const expected = expectedBatch(JSON.parse(await readFile(file, "utf8")), contract, winery, root);
    const server = new rpc.Server("https://soroban-testnet.stellar.org", {timeout: 10000});
    if ((await server.getNetwork()).passphrase !== Networks.TESTNET) throw new Error("La red no es Testnet.");
    const bytes = (hex: string) => xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));
    const call = new Contract(contract).call("register_batch",
      bytes(expected.batchId), bytes(expected.dataHash), bytes(root), new Address(winery).toScVal());
    const tx = new TransactionBuilder(await server.getAccount(winery), {
      fee: BASE_FEE, networkPassphrase: Networks.TESTNET,
    }).addOperation(call).setTimeout(180).build();
    const prepared = await server.prepareTransaction(tx);
    const hash = Buffer.from(prepared.hash()).toString("hex");
    checkInvocation(prepared.toEnvelope(), hash, expected);
    console.log(JSON.stringify({network: "testnet", signed: false, submitted: false, ...expected,
      proposedFeeStroops: prepared.fee, expiresAtUnix: prepared.timeBounds?.maxTime,
      unsignedXdr: prepared.toXDR()}, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "No se pudo preparar el sobre en Testnet.");
    process.exitCode = 1;
  }
}
