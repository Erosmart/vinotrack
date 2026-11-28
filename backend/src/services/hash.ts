import { createHash } from "node:crypto";

// SPEC §8 — canonical JSON → sha256. Must match what the frontend re-hashes.
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      // Orden ordinal por unidad de código — NO localeCompare: el hash
      // firmado debe ser idéntico en cualquier runtime/locale.
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export function payloadHash(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value), "utf8").digest("hex");
}

export function fileHash(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}
