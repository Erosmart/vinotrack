import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Tutoriales } from "../components/Tutoriales";
import { appApi } from "../lib/appApi";
import type { UnitInfo } from "../lib/appApi";
import { ApiError } from "../lib/api";
import { ELabel } from "../components/ELabel";
import { ReceiptVerify } from "../components/ReceiptVerify";
import { stellarTxExplorerUrl } from "../components/ChainBadge";
import { vitrinaPorCodigo } from "../lib/vitrina";
import { FileteCentral } from "../components/Ornaments";
import { formatTimestamp, labelActorRole, labelEventKind } from "../lib/labels";

// vitrina: la botella se renderizó desde el módulo estático horneado en
// el frontend (lib/vitrina) porque esta instancia no conoce el código —
// la evidencia on-chain que muestra es real y recomputa acá mismo.
type Fase =
  | { fase: "cargando" }
  | { fase: "ok"; data: UnitInfo; vitrina?: boolean }
  | { fase: "no-encontrada" }
  | { fase: "error"; mensaje: string };

const HEX64 = /^[0-9a-f]{64}$/;

function bytesToHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array | null {
  if (!HEX64.test(hex)) return null;
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

async function sha256hexBytes(data: Uint8Array): Promise<string> {
  const copy = new Uint8Array(new ArrayBuffer(data.byteLength));
  copy.set(data);
  const buf = await crypto.subtle.digest("SHA-256", copy);
  return bytesToHex(new Uint8Array(buf));
}

function withDomain(domain: number, chunks: Uint8Array[]): Uint8Array {
  const size = 1 + chunks.reduce((acc, chunk) => acc + chunk.length, 0);
  const out = new Uint8Array(size);
  out[0] = domain;
  let offset = 1;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function leafHashHex(code: string): Promise<string> {
  return sha256hexBytes(withDomain(0x00, [new TextEncoder().encode(code)]));
}

async function nodeHashHex(leftHex: string, rightHex: string): Promise<string | null> {
  const left = hexToBytes(leftHex);
  const right = hexToBytes(rightHex);
  if (!left || !right) return null;
  return sha256hexBytes(withDomain(0x01, [left, right]));
}

function largestPowerOfTwoLessThan(n: number): number {
  let k = 1;
  while (k * 2 < n) k *= 2;
  return k;
}

function validMerklePath(proof: NonNullable<NonNullable<UnitInfo["merkle"]>["proof"]>): boolean {
  if (!Number.isInteger(proof.leafIndex) || !Number.isInteger(proof.treeSize)) return false;
  if (proof.treeSize < 1 || proof.leafIndex < 0 || proof.leafIndex >= proof.treeSize) return false;
  let start = 0;
  let end = proof.treeSize;
  let pos = proof.siblings.length - 1;
  while (end - start > 1) {
    if (pos < 0) return false;
    const split = start + largestPowerOfTwoLessThan(end - start);
    const step = proof.siblings[pos--];
    if (proof.leafIndex < split) {
      if (step.position !== "right") return false;
      end = split;
    } else {
      if (step.position !== "left") return false;
      start = split;
    }
  }
  return pos === -1;
}

type ProofVerdict = "sin-probar" | "ok" | "mal" | "error";

// Recomputación COMPLETA en el navegador con la convención G1/RFC 6962:
// hoja sha256(0x00||utf8(code)), nodo sha256(0x01||left||right) binario.
async function verifyLocal(
  code: string,
  m: NonNullable<UnitInfo["merkle"]>,
): Promise<ProofVerdict> {
  try {
    if (!m.codeHash || !HEX64.test(m.codeHash)) return "error";
    if (!m.root || !HEX64.test(m.root)) return "error";
    if (!m.proof || !Array.isArray(m.proof.siblings)) return "error";
    if (!validMerklePath(m.proof)) return "error";
    const leaf = await leafHashHex(code);
    if (leaf !== m.codeHash) return "mal";
    let acc = leaf;
    for (const step of m.proof.siblings) {
      if (!step || (step.position !== "left" && step.position !== "right") || !HEX64.test(step.hash))
        return "error";
      const next = step.position === "left"
        ? await nodeHashHex(step.hash, acc)
        : await nodeHashHex(acc, step.hash);
      if (!next) return "error";
      acc = next;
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
        // La botella de la vitrina responde SIEMPRE, aunque la instancia
        // no la conozca: su evidencia (raíz Merkle, anclaje testnet del
        // lote) es pública y se recomputa en este navegador igual que la
        // de cualquier unidad viva — no es un retrato fingido.
        const vitrina = vitrinaPorCodigo(code);
        if (vitrina && e instanceof ApiError && (e.status === 404 || e.status === 0)) {
          void (async () => {
            const data = vitrina.unidad;
            if (!vivo) return;
            setFase({ fase: "ok", data, vitrina: true });
            if (data.merkle && !data.merkle.note) {
              setProof(await verifyLocal(code, data.merkle));
            }
          })();
          return;
        }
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
  const chain = d.chain ?? lot?.chain ?? null;
  const chainConfirmed = chain?.status === "confirmed" && !recalled;
  const chainHref = chainConfirmed && chain ? stellarTxExplorerUrl(chain) : null;

  const cultivarTxt = String(snap?.cultivar ?? lot?.cultivar ?? "").trim();
  const lotSubPrefix = lot
    ? [cultivarTxt, `${lot.formatMl} ml`, `lote ${lot.id}`].filter(Boolean).join(" · ")
    : "";

  return (
    <article className="ficha-publica unidad">
      <header className="ficha-publica__cab">
        <p className="ficha-publica__kicker">Unidad embotellada · registro {d.registry ?? "local"}</p>
        <h1 className="ficha-publica__titulo">
          {String(snap?.product ?? lot?.product ?? "Botella")}
        </h1>
        <p className="ficha-publica__sub">
          {lotSubPrefix && <>{lotSubPrefix} · </>}
          unidad <code className="unidad__codigo">{code}</code>
        </p>
        {fase.vitrina && (
          <p className="vitrina-nota">
            Vitrina estática de la demo — esta instancia aún no sembró su copia
            viva. El anclaje en Stellar testnet y la prueba Merkle son reales y
            se verifican acá mismo.
          </p>
        )}
        <FileteCentral className="ficha-publica__filete" />
      </header>

      {recalled && (
        <p className="aviso-retirada" role="alert">
          <strong>RETIRADA.</strong> {lot?.recalledReason ?? "Este lote fue retirado por la bodega."} No consumir.
        </p>
      )}

      <section
        className={`veredicto${verifiable ? " veredicto--ok" : " veredicto--mal"}`}
        aria-labelledby="t-unit-verif"
      >
        <h2 className="veredicto__titulo" id="t-unit-verif">
          {!verifiable
            ? "Sin verificación positiva"
            : proof === "mal"
              ? "La prueba no coincide"
              : `Unidad ${UNIT_STATE_ES[d.unit?.state ?? ""] ?? d.unit?.state ?? "activa"}`}
        </h2>
        <p className="veredicto__lede">
          {!verifiable
            ? recalled
              ? "El lote está retirado — esta unidad no puede dar resultado positivo."
              : (d.note ?? "La unidad no es verificable en el registro local.")
            : proof === "mal"
              ? "La prueba Merkle recomputada en este navegador NO coincide con la raíz congelada — posible manipulación. No confíes en la botella."
              : "La botella responde en el registro y su huella recomputada en este navegador coincide con la raíz congelada del lote."}
        </p>
        {verifiable && proof !== "mal" && (
          <dl className="veredicto__datos">
            <div>
              <dt>Prueba Merkle</dt>
              <dd>
                {proof === "ok" && "coincide — recomputada en tu navegador"}
                {proof === "error" && "no se pudo recomputar (datos incompletos)"}
                {proof === "sin-probar" && "sin prueba disponible para este lote"}
              </dd>
            </div>
            <div>
              <dt>Escaneos</dt>
              <dd>
                {d.unit?.scanCount ?? 0}
                {d.unit?.firstScanAt ? ` · primera lectura ${formatTimestamp(d.unit.firstScanAt)}` : ""}
              </dd>
            </div>
            <div>
              <dt>Anclaje</dt>
              <dd>
                {chainConfirmed && chainHref ? (
                  <a href={chainHref} target="_blank" rel="noopener noreferrer">
                    Stellar testnet{chain?.ledger != null ? ` · ledger ${chain.ledger}` : ""}{" "}
                    <span aria-hidden="true">↗</span>
                  </a>
                ) : chainConfirmed ? (
                  <>Stellar testnet{chain?.ledger != null ? ` · ledger ${chain.ledger}` : ""}</>
                ) : (
                  "registro local — sin anclaje on-chain"
                )}
              </dd>
            </div>
          </dl>
        )}
        <p className="veredicto__pie">
          {chainConfirmed
            ? "Verificación de la bodega con registro on-chain en Stellar Testnet — sin certificación externa."
            : "Verificación local de la bodega — sin anclaje en Stellar ni certificación externa."}
          {d.unit?.state === "suspicious"
            ? " Esta unidad tiene una señal de anomalía: revisala con la bodega."
            : ""}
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

      {d.timeline && d.timeline.length > 0 && (
        <section className="trazabilidad" aria-labelledby="t-traza">
          <h2 className="verificacion__titulo" id="t-traza">Recorrido declarado del lote</h2>
          <ol className="trazabilidad__lista">
            {d.timeline.map((ev, i) => (
              <li key={i} className={`trazabilidad__item${ev.revoked ? " trazabilidad__item--revocado" : ""}`}>
                <p className="trazabilidad__paso">
                  <strong>{labelEventKind(ev.kind)}</strong>
                  {ev.actorName && (
                    <span className="trazabilidad__actor">
                      {" "}· {ev.actorName}
                      {ev.actorRole ? ` (${labelActorRole(ev.actorRole)})` : ""}
                    </span>
                  )}
                  {ev.confirmed && !ev.revoked && (
                    <span className="trazabilidad__confirma" title="El actor confirmó esta declaración con acuse registrado">
                      confirmado por el actor
                    </span>
                  )}
                  {ev.revoked && <span className="trazabilidad__revocado">invalidado</span>}
                </p>
                {ev.description && <p className="trazabilidad__desc">{ev.description}</p>}
                <p className="trazabilidad__fecha">{formatTimestamp(ev.at)}</p>
              </li>
            ))}
          </ol>
          <p className="verificacion__nota">
            Declaraciones de la cadena registradas en VinoTrack — la confirmación del actor
            es un acuse de recibo, no una certificación independiente.
          </p>
        </section>
      )}

      {snap?.elabel ? <ELabel payload={snap.elabel as never} /> : null}

      {/* evidencia G1 del LOTE — solo si hay comprobante registrado */}
      {lot?.hasReceipt === true && snap && !fase.vitrina && (
        <ReceiptVerify lotId={lot.id} payload={snap} recalled={recalled} />
      )}

      {/* escaneo anónimo opt-in — fuera del e-label, sin IP/dispositivo */}
      {verifiable && !fase.vitrina && (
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
            <p className="verificacion__resultado" role="status">
              <span className={scan.anomaly ? "verificacion__mal" : "verificacion__ok"}>
                {scan.idempotent ? "Lectura ya registrada (idempotente)." : "Lectura registrada."}
                {scan.anomaly ? ` Señal de anomalía: ${scan.anomaly} — revisar con la bodega.` : ""}
              </span>
            </p>
          )}
          {scan.fase === "error" && (
            <p className="verificacion__resultado" role="alert">
              <span className="verificacion__mal">No se pudo registrar: {scan.mensaje}</span>
            </p>
          )}
        </section>
      )}

      <Tutoriales />

      <p className="ficha-publica__pie">
        <Link to="/">Volver al Herbario</Link>
      </p>
    </article>
  );
}
