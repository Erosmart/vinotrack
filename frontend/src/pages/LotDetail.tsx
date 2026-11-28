import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { plateFor } from "../lib/plates";
import type { LotRow } from "../lib/types";
import { PlateFigure } from "../components/Plate";
import { FileteCentral } from "../components/Ornaments";

const ESTADO_TXT: Record<LotRow["state"], string> = {
  draft: "borrador",
  closed: "cerrado",
  published: "publicado",
};

// Detalle del lote en el cuaderno: datos, cierre con confirmación y
// publicación local de la ficha — todo con guardas de "en curso".
// El envoltorio clavea por id: al navegar entre lotes no queda estado
// residual (cantidad, confirmación, aviso) del lote anterior.
export function LotDetail() {
  const { id = "" } = useParams();
  return <LotDetailInner key={id} id={id} />;
}

function LotDetailInner({ id }: { id: string }) {
  const [lot, setLot] = useState<LotRow | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // cierre en dos pasos: cantidad → confirmación → POST
  const [qty, setQty] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [busy, setBusy] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(() => {
    api
      .getLot(id)
      .then(setLot)
      .catch((e) => {
        if (e instanceof ApiError && e.status === 404) setNotFound(true);
        else setError(e instanceof ApiError ? e.message : "error inesperado");
      });
  }, [id]);

  useEffect(cargar, [cargar]);

  const cerrar = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1) {
      setAviso("La cantidad real debe ser un entero mayor que cero.");
      return;
    }
    if (lot && n > lot.plannedQty) {
      setAviso(`No puede superar lo planificado (${lot.plannedQty}).`);
      return;
    }
    setConfirmando(true);
  };

  const confirmarCierre = async () => {
    if (busy) return;
    setBusy(true);
    setAviso(null);
    try {
      const updated = await api.closeLot(id, Number(qty));
      setLot(updated);
      setConfirmando(false);
      setQty("");
    } catch (err) {
      setAviso(err instanceof ApiError ? err.message : "error inesperado");
      setConfirmando(false);
    } finally {
      setBusy(false);
    }
  };

  const publicar = async () => {
    if (busy) return;
    setBusy(true);
    setAviso(null);
    try {
      const updated = await api.publishLot(id);
      setLot(updated);
    } catch (err) {
      setAviso(err instanceof ApiError ? err.message : "error inesperado");
    } finally {
      setBusy(false);
    }
  };

  if (notFound) {
    return (
      <div className="aviso-page">
        <h1>Lote no encontrado</h1>
        <p>
          El lote <code>{id}</code> no existe en este cuaderno.
        </p>
        <Link className="btn btn--linea" to="/bodega">
          Volver al cuaderno
        </Link>
      </div>
    );
  }
  if (error) {
    return (
      <div className="aviso-page">
        <h1>No se pudo leer el lote</h1>
        <p>{error}</p>
        <Link className="btn btn--linea" to="/bodega">
          Volver al cuaderno
        </Link>
      </div>
    );
  }
  if (!lot) {
    return (
      <p className="cuaderno__cargando" role="status">
        Abriendo la ficha del lote…
      </p>
    );
  }

  const plate = plateFor(lot.product);

  return (
    <div className="lote-detalle">
      <header className="lote-detalle__cab">
        <div>
          <p className="lote-detalle__kicker">Ficha de lote · cuaderno</p>
          <h1 className="lote-detalle__titulo">
            {lot.id}{" "}
            <span className={`estado estado--${lot.state}`}>
              {ESTADO_TXT[lot.state]}
            </span>
          </h1>
        </div>
        <Link className="btn btn--linea" to="/bodega">
          ← Cuaderno
        </Link>
      </header>
      <FileteCentral className="lote-detalle__filete" />

      <div className="lote-detalle__cuerpo">
        <section className="lote-detalle__datos" aria-label="Datos del lote">
          <dl className="ficha-datos">
            <div>
              <dt>Producto</dt>
              <dd>{lot.product}</dd>
            </div>
            <div>
              <dt>Añada</dt>
              <dd>{lot.vintage}</dd>
            </div>
            <div>
              <dt>Botellas planificadas</dt>
              <dd>{lot.plannedQty}</dd>
            </div>
            <div>
              <dt>Embotellado</dt>
              <dd>{lot.bottledOn || "—"}</dd>
            </div>
          </dl>
          <p className="lote-detalle__nota">
            {lot.state === "draft" &&
              "Lote en borrador: aún no tiene ficha pública ni huella congelada."}
            {lot.state === "closed" &&
              "Lote cerrado: la ficha local está congelada y puede publicarse en el Herbario."}
            {lot.state === "published" &&
              "Lote publicado: la ficha es visible en el Herbario (registro local, sin anclaje en Stellar)."}
          </p>
        </section>

        <aside className="lote-detalle__lamina">
          <PlateFigure plate={plate} />
        </aside>
      </div>

      {/* ---- Acciones por estado ---- */}
      <section className="lote-detalle__acciones" aria-label="Acciones del lote">
        {aviso ? (
          <p className="aviso aviso--error" role="alert">
            {aviso}
          </p>
        ) : null}

        {lot.state === "draft" && !confirmando && (
          <form className="cierre" onSubmit={cerrar} noValidate>
            <h2 className="cierre__titulo">Cerrar el lote</h2>
            <p className="cierre__nota">
              El cierre congela la ficha local con la cantidad real
              embotellada. Es un paso único e inmutable.
            </p>
            <div className="cierre__fila">
              <label htmlFor="actualQty">Botellas reales</label>
              <input
                id="actualQty"
                type="number"
                inputMode="numeric"
                min={1}
                max={lot.plannedQty}
                step={1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                required
              />
              <button type="submit" className="btn btn--tinta" disabled={busy}>
                Revisar cierre
              </button>
            </div>
          </form>
        )}

        {lot.state === "draft" && confirmando && (
          <div className="confirmacion" role="alertdialog" aria-labelledby="t-conf">
            <h2 id="t-conf">¿Confirmar el cierre?</h2>
            <p>
              Se congelará la ficha de <strong>{lot.id}</strong> con{" "}
              <strong>{qty} botellas</strong>. No se podrá cambiar después;
              un reintento con otra cantidad será rechazado.
            </p>
            <div className="confirmacion__botones">
              <button
                type="button"
                className="btn btn--granate"
                onClick={confirmarCierre}
                disabled={busy}
              >
                {busy ? "Cerrando…" : "Confirmar cierre"}
              </button>
              <button
                type="button"
                className="btn btn--linea"
                onClick={() => setConfirmando(false)}
                disabled={busy}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {lot.state === "closed" && (
          <div className="publicacion">
            <h2 className="publicacion__titulo">Publicar ficha local</h2>
            <p className="publicacion__nota">
              La ficha quedará visible en el Herbario como registro local.
              No se genera anclaje en Stellar, ni transacción, ni enlace
              externo — solo la huella SHA-256 del retrato congelado.
            </p>
            <button
              type="button"
              className="btn btn--granate"
              onClick={publicar}
              disabled={busy}
            >
              {busy ? "Publicando…" : "Publicar ficha local"}
            </button>
          </div>
        )}

        {lot.state === "published" && (
          <div className="publicacion">
            <h2 className="publicacion__titulo">Ficha pública disponible</h2>
            <div className="publicacion__enlaces">
              <Link className="btn btn--tinta" to={`/l/${lot.id}`}>
                Abrir ficha pública
              </Link>
              <a
                className="btn btn--linea"
                href={api.qrUrl(lot.id)}
                download={`${lot.id}-ficha-local.png`}
              >
                Descargar QR de la ficha
              </a>
            </div>
            <p className="publicacion__qr-nota">
              El QR codifica la URL pública{" "}
              <code>/l/{lot.id}</code> y se genera en el backend (PNG real,
              sin servicios externos).
            </p>
            <img
              className="publicacion__qr-img"
              src={api.qrUrl(lot.id)}
              alt={`Código QR de la ficha pública del lote ${lot.id}`}
              width={120}
              height={120}
            />
          </div>
        )}
      </section>
    </div>
  );
}
