import { useState } from "react";
import { api, ApiError } from "../lib/api";
import { checkPayloadHash } from "../lib/hash";
import type { LotReceipt } from "../lib/types";

// "Verificar en Stellar Testnet" — SOLO se muestra cuando la ficha del
// lote declara hasReceipt (hay g1_receipt registrado). Cada clic hace
// una lectura ACTUAL contra Testnet vía /api/l/:id/receipt; antes de
// pintar verde se recomputa el SHA-256 del payload MOSTRADO y se
// compara con el dataHash devuelto. Retirado/red caída/huella distinta
// → nunca éxito.

type Fase =
  | { k: "idle" }
  | { k: "cargando" }
  | { k: "ok"; receipt: Extract<LotReceipt, { status: "matches" }>; computed: string }
  | { k: "sin-evidencia"; motivo: string }
  | { k: "fallo"; mensaje: string };

export function ReceiptVerify({
  lotId,
  payload,
  recalled = false,
}: {
  lotId: string;
  payload: unknown;
  recalled?: boolean;
}) {
  const [fase, setFase] = useState<Fase>({ k: "idle" });

  const verificar = async () => {
    if (fase.k === "cargando" || recalled) return;
    setFase({ k: "cargando" });
    try {
      const r = await api.lotReceipt(lotId);
      if (r.status !== "matches") {
        setFase({
          k: "sin-evidencia",
          motivo:
            r.status === "unregistered"
              ? "Este lote no tiene comprobante Testnet registrado."
              : "La evidencia registrada no se pudo confirmar ahora (contrato, configuración o red). No es un resultado positivo.",
        });
        return;
      }
      // Verde SOLO si el payload visible hashea al dataHash devuelto.
      const { ok, computed } = await checkPayloadHash(payload, r.dataHash);
      if (!ok) {
        setFase({
          k: "fallo",
          mensaje: "El comprobante existe pero la huella del payload mostrado no coincide con la registrada. No se muestra como válida.",
        });
        return;
      }
      setFase({ k: "ok", receipt: r, computed });
    } catch (e) {
      setFase({
        k: "fallo",
        mensaje: e instanceof ApiError ? e.message : "no se pudo consultar Testnet",
      });
    }
  };

  return (
    <div className="verificacion testnet">
      <h2 className="verificacion__titulo">Evidencia en Stellar Testnet</h2>
      <p className="verificacion__nota">
        Lectura de solo lectura contra el contrato oficial de Testnet: la
        transacción registrada debe invocar <code>register_batch</code> con
        esta huella y raíz Merkle, y el estado actual del lote debe seguir
        anclado. No envía ni firma nada.
        {recalled ? " El lote está retirado: no se muestra resultado positivo." : ""}
      </p>
      <button
        type="button"
        className="btn btn--tinta"
        onClick={verificar}
        disabled={fase.k === "cargando" || recalled}
      >
        {fase.k === "cargando"
          ? "Leyendo Testnet…"
          : recalled
            ? "Lote retirado — sin verificación positiva"
            : "Verificar en Stellar Testnet"}
      </button>

      <div className="verificacion__resultado" aria-live="polite">
        {fase.k === "ok" && (
          <p className="verificacion__ok">
            <strong>El lote coincide con el registro Testnet.</strong>{" "}
            Estado on-chain: <code>{fase.receipt.state}</code> · registrado
            en ledger {fase.receipt.registeredAtLedger} · leído en ledger{" "}
            {fase.receipt.readAtLedger}.
            <br />
            <a href={fase.receipt.explorer} rel="noreferrer">
              Ver transacción en el explorador
            </a>{" "}
            · <code className="verificacion__hash">{fase.receipt.txHash.slice(0, 16)}…</code>
            <br />
            <span className="verificacion__nota">
              La huella local del payload mostrado coincide:{" "}
              <code className="verificacion__hash">{fase.computed.slice(0, 16)}…</code>
            </span>
          </p>
        )}
        {fase.k === "sin-evidencia" && (
          <p className="verificacion__mal" role="alert">
            <strong>Sin confirmación positiva.</strong> {fase.motivo}
          </p>
        )}
        {fase.k === "fallo" && (
          <p className="verificacion__mal" role="alert">
            <strong>No se pudo verificar.</strong> {fase.mensaje}
          </p>
        )}
      </div>
    </div>
  );
}
