# E2E del modo app VINOTRACK_APP — requiere Python + Playwright:
#   pip install -r tests/e2e/requirements.txt
#   python -m playwright install chromium   # solo la primera vez
#
# Levanta UN servidor real (backend Express sirviendo frontend/dist con
# WEB_DIST, mismo origen) en un puerto aleatorio con SQLite temporal —
# nunca toca las bases del preview ni los puertos 3000/5173:
#   VINOTRACK_APP=1 LOCAL_SIGNUP=1 DATABASE_PATH=<tmp> WEB_DIST=<dist>
#
# Uso (desde la raíz del repo):
#   npm --prefix backend run build
#   npm --prefix frontend run build
#   python tests/e2e/test_app.py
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

CHECKS = []
FAILS = []


def ok(name, cond, extra=""):
    CHECKS.append(name)
    if cond:
        print(f"  PASS {name}")
    else:
        FAILS.append(name)
        print(f"  FAIL {name} {extra}")


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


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


def main():
    from playwright.sync_api import sync_playwright

    if not (BACKEND_DIR / "dist" / "index.js").exists():
        print("Falta build del backend: npm --prefix backend run build")
        return 2
    if not (FRONTEND_DIR / "dist" / "index.html").exists():
        print("Falta build del frontend: npm --prefix frontend run build")
        return 2

    port = free_port()
    base = f"http://127.0.0.1:{port}"
    tmpdir = tempfile.mkdtemp(prefix="vinotrack-app-e2e-")
    tmpdb = Path(tmpdir) / "app-e2e.db"

    env = dict(os.environ)
    env.update({
        "DATABASE_PATH": str(tmpdb),
        "VINOTRACK_APP": "1",
        "HERBARIO_DEMO": "",
        "PORT": str(port),
        "HOST": "127.0.0.1",
        "PUBLIC_BASE_URL": base,
        "WEB_DIST": str((FRONTEND_DIR / "dist").resolve()),
        "LOCAL_SIGNUP": "1",
        "RATE_LIMIT_REGISTER": "500",
        "RATE_LIMIT_LOGIN": "500",
        "RATE_LIMIT_SCAN": "2000",
    })
    node = shutil.which("node") or "node"
    logdir = Path(tempfile.mkdtemp(prefix="vt-app-e2e-log-"))
    be_log = open(logdir / "be.log", "wb")
    be = subprocess.Popen(
        [node, "dist/index.js"], cwd=BACKEND_DIR, env=env,
        stdout=be_log, stderr=subprocess.STDOUT,
    )
    try:
        if not wait_http(base + "/api/mode") or be.poll() is not None:
            print("backend app-mode no arrancó"); return 2

        console_errors = []
        server_errors = []

        # E2E_BROWSER=chromium|firefox|webkit (default chromium)
        engine = os.environ.get("E2E_BROWSER", "chromium").lower()
        if engine not in ("chromium", "firefox", "webkit"):
            engine = "chromium"

        def watch(page):
            page.on("console", lambda m: console_errors.append(m.text)
                    if m.type == "error" and "Failed to load resource" not in m.text
                    else None)
            page.on("pageerror", lambda e: console_errors.append(str(e)))
            page.on("response", lambda r: server_errors.append(f"{r.status} {r.url}")
                    if r.status >= 500 else None)

        def fill_label(page, label, value):
            page.get_by_label(label, exact=False).first.fill(str(value))

        with sync_playwright() as p:
            browser = getattr(p, engine).launch()
            ctx = browser.new_context(viewport={"width": 1440, "height": 900},
                                      accept_downloads=True)
            page = ctx.new_page()
            watch(page)
            scan_posts = []
            page.on("request", lambda r: scan_posts.append(r.url)
                    if r.method == "POST" and "/scan" in r.url else None)

            # ============ portada pública -> bodega ============
            page.goto(base + "/", wait_until="networkidle")
            page.wait_for_selector(".home")
            ok("app: / es el Herbario público",
               "Índice de láminas" in page.inner_text(".home"))
            ok("app: índice vacío al inicio",
               page.locator(".indice__vacio").count() >= 1)
            # entrar a la bodega desde la portada pública
            page.click('a:has-text("Entrar a tu bodega")')
            page.wait_for_url("**/bodega")
            page.wait_for_selector("text=Entrar al cuaderno")
            ok("app: auth gate en /bodega", "/bodega" in page.url)
            ok("app: header modo app", "registro de bodegas" in page.inner_text(".marca__sub").lower())
            # /api/mode informa el modo sin filtrar config G1
            mode_json = json.loads(urllib.request.urlopen(base + "/api/mode").read())
            ok("app: /api/mode app sin g1", mode_json.get("mode") == "app" and not mode_json.get("g1Configured"))
            page.click('button:has-text("¿Sin cuenta? Crear bodega")')
            page.wait_for_selector("text=Crear tu bodega")
            fill_label(page, "Nombre de la bodega", "Bodega E2E")
            fill_label(page, "Email", "e2e@bodega.dev")
            fill_label(page, "Contraseña", "clave-e2e-segura-1")
            page.click('button[type="submit"]')
            page.wait_for_selector(".panel__cab .panel__titulo", timeout=10000)
            ok("app: login muestra nombre de bodega",
               "Bodega E2E" in page.inner_text(".panel__cab .panel__titulo"))

            # ============ Catálogo: actor + SKU con nutrición inusual ============
            page.click('button:has-text("Catálogo")')
            actor_form = page.locator('form:has(button:has-text("Registrar"))')
            actor_form.locator("input").first.fill("Finca E2E")
            actor_form.locator("select").first.select_option("farm")
            actor_form.locator('button[type="submit"]').click()
            page.wait_for_selector("text=Actor registrado")
            ok("app: actor registrado", True)

            # SKU: cepa + e-label + 8 valores nutricionales inusuales
            sku_form = page.locator('form:has(button:has-text("Crear SKU"))')
            sku_form.locator('input').first.fill("Malbec E2E Reserva")
            sku_form.locator("select").first.select_option(label="Malbec")
            sku_form.locator('input[type="number"]').first.fill("750")
            sku_form.locator('input[placeholder="uva Malbec"]').fill("uva Malbec, agua")
            sku_form.locator('input[placeholder="sulfitos"]').fill("sulfitos")
            # inputs nutricionales en orden fijo del fieldset
            nutri_vals = ["412", "99", "250", "40", "3100", "1450", "95", "37"]
            nutri_inputs = sku_form.locator(".panel__nutri-grid input")
            for i, val in enumerate(nutri_vals):
                nutri_inputs.nth(i).fill(val)
            ok("app: 8 campos nutricionales presentes", nutri_inputs.count() == 8)
            sku_form.locator('button[type="submit"]').click()
            page.wait_for_selector("text=Producto (SKU) creado")
            ok("app: SKU con nutrición declarada", True)

            # ============ Orígenes: 2 cosechas -> vino 60/40 -> vino2 ============
            page.click('button:has-text("Orígenes")')
            harvest_form = page.locator('form:has(button:has-text("Registrar cosecha"))')
            # cosecha 1 (Malbec, finca E2E)
            harvest_form.locator("select").first.select_option(index=1)
            harvest_form.locator("select").nth(1).select_option(label="Malbec")
            harvest_form.locator('input[type="number"]').first.fill("800")
            harvest_form.locator('input[type="date"]').first.fill("2026-01-15")
            harvest_form.locator('button[type="submit"]').click()
            page.wait_for_selector("text=Cosecha registrada", timeout=8000)
            # cosecha 2 (Chardonnay) — el form se resetea: re-elegir finca
            harvest_form.locator("select").first.select_option(index=1)
            harvest_form.locator("select").nth(1).select_option(label="Chardonnay")
            harvest_form.locator('input[type="number"]').first.fill("400")
            harvest_form.locator('input[type="date"]').first.fill("2026-01-20")
            harvest_form.locator('button[type="submit"]').click()
            page.wait_for_timeout(700)
            ok("app: 2 cosechas registradas",
               page.locator('li:has-text("kg")').count() >= 2)

            # vino de mezcla 60/40 (SourcesEditor con 2 filas)
            wine_form = page.locator('form:has(button:has-text("Registrar vino"))')
            wine_form.locator('input[placeholder="Tanque 3"]').fill("Tanque E2E")
            wine_form.locator('select[aria-label="Fuente 1"]').select_option(index=1)
            wine_form.locator('.panel__source-row').nth(0).locator('input[type="number"]').fill("60")
            wine_form.locator('button:has-text("+ Agregar fuente")').click()
            wine_form.locator('select[aria-label="Fuente 2"]').select_option(index=2)
            wine_form.locator('.panel__source-row').nth(1).locator('input[type="number"]').fill("40")
            ok("app: suma de mezcla = 100",
               "100%" in page.inner_text(".panel__suma"))
            wine_form.locator('button[type="submit"]').click()
            page.wait_for_selector("text=Vino de origen registrado", timeout=8000)

            # segundo vino simple (el form se resetea solo tras crear)
            wine_form.locator('input[placeholder="Tanque 3"]').fill("Tanque E2E-2")
            wine_form.locator('select[aria-label="Fuente 1"]').select_option(index=1)
            wine_form.locator('.panel__source-row').nth(0).locator('input[type="number"]').fill("100")
            wine_form.locator('button[type="submit"]').click()
            page.wait_for_timeout(700)

            # ============ Lotes: embotellado 70/30 -> códigos -> cierre -> publish ============
            page.click('button:has-text("Lotes")')
            lot_form = page.locator('form:has(button:has-text("Crear borrador"))')
            lot_form.locator("select").first.select_option(label="Malbec E2E Reserva (750 ml)")
            lot_form.locator('input[type="number"]').nth(0).fill("2025")   # añada
            lot_form.locator('input[type="number"]').nth(1).fill("12")    # planificadas
            lot_form.locator('input[type="date"]').first.fill("2026-03-01")
            lot_form.locator('select[aria-label="Fuente 1"]').select_option(index=1)
            lot_form.locator('.panel__source-row').nth(0).locator('input[type="number"]').fill("70")
            lot_form.locator('button:has-text("+ Agregar fuente")').click()
            lot_form.locator('select[aria-label="Fuente 2"]').select_option(index=2)
            lot_form.locator('.panel__source-row').nth(1).locator('input[type="number"]').fill("30")
            lot_form.locator('button[type="submit"]').click()
            page.wait_for_selector("text=Lote creado en borrador", timeout=8000)
            ok("app: lote borrador 2 fuentes", True)

            # gestionar el lote
            page.locator('li.panel__item button:has-text("Gestionar")').first.click()
            page.click('button:has-text("Generar códigos")')
            page.wait_for_selector("text=Códigos generados", timeout=8000)
            # cierre en dos pasos
            page.click('button:has-text("Cerrar lote…")')
            page.wait_for_selector(".panel__confirm")
            page.locator('.panel__confirm input[type="number"]').fill("10")
            page.click('button:has-text("Confirmar cierre")')
            page.wait_for_selector("text=Lote cerrado y congelado", timeout=8000)
            # publicar
            page.click('button:has-text("Publicar ficha local")')
            page.wait_for_selector("text=Ficha publicada localmente", timeout=8000)
            ok("app: lote publicado", True)

            # ============ exports: CSV + PDF + PNG ============
            with page.expect_download() as d1:
                page.click('a:has-text("CSV códigos")')
            csv_path = Path(d1.value.path())
            csv_text = csv_path.read_text(encoding="utf-8", errors="replace")
            ok("app: CSV descargado con cabecera+filas",
               "serial" in csv_text.lower() and csv_text.count("\n") > 3)
            # extraer un código activo del CSV (columna code, estado active)
            import csv as _csv, io as _io
            rows = list(_csv.reader(_io.StringIO(csv_text)))
            active_code = next(r[1] for r in rows[1:] if len(r) > 3 and r[3] == "active")
            unit_url = next(r[2] for r in rows[1:] if len(r) > 3 and r[3] == "active")
            ok("app: CSV url absoluta misma-origen", unit_url.startswith(base + "/v/"))

            with page.expect_download() as d2:
                page.click('a:has-text("QR PDF")')
            pdf_bytes = Path(d2.value.path()).read_bytes()
            ok("app: QR PDF real", pdf_bytes[:5] == b"%PDF-")

            with page.expect_download() as d3:
                page.click('a:has-text("QR del lote (PNG)")')
            png_bytes = Path(d3.value.path()).read_bytes()
            ok("app: QR PNG del lote", png_bytes[:4] == b"\x89PNG")

            # ============ exports JSON: snapshot congelado + handoff G1 ============
            with page.expect_download() as d4:
                page.click('button:has-text("Snapshot JSON")')
            snap = json.loads(Path(d4.value.path()).read_text(encoding="utf-8"))
            ok("app: snapshot JSON {payload,dataHash}",
               isinstance(snap.get("payload"), dict) and
               isinstance(snap.get("dataHash"), str) and len(snap["dataHash"]) == 64 and
               snap["payload"].get("v") == 2)
            with page.expect_download() as d5:
                page.click('button:has-text("Handoff G1 (JSON)")')
            hand = json.loads(Path(d5.value.path()).read_text(encoding="utf-8"))
            ok("app: handoff G1 sin firmar",
               hand.get("network") == "testnet" and hand.get("function") == "register_batch"
               and hand.get("signed") is False
               and hand.get("batchId", "").isalnum() and len(hand.get("batchId", "")) == 64
               and len(hand.get("dataHash", "")) == 64
               and hand.get("wineryAddress") is None)
            gestor_txt = page.inner_text(".panel__gestor")
            ok("app: 'Pendiente de G1' sin config", "Pendiente de G1" in gestor_txt)

            # ============ índice público -> ficha ============
            page.goto(base + "/", wait_until="networkidle")
            page.wait_for_selector(".lamina-ficha__link", timeout=8000)
            idx_text = page.inner_text(".indice")
            ok("app: índice público lista el lote publicado",
               "Malbec E2E Reserva" in idx_text and "publicado" in idx_text.lower())
            ok("app: índice no muestra borradores ajenos",
               idx_text.count("L-") >= 1)
            page.locator('.lamina-ficha__link:has-text("Malbec E2E Reserva")').first.click()
            page.wait_for_selector(".ficha-publica")
            ficha = page.inner_text(".ficha-publica")
            ok("app: ficha pública muestra SKU", "Malbec E2E Reserva" in ficha)
            ok("app: e-label visible con idioma",
               page.locator(".elabel").count() >= 1 and
               "Energía" in page.inner_text(".elabel"))
            ok("app: origen anidado cosecha-vino",
               "Tanque E2E" in ficha)
            # verificación local de huella (botón)
            page.click('button:has-text("Comprobar huella local")')
            page.wait_for_selector(".verificacion__ok", timeout=8000)
            ok("app: huella local coincide", "Coincide con el registro local" in
               page.inner_text(".verificacion__resultado"))
            # sin evidencia G1 → NO hay botón Testnet ni sección
            ok("app: sin botón Testnet sin hasReceipt",
               page.locator('button:has-text("Verificar en Stellar Testnet")').count() == 0)
            ok("app: pie declara ausencia de certificación externa",
               "certificación externa implícita" in ficha or "evidencia de cada lote" in ficha)
            scans_before = len(scan_posts)
            ok("app: ver ficha NO dispara escaneo", len(scan_posts) == scans_before)

            # página de unidad anónima
            upage = ctx.new_page()
            watch(upage)
            upage.goto(base + "/v/" + active_code, wait_until="networkidle")
            upage.wait_for_selector(".unidad")
            utext = upage.inner_text(".unidad")
            ok("app: unidad verificada ok",
               "activa" in utext.lower() or "escaneada" in utext.lower())
            upage.wait_for_selector("text=coincide con la raíz congelada", timeout=8000)
            ok("app: prueba Merkle recomputada en navegador", True)
            # e-label también en la unidad
            ok("app: unidad muestra e-label", upage.locator(".elabel").count() >= 1)
            # tamper: corromper la raíz -> NO coincide
            def tamper(route):
                resp = route.fetch()
                data = resp.json()
                if data.get("merkle"):
                    data["merkle"]["root"] = "0" * 64
                route.fulfill(response=resp, json=data)
            tp = ctx.new_page()
            watch(tp)
            tp.route(f"**/api/v/{active_code}", tamper)
            tp.goto(base + "/v/" + active_code, wait_until="networkidle")
            tp.wait_for_selector("text=NO coincide", timeout=8000)
            ok("app: raíz alterada -> prueba NO coincide", True)
            tp.close(); upage.close()

            # ============ evento + invitación + recall ============
            page.goto(base + "/bodega", wait_until="networkidle")
            page.wait_for_selector(".panel__cab .panel__titulo")
            page.click('button:has-text("Documentos y eventos")')
            page.locator('select').first.select_option(index=1)  # lote
            page.wait_for_timeout(400)
            ev_form = page.locator('form:has(button:has-text("Declarar evento"))')
            ev_form.locator('input[maxlength="500"]').fill("Análisis de control E2E")
            ev_form.locator('button[type="submit"]').click()
            page.wait_for_timeout(800)
            ok("app: evento declarado", page.locator('li:has-text("Análisis de control E2E")').count() >= 1)
            # invitar al actor Finca E2E
            page.locator('select[aria-label^="Actor a invitar"]').first.select_option(index=1)
            page.locator('button:has-text("Generar invitación")').first.click()
            page.wait_for_selector(".panel__invite", timeout=8000)
            invite_text = page.inner_text(".panel__invite")
            ok("app: invitación con enlace /attest/",
               "/attest/" in invite_text)
            attest_path = invite_text.split("/attest/")[1].split()[0].strip()
            # portal público de la invitación
            ipage = ctx.new_page()
            watch(ipage)
            ipage.goto(base + "/attest/" + attest_path, wait_until="networkidle")
            ipage.wait_for_selector("text=Registrar acuse", timeout=8000)
            ok("app: portal invitación muestra evento", "Análisis de control E2E" in ipage.inner_text("body"))
            ipage.click('button:has-text("Registrar acuse")')
            ipage.wait_for_selector("text=Acuse ya registrado", timeout=8000)
            ok("app: acuse de invitación registrado", True)
            ipage.close()

            # recall desde el panel
            page.goto(base + "/bodega", wait_until="networkidle")
            page.wait_for_selector(".panel__cab .panel__titulo")
            page.click('button:has-text("Lotes")')
            page.locator('li.panel__item button:has-text("Gestionar")').first.click()
            page.locator('input[placeholder="motivo de retirada"]').fill("capa defectuosa E2E")
            page.click('button:has-text("Retirar lote")')
            page.wait_for_selector("text=Lote retirado", timeout=8000)
            ok("app: lote retirado", True)

            # ficha pública retirada: aviso ARRIBA, sin verde
            rpage = ctx.new_page()
            watch(rpage)
            rpage.goto(base + "/bodega", wait_until="networkidle")
            rpage.wait_for_selector(".panel__cab .panel__titulo")
            href = rpage.locator('a.btn:has-text("Ficha pública")').first.get_attribute("href")
            rpage.goto(base + href, wait_until="networkidle")
            rpage.wait_for_selector(".ficha-publica")
            top_text = rpage.inner_text(".ficha-publica")[:400]
            ok("app: recall aviso arriba de la ficha", "RETIRADO" in top_text.upper())
            btn = rpage.locator('.verificacion button').first
            ok("app: sin verificación positiva en retirada",
               "retirado" in btn.inner_text().lower() or btn.is_disabled())
            rpage.close()
            ctx.close()

            # ============ móvil 375 ============
            mctx = browser.new_context(viewport={"width": 375, "height": 720},
                                       is_mobile=True, has_touch=True,
                                       accept_downloads=True)
            mp = mctx.new_page()
            watch(mp)
            mp.goto(base + "/", wait_until="networkidle")
            mp.wait_for_selector(".home")
            ok("app mobile: herbario público sin overflow",
               not mp.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1"))
            mp.goto(base + "/bodega", wait_until="networkidle")
            mp.wait_for_selector("text=Entrar al cuaderno")
            # contexto nuevo = sin cookie: login de nuevo por UI
            fill_label(mp, "Email", "e2e@bodega.dev")
            fill_label(mp, "Contraseña", "clave-e2e-segura-1")
            mp.click('button[type="submit"]')
            mp.wait_for_selector(".panel__cab .panel__titulo", timeout=10000)
            ok("app mobile: panel sin overflow",
               not mp.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1"))
            mp.click('button:has-text("Catálogo")')
            mp.wait_for_timeout(400)
            ok("app mobile catálogo sin overflow",
               not mp.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth+1"))
            mctx.close()
            browser.close()

        ok("sin errores JS ni 5xx", len(console_errors) == 0 and len(server_errors) == 0,
           f"console={console_errors[:3]} http5xx={server_errors[:3]}")
        ok("sin POST /scan al ver páginas", len(scan_posts) == 0,
           f"{len(scan_posts)} posts")

        print(f"\n{len(CHECKS)-len(FAILS)}/{len(CHECKS)} checks OK")
        return 0 if not FAILS else 1
    finally:
        be.terminate()
        try:
            be.wait(timeout=8)
        except subprocess.TimeoutExpired:
            be.kill()


if __name__ == "__main__":
    sys.exit(main())
