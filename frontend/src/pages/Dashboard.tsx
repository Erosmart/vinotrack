import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import type { LotRow } from "../lib/types";
import { FileteCentral, Zarcillo } from "../components/Ornaments";

const ESTADO_TXT: Record<LotRow["state"], string> = {
  draft: "borrador",
  closed: "cerrado",
  published: "publicado",
};
const ESTADOS: (LotRow["state"] | "todos")[] = [
  "todos",
  "draft",
  "closed",
  "published",
];

// Cuaderno de bodega — el libro mayor del demo: cada fila es un lote de
// embotellado con su estado (borrador → cerrado → publicado localmente).
export function Dashboard() {
  const [lots, setLots] = useState<LotRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState<LotRow["state"] | "todos">("todos");

  const cargar = () => {
    api
      .listLots()
      .then(setLots)
      .catch((e) =>
        setError(e instanceof ApiError ? e.message : "error inesperado"),
      );
  };
  useEffect(cargar, []);

  const filtrados = useMemo(() => {
    if (!lots) return [];
    const t = q.trim().toLowerCase();
    return lots.filter((l) => {
      if (estado !== "todos" && l.state !== estado) return false;
      if (!t) return true;
      return (
        l.id.toLowerCase().includes(t) ||
        l.product.toLowerCase().includes(t) ||
        String(l.vintage).includes(t)
      );
    });
  }, [lots, q, estado]);

  return (
    <div className="cuaderno">
      <header className="cuaderno__cab">
        <div>
          <p className="cuaderno__kicker">Registrum · uso interno de la demo</p>
          <h1 className="cuaderno__titulo">Cuaderno de bodega</h1>
        </div>
        <Link className="btn btn--tinta" to="/lots/new">
          Nuevo lote
        </Link>
        <Zarcillo className="cuaderno__zarcillo" />
      </header>
      <FileteCentral className="cuaderno__filete" />

      <div className="cuaderno__filtros">
        <div className="cuaderno__buscar">
          <label htmlFor="buscar-cuaderno">Buscar lote</label>
          <input
            id="buscar-cuaderno"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Lote, cepa o añada…"
            autoComplete="off"
          />
        </div>
        <div className="cuaderno__estado">
          <label htmlFor="filtro-estado">Estado</label>
          <select
            id="filtro-estado"
            value={estado}
            onChange={(e) =>
              setEstado(e.target.value as LotRow["state"] | "todos")
            }
          >
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {e === "todos" ? "Todos" : ESTADO_TXT[e]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? (
        <div className="aviso aviso--error" role="alert">
          <p>
            <strong>No se pudo abrir el cuaderno.</strong> {error}.
          </p>
        </div>
      ) : lots === null ? (
        <p className="cuaderno__cargando" role="status">
          Abriendo el cuaderno…
        </p>
      ) : filtrados.length === 0 ? (
        <div className="cuaderno__vacio">
          <p>
            {q || estado !== "todos"
              ? "Ningún lote coincide con el filtro."
              : "El cuaderno está vacío. Crea el primer lote."}
          </p>
          {q || estado !== "todos" ? (
            <button
              type="button"
              className="btn btn--linea"
              onClick={() => {
                setQ("");
                setEstado("todos");
              }}
            >
              Limpiar filtros
            </button>
          ) : (
            <Link className="btn btn--linea" to="/lots/new">
              Nuevo lote
            </Link>
          )}
        </div>
      ) : (
        <div className="cuaderno__tabla-caja">
          <table className="cuaderno__tabla">
            <thead>
              <tr>
                <th scope="col">Lote</th>
                <th scope="col">Producto</th>
                <th scope="col">Añada</th>
                <th scope="col">Planificado</th>
                <th scope="col">Embotellado</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((l) => (
                <tr key={l.id}>
                  <td>
                    <Link className="cuaderno__id" to={`/lots/${l.id}`}>
                      {l.id}
                    </Link>
                  </td>
                  <td>{l.product}</td>
                  <td>{l.vintage}</td>
                  <td>{l.plannedQty} bot.</td>
                  <td>{l.bottledOn || "—"}</td>
                  <td>
                    <span className={`estado estado--${l.state}`}>
                      {ESTADO_TXT[l.state]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="cuaderno__pie">
        Los lotes <em>borrador</em> aún no tienen ficha; al cerrar se congela
        el retrato local y solo entonces puede publicarse en el Herbario.
      </p>
    </div>
  );
}
