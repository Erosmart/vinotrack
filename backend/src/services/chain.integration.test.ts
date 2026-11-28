import { describe, it, expect, beforeAll } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Test de integración contra Stellar TESTNET REAL — opt-in:
//
//   TESTNET_IT=1 \
//   STELLAR_G1_CONTRACT_ID=C... \
//   PILOT_ADMIN_SECRET=S... \
//   npx vitest run src/services/chain.integration.test.ts
//
// No corre en la suite normal: necesita red, friendbot y el contrato piloto.
// Verifica el ciclo completo de escritura: wallet custodiada → funding →
// register_actor → register_batch → add_event → set_unit_state, todo con
// confirmación real en ledger.

const ENABLED =
  process.env.TESTNET_IT === "1" &&
  !!process.env.STELLAR_G1_CONTRACT_ID &&
  !!process.env.PILOT_ADMIN_SECRET;

describe("integración testnet real — pipeline de escritura", () => {
  let tmp: string;

  beforeAll(() => {
    if (!ENABLED) return;
    tmp = mkdtempSync(join(tmpdir(), "vt-chain-it-"));
    process.env.DATABASE_PATH = join(tmp, "test.db");
  });

  it.skipIf(!ENABLED)(
    "ciclo completo: provisión, funding y escrituras confirmadas on-chain",
    { timeout: 300_000 },
    async () => {
      const { db } = await import("../db.js");
      const { provisionWallet, keypairFor, fundWithFriendbot } = await import("./wallet.js");
      const { enqueueWrite, startChainWorker, ACTOR_ROLE, UNIT_STATE } = await import("./chain.js");
      const { leafHash } = await import("./merkle.js");
      const { randomBytes } = await import("node:crypto");

      // 1. wallet custodiada para una bodega de prueba
      const wineryId = `wy-it-${Date.now().toString(36)}`;
      const wallet = provisionWallet("winery", wineryId);
      expect(wallet.public_key).toMatch(/^G[A-Z0-9]{55}$/);
      // roundtrip de cifrado: el secret se recupera y corresponde a la pública
      const kp = keypairFor(wallet);
      expect(kp.publicKey()).toBe(wallet.public_key);

      // 2. funding friendbot real
      const funded = await fundWithFriendbot(wallet.public_key);
      expect(funded).toBe(true);

      // 3. encolar ciclo de escrituras con hashes reales random
      const batchId = randomBytes(32).toString("hex");
      const dataHash = randomBytes(32).toString("hex");
      const merkleRoot = randomBytes(32).toString("hex");
      const eventHash = randomBytes(32).toString("hex");
      const codeHash = leafHash(`IT-CODE-${Date.now()}`);

      enqueueWrite("register_actor", `winery:${wineryId}`, {
        actor: wallet.public_key, role: ACTOR_ROLE.Winery,
      });
      enqueueWrite("register_batch", `it-batch-${wineryId}`, {
        batchId, dataHash, merkleRoot, winery: wallet.public_key,
      });
      enqueueWrite("add_event", `it-event-${wineryId}`, {
        batchId, eventHash, kind: 5, docHash: null, author: wallet.public_key,
      });
      enqueueWrite("set_unit_state", `it-code-${wineryId}:scanned`, {
        codeHash, newState: UNIT_STATE.Scanned,
        operator: (await import("./chain.js")).pilotAdminKeypair()!.publicKey(),
      });

      // 4. worker real contra testnet — esperar confirmación de las 4
      startChainWorker();
      const waitConfirmed = async (kind: string, refId: string, timeoutMs: number) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
          const row = db
            .prepare(`SELECT status, tx_hash, error FROM chain_write WHERE kind = ? AND ref_id = ? ORDER BY id DESC LIMIT 1`)
            .get(kind, refId) as { status: string; tx_hash: string | null; error: string | null } | undefined;
          if (row?.status === "confirmed") return row;
          if (row?.status === "failed") throw new Error(`write failed: ${row.error}`);
          await new Promise((r) => setTimeout(r, 3000));
        }
        throw new Error(`timeout esperando confirmación de ${kind}`);
      };

      const actor = await waitConfirmed("register_actor", `winery:${wineryId}`, 120_000);
      expect(actor.tx_hash).toMatch(/^[0-9a-f]{64}$/);
      const batch = await waitConfirmed("register_batch", `it-batch-${wineryId}`, 120_000);
      expect(batch.tx_hash).toMatch(/^[0-9a-f]{64}$/);
      const event = await waitConfirmed("add_event", `it-event-${wineryId}`, 120_000);
      expect(event.tx_hash).toMatch(/^[0-9a-f]{64}$/);
      const unit = await waitConfirmed("set_unit_state", `it-code-${wineryId}:scanned`, 120_000);
      expect(unit.tx_hash).toMatch(/^[0-9a-f]{64}$/);

      // 5. lectura real del estado on-chain: get_batch devuelve lo escrito
      const { rpc, TransactionBuilder, Contract, BASE_FEE, Networks, xdr, scValToNative, Keypair } =
        await import("@stellar/stellar-sdk");
      const server = new rpc.Server("https://soroban-testnet.stellar.org");
      const admin = Keypair.fromSecret(process.env.PILOT_ADMIN_SECRET!);
      const account = await server.getAccount(admin.publicKey());
      const readTx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
        .addOperation(
          new Contract(process.env.STELLAR_G1_CONTRACT_ID!).call(
            "get_batch",
            xdr.ScVal.scvBytes(Buffer.from(batchId, "hex")),
          ),
        )
        .setTimeout(30)
        .build();
      const sim = await server.simulateTransaction(readTx);
      expect(rpc.Api.isSimulationSuccess(sim)).toBe(true);
      if (rpc.Api.isSimulationSuccess(sim) && sim.result) {
        const batch3 = scValToNative(sim.result.retval) as Record<string, unknown>;
        expect(Buffer.from(batch3.id as Uint8Array).toString("hex")).toBe(batchId);
        expect(Buffer.from(batch3.data_hash as Uint8Array).toString("hex")).toBe(dataHash);
        expect(batch3.winery).toBe(wallet.public_key);
      }

      const { stopChainWorker } = await import("./chain.js");
      stopChainWorker();
      db.close();
      rmSync(tmp, { recursive: true, force: true });
    },
  );
});
