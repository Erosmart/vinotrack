import { db } from "../db.js";
import { provisionWallet, scheduleFunding, walletByOwner } from "./wallet.js";
import { enqueueWrite, chainWritesEnabled, ACTOR_ROLE } from "./chain.js";

// Provisión de identidad on-chain: une la wallet custodiada con la escritura
// de registro en el contrato. Todas las funciones son seguras para llamar
// DENTRO de una transacción SQLite (no hacen red): la escritura on-chain
// queda encolada en la misma transacción que la operación de negocio, y el
// funding por friendbot se agenda para después del commit.

// role del catálogo de la app → ActorRole del contrato (Winery=1 no está en
// el catálogo: las bodegas se registran en el signup)
const ACTOR_CONTRACT_ROLE: Record<string, number> = {
  farm: ACTOR_ROLE.Farm,
  supplier: ACTOR_ROLE.Supplier,
  lab: ACTOR_ROLE.Lab,
  auditor: ACTOR_ROLE.Auditor,
  importer: ACTOR_ROLE.Importer,
};

// Garantiza que la bodega tiene wallet custodiada, que su perfil la refleja
// y que su alta on-chain está encolada. Idempotente — usable en signup y
// lazy para bodegas preexistentes.
export function ensureWineryIdentity(wineryId: string): string {
  const wallet = provisionWallet("winery", wineryId);
  db.prepare(
    `UPDATE winery SET stellar_account = ? WHERE id = ? AND (stellar_account IS NULL OR stellar_account = '')`,
  ).run(wallet.public_key, wineryId);
  if (chainWritesEnabled()) {
    enqueueWrite(`register_actor`, `winery:${wineryId}`, {
      actor: wallet.public_key,
      role: ACTOR_ROLE.Winery,
    });
  }
  if (wallet.funded !== 1) scheduleFunding(wallet.public_key);
  return wallet.public_key;
}

// Lo mismo para un actor del catálogo (finca, laboratorio, …): la wallet es
// su identidad on-chain y firma sus attestations.
export function ensureActorIdentity(actorId: string, role: string): string {
  const wallet = provisionWallet("actor", actorId);
  db.prepare(
    `UPDATE actor SET stellar_account = ? WHERE id = ? AND (stellar_account IS NULL OR stellar_account = '')`,
  ).run(wallet.public_key, actorId);
  if (chainWritesEnabled()) {
    const contractRole = ACTOR_CONTRACT_ROLE[role];
    if (contractRole) {
      enqueueWrite(`register_actor`, `actor:${actorId}`, {
        actor: wallet.public_key,
        role: contractRole,
      });
    }
  }
  if (wallet.funded !== 1) scheduleFunding(wallet.public_key);
  return wallet.public_key;
}

// Cuenta on-chain efectiva de la bodega: la wallet custodiada si existe,
// o la declarada manualmente en el perfil (legacy) si no. null si no hay.
export function wineryOnchainAccount(wineryId: string): string | null {
  const wallet = walletByOwner("winery", wineryId);
  if (wallet) return wallet.public_key;
  const row = db
    .prepare(`SELECT stellar_account FROM winery WHERE id = ?`)
    .get(wineryId) as { stellar_account: string | null } | undefined;
  return row?.stellar_account?.trim() || null;
}
