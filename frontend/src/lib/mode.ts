// Modo de ejecución del backend: 'demo' (Herbario) | 'app' (multi-bodega)
// | 'none' (solo health). Se consulta una vez por carga de página.
// Si la consulta FALLA no se asume demo: el error sube y la UI muestra
// reintento explícito (nunca renderiza la superficie equivocada).
export type AppMode = "demo" | "app" | "none";

export interface ModeInfo {
  mode: AppMode;
  // true solo si el servidor tiene las 3 variables G1 válidas —
  // jamás expone contrato/cuenta, solo el booleano.
  g1Configured: boolean;
  // true si el pipeline de escritura on-chain en Stellar testnet está activo.
  chainWrites: boolean;
}

let cached: Promise<ModeInfo> | null = null;

export function modeInfo(): Promise<ModeInfo> {
  if (!cached) {
    const p = fetch("/api/mode", { headers: { accept: "application/json" } })
      .then((r) => {
        if (!r.ok) throw new Error(`modo ${r.status}`);
        return r.json() as Promise<{ mode?: string; g1Configured?: boolean; chainWrites?: boolean }>;
      })
      .then((j): ModeInfo => ({
        mode: j?.mode === "app" || j?.mode === "none" ? (j.mode as AppMode) : "demo",
        g1Configured: j?.g1Configured === true,
        chainWrites: j?.chainWrites === true,
      }))
      .catch((e) => {
        cached = null; // el próximo intento reintenta de verdad
        throw e;
      });
    cached = p;
  }
  return cached;
}

export async function appMode(): Promise<AppMode> {
  return (await modeInfo()).mode;
}

export async function g1Configured(): Promise<boolean> {
  return (await modeInfo()).g1Configured;
}

export async function chainWritesEnabled(): Promise<boolean> {
  return (await modeInfo()).chainWrites;
}
