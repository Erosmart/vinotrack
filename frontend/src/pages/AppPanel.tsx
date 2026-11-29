import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  appApi,
  type Session, type WineryProfile, type ChainStatus,
  type Actor, type Cepa, type Product,
  type HarvestLot, type WineLot, type BottlingLot,
} from "../lib/appApi";
import { ApiError } from "../lib/api";
import { modeInfo } from "../lib/mode";
import {
  ChainBadge,
  shortStellarAccount,
  stellarAccountExplorerUrl,
} from "../components/ChainBadge";
import {
  formatTimestamp,
  labelActorRole,
  labelActorRoleCap,
  labelDocType,
  labelEventKind,
} from "../lib/labels";

// ===== Panel VINOTRACK_APP: alta de bodega + espacio de trabajo =====
// Sesión por cookie httpOnly (misma origen). Todo lo privado pasa por
// requireSession en el servidor; aquí solo se orquesta la UI.

type Tab = "lotes" | "catalogo" | "origenes" | "documentos" | "cuenta";

const LOT_STATE_ES: Record<string, string> = {
  draft: "borrador",
  bottling: "en embotellado",
  closed: "cerrado",
  published: "publicado",
  recalled: "retirado",
};
const UNIT_STATE_ES: Record<string, string> = {
  generated: "generada", active: "activa", scanned: "escaneada",
  opened: "abierta", suspicious: "con anomalía", voided: "anulada",
};

export function AppPanel() {
  const [sesion, setSesion] = useState<Session | null | "cargando">("cargando");
  const [profile, setProfile] = useState<WineryProfile | null>(null);
  const [tab, setTab] = useState<Tab>("lotes");
  const [logoutError, setLogoutError] = useState<string | null>(null);
  const [g1, setG1] = useState(false);
  const [chainWrites, setChainWrites] = useState(false);

  useEffect(() => {
    modeInfo()
      .then((m) => {
        setG1(m.g1Configured);
        setChainWrites(m.chainWrites);
      })
      .catch(() => {
        setG1(false);
        setChainWrites(false);
      });
  }, []);

  const refrescar = useCallback(() => {
    appApi.whoami()
      .then(setSesion)
      .catch(() => setSesion(null));
  }, []);
  useEffect(refrescar, [refrescar]);

  const wineryId = sesion && sesion !== "cargando" ? sesion.winery.id : null;
  useEffect(() => {
    if (!wineryId) {
      setProfile(null);
      return;
    }
    let vivo = true;
    appApi.winery()
      .then((p) => { if (vivo) setProfile(p); })
      .catch(() => { if (vivo) setProfile(null); });
    return () => { vivo = false; };
  }, [wineryId]);

  const salir = async () => {
    setLogoutError(null);
    try {
      await appApi.logout();
      setProfile(null);
      setSesion(null); // solo tras confirmación del servidor
    } catch (e) {
      setLogoutError(e instanceof ApiError ? e.message : "no se pudo cerrar la sesión");
    }
  };

  if (sesion === "cargando")
    return <p className="cuaderno__cargando" role="status">Comprobando sesión…</p>;
  if (!sesion)
    return <AuthGate onLogin={setSesion} />;

  const stellarAccount =
    profile?.stellarAccount ??
    sesion.winery.stellarAccount ??
    sesion.winery.stellarPublicKey ??
    null;

  return (
    <div className="panel">
      <header className="panel__cab">
        <div>
          <p className="ficha-publica__kicker">Cuaderno de bodega · modo app</p>
          <h1 className="panel__titulo">{profile?.name ?? sesion.winery.name}</h1>
          <p className="panel__sub">{sesion.operator.email}</p>
          {stellarAccount && (
            <div className="panel__stellar-cab">
              <span className="panel__nota">Identidad Stellar:</span>
              <a
                className="stellar-link"
                href={stellarAccountExplorerUrl(stellarAccount)}
                target="_blank"
                rel="noopener noreferrer"
                title={stellarAccount}
              >
                <code>{shortStellarAccount(stellarAccount)}</code> <span aria-hidden="true">↗</span>
              </a>
            </div>
          )}
        </div>
        <div className="panel__acciones">
          {logoutError && <p className="panel__error" role="alert">{logoutError}</p>}
          <button type="button" className="btn btn--linea" onClick={salir}>
            Salir
          </button>
        </div>
      </header>

      <nav className="panel__tabs" aria-label="Secciones del panel">
        {([
          ["lotes", "Lotes"],
          ["catalogo", "Catálogo"],
          ["origenes", "Orígenes"],
          ["documentos", "Documentos y eventos"],
          ["cuenta", "Cuenta"],
        ] as [Tab, string][]).map(([t, label]) => (
          <button
            key={t}
            type="button"
            className={`panel__tab${tab === t ? " panel__tab--on" : ""}`}
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
          >
            {label}
          </button>
        ))}
      </nav>

      {tab === "lotes" && <TabLotes g1={g1} chainWrites={chainWrites} />}
      {tab === "catalogo" && <TabCatalogo />}
      {tab === "origenes" && <TabOrigenes />}
      {tab === "documentos" && <TabDocumentos />}
      {tab === "cuenta" && (
        <TabCuenta
          sesion={sesion}
          profile={profile}
          stellarAccount={stellarAccount}
          chainWrites={chainWrites}
        />
      )}
    </div>
  );
}

/* ------------------------- acceso ------------------------- */

function AuthGate({ onLogin }: { onLogin: (s: Session) => void }) {
  const [modo, setModo] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [regKey, setRegKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const s = modo === "login"
        ? await appApi.login(email, password)
        : await appApi.signup({
            name, email, password,
            ...(regKey ? { registrationKey: regKey } : {}),
          });
      onLogin(s);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "error inesperado");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel panel--auth">
      <p className="ficha-publica__kicker">Registro de bodega</p>
      <h1 className="panel__titulo">{modo === "login" ? "Entrar al cuaderno" : "Crear tu bodega"}</h1>
      <p className="panel__sub">
        Cada bodega tiene su espacio aislado: catálogo, orígenes y lotes son
        privados hasta que publicás una ficha.
      </p>
      <form className="panel__form" onSubmit={submit}>
        {modo === "signup" && (
          <label>
            Nombre de la bodega
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
          </label>
        )}
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Contraseña
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete={modo === "login" ? "current-password" : "new-password"} />
        </label>
        {modo === "signup" && (
          <label>
            Clave de registro <span className="panel__opcional">(solo si el servidor la exige)</span>
            <input value={regKey} onChange={(e) => setRegKey(e.target.value)} maxLength={200} />
          </label>
        )}
        {error && <p className="panel__error" role="alert">{error}</p>}
        <div className="panel__acciones">
          <button type="submit" className="btn btn--tinta" disabled={busy}>
            {busy ? "Un momento…" : modo === "login" ? "Entrar" : "Crear bodega"}
          </button>
          <button
            type="button"
            className="btn btn--linea"
            onClick={() => { setModo(modo === "login" ? "signup" : "login"); setError(null); }}
          >
            {modo === "login" ? "¿Sin cuenta? Crear bodega" : "Ya tengo cuenta"}
          </button>
        </div>
      </form>
      <p className="panel__nota">
        Uso local: la sesión es una cookie httpOnly del mismo origen. No hay
        recuperación de contraseña en esta edición.
      </p>
    </div>
  );
}

/* ------------------------- utilidades ------------------------- */

function useList<T>(fn: () => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setError(null);
    fn().then(setItems).catch((e) => {
      setItems([]);
      setError(e instanceof ApiError ? e.message : "error al cargar");
    });
  }, [fn]);
  useEffect(reload, [reload]);
  return { items, error, reload };
}

export type SourceRow = { id: string; pct: number };

// Editor de fuentes de mezcla compartido: filas origen+%, se pueden
// agregar/quitar; el total debe ser exactamente 100 sin duplicados.
function SourcesEditor({
  options, rows, onChange, emptyLabel,
}: {
  options: { id: string; label: string }[];
  rows: SourceRow[];
  onChange: (rows: SourceRow[]) => void;
  emptyLabel: string;
}) {
  const total = rows.reduce((a, r) => a + (Number.isFinite(r.pct) ? r.pct : 0), 0);
  const dup = new Set(rows.map((r) => r.id)).size !== rows.length;
  const valid = rows.length > 0 && rows.every((r) => r.id) && !dup && total === 100;

  return (
    <fieldset className="panel__sources">
      <legend>Fuentes de la mezcla (deben sumar 100%)</legend>
      {rows.map((r, i) => (
        <div className="panel__source-row" key={i}>
          <select
            value={r.id}
            onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, id: e.target.value } : x)))}
            aria-label={`Fuente ${i + 1}`}
          >
            <option value="">{emptyLabel}</option>
            {options.map((o) => (
              <option key={o.id} value={o.id} disabled={rows.some((x, j) => j !== i && x.id === o.id)}>
                {o.label}
              </option>
            ))}
          </select>
          <label>
            %
            <input
              type="number" min={1} max={100} value={r.pct}
              onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, pct: Number(e.target.value) } : x)))}
            />
          </label>
          <button
            type="button" className="btn btn--linea"
            onClick={() => onChange(rows.filter((_, j) => j !== i))}
            disabled={rows.length <= 1}
            aria-label={`Quitar fuente ${i + 1}`}
          >
            ×
          </button>
        </div>
      ))}
      <div className="panel__acciones">
        <button
          type="button" className="btn btn--linea"
          onClick={() => onChange([...rows, { id: "", pct: Math.max(1, 100 - total) }])}
          disabled={rows.length >= options.length}
        >
          + Agregar fuente
        </button>
        <span className={`panel__suma${valid ? " panel__suma--ok" : ""}`} role="status">
          Total: {total}%
          {valid
            ? " · listo"
            : total !== 100
              ? " — debe sumar 100%"
              : dup
                ? " — hay fuentes repetidas"
                : " — elegí un origen en cada fila"}
        </span>
      </div>
    </fieldset>
  );
}

/* ------------------------- lotes ------------------------- */

function TabLotes({ g1, chainWrites }: { g1: boolean; chainWrites: boolean }) {
  const lotes = useList<BottlingLot>(appApi.bottlingLots);
  const wines = useList<WineLot>(appApi.wineLots);
  const products = useList<Product>(appApi.products);
  const [sel, setSel] = useState<string | null>(null);
  const [chainById, setChainById] = useState<Record<string, ChainStatus | null>>({});
  const [form, setForm] = useState({ productId: "", vintage: new Date().getFullYear() - 1, plannedQty: 100, bottledOn: "" });
  const [sources, setSources] = useState<SourceRow[]>([{ id: "", pct: 100 }]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onChainUpdate = useCallback((id: string, chain: ChainStatus | null) => {
    setChainById((prev) => ({ ...prev, [id]: chain }));
  }, []);

  const chainOf = (l: BottlingLot): ChainStatus | null =>
    l.chain !== undefined ? l.chain : (chainById[l.id] ?? null);

  // Si GET /bottling-lots no trae `chain` en la fila, consultamos el detalle
  // de los lotes publicados para mostrar el badge de anclaje on-chain.
  useEffect(() => {
    const items = lotes.items;
    if (!items) return;
    const missing = items.filter((l) => l.published && l.chain === undefined);
    if (missing.length === 0) return;
    let vivo = true;
    void Promise.all(
      missing.map((l) =>
        appApi
          .getLot(l.id)
          .then((d) => [l.id, d.chain ?? null] as const)
          .catch(() => null),
      ),
    ).then((entries) => {
      if (!vivo) return;
      setChainById((prev) => {
        const next = { ...prev };
        for (const e of entries) {
          if (e) next[e[0]] = e[1];
        }
        return next;
      });
    });
    return () => { vivo = false; };
  }, [lotes.items]);

  // Mientras haya algún lote en pending/submitted, refrescamos cada 5 s para
  // reflejar la confirmación en testnet sin recargar la página.
  const pendingIds = (lotes.items ?? [])
    .filter((l) => {
      if (!l.published) return false;
      const st = (l.chain !== undefined ? l.chain : chainById[l.id])?.status;
      return st === "pending" || st === "submitted";
    })
    .map((l) => l.id)
    .join(",");

  useEffect(() => {
    if (!pendingIds) return;
    let vivo = true;
    const ids = pendingIds.split(",");
    const timer = window.setInterval(() => {
      void Promise.all(
        ids.map((id) =>
          appApi
            .getLot(id)
            .then((d) => [id, d.chain ?? null] as const)
            .catch(() => null),
        ),
      ).then((entries) => {
        if (!vivo) return;
        setChainById((prev) => {
          const next = { ...prev };
          for (const e of entries) {
            if (e) next[e[0]] = e[1];
          }
          return next;
        });
      });
    }, 5000);
    return () => {
      vivo = false;
      window.clearInterval(timer);
    };
  }, [pendingIds]);

  const sourcesValid = sources.length > 0 && sources.every((s) => s.id) &&
    new Set(sources.map((s) => s.id)).size === sources.length &&
    sources.reduce((a, s) => a + s.pct, 0) === 100;

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !form.productId || !sourcesValid) return;
    setBusy(true); setMsg(null);
    try {
      await appApi.createLot({
        productId: form.productId,
        vintage: form.vintage,
        plannedQty: form.plannedQty,
        bottledOn: form.bottledOn,
        sources: sources.map(({ id, pct }) => ({ id, pct })),
      });
      setMsg("Lote creado en borrador.");
      setSources([{ id: "", pct: 100 }]);
      lotes.reload();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : "error al crear");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <h2 className="panel__h2">Lotes de embotellado</h2>
      <form className="panel__form panel__form--ancha panel__bloque" onSubmit={crear}>
        <div className="panel__form-row">
          <label>Producto
            <select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} required>
              <option value="">— elegí SKU —</option>
              {(products.items ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.formatMl} ml)</option>)}
            </select>
          </label>
          <label>Añada
            <input type="number" value={form.vintage} onChange={(e) => setForm({ ...form, vintage: Number(e.target.value) })} min={1990} max={2100} required />
          </label>
          <label>Botellas planificadas
            <input type="number" value={form.plannedQty} onChange={(e) => setForm({ ...form, plannedQty: Number(e.target.value) })} min={1} max={10000} required />
          </label>
          <label>Embotellado
            <input type="date" value={form.bottledOn} onChange={(e) => setForm({ ...form, bottledOn: e.target.value })} required />
          </label>
        </div>
        <SourcesEditor
          options={(wines.items ?? []).map((w) => ({ id: w.id, label: `${w.vessel} (${w.id})` }))}
          rows={sources}
          onChange={setSources}
          emptyLabel="— elegí vino de origen —"
        />
        <div className="panel__acciones">
          <button type="submit" className="btn btn--tinta" disabled={busy || !sourcesValid}>Crear borrador</button>
        </div>
      </form>
      {msg && <p className="panel__aviso" role="status">{msg}</p>}
      {(lotes.error || wines.error || products.error) && (
        <p className="aviso aviso--error" role="alert">{lotes.error ?? wines.error ?? products.error}</p>
      )}
      {!products.items?.length && <p className="panel__nota">Sin SKUs todavía — cargalos en la pestaña Catálogo.</p>}
      {!wines.items?.length && <p className="panel__nota">Sin vinos de origen — armá la cadena en Orígenes.</p>}

      <ul className="panel__lista">
        {(lotes.items ?? []).map((l) => {
          const lotChain = chainOf(l);
          return (
            <li key={l.id} className="panel__item">
              <div className="panel__item-cab">
                <span>
                  <strong>{l.product ?? l.productId}</strong> · {l.vintage} · {l.actualQty ?? l.plannedQty} bot.
                </span>
                <span className={`panel__estado panel__estado--${l.state}`}>
                  {LOT_STATE_ES[l.state] ?? l.state}{l.published ? " · publicada" : ""}{l.recalled ? " · RETIRADA" : ""}
                </span>
                {l.published && <ChainBadge chain={lotChain} size="sm" />}
              </div>
              <div className="panel__acciones">
                <button type="button" className="btn btn--linea" onClick={() => setSel(sel === l.id ? null : l.id)}>
                  {sel === l.id ? "Cerrar" : "Gestionar"}
                </button>
                {l.published && (
                  <Link className="btn btn--linea" to={`/l/${l.id}`}>Ficha pública</Link>
                )}
              </div>
              {sel === l.id && (
                <LotManager
                  lot={l}
                  chain={lotChain}
                  g1={g1}
                  chainWrites={chainWrites}
                  onChainUpdate={onChainUpdate}
                  onChange={lotes.reload}
                />
              )}
            </li>
          );
        })}
        {lotes.items?.length === 0 && <li className="panel__vacio">Sin lotes todavía.</li>}
      </ul>
    </section>
  );
}

function LotManager({
  lot,
  chain,
  g1,
  chainWrites,
  onChainUpdate,
  onChange,
}: {
  lot: BottlingLot;
  chain: ChainStatus | null;
  g1: boolean;
  chainWrites: boolean;
  onChainUpdate: (id: string, chain: ChainStatus | null) => void;
  onChange: () => void;
}) {
  const [detail, setDetail] = useState<BottlingLot | null>(null);
  const [actualQty, setActualQty] = useState(lot.plannedQty);
  const [confirmClose, setConfirmClose] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  // tipo derivado del cliente — incluye el código de unidad de cada anomalía
  const [scanSummary, setScanSummary] = useState<Awaited<ReturnType<typeof appApi.scans>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [txHash, setTxHash] = useState("");
  const [receiptMsg, setReceiptMsg] = useState<string | null>(null);

  const loadDetail = useCallback(() => {
    let vivo = true;
    appApi
      .getLot(lot.id)
      .then((d) => {
        if (!vivo) return;
        setDetail(d);
        if (d.chain !== undefined) onChainUpdate(lot.id, d.chain);
      })
      .catch(() => { /* fallback a datos de lista */ });
    return () => { vivo = false; };
  }, [lot.id, onChainUpdate]);

  useEffect(loadDetail, [loadDetail]);

  const effectiveLot = detail ?? lot;
  const effectiveChain = detail?.chain !== undefined ? detail.chain : chain;

  const run = async (fn: () => Promise<unknown>, okMsg: string) => {
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fn();
      if (res && typeof res === "object" && "chain" in res) {
        onChainUpdate(lot.id, (res as BottlingLot).chain ?? null);
      }
      setMsg(okMsg);
      onChange();
      appApi.getLot(lot.id).then((d) => {
        setDetail(d);
        if (d.chain !== undefined) onChainUpdate(lot.id, d.chain);
      }).catch(() => {});
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "error");
    } finally {
      setBusy(false);
    }
  };

  const downloadJson = (name: string, data: unknown) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const bajarSnapshot = async () => {
    setBusy(true); setMsg(null);
    try {
      const d = await appApi.getLot(lot.id);
      downloadJson(`${lot.id}-snapshot.json`, { payload: d.snapshot, dataHash: d.dataHash });
      setMsg("Snapshot JSON descargado.");
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "error");
    } finally {
      setBusy(false);
    }
  };

  const bajarHandoff = async () => {
    setBusy(true); setMsg(null);
    try {
      const h = await appApi.anchorHandoff(lot.id);
      downloadJson(`${lot.id}-g1-handoff.json`, h);
      setMsg("Handoff G1 descargado — datos para register_batch, sin firmar ni enviar.");
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : "error");
    } finally {
      setBusy(false);
    }
  };

  const registrarReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !/^[0-9a-f]{64}$/.test(txHash.trim())) return;
    setBusy(true); setReceiptMsg(null);
    try {
      const r = await appApi.registerReceipt(lot.id, txHash.trim());
      setReceiptMsg(
        `Evidencia registrada — tx ${r.txHash.slice(0, 16)}… · ledger ${r.registeredAtLedger} · estado ${r.state}.`,
      );
      setTxHash("");
    } catch (err) {
      setReceiptMsg(err instanceof ApiError ? err.message : "error");
    } finally {
      setBusy(false);
    }
  };

  const canCodes = effectiveLot.state === "draft" || effectiveLot.state === "bottling";
  const canClose = effectiveLot.state === "draft" || effectiveLot.state === "bottling";
  const canPublish = effectiveLot.state === "closed" && !effectiveLot.published;
  const canRecall = effectiveLot.state !== "recalled" && (effectiveLot.state === "closed" || effectiveLot.state === "published" || effectiveLot.published);

  return (
    <div className="panel__gestor">
      {effectiveChain && (
        <div className="panel__chain-detail">
          <span className="panel__chain-label">Estado on-chain</span>
          <ChainBadge chain={effectiveChain} size="lg" />
        </div>
      )}
      {msg && <p className="panel__aviso" role="status">{msg}</p>}
      <div className="panel__acciones">
        {canCodes && (
          <button type="button" className="btn btn--linea" disabled={busy}
            onClick={() => run(() => appApi.genCodes(lot.id), "Códigos generados.")}>
            Generar códigos
          </button>
        )}
        {canClose && !confirmClose && (
          <button type="button" className="btn btn--tinta" disabled={busy}
            onClick={() => setConfirmClose(true)}>
            Cerrar lote…
          </button>
        )}
        {canPublish && (
          <button type="button" className="btn btn--tinta" disabled={busy}
            onClick={() => run(() => appApi.publishLot(lot.id), chainWrites ? "Ficha publicada — anclaje en testnet en curso." : "Ficha publicada localmente.")}>
            {chainWrites ? "Publicar ficha" : "Publicar ficha local"}
          </button>
        )}
        {Object.values(effectiveLot.units ?? {}).some((n) => n > 0) && (
          <>
            <a className="btn btn--linea" href={appApi.codesCsvUrl(lot.id)}>CSV códigos</a>
            <a className="btn btn--linea" href={appApi.qrPdfUrl(lot.id)}>QR PDF etiquetas</a>
          </>
        )}
        {effectiveLot.published && (
          <>
            <Link className="btn btn--linea" to={`/l/${lot.id}`}>Ver ficha pública</Link>
            <a className="btn btn--linea" href={appApi.lotQrUrl(lot.id)}>QR del lote (PNG)</a>
            <button type="button" className="btn btn--linea" disabled={busy}
              onClick={bajarSnapshot}>
              Snapshot JSON
            </button>
            <button type="button" className="btn btn--linea" disabled={busy}
              onClick={bajarHandoff}>
              Handoff G1 (JSON)
            </button>
            <button type="button" className="btn btn--linea" disabled={busy}
              onClick={() => run(async () => {
                const s = await appApi.scans(lot.id);
                setScanSummary(s);
                setMsg("");
              }, "")}>
              Ver escaneos
            </button>
          </>
        )}
      </div>

      {canRecall && (
        <div className="panel__peligro">
          <input
            className="panel__input"
            placeholder="motivo de retirada"
            aria-label="Motivo de retirada del lote"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <button type="button" className="btn btn--linea panel__btn-peligro" disabled={busy || !reason.trim()}
            onClick={() => run(() => appApi.recallLot(lot.id, reason.trim()), "Lote retirado — las fichas públicas avisan.")}>
            Retirar lote
          </button>
        </div>
      )}

      {confirmClose && (
        <div className="panel__confirm" role="alertdialog" aria-label="Confirmar cierre">
          <p>
            <strong>¿Cerrar el lote con {actualQty} botellas?</strong> Se congela
            el snapshot, la huella y la raíz Merkle; las unidades que sobren se
            anulan y esta acción no se puede deshacer.
          </p>
          <label className="panel__confirm-campo">
            Botellas reales
            <input type="number" min={1} max={lot.plannedQty} value={actualQty}
              onChange={(e) => setActualQty(Number(e.target.value))} />
          </label>
          <div className="panel__acciones">
            <button type="button" className="btn btn--granate" disabled={busy}
              onClick={() => run(() => appApi.closeLot(lot.id, actualQty), "Lote cerrado y congelado.")
                .finally(() => setConfirmClose(false))}>
              Confirmar cierre
            </button>
            <button type="button" className="btn btn--linea" disabled={busy}
              onClick={() => setConfirmClose(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {scanSummary && (
        <div className="panel__scans">
          <h4>Escaneos registrados</h4>
          <ul className="panel__lista">
            {Object.entries(scanSummary.byState).map(([st, n]) => (
              <li key={st}>{UNIT_STATE_ES[st] ?? st}: <strong>{n}</strong></li>
            ))}
            {Object.keys(scanSummary.byState).length === 0 && <li>Sin escaneos todavía.</li>}
          </ul>
          {scanSummary.anomalies.length > 0 && (
            <>
              <h4>Señales de anomalía</h4>
              <ul className="panel__lista">
                {scanSummary.anomalies.map((a, i) => (
                  <li key={i}>
                    {a.anomaly ?? "relectura"}
                    {a.code ? ` · unidad ${a.code}` : ""}
                    {a.approx_country ? ` · ${a.approx_country}` : ""}
                    <span className="panel__nota"> · {a.created_at}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {effectiveLot.published && !effectiveLot.recalled && (
        <div className="panel__g1">
          <h4>Evidencia externa (Stellar Testnet)</h4>
          {g1 ? (
            <form className="panel__form panel__form--inline" onSubmit={registrarReceipt}>
              <label>
                Comprobante de Testnet (hash de la transacción)
                <input
                  value={txHash}
                  onChange={(e) => setTxHash(e.target.value)}
                  placeholder="64 caracteres hex"
                  pattern="[0-9a-f]{64}"
                  maxLength={64}
                  required
                />
              </label>
              <button type="submit" className="btn btn--linea" disabled={busy}>
                Registrar evidencia
              </button>
            </form>
          ) : chainWrites ? (
            <p className="panel__nota">
              El anclaje de lotes publicados en Stellar Testnet corre en
              automático desde la cuenta custodiada de la bodega.
            </p>
          ) : (
            <p className="panel__nota">
              Pendiente de G1 — este servidor no tiene configurada la
              lectura Testnet. El handoff JSON de arriba sirve para firmar
              y enviar <code>register_batch</code> por fuera; nada se
              envía desde aquí.
            </p>
          )}
          {receiptMsg && <p className="panel__aviso" role="status">{receiptMsg}</p>}
        </div>
      )}
    </div>
  );
}

/* ------------------------- catálogo ------------------------- */

const NUTRI_FIELDS: { key: string; label: string; hint: string; max: number }[] = [
  { key: "energyKj", label: "Energía (kJ)", hint: "kJ por 100 ml", max: 5000 },
  { key: "energyKcal", label: "Energía (kcal)", hint: "kcal por 100 ml", max: 2000 },
  { key: "fatMg", label: "Grasas", hint: "mg por 100 ml (se guarda en mg)", max: 100000 },
  { key: "saturatesMg", label: "Saturadas", hint: "mg por 100 ml", max: 100000 },
  { key: "carbsMg", label: "Hidratos de carbono", hint: "mg por 100 ml", max: 100000 },
  { key: "sugarsMg", label: "Azúcares", hint: "mg por 100 ml", max: 100000 },
  { key: "proteinMg", label: "Proteínas", hint: "mg por 100 ml", max: 100000 },
  { key: "saltMg", label: "Sal", hint: "mg por 100 ml", max: 100000 },
];

function TabCatalogo() {
  const actors = useList<Actor>(appApi.actors);
  const cepas = useList<Cepa>(appApi.cepas);
  const products = useList<Product>(appApi.products);
  const [aForm, setAForm] = useState({ name: "", role: "farm", location: "" });
  const [pForm, setPForm] = useState({ name: "", cultivar: "", formatMl: 750, region: "", ingredients: "", allergens: "", lang: "es" });
  const [nutri, setNutri] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const nutriValid = NUTRI_FIELDS.every((f) => {
    const v = nutri[f.key];
    return v !== undefined && v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= f.max;
  });

  const crearActor = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      await appApi.createActor({ name: aForm.name, role: aForm.role, ...(aForm.location ? { location: aForm.location } : {}) });
      setMsg("Actor registrado.");
      setAForm({ name: "", role: "farm", location: "" });
      actors.reload();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  const crearProducto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !nutriValid) return;
    setBusy(true); setMsg(null);
    try {
      const ingredients = pForm.ingredients.split(",").map((s) => s.trim()).filter(Boolean);
      const allergens = pForm.allergens.split(",").map((s) => s.trim()).filter(Boolean);
      const per100ml = Object.fromEntries(NUTRI_FIELDS.map((f) => [f.key, Number(nutri[f.key])]));
      await appApi.createProduct({
        name: pForm.name,
        cultivar: pForm.cultivar,
        formatMl: pForm.formatMl,
        ...(pForm.region ? { region: pForm.region } : {}),
        elabel: {
          lang: pForm.lang as "es" | "en" | "it" | "fr" | "pt" | "de",
          ingredients: ingredients.length ? ingredients : ["uva"],
          allergens,
          per100ml,
        },
      });
      setMsg("Producto (SKU) creado con su e-label declarada.");
      setPForm({ name: "", cultivar: "", formatMl: 750, region: "", ingredients: "", allergens: "", lang: "es" });
      setNutri({});
      products.reload();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  return (
    <section>
      <h2 className="panel__h2">Actores y SKUs</h2>
      <div className="panel__grid2">
        <form className="panel__form panel__bloque" onSubmit={crearActor}>
          <h3>Nuevo actor (finca, proveedor, laboratorio…)</h3>
          <label>Nombre<input value={aForm.name} onChange={(e) => setAForm({ ...aForm, name: e.target.value })} required maxLength={160} /></label>
          <label>Rol
            <select value={aForm.role} onChange={(e) => setAForm({ ...aForm, role: e.target.value })}>
              {["farm", "supplier", "lab", "auditor", "importer"].map((r) => (
                <option key={r} value={r}>{labelActorRoleCap(r)}</option>
              ))}
            </select>
          </label>
          <label>Ubicación<input value={aForm.location} onChange={(e) => setAForm({ ...aForm, location: e.target.value })} maxLength={160} /></label>
          <button type="submit" className="btn btn--tinta" disabled={busy}>Registrar</button>
        </form>

        <form className="panel__form panel__bloque" onSubmit={crearProducto}>
          <h3>Nuevo producto (SKU embotellado)</h3>
          <label>Nombre<input value={pForm.name} onChange={(e) => setPForm({ ...pForm, name: e.target.value })} required maxLength={160} /></label>
          <label>Cepa
            <select value={pForm.cultivar} onChange={(e) => setPForm({ ...pForm, cultivar: e.target.value })} required>
              <option value="">— elegí del catálogo —</option>
              {(cepas.items ?? []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </label>
          <label>Formato (ml)<input type="number" value={pForm.formatMl} onChange={(e) => setPForm({ ...pForm, formatMl: Number(e.target.value) })} min={50} max={3000} required /></label>
          <label>Región<input value={pForm.region} onChange={(e) => setPForm({ ...pForm, region: e.target.value })} maxLength={120} /></label>
          <label>Idioma de la e-label
            <select value={pForm.lang} onChange={(e) => setPForm({ ...pForm, lang: e.target.value })}>
              {["es", "en", "it", "fr", "pt", "de"].map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
            </select>
          </label>
          <label>Ingredientes (separados por coma)<input value={pForm.ingredients} onChange={(e) => setPForm({ ...pForm, ingredients: e.target.value })} placeholder="uva Malbec" /></label>
          <label>Alérgenos (separados por coma)<input value={pForm.allergens} onChange={(e) => setPForm({ ...pForm, allergens: e.target.value })} placeholder="sulfitos" /></label>
          <fieldset className="panel__nutri">
            <legend>Declaración nutricional por 100 ml — ingresá los 8 valores (enteros)</legend>
            <div className="panel__nutri-grid">
              {NUTRI_FIELDS.map((f) => (
                <label key={f.key}>
                  {f.label}
                  <input
                    type="number" min={0} max={f.max} step={1} required
                    value={nutri[f.key] ?? ""}
                    onChange={(e) => setNutri({ ...nutri, [f.key]: e.target.value })}
                    aria-describedby={`hint-${f.key}`}
                  />
                  <span className="panel__hint" id={`hint-${f.key}`}>{f.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className="btn btn--tinta" disabled={busy || !nutriValid}>Crear SKU</button>
        </form>
      </div>
      {msg && <p className="panel__aviso" role="status">{msg}</p>}
      {(actors.error || products.error || cepas.error) && (
        <p className="aviso aviso--error" role="alert">{actors.error ?? products.error ?? cepas.error}</p>
      )}

      <h3 className="panel__h3">Actores registrados</h3>
      <ul className="panel__lista">
        {(actors.items ?? []).map((a) => (
          <li key={a.id} className="panel__item panel__item--fila">
            <span>
              <strong>{a.name}</strong>{" "}
              <span className="panel__nota">
                · {labelActorRole(a.role)}{a.location ? ` · ${a.location}` : ""}
              </span>
            </span>
            {a.stellarAccount && (
              <a
                className="stellar-link"
                href={stellarAccountExplorerUrl(a.stellarAccount)}
                target="_blank"
                rel="noopener noreferrer"
                title={a.stellarAccount}
              >
                <code>{shortStellarAccount(a.stellarAccount)}</code> <span aria-hidden="true">↗</span>
              </a>
            )}
          </li>
        ))}
        {actors.items?.length === 0 && <li className="panel__vacio">Ninguno todavía.</li>}
      </ul>
      <h3 className="panel__h3">Catálogo de cepas</h3>
      <p className="panel__nota">{(cepas.items ?? []).map((c) => c.name).join(" · ") || "cargando…"}</p>
      <h3 className="panel__h3">Productos</h3>
      <ul className="panel__lista">
        {(products.items ?? []).map((p) => (
          <li key={p.id} className="panel__item panel__item--fila">
            <span>
              <strong>{p.name}</strong>{" "}
              <span className="panel__nota">· {p.cultivar ?? "sin cepa"} · {p.formatMl} ml{p.region ? ` · ${p.region}` : ""}</span>
            </span>
          </li>
        ))}
        {products.items?.length === 0 && <li className="panel__vacio">Ninguno todavía.</li>}
      </ul>
    </section>
  );
}

/* ------------------------- orígenes ------------------------- */

function TabOrigenes() {
  const actors = useList<Actor>(appApi.actors);
  const cepas = useList<Cepa>(appApi.cepas);
  const harvests = useList<HarvestLot>(appApi.harvestLots);
  const wines = useList<WineLot>(appApi.wineLots);
  const [hForm, setHForm] = useState({ farmId: "", cepaId: "", kg: 1000, deliveredOn: "", brix: "" });
  const [wVessel, setWVessel] = useState("");
  const [wVolume, setWVolume] = useState("");
  const [wSources, setWSources] = useState<SourceRow[]>([{ id: "", pct: 100 }]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const wSourcesValid = wSources.length > 0 && wSources.every((s) => s.id) &&
    new Set(wSources.map((s) => s.id)).size === wSources.length &&
    wSources.reduce((a, s) => a + s.pct, 0) === 100;

  const crearCosecha = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg(null);
    try {
      await appApi.createHarvest({
        farmId: hForm.farmId, cepaId: hForm.cepaId, kg: hForm.kg,
        deliveredOn: hForm.deliveredOn,
        ...(hForm.brix ? { brix: Number(hForm.brix) } : {}),
      });
      setMsg("Cosecha registrada.");
      setHForm({ farmId: "", cepaId: "", kg: 1000, deliveredOn: "", brix: "" });
      harvests.reload();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  const crearVino = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !wSourcesValid) return;
    setBusy(true); setMsg(null);
    try {
      await appApi.createWine({
        vessel: wVessel,
        ...(wVolume ? { volumeLiters: Number(wVolume) } : {}),
        sources: wSources.map(({ id, pct }) => ({ id, pct })),
      });
      setMsg("Vino de origen registrado.");
      setWVessel("");
      setWVolume("");
      setWSources([{ id: "", pct: 100 }]);
      wines.reload();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  return (
    <section>
      <h2 className="panel__h2">Cadena de origen declarada</h2>
      <p className="panel__nota">
        cosecha → vino de origen → embotellado. Los porcentajes de mezcla deben
        sumar 100; las fuentes ajenas se rechazan en el servidor.
      </p>
      <div className="panel__grid2">
        <form className="panel__form panel__bloque" onSubmit={crearCosecha}>
          <h3>Cosecha</h3>
          <label>Finca/actor
            <select value={hForm.farmId} onChange={(e) => setHForm({ ...hForm, farmId: e.target.value })} required>
              <option value="">— elegí —</option>
              {(actors.items ?? []).filter((a) => a.role === "farm").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label>Cepa
            <select value={hForm.cepaId} onChange={(e) => setHForm({ ...hForm, cepaId: e.target.value })} required>
              <option value="">— elegí —</option>
              {(cepas.items ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Kilos<input type="number" value={hForm.kg} onChange={(e) => setHForm({ ...hForm, kg: Number(e.target.value) })} min={1} required /></label>
          <label>Fecha de recepción<input type="date" value={hForm.deliveredOn} onChange={(e) => setHForm({ ...hForm, deliveredOn: e.target.value })} required /></label>
          <label>Brix (opcional)<input type="number" step="0.1" value={hForm.brix} onChange={(e) => setHForm({ ...hForm, brix: e.target.value })} /></label>
          <button type="submit" className="btn btn--tinta" disabled={busy}>Registrar cosecha</button>
        </form>

        <form className="panel__form panel__bloque" onSubmit={crearVino}>
          <h3>Vino de origen (granel)</h3>
          <label>Recipiente<input value={wVessel} onChange={(e) => setWVessel(e.target.value)} required maxLength={80} placeholder="Tanque 3" /></label>
          <label>Volumen en litros (opcional — activa el control de balance)
            <input type="number" min={1} step="0.5" value={wVolume} onChange={(e) => setWVolume(e.target.value)} placeholder="5000" />
          </label>
          <SourcesEditor
            options={(harvests.items ?? []).map((h) => ({
              id: h.id,
              label: `${h.id} · ${h.kg} kg${h.brix ? ` · ${h.brix}°B` : ""}`,
            }))}
            rows={wSources}
            onChange={setWSources}
            emptyLabel="— elegí cosecha —"
          />
          <button type="submit" className="btn btn--tinta" disabled={busy || !wSourcesValid}>Registrar vino</button>
        </form>
      </div>
      {msg && <p className="panel__aviso" role="status">{msg}</p>}
      {(harvests.error || wines.error || actors.error || cepas.error) && (
        <p className="aviso aviso--error" role="alert">{harvests.error ?? wines.error ?? actors.error ?? cepas.error}</p>
      )}

      <h3 className="panel__h3">Cosechas</h3>
      <ul className="panel__lista">
        {(harvests.items ?? []).map((h) => (
          <li key={h.id} className="panel__item panel__item--fila">
            <span>
              <strong>{h.id}</strong> · {h.kg} kg{h.brix ? ` · ${h.brix}°Brix` : ""}{" "}
              <span className="panel__nota">· {h.deliveredOn}</span>
            </span>
          </li>
        ))}
        {harvests.items?.length === 0 && <li className="panel__vacio">Ninguna.</li>}
      </ul>
      <h3 className="panel__h3">Vinos de origen</h3>
      <ul className="panel__lista">
        {(wines.items ?? []).map((w) => (
          <li key={w.id} className="panel__item">
            <div>
              <strong>{w.vessel}</strong>{" "}
              <span className="panel__nota">· {w.id} · {w.sources.map((s) => `${s.pct}%`).join("+")}</span>
              {w.volumeLiters != null && (
                <span className="panel__nota">
                  {" "}· {w.availableLiters ?? "?"} L disp. de {w.volumeLiters} L
                </span>
              )}
            </div>
            <WineAnalysis wineId={w.id} />
          </li>
        ))}
        {wines.items?.length === 0 && <li className="panel__vacio">Ninguno.</li>}
      </ul>
    </section>
  );
}

// Análisis de laboratorio del vino (PDF privado, hash + metadatos).
function WineAnalysis({ wineId }: { wineId: string }) {
  const [analyses, setAnalyses] = useState<{ id: string; number: string | null; issued_at: string | null; doc_hash: string; created_at: string }[] | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    appApi.wineAnalyses(wineId).then(setAnalyses).catch(() => setAnalyses([]));
  }, [wineId]);
  useEffect(load, [load]);

  const subir = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const file = (e.currentTarget.elements.namedItem("pdf") as HTMLInputElement).files?.[0];
    const number = (e.currentTarget.elements.namedItem("number") as HTMLInputElement).value;
    if (!file || busy) return;
    if (file.size > 2 * 1024 * 1024) { setMsg("El PDF supera 2 MiB."); return; }
    const buf = await file.arrayBuffer();
    let bin = "";
    new Uint8Array(buf).forEach((b) => { bin += String.fromCharCode(b); });
    setBusy(true); setMsg(null);
    try {
      const r = await appApi.uploadAnalysis(wineId, {
        pdfBase64: btoa(bin),
        ...(number ? { number } : {}),
      });
      setMsg(`Análisis guardado (huella ${r.docHash.slice(0, 12)}…).`);
      load();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  return (
    <details className="panel__analysis">
      <summary>Análisis de laboratorio ({analyses?.length ?? "…"})</summary>
      <form className="panel__form panel__form--inline" onSubmit={subir}>
        <label>Número<input name="number" maxLength={80} /></label>
        <label>PDF<input type="file" name="pdf" accept="application/pdf" required /></label>
        <button type="submit" className="btn btn--linea" disabled={busy}>Subir</button>
      </form>
      {msg && <p className="panel__aviso" role="status">{msg}</p>}
      <ul className="panel__lista">
        {(analyses ?? []).map((a) => (
          <li key={a.id} className="panel__item panel__item--fila">
            <span>
              <strong>{a.number ?? "sin número"}</strong>
              <span className="panel__nota"> · {a.doc_hash.slice(0, 12)}…{a.issued_at ? ` · emitido ${a.issued_at}` : ""}</span>
            </span>
            <a className="btn btn--linea" href={appApi.analysisDownloadUrl(a.id)}>Descargar</a>
          </li>
        ))}
        {analyses?.length === 0 && <li className="panel__vacio">Sin análisis.</li>}
      </ul>
    </details>
  );
}

/* ------------------- documentos y eventos ------------------- */

function TabDocumentos() {
  const lotes = useList<BottlingLot>(appApi.bottlingLots);
  const actors = useList<Actor>(appApi.actors);
  const [lotId, setLotId] = useState("");
  const [docsData, setDocsData] = useState<{ documents: { id: string; type: string; number: string | null; doc_hash: string; state: string; created_at: string | null }[]; wineAnalyses: { id: string; number: string | null; issuedAt: string | null; docHash: string; createdAt: string; source: { kind: string; id: string; label: string } }[] } | null>(null);
  const [docsError, setDocsError] = useState<string | null>(null);
  const [events, setEvents] = useState<{ id: string; kind: string; level: number; revoked: boolean; createdAt: string; actor: { name: string } | null; payload: { description?: string } | null; revocations: number }[] | null>(null);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [evForm, setEvForm] = useState({ kind: "analysis", description: "", actorId: "" });
  const [docForm, setDocForm] = useState({ type: "vi1", number: "" });
  const [invite, setInvite] = useState<{ eventId: string; token: string; expiresAt: string; actorName: string } | null>(null);
  const [inviteActor, setInviteActor] = useState<Record<string, string>>({});
  const [revokeReason, setRevokeReason] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cargar = useCallback(() => {
    if (!lotId) { setDocsData(null); setEvents(null); setDocsError(null); setEventsError(null); return; }
    setDocsError(null); setEventsError(null);
    appApi.docs(lotId)
      .then(setDocsData)
      .catch((e) => { setDocsData(null); setDocsError(e instanceof ApiError ? e.message : "error"); });
    appApi.events(lotId)
      .then(setEvents)
      .catch((e) => { setEvents(null); setEventsError(e instanceof ApiError ? e.message : "error"); });
  }, [lotId]);
  useEffect(cargar, [cargar]);

  const subirPdf = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const file = (e.currentTarget.elements.namedItem("pdf") as HTMLInputElement).files?.[0];
    if (!file || !lotId) return;
    if (file.size > 2 * 1024 * 1024) { setMsg("El PDF supera 2 MiB."); return; }
    const buf = await file.arrayBuffer();
    let bin = "";
    new Uint8Array(buf).forEach((b) => { bin += String.fromCharCode(b); });
    setBusy(true); setMsg(null);
    try {
      const r = await appApi.uploadDoc(lotId, {
        type: docForm.type,
        pdfBase64: btoa(bin),
        ...(docForm.number ? { number: docForm.number } : {}),
      });
      setMsg(`Documento guardado (huella ${r.docHash.slice(0, 12)}…).`);
      cargar();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  const crearEvento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lotId || busy) return;
    setBusy(true); setMsg(null);
    try {
      await appApi.createEvent({
        lotId, kind: evForm.kind, description: evForm.description,
        ...(evForm.actorId ? { actorId: evForm.actorId } : {}),
      });
      setMsg("Evento declarado (nivel 1 — declarado por la bodega).");
      setEvForm({ kind: "analysis", description: "", actorId: "" });
      cargar();
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  const invitar = async (eventId: string) => {
    const actorId = inviteActor[eventId];
    if (!actorId) { setMsg("Elegí el actor a invitar."); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await appApi.invite(eventId, actorId);
      const actor = (actors.items ?? []).find((a) => a.id === actorId);
      setInvite({ eventId, token: r.token, expiresAt: r.expiresAt, actorName: actor?.name ?? actorId });
    } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
    finally { setBusy(false); }
  };

  const copiarLink = async () => {
    if (!invite) return;
    const url = `${window.location.origin}/attest/${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setMsg("Enlace de invitación copiado.");
    } catch {
      setMsg(`Copiá manualmente: ${url}`);
    }
  };

  return (
    <section>
      <h2 className="panel__h2">Documentos y eventos del lote</h2>
      <label className="panel__selector">
        Lote
        <select value={lotId} onChange={(e) => setLotId(e.target.value)}>
          <option value="">— elegí —</option>
          {(lotes.items ?? []).map((l) => (
            <option key={l.id} value={l.id}>
              {l.id}{l.product ? ` · ${l.product}` : ""} ({LOT_STATE_ES[l.state] ?? l.state})
            </option>
          ))}
        </select>
      </label>
      {msg && <p className="panel__aviso" role="status">{msg}</p>}
      {!lotId && <p className="panel__nota">Elegí un lote para ver sus documentos y eventos.</p>}

      {lotId && (
        <div className="panel__grid2">
          <div>
            <h3 className="panel__h3">Documentos privados (PDF, máx. 2 MiB)</h3>
            <form className="panel__form panel__bloque" onSubmit={subirPdf}>
              <label>Tipo
                <select value={docForm.type} onChange={(e) => setDocForm({ ...docForm, type: e.target.value })}>
                  {["vi1", "lab_analysis", "invoice", "conformity", "ig_cert", "remito"].map((t) => (
                    <option key={t} value={t}>{labelDocType(t)}</option>
                  ))}
                </select>
              </label>
              <label>Número<input value={docForm.number} onChange={(e) => setDocForm({ ...docForm, number: e.target.value })} maxLength={80} /></label>
              <label>Archivo PDF<input type="file" name="pdf" accept="application/pdf" required /></label>
              <button type="submit" className="btn btn--tinta" disabled={busy}>Subir</button>
            </form>
            {docsError && <p className="aviso aviso--error" role="alert">{docsError}</p>}
            <ul className="panel__lista">
              {(docsData?.documents ?? []).map((d) => (
                <li key={d.id} className="panel__item panel__item--fila">
                  <span>
                    <strong>{labelDocType(d.type)}</strong>{d.number ? ` · ${d.number}` : ""}
                    <span className="panel__nota"> · {d.doc_hash.slice(0, 12)}… · {d.state}</span>
                  </span>
                  <a className="btn btn--linea" href={appApi.docDownloadUrl(d.id)}>Descargar</a>
                </li>
              ))}
              {docsData && docsData.documents.length === 0 && <li className="panel__vacio">Sin documentos.</li>}
            </ul>
            {!!docsData?.wineAnalyses?.length && (
              <>
                <h4 className="panel__h4">Análisis de laboratorio vinculados</h4>
                <ul className="panel__lista">
                  {docsData.wineAnalyses.map((a) => (
                    <li key={a.id} className="panel__item panel__item--fila">
                      <span>
                        <strong>{a.number ?? "sin número"}</strong>
                        <span className="panel__nota"> · {a.source.label} · {a.docHash.slice(0, 12)}…</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div>
            <h3 className="panel__h3">Eventos declarados</h3>
            <form className="panel__form panel__bloque" onSubmit={crearEvento}>
              <label>Tipo
                <select value={evForm.kind} onChange={(e) => setEvForm({ ...evForm, kind: e.target.value })}>
                  {["harvest", "elaboration", "aging", "analysis", "bottling", "export", "import", "cert", "recall", "note"].map((k) => (
                    <option key={k} value={k}>{labelEventKind(k)}</option>
                  ))}
                </select>
              </label>
              <label>Descripción<input value={evForm.description} onChange={(e) => setEvForm({ ...evForm, description: e.target.value })} required maxLength={500} /></label>
              <label>Actor (opcional)
                <select value={evForm.actorId} onChange={(e) => setEvForm({ ...evForm, actorId: e.target.value })}>
                  <option value="">— ninguno —</option>
                  {(actors.items ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <button type="submit" className="btn btn--tinta" disabled={busy}>Declarar evento</button>
            </form>
            {eventsError && <p className="aviso aviso--error" role="alert">{eventsError}</p>}
            <ul className="panel__lista">
              {(events ?? []).map((ev) => (
                <li key={ev.id} className="panel__item">
                  <div>
                    <strong>{labelEventKind(ev.kind)}</strong>
                    {ev.payload?.description ? ` · ${ev.payload.description}` : ""}
                    <span className="panel__nota">
                      {" "}· nivel {ev.level} · {formatTimestamp(ev.createdAt)}
                      {ev.actor ? ` · ${ev.actor.name}` : ""}
                      {ev.revoked ? " · REVOCADO" : ""}
                    </span>
                  </div>
                  {!ev.revoked && (
                    <div className="panel__ev-controles">
                      <div className="panel__ev-fila">
                        <select
                          className="panel__input"
                          value={inviteActor[ev.id] ?? ""}
                          onChange={(e) => setInviteActor({ ...inviteActor, [ev.id]: e.target.value })}
                          aria-label={`Actor a invitar para ${ev.kind}`}
                        >
                          <option value="">— actor a invitar —</option>
                          {(actors.items ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                        <button type="button" className="btn btn--linea" disabled={busy}
                          onClick={() => invitar(ev.id)}>
                          Generar invitación
                        </button>
                      </div>
                      <div className="panel__ev-fila">
                        <input
                          className="panel__input"
                          placeholder="motivo de revocación"
                          aria-label={`Motivo de revocación para ${labelEventKind(ev.kind)}`}
                          value={revokeReason[ev.id] ?? ""}
                          onChange={(e) => setRevokeReason({ ...revokeReason, [ev.id]: e.target.value })}
                        />
                        <button type="button" className="btn btn--linea panel__btn-peligro" disabled={busy || !(revokeReason[ev.id] ?? "").trim()}
                          onClick={async () => {
                            setBusy(true); setMsg(null);
                            try {
                              await appApi.revokeEvent(ev.id, (revokeReason[ev.id] ?? "").trim());
                              setMsg("Evento revocado — el historial se conserva.");
                              cargar();
                            } catch (err) { setMsg(err instanceof ApiError ? err.message : "error"); }
                            finally { setBusy(false); }
                          }}>
                          Revocar
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
              {events?.length === 0 && <li className="panel__vacio">Sin eventos.</li>}
            </ul>

            {invite && (
              <div className="panel__invite">
                <p>
                  Invitación para <strong>{invite.actorName}</strong> — un solo
                  uso, vence {formatTimestamp(invite.expiresAt)}.
                </p>
                <p className="panel__handoff">
                  {window.location.origin}/attest/{invite.token}
                </p>
                <button type="button" className="btn btn--linea" onClick={copiarLink}>
                  Copiar enlace
                </button>
              </div>
            )}
            <p className="panel__nota">
              Las invitaciones son acuses locales de lectura — no son firma
              digital ni aumentan el nivel de verificación.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

/* ------------------------- cuenta y perfil ------------------------- */

function TabCuenta({
  sesion,
  profile,
  stellarAccount,
  chainWrites,
}: {
  sesion: Session;
  profile: WineryProfile | null;
  stellarAccount: string | null;
  chainWrites: boolean;
}) {
  return (
    <section>
      <h2 className="panel__h2">Perfil y cuenta de la bodega</h2>

      <div className="panel__cards">
        <div className="panel__card">
          <h3>Identidad Stellar</h3>
          {stellarAccount ? (
            <>
              <div className="panel__cuenta-fila">
                <code title={stellarAccount}>{shortStellarAccount(stellarAccount)}</code>
                <a
                  className="stellar-link"
                  href={stellarAccountExplorerUrl(stellarAccount)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Ver cuenta en Stellar Expert <span aria-hidden="true">↗</span>
                </a>
              </div>
              <p className="panel__nota">
                Cuenta Stellar custodiada — las escrituras de trazabilidad se anclan
                en testnet con esta identidad.
              </p>
              {chainWrites && (
                <p className="panel__nota">
                  Estado del nodo: anclaje automático en Stellar Testnet activo.
                </p>
              )}
            </>
          ) : (
            <p className="panel__nota">
              Esta bodega todavía no tiene una cuenta Stellar custodiada asignada.
            </p>
          )}
        </div>

        <div className="panel__card">
          <h3>Datos de la bodega</h3>
        <dl className="panel__cuenta-dl">
          <div>
            <dt>Razón social</dt>
            <dd>{profile?.name ?? sesion.winery.name}</dd>
          </div>
          <div>
            <dt>Operador</dt>
            <dd>
              {sesion.operator.email}
              {sesion.operator.role ? ` (${sesion.operator.role})` : ""}
            </dd>
          </div>
          <div>
            <dt>CUIT</dt>
            <dd>{profile?.cuit ?? "—"}</dd>
          </div>
          <div>
            <dt>Nº INV</dt>
            <dd>{profile?.invNumber ?? "—"}</dd>
          </div>
          <div>
            <dt>Dirección</dt>
            <dd>{profile?.address ?? "—"}</dd>
          </div>
          <div>
            <dt>ID de bodega</dt>
            <dd><code>{sesion.winery.id}</code></dd>
          </div>
        </dl>
        </div>
      </div>
    </section>
  );
}
