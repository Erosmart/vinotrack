import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "../db.js";

// ---------------------------------------------------------------------------
// Semilla de demo al arranque — la instancia siempre nace con la bodega
// ficticia de demostración (Finca Los Andes) y su lote publicado, para que
// el herbario público, la botella escaneada y la ficha muestren el recorrido
// completo sin intervención manual.
//
// NO es datos hardcodeados: corre la fábrica de demo contra la API pública
// del propio servidor (loopback), así todo lo que se ve es real — el lote se
// cierra con su snapshot congelado, las escrituras se anclan on-chain desde
// este mismo proceso y las verificaciones computan de verdad.
//
// Idempotente: si ya existe el operador demo, no hace nada (el volumen
// persiste entre deploys; si se pierde, vuelve a sembrar solo).
// DEMO_SEED=0 lo desactiva explícitamente.
// ---------------------------------------------------------------------------

const DEMO_EMAIL = process.env.VT_DEMO_EMAIL ?? "demo@fincalosandes.test";

export function maybeSeedDemo(port: number): void {
  if (process.env.VINOTRACK_APP !== "1") return;
  if ((process.env.DEMO_SEED ?? "1") === "0") return;

  const exists = db
    .prepare(`SELECT 1 FROM operator WHERE email = ?`)
    .get(DEMO_EMAIL);
  if (exists) {
    console.log("[demo-seed] la bodega demo ya existe — nada que sembrar");
    return;
  }

  const script = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../../scripts/fabrica-demo.mjs",
  );
  const dataDir = path.dirname(process.env.DATABASE_PATH ?? "./vinotrack-app.db");
  const env = {
    ...process.env,
    VT_API: `http://127.0.0.1:${port}`,
    VT_OUT: path.join(dataDir, "demo-fabrica"),
  };

  console.log("[demo-seed] sembrando la bodega de demostración contra la API local…");
  const child = spawn(process.execPath, [script], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk: Buffer) => {
    for (const line of chunk.toString("utf8").split("\n")) {
      if (line.trim()) console.log(`[demo-seed] ${line.trim()}`);
    }
  });
  child.stderr.on("data", (chunk: Buffer) => {
    for (const line of chunk.toString("utf8").split("\n")) {
      if (line.trim()) console.error(`[demo-seed] ${line.trim()}`);
    }
  });
  child.on("error", (err) => console.error(`[demo-seed] no se pudo lanzar la fábrica: ${err.message}`));
  child.on("exit", (code) => {
    if (code === 0) {
      console.log("[demo-seed] demo sembrada — las escrituras on-chain confirman en los próximos minutos");
    } else {
      console.error(`[demo-seed] la fábrica salió con código ${code} — la demo puede quedar incompleta`);
    }
  });
}
