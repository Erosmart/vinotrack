import { Router } from "express";

// Spec §6 — altas de catálogo y actores
export const catalogRouter = Router();

catalogRouter.post("/wineries", (_req, res) => {
  // TODO: crear bodega + cuenta Stellar custodiada (spec §2 paso 1)
  res.status(501).json({ error: "not implemented" });
});

catalogRouter.post("/actors", (_req, res) => {
  // TODO: finca/proveedor/lab/auditor/importador → register_actor on-chain
  res.status(501).json({ error: "not implemented" });
});

catalogRouter.get("/cepas", (_req, res) => {
  // TODO: catálogo cerrado de varietales (spec §2 paso 2)
  res.status(501).json({ error: "not implemented" });
});

catalogRouter.post("/products", (_req, res) => {
  // TODO: SKU — composición por cepas, formato, IG, plantilla e-label
  res.status(501).json({ error: "not implemented" });
});
