import { Router } from "express";

// Spec §6 — rutas públicas del QR. SIN tracking en estas respuestas
// (Reg. (UE) 2021/2117); los escaneos van a POST /v/:code/scan.
export const publicRouter = Router();

// Opción A — QR por lote
publicRouter.get("/l/:lot", (_req, res) => {
  // TODO: payload público del lote (producto, cadena+niveles, docs, e-label)
  res.status(501).json({ error: "not implemented" });
});

// Opción B — código único por botella
publicRouter.get("/v/:code", (_req, res) => {
  // TODO: unit + lot + autenticidad (primer escaneo / N escaneos / anulado)
  // + prueba de Merkle del código
  res.status(501).json({ error: "not implemented" });
});

publicRouter.get("/v/:code/verify", (_req, res) => {
  // TODO: re-hash datos mostrados + prueba Merkle vs raíz on-chain
  // → { verified, txUrl (Stellar Expert) }
  res.status(501).json({ error: "not implemented" });
});

publicRouter.post("/v/:code/scan", (_req, res) => {
  // TODO: scan_event (país aprox, device) → unit.state=scanned/opened
  // → detección de clones (geo incompatible / re-escaneo de opened)
  res.status(501).json({ error: "not implemented" });
});
