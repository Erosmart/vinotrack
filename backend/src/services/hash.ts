import { createHash } from "node:crypto";

/**
 * Locale-independent UTF-16 code-unit comparator (RFC 8785 / JCS key ordering).
 */
function compareCodeUnits(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function serializeCanonical(value: unknown, ancestors: Set<object>): string {
  if (value === null) {
    return "null";
  }

  switch (typeof value) {
    case "boolean":
      return value ? "true" : "false";
    case "number":
      if (!Number.isFinite(value)) {
        throw new TypeError(`Cannot serialize non-finite number in canonical JSON: ${String(value)}`);
      }
      return JSON.stringify(value);
    case "string":
      return JSON.stringify(value);
    case "undefined":
      throw new TypeError("Cannot serialize undefined in canonical JSON");
    case "bigint":
    case "function":
    case "symbol":
      throw new TypeError(`Cannot serialize unsupported ${typeof value} value in canonical JSON`);
    case "object":
      break;
    default:
      throw new TypeError(`Cannot serialize unsupported value in canonical JSON`);
  }

  if (Array.isArray(value)) {
    if (ancestors.has(value)) {
      throw new TypeError("Cannot serialize circular array in canonical JSON");
    }
    ancestors.add(value);
    try {
      const items: string[] = new Array(value.length);
      for (let i = 0; i < value.length; i++) {
        if (!(i in value) || value[i] === undefined) {
          throw new TypeError(`Cannot serialize undefined array element at index ${i} in canonical JSON`);
        }
        items[i] = serializeCanonical(value[i], ancestors);
      }
      return `[${items.join(",")}]`;
    } finally {
      ancestors.delete(value);
    }
  }

  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    throw new TypeError(
      `Cannot serialize non-plain object (${Object.prototype.toString.call(value)}) in canonical JSON`,
    );
  }

  const enumerableSymbols = Object.getOwnPropertySymbols(value).filter((sym) =>
    Object.prototype.propertyIsEnumerable.call(value, sym),
  );
  if (enumerableSymbols.length > 0) {
    throw new TypeError("Cannot serialize object with enumerable symbol keys in canonical JSON");
  }

  if (ancestors.has(value)) {
    throw new TypeError("Cannot serialize circular object in canonical JSON");
  }
  ancestors.add(value);
  try {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort(compareCodeUnits);
    const parts: string[] = [];
    for (const key of keys) {
      const propValue = record[key];
      if (propValue === undefined) {
        continue;
      }
      parts.push(`${JSON.stringify(key)}:${serializeCanonical(propValue, ancestors)}`);
    }
    return `{${parts.join(",")}}`;
  } finally {
    ancestors.delete(value);
  }
}

/**
 * Deterministic canonical JSON serialization (spec §8, §14).
 *
 * Conventions:
 * - Object keys sorted by UTF-16 code-unit order (`a < b`), locale-independent.
 * - No insignificant whitespace.
 * - `undefined` object properties are omitted; `undefined` at top level or in arrays throws `TypeError`.
 * - Non-finite numbers (`NaN`, `Infinity`, `-Infinity`), `bigint`, `function`, `symbol`,
 *   non-plain objects, and circular references throw `TypeError`.
 * - Standard `JSON.stringify` escaping and finite number formatting.
 */
export function canonicalJson(value: unknown): string {
  return serializeCanonical(value, new Set<object>());
}

/**
 * Lowercase hex SHA-256 of canonical UTF-8 JSON.
 */
export function payloadHash(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

/**
 * Lowercase hex SHA-256 of exact file bytes.
 */
export function fileHash(buf: Buffer | Uint8Array): string {
  return createHash("sha256").update(buf).digest("hex");
}

/**
 * batchId on-chain de G1 para un lote: SHA-256 de la cuenta Stellar de la
 * bodega y el id legible UTF-8 (sin dominio Merkle). Es la derivación que
 * fija docs/vector-lote-v1.json y la que verifica expectedBatch al leer
 * register_batch en Testnet.
 *
 * El namespace por bodega es necesario porque el id de lote es un contador
 * LOCAL de cada bodega (L-2026-0001): sin la cuenta en la derivación, dos
 * bodegas con la misma numeración colisionarían en el keyspace global del
 * contrato y la segunda jamás podría registrar su batch.
 *
 * NO usar codeHash/leafHash aquí: esos llevan el prefijo de dominio 0x00 del
 * árbol de Merkle de unidades y producen un batchId distinto que jamás
 * coincidiría con la evidencia registrada on-chain.
 */
export function batchIdHash(wineryPubKey: string, lotId: string): string {
  return createHash("sha256").update(`${wineryPubKey}:${lotId}`, "utf8").digest("hex");
}
