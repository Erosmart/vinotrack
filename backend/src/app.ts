import express from "express";
import path from "node:path";
import { existsSync } from "node:fs";

// Modos de ejecución (excluyentes, validados ANTES de tocar la base):
//   HERBARIO_DEMO=1  → demo single-operator: semilla + /api demo sin auth
//   VINOTRACK_APP=1  → app multi-tenant: API real bajo /api con sesiones
//   (ninguna)        → solo /health + /api/mode, sin base de datos
// Producción real exige PUBLIC_BASE_URL https:// + VINOTRACK_APP=1.
// NODE_ENV=production endurece las mismas reglas aunque sea loopback
// (un proxy puede terminar TLS delante del proceso).

function modeConfig() {
  const demo = process.env.HERBARIO_DEMO === "1";
  const appMode = process.env.VINOTRACK_APP === "1";
  const prod = process.env.NODE_ENV === "production";
  const publicUrl = process.env.PUBLIC_BASE_URL ?? "";
  const securePublic = publicUrl.startsWith("https://");

  if (demo && appMode)
    throw new Error("HERBARIO_DEMO y VINOTRACK_APP son mutuamente excluyentes");
  if (demo) {
    if (prod)
      throw new Error("HERBARIO_DEMO no está permitido con NODE_ENV=production");
    // el demo jamás se expone fuera de loopback
    const host = process.env.HOST ?? "127.0.0.1";
    if (!["127.0.0.1", "localhost", "::1"].includes(host))
      throw new Error(`HERBARIO_DEMO rechaza HOST=${host} no-loopback`);
  }
  if (appMode) {
    // DB propia del modo app — nunca la del demo Herbario
    if (!process.env.DATABASE_PATH)
      process.env.DATABASE_PATH = "./vinotrack-app.db";
    if (prod && !securePublic)
      throw new Error(
        "producción requiere PUBLIC_BASE_URL=https://… con VINOTRACK_APP=1",
      );
  }
  if (!demo && !appMode && (prod || securePublic)) {
    // health-only nunca sirve datos: prohibido en producción
    if (prod) throw new Error("sin HERBARIO_DEMO ni VINOTRACK_APP no hay API en producción");
  }
  return { demo, appMode, prod, securePublic };
}

export async function createApp() {
  const { demo, appMode, prod, securePublic } = modeConfig();
  const app = express();
  // Confianza en proxy: 0 = req.ip es el socket directo (local/desarrollo).
  // En PaaS detrás de UN proxy TLS (Railway, Fly, Render) TRUST_PROXY_HOPS=1:
  // req.ip pasa a ser la entrada XFF que el edge escribió con la IP real del
  // cliente. Sin esto TODO el tráfico comparte la IP del proxy y los rate
  // limits por IP se convierten en un bucket global — cualquier usuario
  // activo tiraría la verificación pública para todos. Nunca usar `true`:
  // el cliente podría inyectar XFF a la izquierda y evadir los límites.
  const trustHops = Math.max(0, Math.min(5, Number(process.env.TRUST_PROXY_HOPS ?? 0) || 0));
  app.set("trust proxy", trustHops);
  app.use(express.json({ limit: "5mb" }));

  // Cabeceras conservadoras para TODA la API: nada de caché compartida
  // (tokens, PDFs privados, retiradas) ni fuga por Referer.
  app.use("/api", (_req, res, next) => {
    res.set({
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
    });
    next();
  });

  // Endpoint público de modo — el frontend decide qué superficie pintar.
  // g1Configured solo informa si hay credenciales de lectura Testnet
  // (nunca expone las claves: solo un booleano).
  app.get("/api/mode", (_req, res) => {
    const body: Record<string, unknown> = { mode: appMode ? "app" : demo ? "demo" : "none" };
    if (appMode) {
      void Promise.all([
        import("./services/g1.js"),
        import("./services/chain.js"),
        import("./services/wallet.js"),
      ]).then(
        ([{ g1Configured }, { chainWritesEnabled }, { walletKeyConfigured }]) => {
          res.json({
            ...body,
            g1Configured: g1Configured(),
            chainWrites: chainWritesEnabled(),
            walletCustody: walletKeyConfigured(),
          });
        },
      );
      return;
    }
    res.json(body);
  });

  if (demo || appMode) {
    const { db } = await import("./db.js");
    void db;

    if (demo) {
      // DB "mixta" conocida: si ya tiene operadores de la app, el demo
      // no debe montar rutas legacy sin auth sobre datos multi-tenant.
      const { db } = await import("./db.js");
      const ops = db
        .prepare(`SELECT COUNT(*) AS n FROM operator`)
        .get() as { n: number };
      if (ops.n > 0)
        throw new Error(
          "base con operadores VINOTRACK_APP detectada: HERBARIO_DEMO rechazado",
        );
      const { seedDemoIfEmpty } = await import("./demo/seed.js");
      const { herbarioRouter } = await import("./routes/herbario.js");
      const seeded = seedDemoIfEmpty();
      app.use("/api", herbarioRouter);
      app.use("/api", (_req, res) => res.status(404).json({ error: "no encontrado" }));
      console.log(
        `HERBARIO_DEMO=1 — demo Herbario en /api${seeded ? " (semilla escrita)" : ""}`,
      );
    }

    if (appMode) {
      const { authRouter } = await import("./api/auth.js");
      const { catalogRouter } = await import("./api/catalog.js");
      const { lotsRouter } = await import("./api/lots.js");
      const { unitsRouter } = await import("./api/units.js");
      const { eventsRouter, invitationsRouter } = await import("./api/events.js");
      const { publicRouter } = await import("./api/public.js");
      const { createReceiptsRouter } = await import("./api/receipts.js");
      const { ensureCatalogSeeds } = await import("./api/helpers.js");
      ensureCatalogSeeds();

      // Escrituras same-origin: origen exacto permitido (nunca wildcard).
      // En producción el origen válido es SOLO PUBLIC_BASE_URL; en local se
      // aceptan los orígenes de desarrollo loopback.
      const allowedOrigins = (() => {
        const set = new Set<string>();
        const add = (u?: string) => {
          if (!u) return;
          try { set.add(new URL(u).origin); } catch { /* noop */ }
        };
        if (prod) {
          add(process.env.PUBLIC_BASE_URL);
          add(process.env.WEB_ORIGIN);
        } else {
          add(process.env.PUBLIC_BASE_URL);
          add(process.env.WEB_ORIGIN);
          const port = process.env.PORT ?? "3000";
          add(`http://127.0.0.1:${port}`);
          add(`http://localhost:${port}`);
          for (const p of ["5173", "4173"]) {
            add(`http://127.0.0.1:${p}`);
            add(`http://localhost:${p}`);
          }
          for (const o of (process.env.ALLOWED_ORIGINS ?? "").split(",")) add(o.trim());
        }
        for (const o of (process.env.ALLOWED_ORIGINS ?? "").split(",")) add(o.trim());
        return set;
      })();

      app.use("/api", (req, res, next) => {
        if (req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS")
          return next();
        const origin = req.get("origin");
        // JSON obligatorio en TODOS los POST de la API app — incluido el
        // de logout si existiera; DELETE /session (logout) queda exento
        // porque no lleva cuerpo y la cookie es la credencial.
        if (req.method === "POST" && !req.is("application/json"))
          return res.status(415).json({ error: "se requiere application/json" });
        if (origin && !allowedOrigins.has(origin))
          return res.status(403).json({ error: "origen no permitido" });
        if (!origin && req.method !== "DELETE" && req.get("sec-fetch-site") === "cross-site")
          return res.status(403).json({ error: "origen cruzado no permitido" });
        next();
      });

      app.use("/api", authRouter);
      app.use("/api", catalogRouter);
      app.use("/api", lotsRouter);
      app.use("/api", eventsRouter);
      app.use("/api", invitationsRouter);
      app.use("/api", unitsRouter);
      app.use("/api", publicRouter);
      app.use("/api", createReceiptsRouter());
      app.use("/api", (_req, res) => res.status(404).json({ error: "no encontrado" }));
      console.log("VINOTRACK_APP=1 — API multi-tenant en /api");
    }
  }

  app.get("/health", (_req, res) => res.json({ ok: true }));

  // WEB_DIST: front compilado en el MISMO origen, montado el último.
  const webDist = process.env.WEB_DIST;
  if (webDist && existsSync(path.join(webDist, "index.html"))) {
    const dist = path.resolve(webDist);
    app.use(express.static(dist));
    // Fallback SPA SOLO para navegación HTML sin extensión y fuera de
    // /assets — un asset roto recibe 404 real, nunca HTML disfrazado.
    app.get(/^(?!\/api\/).*/, (req, res, next) => {
      const wantsHtml = req.accepts(["html", "json"]) === "html";
      const hasExt = path.extname(req.path) !== "";
      if (!wantsHtml || hasExt || req.path.startsWith("/assets/"))
        return next();
      res.sendFile(path.join(dist, "index.html"));
    });
    app.use((_req, res) => res.status(404).json({ error: "no encontrado" }));
  }

  // Errores de body-parser/Express → JSON uniforme, nunca HTML ni stack.
  // Sin esto un payload grande o malformado devolvía la página de error de
  // Express con internals del proceso.
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
      const e = err as { type?: string; status?: number } | null;
      if (err instanceof SyntaxError || e?.type === "entity.parse.failed")
        return res.status(400).json({ error: "JSON inválido" });
      if (e?.type === "entity.too.large")
        return res.status(413).json({ error: "cuerpo demasiado grande" });
      if (e?.type === "entity.verify.failed" || e?.type === "encoding.unsupported" ||
          e?.type === "charset.unsupported" || e?.type === "request.aborted")
        return res.status(400).json({ error: "solicitud inválida" });
      next(err);
    },
  );
  // catch-all final: cualquier error no manejado responde JSON genérico —
  // el detalle queda en el log del servidor, jamás en la respuesta.
  app.use(
    (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      console.error("error no controlado:", err);
      if (!res.headersSent) res.status(500).json({ error: "error interno" });
    },
  );

  return app;
}
