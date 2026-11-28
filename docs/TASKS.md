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
[`docs/G1_SMART_CONTRACT.md`](G1_SMART_CONTRACT.md). La ABI MVP ya está
implementada y verificada localmente; cualquier cambio posterior exige redeploy
porque el contrato es inmutable.

- [x] `register_actor(actor, role)` — admin+actor; roles Winery/Farm/Supplier/Lab/Auditor/Importer
- [x] `propose_admin` / `accept_admin` — rotación admin en dos pasos
- [x] `register_batch(batch_id, data_hash, merkle_root, winery)` — winery activa → `Anchored`
- [x] `add_event(batch_id, event_hash, kind, doc_hash, author)` — `EventKind` enum + nivel inicial 1/2
- [x] `attest(batch_id, event_hash, actor)` — matriz exacta `EventKind × ActorRole`
- [x] `revoke(batch_id, event_hash, caller)` — winery/admin; separado de `recall_batch`
- [x] `revoke_attestation(batch_id, event_hash, actor, caller)` — revocación y recálculo de nivel
- [x] `recall_batch(batch_id, caller)` — winery/admin → `Recalled`
- [x] `set_unit_state(code_hash, state, operator)` — `Opened`/`Voided` terminales
- [x] Reads: `get_batch`, `get_event` compuesto, `get_event_count`, `get_events` paginado, `get_unit` como `Option`
- [x] Estados on-chain: lote `Anchored/Exported/Recalled`; unidad sin `Generated` on-chain (`None` = Merkle-only)
- [x] Tests nativos (17/17), `fmt`, `clippy`, build WASM
- [ ] Deploy Testnet + smoke test on-chain → `contracts/DEPLOYMENTS.md`

## Group 2 — Backend (`backend/`, Express + TS + SQLite→Postgres)

Estado del **modo multibodega** (`VINOTRACK_APP=1`); rutas HTTP bajo `/api` implementadas en `backend/src/api/`. La demo anterior de un operador es un modo separado. `[x]` significa comportamiento implementado; las líneas parciales explicitan lo que falta. No es una certificación de producción.

- [x] Altas validadas con Zod: bodegas, actores, catálogo de cepas y SKU con plantilla nutricional.
- [x] Cosecha → vino (mezcla N:M con porcentajes) → embotellado; aislamiento por bodega.
- [x] Número de lote para ficha, QR y hoja imprimible. Impresión y prueba en una botella física quedan como aceptación manual.
- [ ] Análisis: PDF privado → SHA-256 y asociación al vino implementados. Falta anclar `add_event` con G1.
- [x] Códigos impredecibles, cantidad planificada + 2 %, sin regeneración al repetir.
- [x] Cierre: cantidad real, activación/anulación de unidades y snapshot con huella congelada.
- [ ] Anclaje desde la aplicación: traspaso de hashes y herramientas de Testnet disponibles. Faltan firma/envío integrado, patrocinio, reconciliación de envío y prueba con el contrato real de G1.
- [x] Raíz y prueba Merkle por código, verificación local independiente. Raíz local no equivale a raíz en Stellar.
- [x] Construcción de etiqueta con la plantilla del SKU y nutrición final del lote; no es aval de cumplimiento legal.
- [ ] Eventos, invitación de un uso, acuse y revocación **locales** implementados. Faltan firma del tercero, niveles 3/4 y revocación en el contrato.
- [x] Ficha pública, consulta de unidad, verificación local y escaneo por POST separado; ningún escaneo al abrir la etiqueta.
- [x] Señales por países declarados incompatibles y relectura de unidad abierta. Son alertas, no prueba de fraude; `opened` permanece terminal.
- [x] Sesión de operador, autorización por bodega y tokens de invitación con expiración.
- [ ] Documentos privados en SQLite, con descarga restringida al dueño. S3 y operación de producción pendientes.

## Group 3 — Frontend (`frontend/`, React + Vite)

- [ ] Panel operativo con estados y consulta de escaneos/anomalías. Falta el indicador agregado de nivel medio respaldado por evidencias externas.
- [x] Alta de bodega, actores, invitaciones por evento y SKU con plantilla de etiqueta editable.
- [ ] El formulario cubre SKU, vinos y porcentajes, cantidad, fecha y añada. No es todavía el asistente completo de materiales secos y correcciones de la spec.
- [ ] Gestión de códigos, cierre en dos pasos, publicación local, retiro y descarga QR/CSV/PDF operativos. Faltan liquidar el paso de red y completar el flujo de exportación comercial.
- [ ] Portal público de invitación: lectura y acuse sin wallet implementados. No confundir el acuse con firma de Freighter/custodia.
- [ ] Fichas por lote y botella, etiqueta, procedencia declarada y pruebas locales implementadas. Niveles independientes y recorrido validado en Stellar pendientes de G1.
- [x] Escaneo voluntario en una acción separada de la lectura de la e-label, sin IP ni dispositivo en el registro.
- [ ] Layout móvil y hoja QR listos; la interfaz de la etiqueta ofrece ES/EN/IT/FR/PT/DE. No están traducidos todo el panel ni los textos libres de ingredientes y alérgenos.

Ver la [entrega y los criterios para G1](ENTREGA-G2-G3.md), la [matriz objetivo](PRUEBAS-HACKATON.md) y las suites reales en [`tests/e2e`](../tests/e2e/).

## Post-MVP (referencia)

- NFC / código oculto bajo cápsula (tiers anti-fraude spec VinoTraza)
- Auditorías con vencimiento on-chain; sello propio
- Tokenización de barricas, pagos USDC, analytics, club consumidor, aceite
