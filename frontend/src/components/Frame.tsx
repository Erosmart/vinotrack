import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { MarcaVinoTrack, FileteCentral, Roseta } from "./Ornaments";
import { appMode, type AppMode } from "../lib/mode";

// Marco compartido: cabecera de libro (marca + wordmark + navegación),
// filete con roseta y colofón con atribuciones. El texto del modo demo
// solo aparece cuando el backend realmente corre en modo demo; hasta
// resolver /api/mode no se afirma ningún modo.
export function Frame() {
  const [mode, setMode] = useState<AppMode | null>(null);
  useEffect(() => {
    let vivo = true;
    appMode()
      .then((m) => vivo && setMode(m))
      .catch(() => vivo && setMode(null));
    return () => { vivo = false; };
  }, []);
  const isApp = mode === "app";
  const isDemo = mode === "demo";

  return (
    <div className="libro">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="masthead">
        <div className="masthead__fila">
          <NavLink to="/" className="marca" aria-label="VinoTrack — Herbario">
            <MarcaVinoTrack className="marca__icono" />
            <span className="marca__texto">
              VinoTrack
              <span className="marca__sub">
                {isApp ? "registro de bodegas" : "herbario de cepas"}
              </span>
            </span>
          </NavLink>
          <nav className="masthead__nav" aria-label="Secciones">
            {isApp ? (
              <>
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) => `navlink${isActive ? " navlink--activo" : ""}`}
                >
                  Herbario
                </NavLink>
                <NavLink
                  to="/bodega"
                  className={({ isActive }) => `navlink${isActive ? " navlink--activo" : ""}`}
                >
                  Mi bodega
                </NavLink>
              </>
            ) : (
              <>
                <NavLink
                  to="/"
                  end
                  className={({ isActive }) => `navlink${isActive ? " navlink--activo" : ""}`}
                >
                  Herbario
                </NavLink>
                {isDemo && (
                  <NavLink
                    to="/bodega"
                    className={({ isActive }) => `navlink${isActive ? " navlink--activo" : ""}`}
                  >
                    Cuaderno de bodega
                  </NavLink>
                )}
              </>
            )}
          </nav>
        </div>
        <p className="masthead__demo">
          {isApp
            ? "Registro local de bodegas · datos declarados por cada bodega"
            : isDemo
              ? "Edición local de demostración · datos ficticios · sin anclaje en Stellar"
              : ""}
        </p>
        <FileteCentral className="masthead__filete" />
      </header>

      <main id="contenido" className="contenido" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="colofon">
        <Roseta className="colofon__roseta" />
        <p>
          Láminas de Viala &amp; Vermorel, <em>Ampélographie</em> (dominio
          público), reproducción local recortada —{" "}
          <a href="/plates/CREDITS.md">Créditos de las láminas</a>.
          Tipografías OFL: Cormorant Garamond y Alegreya Sans.{" "}
          {isApp
            ? "Los datos mostrados son declarados por cada bodega; no hay certificación externa implícita — consultar la evidencia de cada lote."
            : isDemo
              ? "Los lotes mostrados son fichas locales de una demo de un solo operador; no son registros certificados ni hay transacciones en ninguna red."
              : ""}
        </p>
      </footer>
    </div>
  );
}
