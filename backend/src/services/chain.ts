import {
  Address, authorizeEntry, BASE_FEE, Contract, Keypair, Networks,
  TransactionBuilder, rpc, scValToNative, xdr,
} from "@stellar/stellar-sdk";
import { db } from "../db.js";
import { keypairFor, walletByPublicKey } from "./wallet.js";

// Pipeline de escritura on-chain del piloto (testnet, custodia servidor).
//
// Toda escritura nace como fila en chain_write (misma transacción SQLite que
// la operación de negocio → jamás se pierde) y el worker la ejecuta contra
// Soroban RPC con reintentos y backoff. La verificación de estado on-chain se
// hace por LECTURA antes de reenviar: si el efecto ya existe (p.ej. crash tras
// confirmar pero antes de marcar), la fila se confirma sin duplicar.
//
// Límites honestos del piloto:
// - un solo proceso: la serialización por cuenta fuente es en memoria.
// - testnet: friendbot fondea las cuentas; nada de esto vale en mainnet.
// - latencia: cada tx confirma en ~5-10 s; las escrituras son asíncronas y la
//   verdad operativa es la base local hasta que la fila queda 'confirmed'.

const PASSPHRASE = Networks.TESTNET;
const RPC_URL = process.env.STELLAR_RPC_URL?.trim() || "https://soroban-testnet.stellar.org";
const POLL_MS = 1500;
const MAX_CONFIRM_POLLS = 30;
const MAX_ATTEMPTS = 8;

// enums del contrato batch_registry (ver contracts/batch_registry/src)
export const ACTOR_ROLE = { Winery: 1, Farm: 2, Supplier: 3, Lab: 4, Auditor: 5, Importer: 6 } as const;
export const UNIT_STATE = { Active: 1, Scanned: 2, Opened: 3, Voided: 4, Suspicious: 5 } as const;
export const EVENT_KIND_CHAIN: Record<string, number> = {
  harvest: 1, elaboration: 2, aging: 3, analysis: 4, bottling: 5,
  export: 6, import: 7, cert: 8, note: 9, // note → Correction(9); recall no va on-chain en el piloto
};

export function chainContract(): string | null {
  const c = process.env.STELLAR_G1_CONTRACT_ID?.trim();
  return c && /^C[A-Z0-9]{55}$/.test(c) ? c : null;
}

export function pilotAdminKeypair(): Keypair | null {
  const secret = process.env.PILOT_ADMIN_SECRET?.trim();
  if (!secret || !/^S[A-Z0-9]{55}$/.test(secret)) return null;
  return Keypair.fromSecret(secret);
}

// El pipeline escribe solo si hay contrato + admin configurados.
export function chainWritesEnabled(): boolean {
  return chainContract() !== null && pilotAdminKeypair() !== null;
}

let server: rpc.Server | null = null;
function rpcServer(): rpc.Server {
  if (!server) server = new rpc.Server(RPC_URL);
  return server;
}

export type WriteKind = "register_actor" | "register_batch" | "add_event" | "set_unit_state" | "attest" | "recall_batch";

// Dedupe por (kind, ref_id): una misma escritura lógica jamás se encola dos
// veces. Devuelve false si ya existía pendiente/submitted/confirmed.
export function enqueueWrite(kind: WriteKind, refId: string, args: Record<string, unknown>): boolean {
  const dup = db
    .prepare(
      `SELECT 1 FROM chain_write
       WHERE kind = ? AND ref_id = ? AND status IN ('pending','submitted','confirmed') LIMIT 1`,
    )
    .get(kind, refId);
  if (dup) return false;
  db.prepare(`INSERT INTO chain_write (kind, ref_id, args_json) VALUES (?, ?, ?)`)
    .run(kind, refId, JSON.stringify(args));
  return true;
}

export interface ChainWriteRow {
  id: number;
  kind: WriteKind;
  ref_id: string;
  args_json: string;
  status: string;
  tx_hash: string | null;
  ledger: number | null;
  error: string | null;
  attempts: number;
  next_retry_at: string | null;
}

// ---- construcción de operaciones por kind ----

function hexBytes32(hex: string): xdr.ScVal {
  return xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));
}

function buildOp(contract: Contract, kind: WriteKind, args: Record<string, unknown>) {
  switch (kind) {
    case "register_actor":
      return contract.call(
        "register_actor",
        new Address(args.actor as string).toScVal(),
        xdr.ScVal.scvU32(args.role as number),
      );
    case "register_batch":
      return contract.call(
        "register_batch",
        hexBytes32(args.batchId as string),
        hexBytes32(args.dataHash as string),
        hexBytes32(args.merkleRoot as string),
        new Address(args.winery as string).toScVal(),
      );
    case "add_event":
      return contract.call(
        "add_event",
        hexBytes32(args.batchId as string),
        hexBytes32(args.eventHash as string),
        xdr.ScVal.scvU32(args.kind as number),
        // doc_hash es Option<BytesN<32>>: None = scvVoid; Some(cero) sería InvalidHash
        args.docHash ? hexBytes32(args.docHash as string) : xdr.ScVal.scvVoid(),
        new Address(args.author as string).toScVal(),
      );
    case "set_unit_state":
      return contract.call(
        "set_unit_state",
        hexBytes32(args.codeHash as string),
        xdr.ScVal.scvU32(args.newState as number),
        new Address(args.operator as string).toScVal(),
      );
    case "recall_batch":
      return contract.call(
        "recall_batch",
        hexBytes32(args.batchId as string),
        new Address(args.caller as string).toScVal(),
      );
    case "attest":
      return contract.call(
        "attest",
        hexBytes32(args.batchId as string),
        hexBytes32(args.eventHash as string),
        new Address(args.actor as string).toScVal(),
      );
  }
}

// qué cuenta firma como source y qué keyring se necesita por kind
function signerPlan(
  kind: WriteKind,
  args: Record<string, unknown>,
  admin: Keypair,
): { source: Keypair; keyring: Record<string, Keypair> } {
  const keyring: Record<string, Keypair> = { [admin.publicKey()]: admin };
  const walletSigner = (pub: string): Keypair => {
    const row = walletByPublicKey(pub);
    if (!row) throw new Error(`wallet desconocida para ${pub.slice(0, 10)}…`);
    const kp = keypairFor(row);
    keyring[pub] = kp;
    return kp;
  };
  switch (kind) {
    case "register_actor":
      walletSigner(args.actor as string); // el actor firma su alta (auth entry)
      return { source: admin, keyring };
    case "register_batch":
      return { source: walletSigner(args.winery as string), keyring };
    case "add_event":
      return { source: walletSigner(args.author as string), keyring };
    case "set_unit_state":
      return { source: admin, keyring }; // admin actúa como operador global
    case "attest":
      return { source: walletSigner(args.actor as string), keyring };
    case "recall_batch":
      return { source: walletSigner(args.caller as string), keyring };
  }
}

// ---- verificación de estado por lectura (idempotencia post-crash) ----

async function simulateRead(contractId: string, method: string, ...args: xdr.ScVal[]): Promise<xdr.ScVal | null> {
  const admin = pilotAdminKeypair()!;
  const account = await rpcServer().getAccount(admin.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await rpcServer().simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) return null;
  return sim.result.retval;
}

async function alreadyEffective(
  contractId: string,
  kind: WriteKind,
  args: Record<string, unknown>,
): Promise<boolean> {
  try {
    if (kind === "register_batch") {
      const rv = await simulateRead(contractId, "get_batch", hexBytes32(args.batchId as string));
      if (!rv) return false;
      const batch = scValToNative(rv) as Record<string, unknown>;
      const hex = (b: unknown) => (b instanceof Uint8Array ? Buffer.from(b).toString("hex") : null);
      return hex(batch.id) === args.batchId && hex(batch.data_hash) === args.dataHash;
    }
    if (kind === "register_actor") {
      const rv = await simulateRead(contractId, "get_actor", new Address(args.actor as string).toScVal());
      return rv !== null; // existe y no dio error → ya registrado
    }
    if (kind === "add_event") {
      // si la tx confirmó on-chain pero el crash/reinicio impidió registrarlo,
      // el reintento choca con EventAlreadyExists (#9) hasta morir en vano.
      // La lectura directa lo detecta: el evento ya está anclado con ese hash.
      const rv = await simulateRead(
        contractId,
        "get_event",
        hexBytes32(args.batchId as string),
        hexBytes32(args.eventHash as string),
      );
      return rv !== null;
    }
    if (kind === "attest") {
      // ídem para attestations — evita quemar reintentos contra AlreadyAttested.
      const rv = await simulateRead(
        contractId,
        "get_attestation",
        hexBytes32(args.batchId as string),
        hexBytes32(args.eventHash as string),
        new Address(args.actor as string).toScVal(),
      );
      return rv !== null;
    }
    // set_unit_state: la dedupe por ref_id cubre el caso común.
    return false;
  } catch {
    return false;
  }
}

// ---- firma de auth entries (multi-party server-side) ----

async function signAuthEntries(
  tx: { operations: { type: string; auth?: xdr.SorobanAuthorizationEntry[] }[] },
  keyring: Record<string, Keypair>,
) {
  const ledger = (await rpcServer().getLatestLedger()).sequence;
  const validUntil = ledger + 200;
  for (const op of tx.operations) {
    if (op.type !== "invokeHostFunction" || !op.auth) continue;
    for (let i = 0; i < op.auth.length; i++) {
      const entry = op.auth[i];
      if ((entry.credentials as unknown as { type?: string })?.type === "sorobanCredentialsSourceAccount") continue;
      for (const [addr, signer] of Object.entries(keyring)) {
        try {
          op.auth[i] = await authorizeEntry(entry, signer, validUntil, PASSPHRASE, addr);
          break;
        } catch { /* esta clave no corresponde a la entry */ }
      }
    }
  }
}

// ---- ejecución de una escritura ----

async function executeWrite(row: ChainWriteRow): Promise<{ confirmed: boolean; txHash?: string; ledger?: number; error?: string }> {
  const contractId = chainContract()!;
  const admin = pilotAdminKeypair()!;
  const args = JSON.parse(row.args_json) as Record<string, unknown>;

  // idempotencia post-crash: si el efecto ya está on-chain, confirmar sin enviar
  if (await alreadyEffective(contractId, row.kind, args)) {
    return { confirmed: true };
  }

  const contract = new Contract(contractId);
  const op = buildOp(contract, row.kind, args);
  const { source, keyring } = signerPlan(row.kind, args, admin);

  // pre-flight: las cuentas firmantes deben existir on-chain — la verificación
  // de auth entries requiere la cuenta en el ledger, y friendbot es asíncrono.
  // Fallar aquí convierte un opaco FAILED on-chain en un reintento claro.
  for (const pub of Object.keys(keyring)) {
    try {
      await rpcServer().getAccount(pub);
    } catch {
      throw new Error(`cuenta ${pub.slice(0, 10)}… aún no existe en testnet (funding pendiente)`);
    }
  }

  const account = await rpcServer().getAccount(source.publicKey());
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(op)
    .setTimeout(180)
    .build();
  const prepared = await rpcServer().prepareTransaction(tx);
  await signAuthEntries(prepared as unknown as { operations: { type: string; auth?: xdr.SorobanAuthorizationEntry[] }[] }, keyring);
  prepared.sign(source);

  const res = await rpcServer().sendTransaction(prepared);
  if (res.status === "ERROR") {
    return { confirmed: false, error: `send ERROR ${JSON.stringify(res.errorResult).slice(0, 240)}` };
  }
  const hash = res.hash;
  // La tx fue aceptada por el RPC: errores transitorios de red en el polling
  // NO son fallo de la escritura — el reintento idempotente resuelve, pero
  // tratarlos como fallo quemaba un intento y minutos de backoff por nada.
  let lastPollError: string | null = null;
  for (let i = 0; i < MAX_CONFIRM_POLLS; i++) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    let txRes: rpc.Api.GetTransactionResponse;
    try {
      txRes = await rpcServer().getTransaction(hash);
    } catch (e) {
      lastPollError = e instanceof Error ? e.message : String(e);
      continue;
    }
    if (txRes.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return { confirmed: true, txHash: hash, ledger: txRes.ledger };
    }
    if (txRes.status === rpc.Api.GetTransactionStatus.FAILED) {
      const diag = txRes.resultXdr ? JSON.stringify(txRes.resultXdr).slice(0, 200) : "";
      return { confirmed: false, error: `FAILED on-chain tx ${hash} ${diag}` };
    }
  }
  return {
    confirmed: false,
    error: `timeout esperando confirmación de tx ${hash}${lastPollError ? ` (último error de red: ${lastPollError.slice(0, 120)})` : ""}`,
  };
}

// ---- worker: serialización por cuenta fuente en memoria ----

const inflightBySource = new Map<string, Promise<void>>();
let workerTimer: ReturnType<typeof setInterval> | null = null;

function sourceOf(kind: WriteKind, args: Record<string, unknown>, adminPub: string): string {
  if (kind === "register_batch") return args.winery as string;
  if (kind === "add_event") return args.author as string;
  if (kind === "attest") return args.actor as string;
  if (kind === "recall_batch") return args.caller as string;
  return adminPub;
}

async function processRow(row: ChainWriteRow) {
  const markError = (error: string) => {
    const attempts = row.attempts + 1;
    const exhausted = attempts >= MAX_ATTEMPTS;
    // las carreras de orden (actor antes que attest, funding antes que firma)
    // se resuelven en SEGUNDOS: los primeros reintentos son rápidos; los
    // fallos persistentes (red, contrato) espacian exponencialmente.
    const backoffSec = [20, 40, 90, 180, 600, 1800, 3600, 3600][Math.min(attempts - 1, 7)];
    db.prepare(
      `UPDATE chain_write SET attempts = ?, error = ?,
         status = ?, next_retry_at = datetime('now', ?), updated_at = datetime('now')
       WHERE id = ? AND status != 'confirmed'`,
    ).run(
      attempts,
      error.slice(0, 500),
      exhausted ? "failed" : "pending",
      `+${backoffSec} seconds`,
      row.id,
    );
    if (exhausted) console.error(`[chain] write ${row.id} (${row.kind}) FAILED definitivo: ${error.slice(0, 200)}`);
  };

  try {
    const result = await executeWrite(row);
    if (result.confirmed) {
      db.prepare(
        `UPDATE chain_write SET status = 'confirmed', tx_hash = COALESCE(?, tx_hash),
           ledger = ?, error = NULL, updated_at = datetime('now') WHERE id = ?`,
      ).run(result.txHash ?? null, result.ledger ?? null, row.id);
      // círculo cerrado: el register_batch confirmado habilita la verificación
      // pública del lote — la evidencia queda registrada localmente para que
      // GET /l/:id/receipt la re-verifique contra testnet en cada lectura.
      if (row.kind === "register_batch" && result.txHash) {
        const args = JSON.parse(row.args_json) as Record<string, unknown>;
        db.prepare(
          `INSERT OR IGNORE INTO g1_receipt (lot_id, contract_id, winery_account, tx_hash, registered_ledger, read_ledger)
           VALUES (?, ?, ?, ?, ?, ?)`,
        ).run(row.ref_id, chainContract(), args.winery as string, result.txHash, result.ledger ?? 0, result.ledger ?? 0);
      }
      console.log(`[chain] OK ${row.kind} ref ${row.ref_id} ${result.txHash ? `tx ${result.txHash.slice(0, 12)}…` : "(ya efectivo)"}`);
    } else {
      markError(result.error ?? "error desconocido");
    }
  } catch (e) {
    markError(e instanceof Error ? e.message : String(e));
  }
}

function workerTick() {
  if (!chainWritesEnabled()) return;
  const adminPub = pilotAdminKeypair()!.publicKey();
  const due = db
    .prepare(
      `SELECT * FROM chain_write
       WHERE status = 'pending' AND (next_retry_at IS NULL OR next_retry_at <= datetime('now'))
       ORDER BY id LIMIT 20`,
    )
    .all() as unknown as ChainWriteRow[];
  for (const row of due) {
    // la fila se marca 'submitted' ANTES de encolarla en memoria: los ticks
    // siguientes ya no la seleccionan mientras espera su turno en la cadena
    // de su cuenta fuente. Sin esta marca, cada tick re-encolaba la misma
    // fila y la escritura se ejecutaba varias veces — una confirmaba y las
    // demás fallaban con "ya existe", sobrescribiendo el éxito.
    const claimed = db.prepare(
      `UPDATE chain_write SET status = 'submitted', updated_at = datetime('now')
       WHERE id = ? AND status = 'pending'`,
    ).run(row.id);
    if (claimed.changes !== 1) continue;
    const src = sourceOf(row.kind, JSON.parse(row.args_json), adminPub);
    const prev = inflightBySource.get(src) ?? Promise.resolve();
    // cadena por cuenta fuente: jamás dos tx concurrentes con el mismo sequence
    const next = prev.then(() => processRow(row)).catch(() => {});
    inflightBySource.set(src, next);
  }
}

export function startChainWorker() {
  if (!chainWritesEnabled()) {
    console.log("[chain] escritura on-chain deshabilitada (falta STELLAR_G1_CONTRACT_ID o PILOT_ADMIN_SECRET)");
    return;
  }
  if (workerTimer) return;
  // recuperación post-crash: las filas que quedaron 'submitted' estaban a
  // medias cuando murió el proceso. Vuelven a la cola — la verificación de
  // efecto on-chain previa al envío evita duplicar lo que sí se confirmó.
  const recovered = db.prepare(
    `UPDATE chain_write SET status = 'pending', next_retry_at = NULL, updated_at = datetime('now')
     WHERE status = 'submitted'`,
  ).run();
  if (recovered.changes > 0) console.log(`[chain] ${recovered.changes} escrituras a medias re-encoladas tras el reinicio`);
  console.log(`[chain] worker activo — contrato ${chainContract()!.slice(0, 12)}… en testnet`);
  workerTimer = setInterval(workerTick, 2000);
  if (typeof workerTimer.unref === "function") workerTimer.unref();
  workerTick();
}

export function stopChainWorker() {
  if (workerTimer) clearInterval(workerTimer);
  workerTimer = null;
}

// ---- consulta de estado para las respuestas de la API ----

export function chainWriteStatus(kind: WriteKind, refId: string): {
  status: string; txHash: string | null; ledger: number | null; explorer: string | null;
} | null {
  const row = db
    .prepare(
      `SELECT status, tx_hash, ledger FROM chain_write
       WHERE kind = ? AND ref_id = ? ORDER BY id DESC LIMIT 1`,
    )
    .get(kind, refId) as { status: string; tx_hash: string | null; ledger: number | null } | undefined;
  if (!row) return null;
  return {
    status: row.status,
    txHash: row.tx_hash,
    ledger: row.ledger,
    explorer: row.tx_hash ? `https://stellar.expert/explorer/testnet/tx/${row.tx_hash}` : null,
  };
}
