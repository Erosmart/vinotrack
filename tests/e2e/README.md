# tests/e2e — suite E2E del Herbario demo

Playwright (Python) contra los builds reales de `backend/dist` y
`frontend/dist`. **Aislada**: levanta sus propios servidores en puertos
propios (`127.0.0.1:3210` API, `127.0.0.1:5299` web) con una base SQLite
temporal — nunca toca `vinotrack-herbario-demo.db` del preview ni siembra
nada fuera del temporal.

## Preparación (una vez)

```bash
pip install -r tests/e2e/requirements.txt
python -m playwright install chromium
```

## Ejecutar (desde la raíz del repo)

```bash
npm --prefix backend run build
npm --prefix frontend run build
python tests/e2e/test_herbario.py
```

Salida: `PASS`/`FAIL` por caso y resumen `checks: N fails: M`
(código 0 solo si todo pasa). Cubre: arte hero (`naturalWidth>0`), zoom de
lámina por teclado (abrir/Escape/foco), búsqueda del índice, ficha pública
Malbec con e-label/Sulfitos, verificación de huella dorada y payload
alterado (mismatch), ciclo completo de lote (crear → bloquear qty inválida
→ draft no público → cierre con confirmación → reintento idempotente 200 →
cantidad distinta 409 → publicar → ficha pública + QR PNG → recarga
persiste), rutas honestas (/l desconocido, /v, /attest, 404), overflow y
consolución limpia en 1440 y 375.

Los casos de API (hash dorado, ciclo de vida, guarda de origen) también
están en `backend/src/demo/herbario.test.ts` (`npm --prefix backend test`).
