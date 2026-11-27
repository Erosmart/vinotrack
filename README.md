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

## Estructura

```
contracts/batch_registry/   Soroban (Rust): actores, lotes, eventos, firmas
backend/                    Express + TS + SQLite→Postgres: spec §6
frontend/                   React + Vite: panel bodega + páginas /l /v
docs/                       Arquitectura y tareas
assets/                     Logos y plantillas QR
```

## Quick start

```bash
# contrato
cd contracts/batch_registry && cargo test && stellar contract build

# backend
cd backend && npm install && npm run dev     # :3000

# frontend
cd frontend && npm install && npm run dev    # :5173
```
