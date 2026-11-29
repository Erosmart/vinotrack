import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { appApi } from "../lib/appApi";
import { ApiError } from "../lib/api";
import { FileteCentral } from "../components/Ornaments";
import { formatTimestamp, labelActorRole, labelEventKind } from "../lib/labels";

type Invite = Awaited<ReturnType<typeof appApi.invitation>>;
type Fase =
  | { fase: "cargando" }
  | { fase: "ok"; data: Invite }
  | { fase: "no-encontrada" }
  | { fase: "caducada"; data?: Invite }
  | { fase: "error"; mensaje: string };

// /attest/:token — portal público de invitación. Solo lectura mínima +
// acuse local (no es firma ni certificación — lo dice el backend).
export function InvitePage() {
  const { token } = useParams();
  return <InviteInner key={token} token={token ?? ""} />;
}

function InviteInner({ token }: { token: string }) {
  const [fase, setFase] = useState<Fase>({ fase: "cargando" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let vivo = true;
    appApi
      .invitation(token)
      .then((data) => {
        if (!vivo) return;
        // el 200 solo llega con la invitación vigente — expirada/revocada
        // es un 410 que cae en el catch de abajo
        setFase({ fase: "ok", data });
      })
      .catch((e) => {
        if (!vivo) return;
        if (e instanceof ApiError) {
          if (e.status === 404) setFase({ fase: "no-encontrada" });
          else if (e.status === 410) setFase({ fase: "caducada" });
          else if (e.status === 0) setFase({ fase: "error", mensaje: "sin conexión con el backend" });
          else setFase({ fase: "error", mensaje: e.message });
        } else {
          setFase({ fase: "error", mensaje: "error inesperado" });
        }
      });
    return () => { vivo = false; };
  }, [token]);

  const acknowledge = async () => {
    if (busy || fase.fase !== "ok") return;
    setBusy(true);
    try {
      await appApi.acknowledge(token);
      const data = await appApi.invitation(token);
      setFase({ fase: "ok", data });
    } catch {
      setFase({ fase: "error", mensaje: "no se pudo registrar el acuse" });
    } finally {
      setBusy(false);
    }
  };

  if (fase.fase === "cargando")
    return <p className="cuaderno__cargando" role="status">Abriendo la invitación…</p>;
  if (fase.fase === "no-encontrada")
    return (
      <div className="aviso-page">
        <h1>Invitación no disponible</h1>
        <p>El enlace no existe o ya no está disponible. Pedí uno nuevo a la bodega.</p>
        <Link className="btn btn--linea" to="/">Volver</Link>
      </div>
    );
  if (fase.fase === "caducada")
    return (
      <div className="aviso-page">
        <h1>Invitación no disponible</h1>
        <p>Esta invitación expiró o fue revocada. Pedí una nueva a la bodega.</p>
        <Link className="btn btn--linea" to="/">Volver</Link>
      </div>
    );
  if (fase.fase === "error")
    return (
      <div className="aviso-page">
        <h1>No se pudo leer la invitación</h1>
        <p>{fase.mensaje}</p>
        <Link className="btn btn--linea" to="/">Volver</Link>
      </div>
    );

  const d = fase.data;
  return (
    <article className="ficha-publica invitacion">
      <header className="ficha-publica__cab">
        <p className="ficha-publica__kicker">Invitación a evento del registro</p>
        <h1 className="ficha-publica__titulo">{labelEventKind(d.event.kind)}</h1>
        {d.event.description && <p className="ficha-publica__sub">{d.event.description}</p>}
        <FileteCentral className="ficha-publica__filete" />
      </header>

      <section className="ficha-publica__datos">
        <dl className="ficha-datos ficha-datos--publica">
          <div><dt>Actor invitado</dt><dd>{d.actor.name} ({labelActorRole(d.actor.role)})</dd></div>
          <div><dt>Lote</dt><dd>{d.event.lotRef}</dd></div>
          <div><dt>Vence</dt><dd>{formatTimestamp(d.expiresAt)}</dd></div>
        </dl>
      </section>

      <div className="invitacion__acciones">
        {d.acknowledged ? (
          <p className="verificacion__ok" role="status">
            <strong>Acuse ya registrado</strong> para esta invitación.
          </p>
        ) : (
          <button type="button" className="btn btn--tinta" onClick={acknowledge} disabled={busy}>
            {busy ? "Registrando…" : "Registrar acuse de lectura"}
          </button>
        )}
        <p className="verificacion__nota">{d.notice}</p>
      </div>

      <p className="ficha-publica__pie"><Link to="/">Volver al Herbario</Link></p>
    </article>
  );
}
