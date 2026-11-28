import { Account, Address, BASE_FEE, Contract, Networks, StrKey, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkBatchRead, checkInvocation, expectedBatch } from "./testnet-receipt.js";

const vector = JSON.parse(readFileSync(new URL("../../../docs/vector-lote-v1.json", import.meta.url), "utf8"));
const sheet = {payload: vector.payload, dataHash: vector.expected.dataHashHex};
const contract = StrKey.encodeContract(Buffer.alloc(32, 7));
const winery = StrKey.encodeEd25519PublicKey(Buffer.alloc(32, 8));
const root = "93".repeat(32);
const expected = expectedBatch(sheet, contract, winery, root);
const bytes = (s: string) => xdr.ScVal.scvBytes(Buffer.from(s, "hex"));

describe("comprobante de G1: XDR sintético, sin RPC ni firmas", () => {
  it("recalcula el lote y el hash, no acepta un snapshot editado", () => {
    expect(expected.batchId).toEqual(vector.expected.batchIdHex);
    expect(() => expectedBatch({...sheet, payload: {...sheet.payload, bottles: 599}}, contract, winery, root)).toThrow(/snapshot/);
  });

  it("vincula hash de la tx, contrato y argumentos, incluso dentro del fee-bump", () => {
    const inner = new TransactionBuilder(new Account(winery, "2"), {fee: BASE_FEE, networkPassphrase: Networks.TESTNET})
      .addOperation(new Contract(contract).call("register_batch", bytes(expected.batchId), bytes(expected.dataHash),
        bytes(root), new Address(winery).toScVal())).setTimeout(60).build();
    const outer = TransactionBuilder.buildFeeBumpTransaction(winery, BASE_FEE, inner, Networks.TESTNET);
    for (const tx of [inner, outer]) {
      const hash = Buffer.from(tx.hash()).toString("hex");
      expect(() => checkInvocation(tx.toEnvelope(), hash, expected)).not.toThrow();
      expect(() => checkInvocation(tx.toEnvelope(), hash, {...expected, merkleRoot: "88".repeat(32)})).toThrow(/argumentos/);
      expect(() => checkInvocation(tx.toEnvelope(), hash, {...expected, contract: StrKey.encodeContract(Buffer.alloc(32, 9))})).toThrow(/contrato/);
      expect(() => checkInvocation(tx.toEnvelope(), "00".repeat(32), expected)).toThrow(/sobre/);
    }
  });

  it("un registro coincidente en el pasado no valida un lote retirado ni una raíz cambiada", () => {
    const value = (state: string, merkleRoot: string) => xdr.ScVal.scvMap([
      ["data_hash", bytes(expected.dataHash)], ["id", bytes(expected.batchId)], ["merkle_root", bytes(merkleRoot)],
      ["state", xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(state)])], ["winery", new Address(winery).toScVal()],
    ].map(([key, val]) => new xdr.ScMapEntry({key: xdr.ScVal.scvSymbol(key as string), val: val as xdr.ScVal})));
    expect(checkBatchRead(value("Anchored", root), expected)).toBe("Anchored");
    expect(() => checkBatchRead(value("Recalled", root), expected)).toThrow(/retirado/);
    expect(() => checkBatchRead(value("Anchored", "12".repeat(32)), expected)).toThrow(/merkle_root/);
  });
});
