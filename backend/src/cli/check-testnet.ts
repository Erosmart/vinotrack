import { readFile } from "node:fs/promises";
import { rpc } from "@stellar/stellar-sdk";
import { expectedBatch, readTestnetReceipt } from "../services/testnet-receipt.js";

const [file, contract, winery, root, txHash] = process.argv.slice(2);
if (process.argv.length !== 7) {
  console.error("Uso: node dist/cli/check-testnet.js snapshot.json CONTRATO_C BODEGA_G MERKLE_ROOT TX_HASH");
  process.exitCode = 2;
} else {
  try {
    const expected = expectedBatch(JSON.parse(await readFile(file, "utf8")), contract, winery, root);
    const rpcServer = new rpc.Server("https://soroban-testnet.stellar.org", {timeout: 10000});
    console.log(JSON.stringify(await readTestnetReceipt(rpcServer, txHash, expected), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : "No se pudo comprobar el registro.");
    process.exitCode = 1;
  }
}
