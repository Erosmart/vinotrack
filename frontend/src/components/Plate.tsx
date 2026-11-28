import { useRef, useState } from "react";
import type { Plate } from "../lib/plates";

// Lámina del Herbario: imagen histórica en multiply sobre papel +
// 'Ver detalle' abre un <dialog> nativo con la lámina a tamaño natural.
// Escape cierra; el foco vuelve al botón que la abrió (comportamiento
// nativo de showModal/close). Dentro del diálogo se puede inspeccionar la
// lámina entera o un detalle ampliado (hoja / racimo) sin deformarla:
// object-fit cover recorta, nunca estira.
const VISTAS = [
  { id: "entera", label: "Lámina entera" },
  { id: "hoja", label: "Hoja" },
  { id: "racimo", label: "Racimo" },
] as const;
type Vista = (typeof VISTAS)[number]["id"];

const VISTA_TXT: Record<Vista, string> = {
  entera: "Lámina entera",
  hoja: "Detalle · hoja",
  racimo: "Detalle · racimo",
};

export function PlateFigure({
  plate,
  className = "",
}: {
  plate: Plate;
  className?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openBtnRef = useRef<HTMLButtonElement>(null);
  const [vista, setVista] = useState<Vista>("entera");

  const show = () => {
    setVista("entera");
    dialogRef.current?.showModal();
    // Enfocar el botón de cierre para que Tab tenga un destino claro.
    dialogRef.current
      ?.querySelector<HTMLButtonElement>(".lamina-dialog__cerrar")
      ?.focus();
  };
  const hide = () => {
    dialogRef.current?.close();
    openBtnRef.current?.focus();
  };

  const crop = vista === "entera" ? null : plate.crops[vista];

  return (
    <figure className={`lamina ${className}`}>
      <div className="lamina__marco">
        <img
          className="lamina__img"
          src={plate.src}
          alt={plate.alt}
          width={plate.cultivar === "Malbec" ? 740 : 690}
          height={plate.cultivar === "Malbec" ? 1070 : 1152}
          loading={className.includes("portada") ? "eager" : "lazy"}
        />
        <span className="lamina__sello" aria-hidden="true">
          {plate.folio}
        </span>
      </div>
      <figcaption className="lamina__pie">
        <span className="lamina__pie-txt">{plate.caption}</span>
        <span className="lamina__pie-sin">{plate.synonym}</span>
      </figcaption>
      <button
        ref={openBtnRef}
        type="button"
        className="lamina__ver"
        onClick={show}
        aria-haspopup="dialog"
      >
        Ver detalle de la lámina
      </button>

      <dialog
        ref={dialogRef}
        className="lamina-dialog"
        aria-label={`Detalle de la lámina ${plate.folio}`}
        onClick={(e) => {
          // Clic en el fondo (fuera del contenido) cierra.
          if (e.target === dialogRef.current) hide();
        }}
      >
        <div className="lamina-dialog__caja">
          <img
            className={`lamina-dialog__img${crop ? " lamina-dialog__img--crop" : ""}`}
            src={plate.src}
            alt={crop ? `${plate.alt} — ${VISTA_TXT[vista].toLowerCase()}` : plate.alt}
            style={crop ? { objectPosition: crop } : undefined}
          />
          <div className="lamina-dialog__meta">
            <div className="lamina-dialog__textos">
              <p className="lamina-dialog__folio">{plate.folio}</p>
              <p className="lamina-dialog__sin">{plate.synonym}</p>
              <p className="lamina-dialog__region" aria-live="polite">
                {VISTA_TXT[vista]}
              </p>
            </div>
            <div
              className="lamina-dialog__vistas"
              role="group"
              aria-label="Detalle a inspeccionar"
            >
              {VISTAS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className={`lamina-dialog__vista${vista === v.id ? " lamina-dialog__vista--sel" : ""}`}
                  aria-pressed={vista === v.id}
                  onClick={() => setVista(v.id)}
                >
                  {v.label}
                </button>
              ))}
              <button
                type="button"
                className="btn btn--granate lamina-dialog__cerrar"
                onClick={hide}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      </dialog>
    </figure>
  );
}
