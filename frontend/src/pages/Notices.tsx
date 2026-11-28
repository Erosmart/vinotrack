import { Link, useParams } from "react-router-dom";

// Avisos honestos para rutas sin soporte en esta demo local:
// /attest/:token (firma de terceros) y 404.
// /v/:code lo resuelve PublicPage con su propio aviso.
export function Unavailable({ kind }: { kind: "attest" | "404" }) {
  const { token } = useParams();

  if (kind === "attest") {
    return (
      <div className="aviso-page">
        <p className="aviso-page__kicker">Firma de terceros</p>
        <h1>Invitación no disponible</h1>
        <p>
          La invitación <code>{token}</code> no existe en esta demo local:
          no hay actores externos ni firmas en Stellar. Cuando exista el
          circuito real, este portal mostrará el registro a firmar.
        </p>
        <Link className="btn btn--linea" to="/">
          Volver al Herbario
        </Link>
      </div>
    );
  }
  return (
    <div className="aviso-page">
      <p className="aviso-page__kicker">Error 404</p>
      <h1>Página no encontrada</h1>
      <p>Esta hoja del herbario no existe o fue retirada.</p>
      <Link className="btn btn--linea" to="/">
        Volver al Herbario
      </Link>
    </div>
  );
}
