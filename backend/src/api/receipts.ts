import { Router } from "express";
import { rpc } from "@stellar/stellar-sdk";
import { db } from "../db.js";
import { requireSession, rateLimited } from "../services/auth.js";
import { resolveG1, type G1Config } from "../services/g1.js";
import {
  expectedBatch,
  readTestnetReceipt,
  type ExpectedBatch,
} from "../services/testnet-receipt.js";
import { ownedLot } from "./helpers.js";

// ===== Evidencia G1 de solo lectura (Testnet) =====
// Nunca firma, envía ni asume un deployment: todo pasa por
// readTestnetReceipt (getTransaction SUCCESS + invocación exacta +
// get_batch simulado contra el estado ACTUAL del contrato). El registro
// local g1_receipt solo guarda "esta tx se verificó para este lote".

// Puerto de lectura inyectable — los tests lo stubbean sin red.
export interface ReceiptReadResult {
  network: string;
  contract: string;
  txHash: string;
  registeredAtLedger: number;
  readAtLedger: number;
  state: string;
  explorer: string;
}
export type ReceiptRead = (
  expected: ExpectedBatch,
  txHash: string,
) => Promise<ReceiptReadResult>;

const TESTNET_RPC_URL = "https://soroban-testnet.stellar.org";

function defaultRead(): ReceiptRead {
  const server = new rpc.Server(TESTNET_RPC_URL, { timeout: 10_000 });
  return (expected, txHash) => readTestnetReceipt(server, txHash, expected);
}

// Errores de VERIFICACIÓN (la evidencia no cuadra o la tx no es usable)
// → 422. Fallos de transporte/RPC → 503. Nunca se devuelven detalles.
function isVerificationError(e: unknown): boolean {
  const m = e instanceof Error ? e.message : String(e);
  return /No coincide|invocaci|ABI|get_batch|estado actual|Testnet|Hash de transacci|Snapshot|lote v|huella del snapshot|red no es|RPC:|Sin evidencia|incompatible|no se pudo leer/i.test(m);
}

const TX_HASH = /^[0-9a-f]{64}$/;

interface LotRow {
  id: string;
  state: string;
  published: number;
  data_hash: string | null;
  merkle_root: string | null;
  snapshot_json: string | null;
  recalled_reason: string | null;
}

function lotSnapshot(lot: LotRow): { payload: Record<string, unknown>; dataHash: string } | null {
  if (!lot.snapshot_json || !lot.data_hash || !lot.merkle_root) return null;
  try {
    return { payload: JSON.parse(lot.snapshot_json), dataHash: lot.data_hash };
  } catch {
    return null;
  }
}

function expectedFor(lot: LotRow, cfg: G1Config): ExpectedBatch {
  const sheet = lotSnapshot(lot);
  if (!sheet) throw new Error("lote sin snapshot congelado");
  return expectedBatch(sheet, cfg.contract, cfg.wineryPublicKey, lot.merkle_root as string);
}

export function createReceiptsRouter(opts: {
  read?: ReceiptRead;
  config?: (wineryId: string) => G1Config | null;
} = {}) {
  const read = opts.read ?? defaultRead();
  const cfg = opts.config ?? resolveG1;
  const r = Router();

  const receiptLimiter = (req: Parameters<typeof rateLimited>[0], res: Parameters<typeof rateLimited>[1], next: Parameters<typeof rateLimited>[2]) =>
    rateLimited(req, res, next, "receipt", Math.max(1, Number(process.env.RATE_LIMIT_RECEIPT) || 30));

  // POST /api/bottling-lots/:id/receipt — registrar evidencia de una tx
  // Testnet ya existente. Solo lectura on-chain: jamás envía nada.
  // (Express 4 no captura rechazos async → todo va envuelto en try/catch.)
  r.post("/bottling-lots/:id/receipt", requireSession, receiptLimiter, (req, res, next) => {
    void (async () => {
    const lot = ownedLot(req.params.id, res.locals.wineryId) as LotRow | undefined;
    if (!lot) return res.status(404).json({ error: "lote no encontrado" });
    if (!TX_HASH.test(String(req.body?.txHash ?? "")))
      return res.status(400).json({ error: "txHash debe ser el hash de 32 bytes en hex minúsculo" });
    // resolución por bodega: el contrato es global del servidor y la
    // cuenta sale del perfil de ESTA bodega (u override piloto). Sin
    // resolución propia → 503 honesto: el lote ya es del llamante, no hay
    // nada de otro tenant que filtrar.
    const c = cfg(res.locals.wineryId as string);
    if (!c) return res.status(503).json({ code: "G1_NOT_CONFIGURED", error: "la bodega no tiene cuenta Stellar declarada o el servidor no tiene contrato G1" });
    // lote cerrado+publicado, serializado y no retirado
    if (lot.published !== 1 || lot.state === "recalled" || !lot.data_hash || !lot.merkle_root)
      return res.status(409).json({ error: "el lote debe estar cerrado, publicado y sin retirar" });

    const txHash = String(req.body.txHash);
    let expected: ExpectedBatch;
    try {
      expected = expectedFor(lot, c);
    } catch {
      return res.status(422).json({ code: "EVIDENCE_MISMATCH", error: "la evidencia local no es verificable" });
    }

    // lectura on-chain FUERA de transacción DB
    let result: ReceiptReadResult;
    try {
      result = await read(expected, txHash);
    } catch (e) {
      if (isVerificationError(e))
        return res.status(422).json({ code: "EVIDENCE_MISMATCH", error: "la evidencia no coincide con este lote" });
      return res.status(503).json({ code: "G1_UNAVAILABLE", error: "la verificación Testnet no está disponible" });
    }

    // re-verificar estado local tras el await: nada cambió bajo nuestros pies
    let existed = false;
    try {
      db.exec("BEGIN IMMEDIATE");
      // la propiedad vive en product.winery_id (bottling_lot no la tiene)
      const cur = db
        .prepare(
          `SELECT b.state, b.published, b.data_hash, b.merkle_root
           FROM bottling_lot b JOIN product p ON p.id = b.product_id
           WHERE b.id = ? AND p.winery_id = ?`,
        )
        .get(lot.id, res.locals.wineryId) as
        | { state: string; published: number; data_hash: string | null; merkle_root: string | null }
        | undefined;
      if (
        !cur || cur.published !== 1 || cur.state === "recalled" ||
        cur.data_hash !== lot.data_hash || cur.merkle_root !== lot.merkle_root
      ) {
        db.exec("ROLLBACK");
        return res.status(409).json({ error: "el lote cambió durante la verificación" });
      }
      const existing = db
        .prepare(`SELECT tx_hash, contract_id FROM g1_receipt WHERE lot_id = ?`)
        .get(lot.id) as { tx_hash: string; contract_id: string } | undefined;
      if (existing && (existing.tx_hash !== txHash || existing.contract_id !== c.contract)) {
        db.exec("ROLLBACK");
        return res.status(409).json({ error: "el lote ya tiene otra evidencia registrada" });
      }
      existed = !!existing;
      db.prepare(
        `INSERT OR IGNORE INTO g1_receipt
           (lot_id, contract_id, winery_account, tx_hash, registered_ledger, read_ledger)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(lot.id, c.contract, c.wineryPublicKey, txHash, result.registeredAtLedger, result.readAtLedger);
      db.exec("COMMIT");
    } catch (e) {
      try { db.exec("ROLLBACK"); } catch { /* noop */ }
      throw e;
    }

    res.status(existed ? 200 : 201).json({
      status: "registered",
      lot: lot.id,
      txHash,
      contract: c.contract,
      registeredAtLedger: result.registeredAtLedger,
      readAtLedger: result.readAtLedger,
      state: result.state,
      explorer: result.explorer,
    });
    })().catch(next);
  });

  // GET /api/l/:id/receipt — verificación ACTUAL contra Testnet cada vez.
  // Sin recibo → 'unregistered'; config drift / retirado / fallo → NUNCA
  // positivo: 'unavailable'. Solo 'matches' con la lectura exacta actual.
  r.get("/l/:id/receipt", receiptLimiter, (req, res, next) => {
    void (async () => {
    const lot = db
      .prepare(
        `SELECT b.id, b.state, b.published, b.data_hash, b.merkle_root, b.snapshot_json,
                p.winery_id AS owner_winery
         FROM bottling_lot b JOIN product p ON p.id = b.product_id
         WHERE b.id = ? AND b.published = 1`,
      )
      .get(req.params.id) as (LotRow & { owner_winery: string }) | undefined;
    if (!lot) return res.status(404).json({ error: "ficha no encontrada" });
    if (lot.state === "recalled") return res.json({ status: "unavailable" });

    const row = db
      .prepare(`SELECT contract_id, winery_account, tx_hash FROM g1_receipt WHERE lot_id = ?`)
      .get(lot.id) as { contract_id: string; winery_account: string; tx_hash: string } | undefined;
    if (!row) return res.json({ status: "unregistered" });

    // identidad G1 de la bodega DUEÑA del lote — la resolución ACTUAL debe
    // seguir siendo la misma que registró, o la evidencia queda unavailable
    const c = cfg(lot.owner_winery);
    if (!c || c.contract !== row.contract_id || c.wineryPublicKey !== row.winery_account)
      return res.json({ status: "unavailable" });

    let expected: ExpectedBatch;
    try {
      expected = expectedFor(lot, c);
    } catch {
      return res.json({ status: "unavailable" });
    }
    try {
      const result = await read(expected, row.tx_hash);
      // A local recall or tenant remapping during RPC must win over the
      // earlier read, even if the contract still returns Anchored.
      const current = ownedLot(lot.id, lot.owner_winery);
      if (!current || current.published !== 1 || current.state === "recalled" ||
          current.data_hash !== expected.dataHash || current.merkle_root !== expected.merkleRoot) {
        return res.json({ status: "unavailable" });
      }
      return res.json({
        status: "matches",
        lot: lot.id,
        dataHash: expected.dataHash,
        txHash: row.tx_hash,
        contract: row.contract_id,
        registeredAtLedger: result.registeredAtLedger,
        readAtLedger: result.readAtLedger,
        state: result.state,
        explorer: result.explorer,
      });
    } catch {
      return res.json({ status: "unavailable" }); // pruned/mismatch/red → nunca verde
    }
    })().catch(next);
  });

  return r;
}
