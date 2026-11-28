# E2E del Herbario demo — requiere Python + Playwright:
#   pip install -r tests/e2e/requirements.txt
#   python -m playwright install chromium   # solo la primera vez
#
# Levanta sus propios servidores con base SQLite AISLADA en un temporal
# (nunca toca vinotrack-herbario-demo.db del preview):
#   backend  node dist/index.js  -> http://127.0.0.1:3210  (HERBARIO_DEMO=1)
#   frontend vite preview        -> http://127.0.0.1:5299  (API_ORIGIN=3210)
#
# Uso (desde la raíz del repo):
#   npm --prefix backend run build
#   npm --prefix frontend run build
#   python tests/e2e/test_herbario.py
#
# Sale con código 0 si todo pasa; imprime PASS/FAIL por caso.
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"

API_PORT = 3210
WEB_PORT = 5299
API = f"http://127.0.0.1:{API_PORT}"
WEB = f"http://127.0.0.1:{WEB_PORT}"
GOLDEN_HASH = "bcba3e6be83c4e53aa476f0d53185b4b2c2c4288217c53afab69065324b3e737"

CHECKS = []
FAILS = []


def ok(name, cond, extra=""):
    CHECKS.append(name)
    if cond:
        print(f"  PASS {name}")
    else:
        FAILS.append(name)
        print(f"  FAIL {name} {extra}")


def port_free(port):
    """True si el puerto está libre. La suite es FAIL-CLOSED: nunca debe
    reutilizar ni mutar un servidor ajeno que ya ocupe el puerto."""
    s = socket.socket()
    s.settimeout(0.5)
    try:
        s.connect(("127.0.0.1", port))
        return False
    except OSError:
        return True
    finally:
        s.close()


def wait_http(url, timeout=40):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            with urllib.request.urlopen(url, timeout=2) as r:
                if r.status == 200:
                    return True
        except Exception:
            pass
        time.sleep(0.4)
    return False


def start_servers(tmpdb):
    env = dict(os.environ)
    env.update(
        {
            "DATABASE_PATH": str(tmpdb),
            "HERBARIO_DEMO": "1",
            "PORT": str(API_PORT),
            "PUBLIC_BASE_URL": WEB,
            "ALLOWED_ORIGINS": f"{WEB},http://localhost:{WEB_PORT}",
            "API_ORIGIN": API,
        }
    )
    node = shutil.which("node") or "node"
    be_log = open(Path(tempfile.mkdtemp(prefix="vt-be-log-")) / "be.log", "wb")
    fe_log = open(Path(tempfile.mkdtemp(prefix="vt-fe-log-")) / "fe.log", "wb")
    be = subprocess.Popen(
        [node, "dist/index.js"], cwd=BACKEND_DIR, env=env,
        stdout=be_log, stderr=subprocess.STDOUT,
    )
    fe_env = dict(env)
    fe_env["FRONTEND_PORT"] = str(WEB_PORT)
    fe = subprocess.Popen(
        [node, "node_modules/vite/bin/vite.js", "preview",
         "--port", str(WEB_PORT), "--strictPort"],
        cwd=FRONTEND_DIR, env=fe_env,
        stdout=fe_log, stderr=subprocess.STDOUT,
    )
    return be, fe, (be_log, fe_log)


def main():
    from playwright.sync_api import sync_playwright

    if not (BACKEND_DIR / "dist" / "index.js").exists():
        print("Falta build del backend: npm --prefix backend run build")
        return 2
    if not (FRONTEND_DIR / "dist" / "index.html").exists():
        print("Falta build del frontend: npm --prefix frontend run build")
        return 2

    tmpdir = tempfile.mkdtemp(prefix="vinotrack-e2e-")
    tmpdb = Path(tmpdir) / "e2e.db"

    # FAIL-CLOSED: si algo ya ocupa los puertos fijos, abortar sin tocarlo.
    busy = [p for p in (API_PORT, WEB_PORT) if not port_free(p)]
    if busy:
        print(f"FAIL-CLOSED: puertos ocupados {busy} — no se reutiliza ni "
              f"se muta un servidor ajeno")
        return 2

    # El detector debe reconocer un puerto ocupado (prueba de solo lectura).
    probe = socket.socket()
    probe.bind(("127.0.0.1", API_PORT))
    probe.listen(1)
    try:
        ok("puertos: detector reconoce puerto ocupado", not port_free(API_PORT))
    finally:
        probe.close()
    ok("puertos: detector libera tras cerrar", port_free(API_PORT))

    be, fe, logs = start_servers(tmpdb)
    try:
        # procesos propios deben seguir vivos tras el arranque
        def procs_ok():
            return be.poll() is None and fe.poll() is None
        if not wait_http(f"{API}/health") or not procs_ok():
            print("backend no arrancó"); return 2
        if not wait_http(WEB + "/") or not procs_ok():
            print("frontend no arrancó"); return 2

        console_errors = []
        failed_assets = []

        def watch(page):
            # Los 404 de /api/* son respuestas honesto-esperadas de la app
            # (borrador sin ficha, lote desconocido): no son fallos de UI.
            # Sí lo son errores JS y assets rotos (img/css/fuente).
            page.on("console", lambda m: console_errors.append(m.text)
                    if m.type == "error" and "Failed to load resource" not in m.text
                    else None)
            page.on("pageerror", lambda e: console_errors.append(str(e)))
            page.on("response", lambda r: failed_assets.append(f"{r.status} {r.url}")
                    if r.status >= 400 and "/api/" not in r.url else None)

        with sync_playwright() as p:
            browser = p.chromium.launch()

            # ============ ESCRITORIO 1440 ============
            ctx = browser.new_context(viewport={"width": 1440, "height": 900},
                                      accept_downloads=True)
            page = ctx.new_page()
            watch(page)

            # --- Home: arte + índice ---
            page.goto(WEB + "/", wait_until="networkidle")
            page.wait_for_selector(".hero__titulo")
            page.evaluate("document.fonts.ready.then(()=>true)")
            img = page.locator(".hero .lamina__img").first
            ok("home: lámina hero cargada (naturalWidth>0)",
               img.evaluate("e=>e.complete&&e.naturalWidth>0"),
               str(img.get_attribute("src")))
            ok("home: título herbario",
               "Herbario de" in page.inner_text(".hero__titulo"))
            page.wait_for_selector(".lamina-ficha", timeout=10000)
            n = page.locator(".lamina-ficha").count()
            ok("home: índice muestra 2 láminas semilla", n == 2, str(n))

            # --- Zoom de lámina por teclado + detalles Hoja/Racimo ---
            btn = page.locator(".hero .lamina__ver").first
            btn.focus()
            page.keyboard.press("Enter")
            page.wait_for_selector("dialog.lamina-dialog[open]")
            ok("zoom: diálogo abierto", page.evaluate(
                "document.querySelector('dialog.lamina-dialog').open"))
            dlg_img = page.locator("dialog.lamina-dialog .lamina-dialog__img")
            ok("zoom: vista inicial = lámina entera (sin recorte)",
               "lamina-dialog__img--crop" not in (dlg_img.get_attribute("class") or "")
               and "lámina entera" in page.locator(
                   ".lamina-dialog__region").text_content().lower())
            # Hoja -> región recortada
            page.click('dialog.lamina-dialog button:has-text("Hoja")')
            page.wait_for_timeout(120)
            hoja_pos = dlg_img.evaluate("e=>e.style.objectPosition")
            ok("zoom: Hoja activa recorte con foco",
               "lamina-dialog__img--crop" in (dlg_img.get_attribute("class") or "")
               and hoja_pos != "" and "39%" in hoja_pos,
               f"objectPosition={hoja_pos}")
            ok("zoom: región etiquetada",
               "hoja" in page.inner_text(".lamina-dialog__region").lower())
            # Racimo -> otra región
            page.click('dialog.lamina-dialog button:has-text("Racimo")')
            page.wait_for_timeout(120)
            racimo_pos = dlg_img.evaluate("e=>e.style.objectPosition")
            ok("zoom: Racimo cambia la región",
               racimo_pos != hoja_pos and "68%" in racimo_pos,
               f"objectPosition={racimo_pos}")
            # Lámina entera -> restablece
            page.click('dialog.lamina-dialog button:has-text("Lámina entera")')
            page.wait_for_timeout(120)
            ok("zoom: Lámina entera restablece",
               "lamina-dialog__img--crop" not in (dlg_img.get_attribute("class") or "")
               and dlg_img.evaluate("e=>e.style.objectPosition")=="")
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)
            ok("zoom: Escape cierra",
               not page.evaluate(
                   "document.querySelector('dialog.lamina-dialog').open"))
            ok("zoom: foco vuelve al botón",
               page.evaluate("document.activeElement.classList.contains('lamina__ver')"))
            # reabrir con Enter tras Escape (foco restaurado funciona)
            page.keyboard.press("Enter")
            page.wait_for_selector("dialog.lamina-dialog[open]")
            ok("zoom: reabre tras Escape", page.evaluate(
                "document.querySelector('dialog.lamina-dialog').open"))
            page.keyboard.press("Escape")
            page.wait_for_timeout(150)

            # --- Arte hero: dimensiones reales del rectángulo pintado ---
            hero_img = page.evaluate(
                """() => { const e=document.querySelector('.lamina--portada .lamina__img');
                   const r=e.getBoundingClientRect();
                   return {h:r.height, artW:r.height*e.naturalWidth/e.naturalHeight,
                           top:r.top}; }""")
            ok("hero: arte pintado >=330px de ancho en escritorio",
               hero_img["artW"] >= 330, str(round(hero_img["artW"],1)))
            ok("hero: lámina entra en el primer viewport",
               hero_img["top"] < 900, str(round(hero_img["top"])))

            # --- Búsqueda del índice + ficha pública Malbec ---
            page.fill("#buscar-laminas", "Malbec")
            page.wait_for_timeout(250)
            ok("índice: filtro Malbec deja 1", page.locator(".lamina-ficha").count() == 1)
            page.locator(".lamina-ficha__link").first.click()
            page.wait_for_url("**/l/L-2026-0412")
            page.wait_for_selector(".ficha-publica")
            body = page.inner_text(".ficha-publica")
            ok("ficha: producto Malbec visible", "Malbec" in body)
            ok("ficha: e-label con Sulfitos",
               "sulfitos" in body.lower())
            ok("ficha: tabla nutricional /100ml",
               "por 100 ml" in body.lower() or "100 ml" in body)
            # hash dorado
            page.click(".verificacion .btn")
            page.wait_for_selector(".verificacion__ok", timeout=8000)
            res = page.inner_text(".verificacion__resultado")
            ok("ficha: verificación positiva",
               "Coincide con el registro local" in res and
               "Sin anclaje en Stellar" in res, res[:120])
            ok("ficha: hash calculado = dorado",
               GOLDEN_HASH in page.inner_text(".verificacion__hash"))

            # --- payload alterado -> mismatch ---
            page2 = ctx.new_page()
            watch(page2)
            def tamper(route):
                resp = route.fetch()
                data = resp.json()
                data["payload"]["bottles"] = 601
                route.fulfill(response=resp, json=data)
            page2.route("**/api/l/L-2026-0412", tamper)
            page2.goto(WEB + "/l/L-2026-0412", wait_until="networkidle")
            page2.wait_for_selector(".ficha-publica")
            page2.click(".verificacion .btn")
            page2.wait_for_selector(".verificacion__mal", timeout=8000)
            ok("ficha: payload alterado -> no coincide",
               "no coincide" in page2.inner_text(".verificacion__resultado").lower())
            page2.close()

            # --- Cuaderno: crear lote -> cerrar -> publicar -> QR ---
            page.goto(WEB + "/bodega", wait_until="networkidle")
            page.wait_for_selector(".cuaderno__tabla")
            ok("cuaderno: 2 lotes semilla listados",
               page.locator(".cuaderno__tabla tbody tr").count() == 2)
            page.click('a.btn:has-text("Nuevo lote")')
            page.wait_for_url("**/lots/new")
            # cantidad inválida bloqueada en cliente
            page.fill("#vintage", "2026")
            page.fill("#plannedQty", "0")
            page.fill("#bottledOn", "2026-12-05")
            page.click("button[type=submit]")
            page.wait_for_timeout(300)
            ok("nuevo: qty=0 bloqueado (sigue en /lots/new)",
               "/lots/new" in page.url and page.locator("#err-plannedQty").count() == 1)
            # válido -> draft
            page.fill("#plannedQty", "80")
            page.click('button[type="submit"]')
            page.wait_for_url("**/lots/**", timeout=10000)
            page.wait_for_selector(".lote-detalle")
            new_id = page.url.rstrip("/").split("/")[-1]
            ok("nuevo: redirige al detalle draft", "/lots/" in page.url)
            # draft no público
            page.goto(WEB + f"/l/{new_id}", wait_until="networkidle")
            ok("draft: ficha pública 404 honesta",
               "Ficha no encontrada" in page.inner_text("body"))
            # publicar draft -> 409 honesto en UI
            page.goto(WEB + f"/lots/{new_id}", wait_until="networkidle")
            page.wait_for_selector(".lote-detalle")
            # cerrar con cantidad inválida primero (cliente)
            page.fill("#actualQty", "999")
            page.click('button:has-text("Revisar cierre")')
            page.wait_for_timeout(250)
            ok("cierre: qty>planificado avisado",
               "superar" in page.inner_text(".lote-detalle__acciones").lower() or
               "planificado" in page.inner_text(".lote-detalle__acciones").lower())
            page.fill("#actualQty", "75")
            page.click('button:has-text("Revisar cierre")')
            page.wait_for_selector(".confirmacion")
            ok("cierre: panel de confirmación", True)
            page.click('button:has-text("Confirmar cierre")')
            page.wait_for_selector(".estado--closed", timeout=8000)
            ok("cierre: lote pasa a cerrado", True)
            # reintento idéntico idempotente vía API directa
            req = p.request.new_context()
            r1 = req.post(f"{API}/api/bottling-lots/{new_id}/close",
                          headers={"content-type": "application/json"},
                          data=json.dumps({"actualQty": 75}))
            ok("cierre: reintento idéntico -> 200", r1.status == 200, str(r1.status))
            r2 = req.post(f"{API}/api/bottling-lots/{new_id}/close",
                          headers={"content-type": "application/json"},
                          data=json.dumps({"actualQty": 74}))
            ok("cierre: cantidad distinta -> 409", r2.status == 409, str(r2.status))
            # publicar desde UI
            page.click('button:has-text("Publicar ficha local")')
            page.wait_for_selector(".estado--published", timeout=8000)
            ok("publicar: estado publicado", True)
            # QR descargable desde la UI (PNG real; el enlace codifica
            # PUBLIC_BASE_URL+'/l/'+id — decodificar requeriría un lector
            # QR externo, no disponible en stdlib)
            with page.expect_download() as dl_info:
                page.click('a:has-text("Descargar QR")')
            dl = dl_info.value
            qr_bytes = Path(dl.path()).read_bytes()
            ok("publicar: QR descarga PNG real",
               qr_bytes[:4] == b"\x89PNG" and dl.suggested_filename.endswith(".png"),
               dl.suggested_filename)
            # ficha pública navegando por el enlace de la UI (no goto)
            page.click('a.btn:has-text("Abrir ficha pública")')
            page.wait_for_url(f"**/l/{new_id}")
            page.wait_for_selector(".ficha-publica")
            ok("publicar: ficha pública accesible", f"lote {new_id}" in page.inner_text(".ficha-publica__sub"))
            qr = req.get(f"{API}/api/bottling-lots/{new_id}/qr")
            ok("publicar: QR PNG 200", qr.status == 200 and
               qr.headers.get("content-type") == "image/png")
            # recarga persiste
            page.goto(WEB + f"/lots/{new_id}", wait_until="networkidle")
            page.wait_for_selector(".lote-detalle")
            ok("persistencia: publicado tras reload",
               "publicado" in page.inner_text(".lote-detalle").lower())
            req.dispose()

            # --- rutas honestas ---
            page.goto(WEB + "/l/L-2099-9999", wait_until="networkidle")
            ok("desconocido: /l/ -> no encontrada",
               "Ficha no encontrada" in page.inner_text("body"))
            page.goto(WEB + "/v/CODIGODEPRUEBA", wait_until="networkidle")
            ok("desconocido: /v/ -> aviso honesto",
               "Código no disponible" in page.inner_text("body"))
            page.goto(WEB + "/attest/token-falso", wait_until="networkidle")
            ok("desconocido: /attest/ -> aviso honesto",
               "Invitación no disponible" in page.inner_text("body"))
            page.goto(WEB + "/ruta-inexistente", wait_until="networkidle")
            ok("404: página no encontrada",
               "Página no encontrada" in page.inner_text("body"))

            # --- overflow escritorio ---
            for ruta in ["/", "/bodega", "/l/L-2026-0412"]:
                page.goto(WEB + ruta, wait_until="networkidle")
                page.wait_for_timeout(400)
                ov = page.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1")
                ok(f"1440 sin overflow {ruta}", not ov)

            ctx.close()

            # ============ MÓVIL 375 ============
            mctx = browser.new_context(viewport={"width": 375, "height": 720},
                                       is_mobile=True, has_touch=True,
                                       accept_downloads=True)
            mp = mctx.new_page()
            watch(mp)
            mp.goto(WEB + "/", wait_until="networkidle")
            mp.wait_for_selector(".hero__titulo")
            imgm = mp.locator(".hero .lamina__img").first
            ok("mobile: lámina hero cargada", imgm.evaluate("e=>e.complete&&e.naturalWidth>0"))
            # la obra asoma en el primer viewport del teléfono y hay aire
            # entre el texto y la lámina
            mbox = mp.evaluate(
                """() => { const p=document.querySelector('.hero__placa').getBoundingClientRect();
                   const a=document.querySelector('.hero__acciones').getBoundingClientRect();
                   const i=document.querySelector('.lamina--portada .lamina__img').getBoundingClientRect();
                   return {placaTop:p.top, gap:p.top-a.bottom, imgH:i.height,
                           artW:i.height*i.naturalWidth/i.naturalHeight}; }""")
            ok("mobile: lámina visible en el primer viewport",
               0 < mbox["placaTop"] < 720, str(round(mbox["placaTop"])))
            ok("mobile: separación texto-lámina >8px",
               mbox["gap"] > 8, str(round(mbox["gap"],1)))
            ok("mobile home sin overflow",
               not mp.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1"))
            # zoom también en móvil
            mp.locator(".hero .lamina__ver").first.click()
            mp.wait_for_selector("dialog.lamina-dialog[open]")
            mp.keyboard.press("Escape")
            # panel en móvil
            mp.goto(WEB + "/bodega", wait_until="networkidle")
            mp.wait_for_selector(".cuaderno__tabla")
            ok("mobile panel sin overflow",
               not mp.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1"))
            mctx.close()
            browser.close()

        ok("sin errores de consola/página", len(console_errors) == 0,
           "; ".join(console_errors[:3]))
        ok("sin assets rotos (img/css/fuente/404)", len(failed_assets) == 0,
           "; ".join(failed_assets[:3]))

    finally:
        for proc in (be, fe):
            if proc.poll() is None:
                proc.terminate()
        for proc in (be, fe):
            try:
                proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
        for f in logs:
            f.close()
        shutil.rmtree(tmpdir, ignore_errors=True)

    print(f"\n{'='*50}\nchecks: {len(CHECKS)}  fails: {len(FAILS)}")
    if FAILS:
        print("FAILS:", *FAILS, sep="\n  - ")
    return 0 if not FAILS else 1


if __name__ == "__main__":
    sys.exit(main())
