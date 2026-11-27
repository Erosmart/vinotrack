# backend/

Express + TypeScript + SQLite (dev → Postgres prod). Spec: `spec técnica.md` §6,
rutas en `openapi.yaml`, tareas en `docs/TASKS.md` Group 2.

```
src/
├── index.ts          # app + mounting
├── db.ts             # schema SQLite (spec §1: 3 niveles de producto)
├── routes/           # catalog, lots, events, public (/l /v — sin tracking)
└── services/         # stellar (fee-bump), hash (canonical JSON), merkle,
                      # codes (QR serializados), elabel, qr
```

```bash
npm install && npm run dev   # :3000
```
