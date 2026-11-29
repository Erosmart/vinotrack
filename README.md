# vinotrack

Verifiable traceability for wine and olive oil on Stellar. Each batch records
its supply chain with signatures from producers, suppliers and auditors,
viewable through a QR code that includes the EU-required e-label and export
data (VI-1).

**Hash on-chain, data off-chain** — lot data and Merkle roots are anchored on
Stellar; every data point shows its verification level (1–4).

## Docs

| Documento | Contenido |
| --- | --- |
| [`spec técnica.md`](spec%20técnica.md) | **Spec canónica**: modelo de datos, circuito, estados, contrato, API |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Diagrama de arquitectura y principios |
| [`docs/TASKS.md`](docs/TASKS.md) | Tareas en 3 grupos (contract / backend / frontend) |
| [`VinoTraza – Trazabilidad verificable de vinos sobre Stellar.md`](VinoTraza%20–%20Trazabilidad%20verificable%20de%20vinos%20sobre%20Stellar.md) | Documento de negocio (español) |
| [`backend/openapi.yaml`](backend/openapi.yaml) | Spec OpenAPI de la API REST |
| [`docs/ENTREGA-G2-G3.md`](docs/ENTREGA-G2-G3.md) | Estado de entrega G2/G3 y scripts `prepare-testnet`/`check-testnet` |
| [`docs/direcciones/`](docs/direcciones/) | Mesa de diseño estática (5 conceptos; elegida la dirección Herbario) |

## Demo lista para probar — bodega ficticia con anclaje real en testnet

La instancia incluye una bodega de demostración completa (Finca Los Andes —
ficticia) con un lote publicado, toda su cadena de suministro confirmada por
los actores y **27 escrituras reales confirmadas en Stellar testnet**.

**Panel de la bodega** — entrá en `/bodega` con:

```
email:    demo@fincalosandes.test
clave:    demo-vinotrack-2026
```

**Cómo probar el QR con el celular** (dos caminos):

1. **En la home** (`/`): bajá hasta la sección **«Verificá una botella»**,
   tocá *Escanear con cámara* y apuntá a cualquier QR de `demo-fabrica/`
   (o pegá el código a mano, p. ej. `VT-Yhgj-mihpVC7qg`).
2. **Directo por URL**: `/v/VT-Yhgj-mihpVC7qg` es el retrato de la botella 1
   con su recorrido declarado y las confirmaciones de cada actor;
   `/l/L-2026-0001` es la ficha pública completa del lote (e-label UE,
   orígenes, documentos, evidencia testnet verificable en vivo).

Los QR impresos en PNG y la hoja de etiquetas en PDF están en
[`demo-fabrica/`](demo-fabrica/LEEME.md) — imprimirlos o mostrarlos en
pantalla alcanza para probar el escáner.

**Tutoriales en video** — la botella escaneada y la ficha pública incluyen la
sección *«Cómo funciona VinoTrack»* con dos videos grabados sobre esta misma
demo: cómo registrar un lote y cómo confirma la cadena de suministro.

> Todos los datos y documentos de la demo son ficticios; el anclaje en
> Stellar testnet es real y se puede verificar en stellar.expert.

**Vitrina estática** — la home, la botella de muestra y la ficha del lote
se ven SIEMPRE, incluso con la base vacía o la siembra a medio hacer: el
frontend lleva horneada una copia estática de la demo de referencia
(`frontend/src/lib/vitrina/`) cuya evidencia es real — la prueba Merkle
recomputa en el navegador y el anclaje vive en la testnet pública de
Stellar (ledger 5976055). Cuando la instancia siembra su copia viva, los
datos en vivo reemplazan a la vitrina automáticamente.

**Siembra automática** — el servidor siembra la demo solo al arrancar si la
bodega ficticia no existe (`backend/src/services/demo-seed.ts` corre la
fábrica contra su propia API — nada está hardcodeado, todo verifica de
verdad). Es idempotente: con el volumen persistente no vuelve a sembrar.
Para desactivarla: variable de entorno `DEMO_SEED=0`. Requiere
`REGISTRATION_KEY` configurada (la fábrica la usa para el alta de la bodega)
y `STELLAR_G1_CONTRACT_ID` + `PILOT_ADMIN_SECRET` para el anclaje on-chain.

## Estructura

```
contracts/batch_registry/   Soroban (Rust): actores, lotes, eventos, firmas
backend/                    Express + TS + SQLite→Postgres: spec §6
frontend/                   React + Vite: Herbario (panel + /l públicas)
docs/                       Arquitectura y tareas
tests/e2e/                  Suite E2E Playwright del demo Herbario
assets/                     Logos y plantillas QR
```

## Modo app — VINOTRACK_APP=1 (camino integrado G2/G3)

Aplicación multi-tenant: **`/` es el Herbario público** (índice de fichas
publicadas por todas las bodegas) y **`/bodega` (alias `/app`) es el panel
de la bodega** con su catálogo, orígenes, lotes y evidencias. Un solo
proceso Express sirve frontend compilado y API en el mismo origen:

```powershell
# PowerShell — una terminal, desde la raíz del repo
npm --prefix backend run build
npm --prefix frontend run build
cd backend
$env:VINOTRACK_APP="1"; $env:REGISTRATION_KEY="una-clave-larga"
$env:DATABASE_PATH="./vinotrack-app.db"; $env:PORT="3000"
$env:WEB_DIST="..\frontend\dist"; $env:PUBLIC_BASE_URL="http://127.0.0.1:3000"
node dist/index.js
# bash/zsh equivalente:
# VINOTRACK_APP=1 REGISTRATION_KEY=una-clave-larga DATABASE_PATH=./vinotrack-app.db PORT=3000 WEB_DIST=../frontend/dist PUBLIC_BASE_URL=http://127.0.0.1:3000 node dist/index.js
```

- `POST /api/wineries` crea bodega+operador+sesión atómicamente. En modo
  app **exige `REGISTRATION_KEY`** coincidente; en producción también.
  Para desarrollo local sin secreto puede usarse `LOCAL_SIGNUP=1`, que
  solo se acepta en host/origen loopback reales (nunca en producción).
- Sesiones: cookie `vt_session` httpOnly `SameSite=Strict` `Path=/`
  (`Secure` cuando `PUBLIC_BASE_URL` es https), token de 32 bytes, solo
  SHA-256 en DB, 8 h de vida. Login/registro con rate limit por IP.
- Pipeline completo: actores → cepas → SKUs (e-label declarada) →
  cosechas → vinos de origen (mezclas N:M, % enteros suman 100) → lotes
  de embotellado → seriales (`ceil(qty*1.02)`) → cierre con snapshot
  congelado + Merkle → publicación → CSV/PDF/PNG de QR → ficha pública
  `/l/:id` y unidad `/v/:code` con prueba recomputada en el navegador →
  escaneos anónimos con señales de anomalía → retirada (recall).
- Desde el panel se descargan el **snapshot JSON** `{payload,dataHash}`
  y el **handoff G1** `{network:'testnet',function:'register_batch',
  batchId,dataHash,merkleRoot,signed:false}` — datos para `register_batch`
  firmados por fuera; la app nunca envía ni firma transacciones.
- **Evidencia G1 de solo lectura (opcional):** si el servidor define las
  tres variables `STELLAR_G1_CONTRACT_ID` (C…), `STELLAR_G1_WINERY_ID`
  (id interno de UNA bodega) y `STELLAR_G1_WINERY_PUBLIC_KEY` (G…), el
  panel permite registrar un `txHash` Testnet ya existente y las fichas
  públicas muestran "Verificar en Stellar Testnet" — cada consulta lee
  el estado ACTUAL del contrato (`get_batch` simulado). Scripts de
  preparación/verificación manual: `docs/ENTREGA-G2-G3.md`
  (`prepare-testnet`, `check-testnet`). Sin las tres variables todo sigue
  igual y el panel muestra "Pendiente de G1".
- Documentos PDF privados (≤2 MiB, magic `%PDF-`, BLOB en SQLite + hash),
  análisis de laboratorio por vino, eventos declarados nivel 1 con
  revocación append-only, invitaciones de un solo uso (acuse local, **no**
  firma), y `POST .../anchor` que responde siempre `503
  REGISTRY_UNAVAILABLE` — no hay envío on-chain desde la app.
- Producción: exige `PUBLIC_BASE_URL=https://…` + `VINOTRACK_APP=1`; `HOST`
  no-loopback se rechaza sin esa configuración. `WEB_DIST=<ruta absoluta al
  dist>` sirve el frontend compilado en el mismo origen (montado después
  de `/api`, que siempre responde JSON).
- Rutas: `/` Herbario público · `/bodega` y `/app` panel · `/l/:id` ficha ·
  `/v/:code` unidad · `/attest/:token` invitación.
- Variables: `DATABASE_PATH`, `PORT`, `HOST`, `PUBLIC_BASE_URL`,
  `WEB_ORIGIN`, `ALLOWED_ORIGINS`, `REGISTRATION_KEY`, `LOCAL_SIGNUP`,
  `WEB_DIST`, `RATE_LIMIT_LOGIN|REGISTER|SCAN|RECEIPT`,
  `STELLAR_G1_CONTRACT_ID`, `STELLAR_G1_WINERY_ID`,
  `STELLAR_G1_WINERY_PUBLIC_KEY` (las tres o ninguna).
- Tests: `npm --prefix backend test` (vitest) y
  `python tests/e2e/test_app.py` + `python tests/e2e/test_herbario.py`
  (Playwright, cada uno con su servidor y SQLite temporal).

## Quick start — demo Herbario local (secundario, un operador)

Requiere **Node ≥ 24** (`node:sqlite` nativo). Dos procesos, cada uno en su
terminal:

```bash
# 1) backend con la demo activada — http://127.0.0.1:3000
cd backend
HERBARIO_DEMO=1 npm run dev        # bash/zsh
# PowerShell:  $env:HERBARIO_DEMO="1"; npm run dev

# 2) frontend — http://127.0.0.1:5173 (proxy /api → :3000)
cd frontend && npm run dev
```

- Sin `HERBARIO_DEMO=1` el backend **no monta `/api` ni crea la base** —
  solo los stubs de spec. Con la variable siembra dos lotes de ejemplo en
  `backend/vinotrack-herbario-demo.db` (solo si la base está vacía; nunca
  pisa lotes existentes).
- Es un demo **local de un solo operador**: loopback, sin cuentas, sin
  claves, sin anclaje en Stellar. No es una autenticación ni un despliegue.
- El QR de cada ficha codifica `PUBLIC_BASE_URL + /l/:id` — para que el
  enlace abra desde otro dispositivo en tu red, arranca el backend con
  `PUBLIC_BASE_URL=http://<tu-ip-lan>:3000` (o sirve el frontend estático
  accesible y apunta ahí). En loopback basta el default.
- Tests: `npm --prefix backend test` (vitest) y
  `python tests/e2e/test_herbario.py` (E2E aislado, ver `tests/e2e/README.md`).

## Build de producción (contrato + stubs spec)

```bash
# contrato
cd contracts/batch_registry && cargo test && stellar contract build

# backend / frontend (sin demo)
cd backend && npm install && npm run build && npm start        # :3000
cd frontend && npm install && npm run build && npm run preview # :4173
```
