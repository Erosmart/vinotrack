import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { appApi } from "../lib/appApi";
import type { UnitInfo } from "../lib/appApi";
import { ApiError } from "../lib/api";
import { ELabel } from "../components/ELabel";
import { ReceiptVerify } from "../components/ReceiptVerify";

type Fase =
  | { fase: "cargando" }
  | { fase: "ok"; data: UnitInfo }
  | { fase: "no-encontrada" }
  | { fase: "error"; mensaje: string };

const HEX64 = /^[0-9a-f]{64}$/;

// SHA-256 local (Web Crypto) — la hoja es el hash del CÓDIGO visible.
async function sha256hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type ProofVerdict = "sin-probar" | "ok" | "mal" | "error";

// Recomputación COMPLETA en el navegador: la hoja se deriva del código de
// la URL (nunca se confía en el codeHash del servidor), la raíz y los
// pasos se validan como hex64 y el resultado se compara con la raíz.
async function verifyLocal(
  code: string,
  m: NonNullable<UnitInfo["merkle"]>,
): Promise<ProofVerdict> {
  try {
    if (!m.codeHash || !HEX64.test(m.codeHash)) return "error";
    if (!m.root || !HEX64.test(m.root)) return "error";
    if (!Array.isArray(m.steps)) return "error";
    const leaf = await sha256hex(code);
    if (leaf !== m.codeHash) return "mal"; // el servidor mintió la hoja
    let acc = leaf;
    for (const step of m.steps) {
      if (!step || (step.side !== "left" && step.side !== "right") || !HEX64.test(step.hash))
        return "error";
      acc = step.side === "left"
        ? await sha256hex(step.hash + acc)
        : await sha256hex(acc + step.hash);
    }
    return acc === m.root ? "ok" : "mal";
  } catch {
    return "error";
  }
}

type ScanState =
  | { fase: "inactivo" }
  | { fase: "enviando" }
  | { fase: "ok"; anomaly: string | null; idempotent?: boolean }
  | { fase: "error"; mensaje: string };

const UNIT_STATE_ES: Record<string, string> = {
  generated: "generada (aún no activada)",
  active: "activa",
  scanned: "escaneada",
  opened: "abierta",
  suspicious: "con señal de anomalía",
  voided: "anulada",
};

// /v/:code — página pública de unidad. Montada con key={code} desde el
// router: cambiar de código remonta y no quedan pruebas del anterior.
export function UnitPage() {
  const { code } = useParams();
  return <UnitInner key={code} code={code ?? ""} />;
}

function UnitInner({ code }: { code: string }) {
  const [fase, setFase] = useState<Fase>({ fase: "cargando" });
  const [proof, setProof] = useState<ProofVerdict>("sin-probar");
  const [scan, setScan] = useState<ScanState>({ fase: "inactivo" });
  const [country, setCountry] = useState("");
  const [scanId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    let vivo = true;
    appApi
      .unit(code)
      .then(async (data) => {
        if (!vivo) return;
        setFase({ fase: "ok", data });
        if (data.merkle && !data.merkle.note) {
          setProof(await verifyLocal(code, data.merkle));
        }
      })
      .catch((e) => {
        if (!vivo) return;
        if (e instanceof ApiError) {
          if (e.status === 404) setFase({ fase: "no-encontrada" });
          else if (e.status === 0) setFase({ fase: "error", mensaje: "sin conexión con el backend" });
          else setFase({ fase: "error", mensaje: e.message });
        } else {
          setFase({ fase: "error", mensaje: "error inesperado" });
        }
      });
    return () => { vivo = false; };
  }, [code]);

  const registrarScan = async () => {
    if (scan.fase === "enviando") return;
    setScan({ fase: "enviando" });
    try {
      const r = await appApi.scan(
        code,
        scanId,
        /^[A-Za-z]{2}$/.test(country) ? country.toUpperCase() : undefined,
      );
      setScan({ fase: "ok", anomaly: r.anomaly ?? null, idempotent: r.idempotent });
      // refrescar estado tras el escaneo
      const data = await appApi.unit(code);
      setFase({ fase: "ok", data });
    } catch (e) {
      setScan({ fase: "error", mensaje: e instanceof ApiError ? e.message : "error" });
    }
  };

  if (fase.fase === "cargando")
    return <p className="cuaderno__cargando" role="status">Abriendo la unidad…</p>;
  if (fase.fase === "no-encontrada")
    return (
      <div className="aviso-page">
        <h1>Unidad no disponible</h1>
        <p>
          El código <code>{code}</code> no existe, está anulado o su lote aún no
          se publicó. Solo las unidades activas de lotes publicados responden.
        </p>
        <Link className="btn btn--linea" to="/">Volver al Herbario</Link>
      </div>
    );
  if (fase.fase === "error")
    return (
      <div className="aviso-page">
        <h1>No se pudo leer la unidad</h1>
        <p>{fase.mensaje}</p>
        <Link className="btn btn--linea" to="/">Volver al Herbario</Link>
      </div>
    );

  const d = fase.data;
  const lot = d.lot;
  const recalled = d.recalled === true || lot?.recalled === true;
  const verifiable = d.ok === true && !recalled;
  const snap = lot?.snapshot ?? null;
  const prov = (snap?.provenance ?? null) as { sources?: { label?: string; pct?: number }[] } | null;

  return (
    <article className="ficha-publica unidad">
      <header className="ficha-publica__cab">
        <p className="ficha-publica__kicker">Unidad embotellada · registro {d.registry ?? "local"}</p>
        <h1 className="ficha-publica__titulo">
          {String(snap?.product ?? lot?.product ?? "Botella")} <em>{code}</em>
        </h1>
        {lot && (
          <p className="ficha-publica__sub">
            {String(snap?.cultivar ?? lot.cultivar ?? "")} · {lot.formatMl} ml · lote {lot.id}
          </p>
        )}
      </header>

      {recalled && (
        <p className="aviso-retirada" role="alert">
          <strong>RETIRADA.</strong> {lot?.recalledReason ?? "Este lote fue retirado por la bodega."} No consumir.
        </p>
      )}

      <section className="verificacion" aria-labelledby="t-unit-verif">
        <h2 className="verificacion__titulo" id="t-unit-verif">Estado de la unidad</h2>
        {!verifiable ? (
          <p role="status">
            <strong>Sin verificación positiva.</strong>{" "}
            {recalled
              ? "El lote está retirado — la unidad no puede dar resultado positivo."
              : (d.note ?? "La unidad no es verificable en el registro local.")}
          </p>
        ) : (
          <>
            <p>
              <strong>Unidad {UNIT_STATE_ES[d.unit?.state ?? ""] ?? d.unit?.state ?? "activa"}.</strong>{" "}
              Escaneos registrados: {d.unit?.scanCount ?? 0}.
              {d.unit?.firstScanAt ? ` Primera lectura: ${d.unit.firstScanAt}.` : ""}
            </p>
            <p>
              Prueba Merkle recomputada en este navegador:{" "}
              {proof === "ok" && <strong className="verificacion__ok">coincide con la raíz congelada.</strong>}
              {proof === "mal" && <strong className="verificacion__mal">NO coincide — posible manipulación.</strong>}
              {proof === "error" && <span>no se pudo recomputar (datos incompletos).</span>}
              {proof === "sin-probar" && <span>sin prueba disponible para este lote.</span>}
            </p>
          </>
        )}
        <p className="verificacion__nota">
          Verificación local de la bodega — sin anclaje en Stellar ni certificación externa.
          {d.unit?.state === "suspicious" ? " Esta unidad tiene una señal de anomalía: revisala con la bodega." : ""}
        </p>
      </section>

      {snap && (
        <section className="ficha-publica__datos" aria-label="Datos del lote">
          <dl className="ficha-datos ficha-datos--publica">
            <div><dt>Lote</dt><dd>{String(snap.lot ?? lot?.id)}</dd></div>
            <div><dt>Producto</dt><dd>{String(snap.product ?? lot?.product)}</dd></div>
            <div><dt>Cepa</dt><dd>{String(snap.cultivar ?? lot?.cultivar ?? "—")}</dd></div>
            <div><dt>Añada</dt><dd>{String(snap.vintage ?? "—")}</dd></div>
            <div><dt>Botellas</dt><dd>{String(snap.bottles ?? "—")}</dd></div>
            <div><dt>Embotellado</dt><dd>{String(snap.bottledOn ?? "—")}</dd></div>
            {prov?.sources?.length ? (
              <div>
                <dt>Origen declarado</dt>
                <dd>{prov.sources.map((s) => `${s.label ?? "?"} ${s.pct ?? "?"}%`).join(" · ")}</dd>
              </div>
            ) : null}
          </dl>
        </section>
      )}

      {snap?.elabel ? <ELabel payload={snap.elabel as never} /> : null}

      {/* evidencia G1 del LOTE — solo si hay comprobante registrado */}
      {lot?.hasReceipt === true && snap && (
        <ReceiptVerify lotId={lot.id} payload={snap} recalled={recalled} />
      )}

      {/* escaneo anónimo opt-in — fuera del e-label, sin IP/dispositivo */}
      {verifiable && (
        <section className="verificacion" aria-labelledby="t-scan">
          <h2 className="verificacion__titulo" id="t-scan">Registrar lectura (opcional)</h2>
          <p className="verificacion__nota">
            Anónimo y voluntario: no se guardan IP ni dispositivo. Solo se usa para
            señales de anomalía del registro — no prueba autenticidad física.
          </p>
          <div className="unidad__scan">
            <label>
              País (opcional, 2 letras){" "}
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                maxLength={2}
                placeholder="AR"
              />
            </label>
            <button type="button" className="btn btn--linea" onClick={registrarScan} disabled={scan.fase === "enviando"}>
              {scan.fase === "enviando" ? "Enviando…" : "Registrar escaneo"}
            </button>
          </div>
          {scan.fase === "ok" && (
            <p role="status">
              {scan.idempotent ? "Lectura ya registrada (idempotente)." : "Lectura registrada."}
              {scan.anomaly ? ` Señal de anomalía: ${scan.anomaly} — revisar con la bodega.` : ""}
            </p>
          )}
          {scan.fase === "error" && <p role="alert">No se pudo registrar: {scan.mensaje}</p>}
        </section>
      )}

      <p className="ficha-publica__pie">
        <Link to="/">Volver al Herbario</Link>
      </p>
    </article>
  );
}
