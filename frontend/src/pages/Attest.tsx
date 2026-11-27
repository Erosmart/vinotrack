import { useParams } from "react-router-dom";

// SPEC §7 — portal proveedor/lab: revisa el registro y firma con Freighter.
// El actor no necesita XLM: el backend patrocina la fee (fee-bump).
export function Attest() {
  const { token } = useParams();
  // TODO: load invitation by token → show record → sign with freighter → POST /records/:id/attest
  return <main>Firmar registro — invitación {token}</main>;
}
