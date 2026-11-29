import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { appApi } from "../lib/appApi";
import { plateForOpt } from "../lib/plates";
import type { LotRow } from "../lib/types";
import { PlateFigure } from "../components/Plate";
import { FileteCentral, Zarcillo } from "../components/Ornaments";
import { QrVerify } from "../components/QrVerify";
import { DemoScan } from "../components/DemoScan";
import { vitrinaHerbario } from "../lib/vitrina";

const ESTADO_TXT: Record<string, string> = {
  draft: "borrador",
  closed: "cerrado",
  published: "publicado",
  recalled: "retirado",
};

// Lámina pública del Herbario. En modo demo consume el fixture; en modo
// app consume /api/herbario (solo fichas publicadas de cada bodega).
// Las láminas sin arte conocido se muestran como fila neutra — nunca
// ilustradas con Malbec por defecto.
interface SheetRow {
  id: string;
  title: string;
  plateKey: string | null;
  datos: string;
  estado: string;
  vitrina?: boolean;
}

// Lámina de la vitrina estática (lib/vitrina): entra cuando la instancia
// todavía no tiene fichas propias — así el índice nunca amanece vacío.
// Marcada como vitrina de muestra; cuando la siembra completa o hay
// fichas reales, desaparece sola porque los datos vivos ganan.
function vitrinaSheets(): SheetRow[] {
  return vitrinaHerbario.map((r) => ({
    id: r.id,
    title: r.product,
    plateKey: r.cultivar,
    datos: `${r.id} · ${r.vintage ?? "s/a"} · ${r.bottledOn ?? ""}`,
    estado: "publicado",
    vitrina: true,
  }));
}

export function Home({ mode = "demo" }: { mode?: "demo" | "app" }) {
  const isApp = mode === "app";
  const [sheets, setSheets] = useState<SheetRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");

  useEffect(() => {
    const fail = (e: unknown) =>
      setError(e instanceof ApiError ? e.message : "error inesperado");
    if (isApp) {
      appApi
        .herbario()
        .then((rows) =>
          setSheets(
            rows.length
              ? rows.map((r) => ({
                  id: r.id,
                  title: r.product,
                  plateKey: r.cultivar,
                  datos: [r.id, r.vintage ?? "s/a", r.bottledOn].filter(Boolean).join(" · "),
                  estado: r.recalled ? "retirado" : "publicado",
                }))
              : // índice vacío (siembra en curso o instancia fresca) — entra la vitrina
                vitrinaSheets(),
          ),
        )
        // índice inaccesible — la vitrina garantiza la muestra igual
        .catch(() => setSheets(vitrinaSheets()));
    } else {
      api
        .listHerbario()
        .then((lots: LotRow[]) =>
          setSheets(
            lots.map((l) => ({
              id: l.id,
              title: l.product,
              plateKey: l.product,
              datos: `${l.id} · ${l.vintage} · ${l.bottledOn}`,
              estado: ESTADO_TXT[l.state] ?? l.state,
            })),
          ),
        )
        .catch(fail);
    }
  }, [isApp]);

  const filtrados = useMemo(() => {
    if (!sheets) return [];
    const t = q.trim().toLowerCase();
    if (!t) return sheets;
    return sheets.filter(
      (s) => s.id.toLowerCase().includes(t) || s.title.toLowerCase().includes(t),
    );
  }, [sheets, q]);

  return (
    <div className="home">
      {/* ---- Portada: dos páginas del herbario ---- */}
      <section className="hero" aria-labelledby="t-hero">
        <div className="hero__texto">
          <h1 className="hero__titulo" id="t-hero">
            Herbario de
            <br />
            <em>cepas</em>
          </h1>
          <p className="hero__marco">
            {isApp
              ? "Un cuaderno público de cepas y cosechas publicadas por las bodegas registradas. Abrí una lámina para conocer la variedad, el origen y la etiqueta de su lote."
              : "Un cuaderno de cepas y cosechas del Valle de Uco. Abrí una lámina para conocer la variedad, el origen y la etiqueta de su lote."}
          </p>
          <div className="hero__acciones">
            <a className="btn btn--tinta" href="#indice">
              Explorar las láminas
            </a>
            <Link className="btn btn--linea" to="/bodega">
              {isApp ? "Entrar a tu bodega" : "Abrir el cuaderno"}
            </Link>
          </div>
        </div>
        <div className="hero__placa">
          <PlateFigure plate={plateForOpt("Malbec")!} className="lamina--portada" />
          <p className="hero__anotacion">
            <Zarcillo className="hero__anotacion-zarcillo" />
            <span className="hero__anotacion-txt">
              <em>Vitis vinifera</em> L.
              <span>Lám. I · Malbec</span>
            </span>
          </p>
        </div>
      </section>

      <FileteCentral className="home__filete" />

      {/* ---- Índice de láminas ---- */}
      <section className="indice" id="indice" aria-labelledby="t-indice">
        <header className="indice__cab">
          <h2 className="indice__titulo" id="t-indice">
            Índice de láminas
          </h2>
          <p className="indice__nota">
            Solo aparecen los lotes publicados. Cada ficha es pública y se
            puede leer sin billetera.
          </p>
        </header>

        <div className="indice__buscar">
          <label htmlFor="buscar-laminas">Buscar en el índice</label>
          <input
            id="buscar-laminas"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Lote, cepa o añada…"
            autoComplete="off"
          />
        </div>

        {error ? (
          <div className="aviso aviso--error" role="alert">
            <p>
              <strong>No se pudo leer el índice.</strong> {error}. ¿Está
              corriendo el backend local?
            </p>
          </div>
        ) : sheets === null ? (
          <p className="indice__cargando" role="status">
            Hojeando el índice…
          </p>
        ) : filtrados.length === 0 ? (
          <div className="indice__vacio">
            <p>
              {q
                ? "Ninguna lámina coincide con la búsqueda."
                : "Todavía no hay láminas publicadas en esta edición."}
            </p>
            {q ? (
              <button
                type="button"
                className="btn btn--linea"
                onClick={() => setQ("")}
              >
                Limpiar búsqueda
              </button>
            ) : isApp ? (
              <Link className="btn btn--linea" to="/bodega">
                Publicar la primera lámina desde tu bodega
              </Link>
            ) : null}
          </div>
        ) : (
          <ul className="indice__lista">
            {filtrados.map((s) => {
              const plate = s.plateKey ? plateForOpt(s.plateKey) : null;
              return (
                <li key={s.id} className="lamina-ficha">
                  <Link
                    to={`/l/${s.id}`}
                    className="lamina-ficha__link"
                    aria-label={`Abrir la ficha pública del lote ${s.id}, ${s.title}`}
                  >
                    {plate ? (
                      <span className="lamina-ficha__marco">
                        <img
                          src={plate.src}
                          alt=""
                          loading="lazy"
                          width={160}
                          height={232}
                        />
                      </span>
                    ) : (
                      <span className="lamina-ficha__marco lamina-ficha__marco--vacio" aria-hidden="true">
                        {s.title.slice(0, 1)}
                      </span>
                    )}
                    <span className="lamina-ficha__meta">
                      {plate && <span className="lamina-ficha__folio">{plate.folio}</span>}
                      <span className="lamina-ficha__producto">
                        {s.title}
                        {!plate && s.plateKey ? ` · ${s.plateKey}` : ""}
                      </span>
                      <span className="lamina-ficha__datos">{s.datos}</span>
                      <span className="lamina-ficha__estado">
                        {s.estado}
                        {s.estado === "retirado" ? " · RETIRADA" : ""}
                        {s.vitrina ? " · vitrina de muestra" : ""}
                      </span>
                      <span className="lamina-ficha__abrir" aria-hidden="true">
                        Abrir ficha <span className="lamina-ficha__flecha">→</span>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ---- verificación de una botella por QR/código — solo en modo app,
          donde existen unidades serializadas reales que verificar ---- */}
      {isApp && <QrVerify />}

      {isApp && <DemoScan />}
    </div>
  );
}
