import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { checkPayloadHash, type HashCheck } from "../lib/hash";
import { plateForOpt } from "../lib/plates";
import type { PublicLot } from "../lib/types";
import { PlateFigure } from "../components/Plate";
import { ELabel } from "../components/ELabel";
import { ReceiptVerify } from "../components/ReceiptVerify";
import { ChainBadge } from "../components/ChainBadge";
import { FileteCentral } from "../components/Ornaments";
import { Tutoriales } from "../components/Tutoriales";
import { vitrinaPorLote } from "../lib/vitrina";
import { formatTimestamp, labelEventKind } from "../lib/labels";

type Estado =
  | { fase: "cargando" }
  | { fase: "ok"; data: PublicLot; vitrina?: boolean }
  | { fase: "no-encontrada" }
  | { fase: "error"; mensaje: string };

type Check =
  | { fase: "inactivo" }
  | { fase: "calculando" }
  | ({ fase: "listo" } & HashCheck)
  | { fase: "fallo"; mensaje: string };

// /l/:lot — ficha pública del lote: lámina, datos, e-label separado y
// verificación local de la huella (SHA-256 recomputado en el navegador).
// /v/:code — código de botella: no soportado en esta demo → aviso honesto.
export function PublicPage() {
  const { lot, code } = useParams();

  if (code) return <CodigoBotella code={code} />;
  // key por lote: al pasar de /l/A a /l/B no queda el estado (ni el
  // resultado de la verificación) del lote anterior.
  return <FichaLote key={lot} id={lot ?? ""} />;
}

function CodigoBotella({ code }: { code: string }) {
  return (
    <div className="aviso-page">
      <p className="aviso-page__kicker">Escaneo por botella</p>
      <h1>Código no disponible en esta demo</h1>
      <p>
        El código <code>{code}</code> corresponde a una botella individual.
        Esta edición local solo publica <strong>fichas de lote</strong>; la
        verificación por unidad llega con la fase de códigos, que aún no
        está implementada.
      </p>
      <Link className="btn btn--linea" to="/">
        Volver al Herbario
      </Link>
    </div>
  );
}

function FichaLote({ id }: { id: string }) {
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });
  const [check, setCheck] = useState<Check>({ fase: "inactivo" });

  useEffect(() => {
    let vivo = true;
    api
      .getPublicLot(id)
      .then((data) => vivo && setEstado({ fase: "ok", data }))
      .catch((e) => {
        if (!vivo) return;
        // La ficha de la vitrina responde SIEMPRE — el payload congelado
        // recomputable acá mismo y el anclaje testnet son los reales de la
        // demo de referencia (ver lib/vitrina). Los datos vivos de la
        // instancia, cuando existen, siempre ganan porque este camino solo
        // se toma cuando la API no conoce el lote.
        const vitrina = vitrinaPorLote(id);
        if (vitrina && e instanceof ApiError && (e.status === 404 || e.status === 0)) {
          setEstado({ fase: "ok", data: vitrina.ficha as unknown as PublicLot, vitrina: true });
          return;
        }
        if (e instanceof ApiError && e.status === 404)
          setEstado({ fase: "no-encontrada" });
        else
          setEstado({
            fase: "error",
            mensaje: e instanceof ApiError ? e.message : "error inesperado",
          });
      });
    return () => {
      vivo = false;
    };
  }, [id]);

  const verificar = async () => {
    if (estado.fase !== "ok" || check.fase === "calculando") return;
    setCheck({ fase: "calculando" });
    try {
      const res = await checkPayloadHash(
        estado.data.payload,
        estado.data.dataHash,
      );
      setCheck({ fase: "listo", ...res });
    } catch (e) {
      setCheck({
        fase: "fallo",
        mensaje: e instanceof Error ? e.message : "no se pudo calcular",
      });
    }
  };

  if (estado.fase === "cargando") {
    return (
      <p className="cuaderno__cargando" role="status">
        Abriendo la ficha pública…
      </p>
    );
  }
  if (estado.fase === "no-encontrada") {
    return (
      <div className="aviso-page">
        <h1>Ficha no encontrada</h1>
        <p>
          El lote <code>{id}</code> no existe o aún no está publicado. Los
          borradores y lotes desconocidos no tienen ficha pública.
        </p>
        <Link className="btn btn--linea" to="/">
          Volver al Herbario
        </Link>
      </div>
    );
  }
  if (estado.fase === "error") {
    return (
      <div className="aviso-page">
        <h1>No se pudo leer la ficha</h1>
        <p>{estado.mensaje}</p>
        <Link className="btn btn--linea" to="/">
          Volver al Herbario
        </Link>
      </div>
    );
  }

  const { payload: p, dataHash, registry } = estado.data;
  const recalled = estado.data.recalled === true;
  const chain = !recalled ? (estado.data.chain ?? null) : null;
  // La ilustración sigue a la CEPA declarada (p.cultivar), no al nombre
  // comercial; sin lámina conocida → bloque neutro, NUNCA Malbec falso.
  const plate = plateForOpt(p.cultivar ?? p.product);
  const elabel = p.elabel;
  // v2 = snapshot de bodega real (VINOTRACK_APP); v1 = fixture demo.
  const declaredReal = p.v === 2;
  const subParts = [p.winery, p.region, `lote ${p.lot}`].filter(Boolean);

  return (
    <article className="ficha-publica">
      {recalled && (
        <p className="aviso-retirada" role="alert">
          <strong>LOTE RETIRADO.</strong> {estado.data.recalledReason ?? "La bodega retiró este lote."} No consumir.
        </p>
      )}
      <header className="ficha-publica__cab">
        <p className="ficha-publica__kicker">
          Ficha pública de lote · registro {registry}
        </p>
        <h1 className="ficha-publica__titulo">
          {p.product} <em>{p.vintage}</em>
        </h1>
        <p className="ficha-publica__sub">
          {subParts.join(" · ")}
        </p>
        {chain && (
          <p className="ficha-publica__chain">
            <ChainBadge chain={chain} size="lg" />
          </p>
        )}
        {estado.vitrina && (
          <p className="vitrina-nota">
            Vitrina estática de la demo — esta instancia aún no sembró su copia
            viva. La huella se recomputa acá mismo y el anclaje en Stellar
            testnet es real y consultable en el badge de arriba.
          </p>
        )}
        <FileteCentral className="ficha-publica__filete" />
      </header>

      <div className="ficha-publica__cuerpo">
        {plate ? (
          <PlateFigure plate={plate} />
        ) : (
          <figure className="lamina lamina--vacia" aria-label="Sin lámina ilustrada para esta variedad">
            <div className="lamina__marco lamina__marco--vacio">
              <span className="lamina__inicial" aria-hidden="true">
                {(p.cultivar ?? p.product ?? "?").slice(0, 1)}
              </span>
            </div>
            <figcaption className="lamina__pie">
              <span className="lamina__pie-txt">
                Sin lámina ilustrada para esta variedad — ficha textual.
              </span>
            </figcaption>
          </figure>
        )}

        <section className="ficha-publica__datos" aria-label="Datos del lote">
          <dl className="ficha-datos ficha-datos--publica">
            <div>
              <dt>Lote</dt>
              <dd>{p.lot}</dd>
            </div>
            <div>
              <dt>Producto</dt>
              <dd>{p.product}</dd>
            </div>
            <div>
              <dt>Añada</dt>
              <dd>{p.vintage}</dd>
            </div>
            <div>
              <dt>Región</dt>
              <dd>{p.region}</dd>
            </div>
            <div>
              <dt>Formato</dt>
              <dd>{p.formatMl} ml</dd>
            </div>
            <div>
              <dt>Botellas</dt>
              <dd>{p.bottles}</dd>
            </div>
            <div>
              <dt>Embotellado</dt>
              <dd>{p.bottledOn}</dd>
            </div>
            <div>
              <dt>Estado del registro</dt>
              <dd>{declaredReal ? "local · declarado por la bodega" : "local · ficticio"}</dd>
            </div>
          </dl>
        </section>
      </div>

      {/* ---- e-label compartido (6 idiomas, payload congelado) ---- */}
      {elabel ? (
        <ELabel payload={elabel} />
      ) : (
        <p className="elabel elabel--vacia">Sin e-label declarada para este lote.</p>
      )}

      {/* ---- Origen declarado + línea de tiempo (modo app) ---- */}
      {(p.provenance?.sources?.length || estado.data.timeline?.length) ? (
        <section className="trazabilidad ficha-origen-sec" aria-labelledby="t-origen">
          <h2 className="verificacion__titulo" id="t-origen">Origen declarado</h2>
          <p className="verificacion__nota">
            Declarado por la bodega — sin acreditación externa.
          </p>
          {p.provenance?.sources?.length ? (
            <ul className="panel__lista ficha-origen">
              {p.provenance.sources.map((s, i) => (
                <li key={i} className="panel__item ficha-origen__item">
                  <div className="ficha-origen__cab">
                    <strong>{s.label ?? s.kind ?? "origen"}</strong>
                    <span className="ficha-origen__pct">{s.pct ?? "?"}%</span>
                  </div>
                  {!!s.sources?.length && (
                    <ul className="ficha-origen__sub">
                      {(s.sources as { kind?: string; label?: string; pct?: number }[]).map((h, j) => (
                        <li key={j}>
                          {h.label ?? h.kind ?? "cosecha"}{" "}
                          <span className="panel__nota">· {h.pct ?? "?"}%</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
          {estado.data.timeline?.length ? (
            <>
              <h3 className="ficha-origen__subtitulo">Recorrido declarado</h3>
              <ol className="trazabilidad__lista">
                {estado.data.timeline.map((t, i) => (
                  <li key={i} className={`trazabilidad__item${t.revoked ? " trazabilidad__item--revocado" : ""}`}>
                    <p className="trazabilidad__paso">
                      <strong>{labelEventKind(t.kind)}</strong>
                      {t.revoked && <span className="trazabilidad__revocado">invalidado</span>}
                    </p>
                    {t.description && <p className="trazabilidad__desc">{t.description}</p>}
                    <p className="trazabilidad__fecha">{formatTimestamp(t.at)}</p>
                  </li>
                ))}
              </ol>
            </>
          ) : null}
        </section>
      ) : null}

      {/* ---- Verificación local de la huella ---- */}
      <section className="verificacion" aria-labelledby="t-verif">
        <h2 className="verificacion__titulo" id="t-verif">
          Comprobación de la huella local
        </h2>
        <p className="verificacion__nota">
          Se recalcula el SHA-256 del retrato canónico mostrado arriba y se
          compara con la huella congelada al publicar. Es una verificación
          <strong> local</strong>: no consulta ninguna cadena ni red.
          {recalled ? " El lote está retirado: la comprobación no da resultado positivo." : ""}
        </p>
        <button
          type="button"
          className="btn btn--tinta"
          onClick={verificar}
          disabled={check.fase === "calculando" || recalled}
        >
          {check.fase === "calculando"
            ? "Calculando…"
            : recalled
              ? "Lote retirado — sin verificación positiva"
              : "Comprobar huella local"}
        </button>

        <div className="verificacion__resultado" aria-live="polite">
          {check.fase === "listo" && check.ok && recalled && (
            <p className="verificacion__mal" role="alert">
              <strong>Sin resultado positivo.</strong> El lote está retirado;
              la comprobación de huella no aplica como verificación.
            </p>
          )}
          {check.fase === "listo" && check.ok && !recalled && (
            <p className="verificacion__ok">
              <strong>Coincide con el registro local.</strong> Sin anclaje en
              Stellar.
              <br />
              <code className="verificacion__hash">{check.computed}</code>
            </p>
          )}
          {check.fase === "listo" && !check.ok && (
            <p className="verificacion__mal" role="alert">
              <strong>La huella no coincide.</strong> El retrato mostrado fue
              alterado o la huella registrada no corresponde.
              <br />
              <code className="verificacion__hash">{check.computed}</code>
            </p>
          )}
          {check.fase === "fallo" && (
            <p className="verificacion__mal" role="alert">
              <strong>No se pudo calcular la huella.</strong> {check.mensaje}
            </p>
          )}
        </div>
      </section>

      {/* ---- Evidencia G1/Testnet (solo si el lote tiene comprobante) ---- */}
      {estado.data.hasReceipt === true && !estado.vitrina && (
        <ReceiptVerify
          key={id}
          lotId={id}
          payload={estado.data.payload}
          recalled={recalled}
        />
      )}

      <Tutoriales />

      <p className="ficha-publica__pie">
        {declaredReal
          ? estado.data.hasReceipt === true
            ? "Datos declarados por la bodega — con evidencia Testnet consultable arriba."
            : "Datos declarados por la bodega — no hay certificación externa implícita; consultar la evidencia de cada lote."
          : "Documento de demostración: todos los datos son ficticios."}
      </p>
    </article>
  );
}
