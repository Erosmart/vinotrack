import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { appApi } from "../lib/appApi";
import { VITRINA_LOTES } from "../lib/vitrina";
import { qrDataUrlHerbario } from "../lib/vitrina/qr";

interface BotellaDemo {
  lotId: string;
  code: string;
  scanUrl: string;
  product: string;
  recalled: boolean;
}

// QR de las botellas de muestra de la bodega de demostración (Finca Los
// Andes, ficticia). El visitante escanea cualquiera con el celular y cae
// en el retrato real de esa botella — con su recorrido declarado, las
// confirmaciones de los actores y la evidencia verificable en Stellar
// testnet. Cada vino es una variación distinta de la cadena de suministro:
// exportación completa, confirmación parcial, evento invalidado, blend
// multi-origen y hasta un lote retirado.
//
// La sección SIEMPRE aparece: si la instancia todavía no sembró su demo
// viva (la siembra tarda minutos o testnet está caída), se muestra la
// vitrina estática horneada en el frontend — cuya evidencia on-chain es
// igualmente real y verificable — con los QR generados acá mismo en el
// navegador apuntando a esta instancia.
export function DemoScan() {
  const [botellas, setBotellas] = useState<BotellaDemo[] | null>(null);

  useEffect(() => {
    let vivo = true;

    // QR generado en el navegador con la paleta herbario — una promesa
    // por botella, cacheada por contenido.
    const conQrs = async (lista: BotellaDemo[]) =>
      Promise.all(
        lista.map(async (b) => ({ ...b, qr: await qrDataUrlHerbario(b.scanUrl) })),
      );

    void (async () => {
      // primero la demo viva de la instancia, si existe
      try {
        const d = await appApi.herbarioDemo();
        const lista: BotellaDemo[] = d.botellas?.length
          ? d.botellas
          : [{ lotId: d.lotId, code: d.code, scanUrl: d.scanUrl, product: "", recalled: false }];
        if (vivo) setBotellas(await conQrs(lista));
        return;
      } catch {
        // sin demo sembrada — cae la vitrina estática
      }
      const estaticas: BotellaDemo[] = VITRINA_LOTES.map((l) => ({
        lotId: l.lotId,
        code: l.code,
        scanUrl: `${window.location.origin}/v/${l.code}`,
        product: l.product,
        recalled: l.recalled,
      }));
      if (vivo) setBotellas(await conQrs(estaticas));
    })();

    return () => {
      vivo = false;
    };
  }, []);

  if (!botellas) return null;

  const destacada = botellas.find((b) => !b.recalled) ?? botellas[0];
  const resto = botellas.filter((b) => b !== destacada);

  return (
    <section className="demo-scan" aria-labelledby="t-demo-scan">
      <h2 id="t-demo-scan">Probala con tu celular</h2>
      <div className="demo-scan__cuerpo">
        <a
          className="demo-scan__qr"
          href={destacada.scanUrl}
          target="_blank"
          rel="noreferrer"
          aria-label={`Abrir el retrato de la botella de muestra, código ${destacada.code}`}
        >
          <QrImg botella={destacada} grande />
        </a>
        <div className="demo-scan__texto">
          <p>
            Apuntá la cámara del celular a la etiqueta: abre el retrato de una
            botella real de la demo — su recorrido declarado paso a paso, las
            confirmaciones de la finca, el transportista, el laboratorio, el
            auditor y el importador, y la evidencia verificable en vivo contra
            la blockchain de Stellar (testnet).
          </p>
          <div className="demo-scan__acciones">
            <Link className="btn btn--tinta" to={`/v/${destacada.code}`}>
              Abrir la botella acá mismo
            </Link>
            <Link className="btn btn--linea" to={`/l/${destacada.lotId}`}>
              Ver la ficha del lote
            </Link>
          </div>
          <p className="demo-scan__nota">
            Bodega y datos ficticios; el anclaje en testnet es real.
          </p>
        </div>
      </div>

      {resto.length > 0 && (
        <div className="demo-scan__vinoteca">
          <p className="demo-scan__vinoteca-nota">
            La demo tiene {botellas.length} vinos, cada uno con una cadena de
            suministro distinta — escaneá cualquiera:
          </p>
          <ul className="demo-scan__miniaturas">
            {[destacada, ...resto].map((b) => (
              <li key={b.code}>
                <Link
                  to={`/v/${b.code}`}
                  className={`demo-scan__miniatura${b.recalled ? " demo-scan__miniatura--retirada" : ""}`}
                  aria-label={`Abrir la botella de ${nombreCorto(b.product)}, código ${b.code}`}
                >
                  <QrImg botella={b} />
                  <span className="demo-scan__miniatura-nombre">
                    {nombreCorto(b.product)}
                    {b.recalled ? " · retirado" : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function nombreCorto(product: string): string {
  return product.replace(/\s*750\s*ml\s*$/i, "").trim() || "Botella de muestra";
}

// img del QR — las generadas en el navegador llevan el data-url en qr;
// la destacada del backend puede traer el suyo ya renderizado.
function QrImg({ botella, grande = false }: { botella: BotellaDemo & { qr?: string }; grande?: boolean }) {
  const [qr, setQr] = useState<string | null>(botella.qr ?? null);
  useEffect(() => {
    if (qr) return;
    let vivo = true;
    void qrDataUrlHerbario(botella.scanUrl).then((url) => {
      if (vivo) setQr(url);
    });
    return () => {
      vivo = false;
    };
  }, [botella.scanUrl, qr]);
  const size = grande ? 200 : 120;
  if (!qr) {
    return <span style={{ display: "inline-block", width: size, height: size }} aria-hidden="true" />;
  }
  return (
    <img
      src={qr}
      alt={`QR de la botella de muestra — abre ${botella.scanUrl}`}
      width={size}
      height={size}
    />
  );
}
