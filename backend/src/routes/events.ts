import { Router } from "express";

// Spec §6 — eventos de cadena y firmas de terceros
export const eventsRouter = Router();

eventsRouter.post("/", (_req, res) => {
  // TODO: event_hash = sha256(canonical_json) → add_event on-chain → insert
  res.status(501).json({ error: "not implemented" });
});

eventsRouter.post("/:id/attest", (_req, res) => {
  // TODO: tx firmada por el tercero (cuenta propia o custodiada) → attest →
  // recomputar level del evento (3 proveedor / 4 lab-auditor)
  res.status(501).json({ error: "not implemented" });
});

eventsRouter.post("/:id/revoke", (_req, res) => {
  // TODO: revoke on-chain → event.revoked=1 o lot.state=recalled
  res.status(501).json({ error: "not implemented" });
});
