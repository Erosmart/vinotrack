import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { PLATES } from "../lib/plates";
import type { Cultivar } from "../lib/types";
import { FileteCentral } from "../components/Ornaments";

function fechaValida(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// Nuevo lote de embotellado — formulario breve: cepa, añada, cantidad
// planificada y fecha de embotellado. El número L-AAAA-NNNN lo asigna el
// backend dentro de una transacción.
export function LotNew() {
  const nav = useNavigate();
  const [product, setProduct] = useState<Cultivar>("Malbec");
  const [vintage, setVintage] = useState("");
  const [plannedQty, setPlannedQty] = useState("");
  const [bottledOn, setBottledOn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});

  const validar = (): boolean => {
    const errs: Record<string, string> = {};
    const v = Number(vintage);
    if (!vintage || !Number.isInteger(v) || v < 1900 || v > 2200)
      errs.vintage = "Añada entre 1900 y 2200.";
    const q = Number(plannedQty);
    if (!plannedQty || !Number.isInteger(q) || q < 1 || q > 1_000_000)
      errs.plannedQty = "Cantidad entera mayor que cero.";
    if (!bottledOn || !fechaValida(bottledOn))
      errs.bottledOn = "Fecha válida AAAA-MM-DD.";
    setFieldErr(errs);
    return Object.keys(errs).length === 0;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validar()) return;
    setBusy(true);
    try {
      const lot = await api.createLot({
        product,
        vintage: Number(vintage),
        plannedQty: Number(plannedQty),
        bottledOn,
      });
      nav(`/lots/${lot.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "error inesperado");
      setBusy(false);
    }
  };

  return (
    <div className="lote-form">
      <header className="lote-form__cab">
        <p className="lote-form__kicker">Inscripción de nuevo lote</p>
        <h1 className="lote-form__titulo">Nuevo lote de embotellado</h1>
        <FileteCentral className="lote-form__filete" />
      </header>

      <form className="lote-form__form" onSubmit={submit} noValidate>
        <fieldset className="lote-form__cepas">
          <legend>Producto (cepa del corte)</legend>
          <div className="lote-form__opciones">
            {(["Malbec", "Chardonnay"] as Cultivar[]).map((c) => (
              <label
                key={c}
                className={`lote-form__opcion${product === c ? " lote-form__opcion--sel" : ""}`}
              >
                <input
                  type="radio"
                  name="product"
                  value={c}
                  checked={product === c}
                  onChange={() => setProduct(c)}
                />
                <img src={PLATES[c.toLowerCase()].src} alt="" width={72} height={104} />
                <span>{c}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="lote-form__grid">
          <div className="campo">
            <label htmlFor="vintage">Añada</label>
            <input
              id="vintage"
              type="number"
              inputMode="numeric"
              min={1900}
              max={2200}
              value={vintage}
              onChange={(e) => setVintage(e.target.value)}
              aria-invalid={!!fieldErr.vintage}
              aria-describedby={fieldErr.vintage ? "err-vintage" : undefined}
              required
            />
            {fieldErr.vintage ? (
              <p className="campo__error" id="err-vintage">
                {fieldErr.vintage}
              </p>
            ) : null}
          </div>
          <div className="campo">
            <label htmlFor="plannedQty">Botellas planificadas</label>
            <input
              id="plannedQty"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={plannedQty}
              onChange={(e) => setPlannedQty(e.target.value)}
              aria-invalid={!!fieldErr.plannedQty}
              aria-describedby={
                fieldErr.plannedQty ? "err-plannedQty" : undefined
              }
              required
            />
            {fieldErr.plannedQty ? (
              <p className="campo__error" id="err-plannedQty">
                {fieldErr.plannedQty}
              </p>
            ) : null}
          </div>
          <div className="campo">
            <label htmlFor="bottledOn">Fecha de embotellado</label>
            <input
              id="bottledOn"
              type="date"
              value={bottledOn}
              onChange={(e) => setBottledOn(e.target.value)}
              aria-invalid={!!fieldErr.bottledOn}
              aria-describedby={
                fieldErr.bottledOn ? "err-bottledOn" : undefined
              }
              required
            />
            {fieldErr.bottledOn ? (
              <p className="campo__error" id="err-bottledOn">
                {fieldErr.bottledOn}
              </p>
            ) : null}
          </div>
        </div>

        {error ? (
          <p className="aviso aviso--error" role="alert">
            {error}
          </p>
        ) : null}

        <div className="lote-form__acciones">
          <button type="submit" className="btn btn--tinta" disabled={busy}>
            {busy ? "Inscribiendo…" : "Inscribir lote"}
          </button>
          <Link className="btn btn--linea" to="/bodega">
            Volver al cuaderno
          </Link>
        </div>
      </form>
    </div>
  );
}
