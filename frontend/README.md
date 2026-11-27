# frontend/

React + Vite. Spec: `spec técnica.md` §2 paso 10 y §6, tareas en
`docs/TASKS.md` Group 3.

```
src/pages/
├── Dashboard.tsx   # panel bodega: lotes, estados, alertas
├── LotNew.tsx      # wizard de embotellado (spec §2 paso 5)
├── LotDetail.tsx   # códigos → cierre → anclaje → exportación
├── Attest.tsx      # portal de firma de terceros (Freighter/custodia)
└── PublicPage.tsx  # QR público /l/:lot y /v/:code (mobile-first)
```

```bash
npm install && npm run dev   # :5173, proxy a :3000
```
