import { Router } from "express";

// Spec §6 — pipeline de lotes: cosecha → vino → embotellado
export const lotsRouter = Router();

lotsRouter.post("/harvest-lots", (_req, res) => {
  // TODO: entrega de uva (finca, cepa, kg, fecha, Brix) → harvest_lot
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.post("/wine-lots", (_req, res) => {
  // TODO: mezcla N:M de cosechas con % + insumos/crianza → wine_lot
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.post("/wine-lots/:id/analysis", (_req, res) => {
  // TODO: análisis lab/INV → guardar PDF → doc_hash → add_event on-chain
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.post("/bottling-lots", (_req, res) => {
  // TODO: crear lote L-AAAA-NNNN (producto + wine_lots + cantidad) → state=draft
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.post("/bottling-lots/:id/codes", (_req, res) => {
  // TODO: generar códigos únicos aleatorios (qty + 2% margen) → state=generated
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.post("/bottling-lots/:id/close", (_req, res) => {
  // TODO: cantidad real → códigos usados=active, sobrantes=voided → state=closed
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.post("/bottling-lots/:id/anchor", (_req, res) => {
  // TODO: data_hash + merkle_root → register_batch on-chain → state=anchored
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.get("/bottling-lots/:id", (_req, res) => {
  // TODO: vista completa — cosechas, eventos, docs, niveles, unidades
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.get("/bottling-lots/:id/elabel", (_req, res) => {
  // TODO: e-label UE desde plantilla del producto + datos finales del lote
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.get("/bottling-lots/:id/qr", (_req, res) => {
  // TODO: QR por lote (/l/:lot) o mapa de códigos (/v/:code)
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.get("/bottling-lots/:id/qr.pdf", (_req, res) => {
  // TODO: hoja imprimible de etiquetas/stickers
  res.status(501).json({ error: "not implemented" });
});

lotsRouter.get("/bottling-lots/:id/codes.csv", (_req, res) => {
  // TODO: export para imprenta de datos variables (rollo pre-serializado)
  res.status(501).json({ error: "not implemented" });
});
