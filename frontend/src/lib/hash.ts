// Re-hash local del payload público — debe coincidir con
// backend/src/services/hash.ts: canonical JSON (claves ordenadas de
// forma ordinal, recursivo, UTF-8) → SHA-256 hex vía Web Crypto.
// NO es un anclaje: registry:'local' lo declara la API.

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value);
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface HashCheck {
  ok: boolean;
  computed: string;
}

export async function checkPayloadHash(
  payload: unknown,
  expected: string,
): Promise<HashCheck> {
  const computed = await sha256Hex(canonicalJson(payload));
  return { ok: computed === expected.toLowerCase(), computed };
}
