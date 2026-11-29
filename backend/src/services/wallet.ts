import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Keypair } from "@stellar/stellar-sdk";
import { db } from "../db.js";

// Wallets custodiadas por el servidor — modelo de custodia del PILOTO testnet.
//
// Cada bodega (y cada actor del catálogo que atestigua) recibe una cuenta
// Stellar generada y fondeada automáticamente. El secret se guarda cifrado
// con AES-256-GCM bajo una clave maestra, que se resuelve en este orden:
//
//   1. VINOTRACK_WALLET_KEY — 32 bytes en hex (64 chars), variable de
//      entorno. La opción operativa fuerte: la clave vive fuera del
//      volumen de datos y una fila de la base por sí sola no alcanza
//      para controlar las cuentas.
//   2. Archivo `.wallet-master-key` junto a la base SQLite — se genera
//      solo en el primer arranque de producción y persiste en el mismo
//      volumen que la base. No empeora el límite ya aceptado del piloto
//      (quien controle el volumen controla las cuentas) y evita que un
//      deploy sin configuración manual quede inútil. Si el volumen se
//      pierde, base y clave mueren juntas — estado consistente.
//   3. DEV_MASTER — clave fija INSEGURA solo fuera de producción, para
//      no bloquear el arranque local (las wallets dev son descartables).
//
// Límite honesto del piloto: quien tenga la base SQLite + la clave maestra
// controla todas las cuentas. Es el modelo aceptado para testnet; mainnet
// con valor real requeriría custodia del cliente o KMS/HSM.

const DEV_MASTER = "00".repeat(32); // solo desarrollo local — jamás producción

function rawMasterKeyHex(): string | undefined {
  const hex = process.env.VINOTRACK_WALLET_KEY?.trim();
  return hex && /^[0-9a-fA-F]{64}$/.test(hex) ? hex : undefined;
}

function keyFilePath(): string {
  const dbPath = process.env.DATABASE_PATH ?? "./vinotrack-herbario-demo.db";
  return join(dirname(dbPath), ".wallet-master-key");
}

const KEY_HEX = /^[0-9a-fA-F]{64}$/;
let cachedLocalKey: Buffer | undefined;

// Clave maestra local del volumen: se lee si existe, se genera si falta.
// `wx` evita que dos arranques simultáneos pisen la clave del otro — el
// que pierde la carrera relee el archivo ganador.
function localMasterKey(): Buffer {
  if (cachedLocalKey) return cachedLocalKey;
  const file = keyFilePath();
  try {
    const existing = readFileSync(file, "utf8").trim();
    if (KEY_HEX.test(existing)) {
      cachedLocalKey = Buffer.from(existing, "hex");
      return cachedLocalKey;
    }
  } catch {
    // no existe todavía — se genera abajo
  }
  const generated = randomBytes(32);
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, generated.toString("hex"), { mode: 0o600, flag: "wx" });
    console.warn(
      `⚠ VINOTRACK_WALLET_KEY no configurada — clave maestra local generada en ${file}. ` +
        "Válida para el piloto (mismo volumen que la base); configurá la variable para operación seria.",
    );
  } catch {
    // otro proceso la creó primero — releer la ganadora
    try {
      const winner = readFileSync(file, "utf8").trim();
      if (KEY_HEX.test(winner)) {
        cachedLocalKey = Buffer.from(winner, "hex");
        return cachedLocalKey;
      }
    } catch {
      // cae al error de abajo
    }
    throw new Error(
      "VINOTRACK_WALLET_KEY requerida en producción (32 bytes en hex): no se pudo " +
        `leer ni escribir la clave local en ${file}. ` +
        "Generala con: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"",
    );
  }
  cachedLocalKey = generated;
  return cachedLocalKey;
}

// Origen de la clave maestra — diagnóstico operativo sin exponer la clave.
export function walletKeyMode(): "entorno" | "archivo-local" | "desarrollo" {
  if (rawMasterKeyHex()) return "entorno";
  if (cachedLocalKey) return "archivo-local";
  const file = keyFilePath();
  try {
    if (KEY_HEX.test(readFileSync(file, "utf8").trim())) return "archivo-local";
  } catch {
    // sin archivo todavía
  }
  return process.env.NODE_ENV === "production" ? "archivo-local" : "desarrollo";
}

export function masterKey(): Buffer {
  const hex = rawMasterKeyHex();
  if (hex) return Buffer.from(hex, "hex");
  // La clave de archivo gobierna en TODOS los modos, no solo producción:
  // la invariante es "una base = una clave", viajando juntas en el volumen.
  // Si dev cifrara con otra clave que producción, las wallets de la base
  // quedarían indescifrables para siempre al alternar de modo.
  try {
    return localMasterKey();
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
    // último recurso dev cuando el volumen no es escribible (tests efímeros)
    return Buffer.from(DEV_MASTER, "hex");
  }
}

function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", masterKey(), iv);
  const enc = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}.${cipher.getAuthTag().toString("hex")}.${enc.toString("hex")}`;
}

function decryptSecret(payload: string): string {
  const [ivHex, tagHex, encHex] = payload.split(".");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    masterKey(),
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  return Buffer.concat([
    decipher.update(Buffer.from(encHex, "hex")),
    decipher.final(),
  ]).toString("utf8");
}

export interface WalletRow {
  owner_kind: string;
  owner_id: string;
  public_key: string;
  secret_enc: string;
  funded: number;
  created_at: string;
}

// Provisión idempotente: si ya existe, devuelve la existente. Nunca rota
// una cuenta ya creada — el historial on-chain depende de la estabilidad
// de la identidad.
export function provisionWallet(ownerKind: "winery" | "actor", ownerId: string): WalletRow {
  const existing = db
    .prepare(`SELECT * FROM stellar_wallet WHERE owner_kind = ? AND owner_id = ?`)
    .get(ownerKind, ownerId) as unknown as WalletRow | undefined;
  if (existing) return existing;
  const kp = Keypair.random();
  db.prepare(
    `INSERT INTO stellar_wallet (owner_kind, owner_id, public_key, secret_enc)
     VALUES (?, ?, ?, ?)`,
  ).run(ownerKind, ownerId, kp.publicKey(), encryptSecret(kp.secret()));
  return db
    .prepare(`SELECT * FROM stellar_wallet WHERE owner_kind = ? AND owner_id = ?`)
    .get(ownerKind, ownerId) as unknown as WalletRow;
}

export function walletByOwner(ownerKind: "winery" | "actor", ownerId: string): WalletRow | null {
  return (
    (db
      .prepare(`SELECT * FROM stellar_wallet WHERE owner_kind = ? AND owner_id = ?`)
      .get(ownerKind, ownerId) as WalletRow | undefined) ?? null
  );
}

export function walletByPublicKey(publicKey: string): WalletRow | null {
  return (
    (db
      .prepare(`SELECT * FROM stellar_wallet WHERE public_key = ?`)
      .get(publicKey) as WalletRow | undefined) ?? null
  );
}

export function keypairFor(row: WalletRow): Keypair {
  return Keypair.fromSecret(decryptSecret(row.secret_enc));
}

// Friendbot: solo testnet. Falla tolerada — la wallet queda registrada y el
// worker de funding reintenta; nunca bloquea el alta de la bodega.
export async function fundWithFriendbot(publicKey: string): Promise<boolean> {
  const row = db
    .prepare(`SELECT funded FROM stellar_wallet WHERE public_key = ?`)
    .get(publicKey) as { funded: number } | undefined;
  if (!row || row.funded === 1) return true;
  try {
    const res = await fetch(`https://friendbot.stellar.org?addr=${publicKey}`, {
      method: "POST",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return false;
    db.prepare(`UPDATE stellar_wallet SET funded = 1 WHERE public_key = ?`).run(publicKey);
    return true;
  } catch {
    return false;
  }
}

// Reintento de funding en segundo plano para wallets no fondeadas (arranque).
export function scheduleFunding(publicKey: string) {
  void (async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      if (await fundWithFriendbot(publicKey)) return;
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
    }
    console.warn(`[wallet] no se pudo fondear ${publicKey.slice(0, 8)}… tras 5 intentos`);
  })();
}
