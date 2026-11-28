# frontend/

React + Vite + TypeScript — **Herbario de cepas**: libro de herbario
ampelográfico sobre papel laid (dirección elegida en `docs/direcciones/`).
Sin requests externos en runtime: fuentes y láminas son locales
(`public/fonts`, `public/plates`, ver `CREDITS.md`).

```
src/
├── main.tsx            # router: Frame con Outlet (SPA deep links)
├── herbario.css        # sistema visual: papel/tinta/granate/hoja/siena
├── lib/
│   ├── api.ts          # cliente /api demo tipado (r.ok + ApiError)
│   ├── appApi.ts       # cliente /api modo app (sesión, catálogo,
│   │                   #   pipeline, seriales, docs, eventos, público)
│   ├── hash.ts         # canonical JSON ordinal + SHA-256 (Web Crypto)
│   ├── plates.ts       # metadatos de láminas (Malbec/Chardonnay)
│   ├── types.ts        # LotRow / LotPayload / PublicLot
│   └── freighter.ts    # wrapper Freighter API v3 (sin uso en la demo)
├── components/
│   ├── Frame.tsx       # masthead + nav + colofón (créditos de láminas)
│   ├── Plate.tsx       # lámina + <dialog> zoom con detalles Hoja/Racimo
│   └── Ornaments.tsx   # marca, zarcillo, filetes y rosetas SVG originales
└── pages/
    ├── Home.tsx        # portada a dos páginas + índice de láminas
    ├── Dashboard.tsx   # /bodega — cuaderno de lotes (buscar/filtrar)
    ├── LotNew.tsx      # /lots/new — inscripción validada
    ├── LotDetail.tsx   # /lots/:id — cerrar (2 pasos) → publicar → QR
    ├── PublicPage.tsx  # /l/:lot ficha pública + origen/timeline
    ├── UnitPage.tsx    # /v/:code — unidad: prueba Merkle recomputada
    │                   #   en navegador + escaneo anónimo opt-in
    ├── AppPanel.tsx    # /app — login/alta + panel multi-tenant
    └── Notices.tsx     # /attest/:token y 404 honestos
```

## Arranque (2 comandos)

```bash
# terminal 1 — backend con demo activada
cd ../backend && HERBARIO_DEMO=1 npm run dev      # http://127.0.0.1:3000

# terminal 2 — frontend (proxy /api → :3000)
npm run dev                                        # http://127.0.0.1:5173
```

Para servir el build: `npm run build && npm run preview` (proxy `/api`
incluido; `API_ORIGIN`/`FRONTEND_PORT` configurables).

## Modo app (VINOTRACK_APP=1)

Con el backend en modo app, `/app` muestra el panel de la bodega:
login/alta (la clave de registro solo si el servidor la exige), pestañas
**Lotes** (crear borrador → generar códigos → cerrar → publicar → CSV/QR
PDF → escaneos → retirar), **Catálogo** (actores + SKUs con plantilla
e-label), **Orígenes** (cosecha → vino de origen con mezclas %) y
**Documentos y eventos** (PDF privado ≤2 MiB, eventos nivel 1 con
revocación, invitaciones de un solo uso — acuse local, no firma).

`/v/:code` es ahora una página real: estado de la unidad, prueba Merkle
recomendada con Web Crypto en el navegador y botón de escaneo anónimo.
`/l/:id` muestra además el origen declarado y la línea de tiempo cuando el
lote viene del modo app.

## Notas

- La verificación "Comprobar huella local" recalcula SHA-256 del payload
  canónico **en el navegador** y lo compara con el hash congelado — es
  registro local, no anclaje en Stellar (la UI lo dice explícitamente).
- `/attest/:token` mantiene el aviso honesto (G1 no implementado).
- E2E: `python tests/e2e/test_herbario.py` (ver `tests/e2e/README.md`).
