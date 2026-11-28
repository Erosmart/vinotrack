# Vinotrack — Task Breakdown

Spec canónica: `spec técnica.md`. Trabajo dividido en 3 grupos paralelos;
dentro de cada uno, el orden sigue el "Orden de desarrollo sugerido" (spec §5):

1. Modelo de datos + panel (bodega, producto, lote de embotellado)
2. Página pública QR por lote + e-label UE
3. Anclaje del hash del lote en Stellar (testnet)
4. Códigos únicos por botella + export imprenta + Merkle
5. Invitación y firma de proveedores (nivel 3)
6. Labs/auditores (nivel 4) + anti-clone + retiro de lotes

## Group 1 — Smart Contract (Soroban, `contracts/batch_registry`)

Blueprint detallado, decisiones de diseño y criterios de aceptación:
[`docs/G1_SMART_CONTRACT.md`](G1_SMART_CONTRACT.md). Validar esa estructura
antes de implementar la ABI final.

- [ ] `register_actor(address, role)` — bodega/finca/lab/auditor/importador
- [ ] `register_batch(batch_id, data_hash, merkle_root)` — firma bodega → `anchored`
- [ ] `add_event(batch_id, event_hash, kind)` — eventos de cualquier etapa
- [ ] `attest(batch_id, event_hash, actor)` — sube `level` (cap por etapa)
- [ ] `revoke(batch_id, event_hash)` — anula cert / lote → `recalled`
- [ ] `set_unit_state(code_hash, state)` — `opened` irreversible
- [ ] Reads: `get_batch`, `get_events`, `get_unit`
- [ ] Estados spec §3: lote draft→…→exported/recalled; unidad generated→…→opened
- [ ] Tests (testutils) + deploy Testnet → `contracts/DEPLOYMENTS.md`

## Group 2 — Backend (`backend/`, Express + TS + SQLite→Postgres)

- [ ] Schemas zod + handlers de `routes/catalog.ts` (wineries, actors, cepas, products)
- [ ] `routes/lots.ts`: harvest_lot → wine_lot (mezcla N:M con %) → bottling_lot
- [ ] Nº de lote `L-AAAA-NNNN` (codes.ts) impreso en botella
- [ ] `POST /wine-lots/:id/analysis` — PDF → `doc_hash` → `add_event`
- [ ] `POST /bottling-lots/:id/codes` — códigos aleatorios (qty+2%), `generated`
- [ ] `POST /bottling-lots/:id/close` — qty real → active/voided → `closed`
- [ ] `POST /bottling-lots/:id/anchor` — `data_hash`+`merkle_root` → `register_batch`
- [ ] `services/merkle.ts` — raíz + proofs por código (verify en público)
- [ ] `services/elabel.ts` — e-label UE desde plantilla SKU + datos del lote
- [ ] `routes/events.ts` — `attest` (tx firmada, fee-bump) / `revoke`
- [ ] `routes/public.ts` — `/l/:lot`, `/v/:code`, `/verify`, `/scan` (sin tracking)
- [ ] Anti-clone: escaneos geo-incompatibles / re-scan de `opened` → `suspicious`
- [ ] Auth panel + tokens de invitación para actores
- [ ] Storage docs: local dev → S3-compatible prod

## Group 3 — Frontend (`frontend/`, React + Vite)

- [ ] Dashboard: lotes por estado, nivel promedio, alertas de escaneos
- [ ] Altas: bodega, actores (invitación), producto/SKU con plantilla e-label
- [ ] `LotNew` — wizard spec §2 paso 5 (producto→vino+ %→cantidad→fecha/añada/nutrición/materiales)
- [ ] `LotDetail` — acciones por estado: códigos → cierre → anclaje → exportación;
      descarga QR/CSV/PDF; historial de correcciones
- [ ] `Attest` — portal terceros: revisa evento, firma (Freighter o custodia)
- [ ] `PublicPage` — orden spec §2 paso 10: autenticidad → e-label (idioma
      navegador, aislada) → producto → cadena 1–4 → "Verificar en Stellar"
- [ ] Reporte de scan fire-and-forget FUERA de la sección e-label
- [ ] i18n ES/EN/IT/FR/PT/DE · mobile-first · hoja QR → imprenta

## Post-MVP (referencia)

- NFC / código oculto bajo cápsula (tiers anti-fraude spec VinoTraza)
- Auditorías con vencimiento on-chain; sello propio
- Tokenización de barricas, pagos USDC, analytics, club consumidor, aceite
