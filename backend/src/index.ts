import { createApp } from "./app.js";

// Config antes de crear la app: createApp valida modos/flags y decide
// la base de datos; aquí solo se resuelve bind y puerto.
const port = Number(process.env.PORT ?? 3000);

// Bind: loopback siempre; HOST explícito solo en modo app con
// configuración segura (PUBLIC_BASE_URL https). app.ts ya rechazó las
// combinaciones inválidas de flags; aquí se valida el socket.
const hostEnv = process.env.HOST;
let host = "127.0.0.1";
if (hostEnv && hostEnv !== "127.0.0.1" && hostEnv !== "localhost" && hostEnv !== "::1") {
  const secure = (process.env.PUBLIC_BASE_URL ?? "").startsWith("https://");
  if (process.env.VINOTRACK_APP === "1" && secure) {
    host = hostEnv; // deploy real: HTTPS obligatorio
  } else {
    console.error(
      `HOST=${hostEnv} rechazado: se requiere VINOTRACK_APP=1 y PUBLIC_BASE_URL https://`,
    );
    process.exit(1);
  }
}

const app = await createApp();

// limpieza periódica de sesiones expiradas (no-op fuera del modo app/demo)
if (process.env.VINOTRACK_APP === "1" || process.env.HERBARIO_DEMO === "1") {
  const { startSessionSweeper } = await import("./services/auth.js");
  startSessionSweeper();
}
// worker de escrituras on-chain (no-op si falta contrato o admin secret)
if (process.env.VINOTRACK_APP === "1") {
  const { startChainWorker } = await import("./services/chain.js");
  startChainWorker();
}

app.listen(port, host, () => {
  console.log(`vinotrack-backend listening on http://${host}:${port}`);
  // diagnóstico operativo adelantado: sin clave maestra en producción el
  // alta de bodegas (incluida la siembra demo) falla recién en el primer
  // signup con un 500 opaco — mejor avisar fuerte desde el arranque.
  if (process.env.VINOTRACK_APP === "1") {
    void import("./services/wallet.js").then(({ walletKeyConfigured }) => {
      if (!walletKeyConfigured()) {
        console.error(
          "⚠ VINOTRACK_WALLET_KEY ausente o inválida en producción — el registro " +
            "de bodegas y la siembra demo van a fallar hasta configurarla (32 bytes en hex).",
        );
      }
    });
  }
  // semilla de la demo (no-op si ya existe o DEMO_SEED=0): corre en segundo
  // plano contra la API loopback una vez que el socket ya está escuchando.
  void import("./services/demo-seed.js").then((m) => m.maybeSeedDemo(port));
});
