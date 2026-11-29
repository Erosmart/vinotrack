import { ApiError } from "./api";

// Cliente del API VINOTRACK_APP (multi-tenant, sesiones por cookie).
// Mismas garantías que api.ts: r.ok + ApiError con mensaje del servidor.
async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, { credentials: "same-origin", ...init });
  } catch {
    throw new ApiError(0, "sin conexión con el backend local");
  }
  if (r.status === 204) return undefined as T;
  const text = await r.text();
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { body = text; }
  if (!r.ok) {
    const msg =
      body && typeof body === "object" && "error" in body
        ? String((body as { error: unknown }).error)
        : `error ${r.status}`;
    throw new ApiError(r.status, msg);
  }
  return body as T;
}

const post = <T>(path: string, body?: unknown) =>
  req<T>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const patch = <T>(path: string, body: unknown) =>
  req<T>(path, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const del = <T>(path: string) => req<T>(path, { method: "DELETE" });

export type ChainWriteStatus = "pending" | "submitted" | "confirmed" | "failed";

export interface ChainStatus {
  status: ChainWriteStatus;
  txHash: string | null;
  ledger: number | null;
  explorer: string | null;
}

export interface Session {
  winery: {
    id: string;
    name: string;
    stellarPublicKey?: string | null;
    stellarAccount?: string | null;
  };
  operator: { id: string; email: string; role?: string };
}

export interface WineryProfile {
  id: string; name: string; cuit: string | null; invNumber: string | null;
  address: string | null; stellarAccount: string | null;
}
export interface OperatorInfo {
  id: string; email: string; role: string; createdAt: string; disabledAt: string | null; current: boolean;
}
export interface Actor {
  id: string; name: string; role: string; location: string | null;
  stellarAccount?: string | null;
}
export interface Cepa { id: string; name: string }
export interface Product {
  id: string; name: string; cultivar: string | null; formatMl: number;
  region: string | null; elabel: ELabelTpl | null;
}
export interface ELabelTpl {
  lang: string;
  ingredients: string[];
  allergens: string[];
  per100ml: Record<string, number>;
}
export interface HarvestLot {
  id: string; farmId: string; cepaId: string; kg: number;
  deliveredOn: string; brix: number | null; farm?: string; cepa?: string;
}
export interface WineLot {
  id: string; vessel: string; startedOn: string | null;
  volumeLiters?: number | null; consumedLiters?: number; availableLiters?: number | null;
  sources: { id: string; pct: number }[];
}
export interface BottlingLot {
  id: string; productId: string; product?: string; cultivar?: string | null; vintage: number | null;
  plannedQty: number; actualQty: number | null; bottledOn: string | null;
  state: string; published: boolean; recalled: boolean;
  recalledReason: string | null; hasMerkle: boolean;
  dataHash: string | null; merkleRoot: string | null;
  formatMl?: number;
  chain?: ChainStatus | null;
  units?: Record<string, number>;
  snapshot?: Record<string, unknown> | null;
  materials?: Record<string, string> | null;
}
export interface BottlingUnit {
  id: string; serial: number; code: string; codeHash: string; state: string;
  firstScanAt: string | null; scanCount: number;
}
export interface UnitInventory {
  lotId: string; total: number; limit: number; offset: number; units: BottlingUnit[];
}
export interface UnitTimelineEvent {
  kind: string;
  description: string | null;
  actorName: string | null;
  actorRole: string | null;
  level: number;
  confirmed: boolean;
  revoked: boolean;
  at: string;
}

export interface UnitInfo {
  ok: boolean;
  unit?: { state: string; firstScanAt?: string | null; scanCount?: number };
  lot?: {
    id: string; product: string; cultivar: string | null; formatMl: number;
    state: string; recalled: boolean; recalledReason: string | null;
    dataHash: string | null; hasReceipt?: boolean;
    chain?: ChainStatus | null;
    snapshot: Record<string, unknown> | null;
    elabelI18n?: Record<string, Record<string, string>>;
  };
  chain?: ChainStatus | null;
  timeline?: UnitTimelineEvent[];
  merkle?: {
    codeHash?: string;
    proof?: {
      leafIndex: number;
      treeSize: number;
      siblings: { position: "left" | "right"; hash: string }[];
    };
    root?: string; verified?: boolean; note?: string;
  };
  recalled?: boolean;
  note?: string;
  registry?: string;
}

export const appApi = {
  // auth
  signup: (input: { name: string; email: string; password: string; registrationKey?: string }) =>
    post<Session>("/wineries", input),
  login: (email: string, password: string) =>
    post<Session>("/session", { email, password }),
  whoami: () => req<Session>("/session"),
  logout: () => del<void>("/session"),
  winery: () => req<WineryProfile>("/winery"),
  updateWinery: (input: {
    name?: string; cuit?: string | null; invNumber?: string | null; address?: string | null;
    stellarAccount?: string | null;
  }) => patch<WineryProfile>("/winery", input),
  operators: () => req<OperatorInfo[]>("/operators"),
  createOperator: (input: { email: string; password: string }) =>
    post<{ id: string; email: string; disabledAt: string | null }>("/operators", input),
  disableOperator: (id: string) =>
    post<{ id: string; disabled: boolean; already?: boolean }>(`/operators/${encodeURIComponent(id)}/disable`, {}),
  enableOperator: (id: string) =>
    post<{ id: string; enabled: boolean; already?: boolean }>(`/operators/${encodeURIComponent(id)}/enable`, {}),

  // catálogo
  actors: () => req<Actor[]>("/actors"),
  actor: (id: string) => req<Actor>(`/actors/${encodeURIComponent(id)}`),
  createActor: (input: { name: string; role: string; location?: string; stellarAccount?: string }) =>
    post<Actor>("/actors", input),
  updateActor: (id: string, input: {
    name?: string; role?: string; location?: string | null; stellarAccount?: string | null;
  }) => patch<Actor>(`/actors/${encodeURIComponent(id)}`, input),
  cepas: () => req<Cepa[]>("/cepas"),
  products: () => req<Product[]>("/products"),
  createProduct: (input: {
    name: string; cultivar?: string; formatMl: number; region?: string;
    elabel: ELabelTpl;
  }) => post<Product>("/products", input),
  product: (id: string) => req<Product>(`/products/${encodeURIComponent(id)}`),
  updateProduct: (id: string, input: {
    name?: string; cultivar?: string | null; formatMl?: number; region?: string | null;
    elabel?: ELabelTpl;
  }) => patch<Product>(`/products/${encodeURIComponent(id)}`, input),

  // orígenes
  harvestLots: () => req<HarvestLot[]>("/harvest-lots"),
  harvestLot: (id: string) =>
    req<HarvestLot & { usedByWines: { id: string; vessel: string; pct: number }[] }>(
      `/harvest-lots/${encodeURIComponent(id)}`,
    ),
  createHarvest: (input: {
    farmId: string; cepaId: string; kg: number; deliveredOn: string; brix?: number;
  }) => post<HarvestLot>("/harvest-lots", input),
  wineLots: () => req<WineLot[]>("/wine-lots"),
  wineLot: (id: string) =>
    req<WineLot & {
      sources: { id: string; pct: number; kg: number; deliveredOn: string; cepa: string; farm: string }[];
      usedByBottlingLots: { id: string; pct: number; state: string; published: boolean }[];
      analysesCount: number;
    }>(`/wine-lots/${encodeURIComponent(id)}`),
  createWine: (input: { vessel: string; startedOn?: string; volumeLiters?: number; sources: { id: string; pct: number }[] }) =>
    post<WineLot>("/wine-lots", input),
  updateWine: (id: string, input: { vessel?: string; startedOn?: string | null; volumeLiters?: number | null }) =>
    patch<WineLot>(`/wine-lots/${encodeURIComponent(id)}`, input),
  updateHarvest: (id: string, input: { kg?: number; deliveredOn?: string; brix?: number | null }) =>
    patch<HarvestLot>(`/harvest-lots/${encodeURIComponent(id)}`, input),

  // embotellado
  bottlingLots: () => req<BottlingLot[]>("/bottling-lots"),
  getLot: (id: string) => req<BottlingLot>(`/bottling-lots/${encodeURIComponent(id)}`),
  createLot: (input: {
    productId: string; vintage: number; plannedQty: number; bottledOn: string;
    sources: { id: string; pct: number }[]; nutrition?: Record<string, number>;
    materials?: Record<string, string>;
  }) => post<BottlingLot>("/bottling-lots", input),
  deleteLot: (id: string) => del<void>(`/bottling-lots/${encodeURIComponent(id)}`),
  units: (id: string, opts: { state?: string; limit?: number; offset?: number } = {}) => {
    const q = new URLSearchParams();
    if (opts.state) q.set("state", opts.state);
    if (opts.limit) q.set("limit", String(opts.limit));
    if (opts.offset) q.set("offset", String(opts.offset));
    const qs = q.toString();
    const suffix = qs ? `?${qs}` : "";
    return req<UnitInventory>(`/bottling-lots/${encodeURIComponent(id)}/units${suffix}`);
  },
  openUnit: (lotId: string, unitId: string) =>
    post<{ id: string; state: string }>(
      `/bottling-lots/${encodeURIComponent(lotId)}/units/${encodeURIComponent(unitId)}/open`,
      {},
    ),
  genCodes: (id: string) => post<{ count: number; units: Record<string, number> }>(`/bottling-lots/${id}/codes`, {}),
  closeLot: (id: string, actualQty: number) =>
    post<BottlingLot>(`/bottling-lots/${id}/close`, { actualQty }),
  publishLot: (id: string) => post<BottlingLot>(`/bottling-lots/${id}/publish`, {}),
  recallLot: (id: string, reason: string) =>
    post<BottlingLot>(`/bottling-lots/${id}/recall`, { reason }),
  anchorLot: (id: string) => post<{ code?: string; error?: string }>(`/bottling-lots/${id}/anchor`, {}),
  anchorHandoff: (id: string) =>
    req<Record<string, unknown>>(`/bottling-lots/${id}/anchor-handoff`),
  // Registrar comprobante Testnet ya existente (solo lectura on-chain).
  registerReceipt: (id: string, txHash: string) =>
    post<{
      status: string; lot: string; txHash: string; contract: string;
      registeredAtLedger: number; readAtLedger: number;
      state: string; explorer: string;
    }>(`/bottling-lots/${encodeURIComponent(id)}/receipt`, { txHash }),
  scans: (id: string) =>
    req<{
      lotId: string;
      byState: Record<string, number>;
      anomalies: { approx_country: string | null; created_at: string; anomaly: string | null; code?: string }[];
    }>(`/bottling-lots/${id}/scans`),
  codesCsvUrl: (id: string, includeVoided = false) =>
    `/api/bottling-lots/${id}/codes.csv${includeVoided ? "?includeVoided=1" : ""}`,
  qrPdfUrl: (id: string, page = 1, per = 9) =>
    `/api/bottling-lots/${id}/qr.pdf?page=${page}&per=${per}`,
  lotQrUrl: (id: string) => `/api/bottling-lots/${id}/qr`,

  // documentos / eventos
  uploadDoc: (lotId: string, input: { type: string; pdfBase64: string; number?: string }) =>
    post<{ id: string; docHash: string }>(`/bottling-lots/${lotId}/docs`, input),
  docs: (lotId: string) =>
    req<{
      documents: { id: string; type: string; number: string | null; doc_hash: string; state: string; created_at: string | null; revokedAt?: string | null; revokedReason?: string | null }[];
      wineAnalyses: { id: string; number: string | null; issuedAt: string | null; docHash: string; createdAt: string; source: { kind: string; id: string; label: string } }[];
    }>(`/bottling-lots/${lotId}/docs`),
  docDownloadUrl: (docId: string) => `/api/documents/${docId}/download`,
  uploadAnalysis: (wineId: string, input: { pdfBase64: string; number?: string; issuedAt?: string }) =>
    post<{ id: string; docHash: string }>(`/wine-lots/${wineId}/analysis`, input),
  wineAnalyses: (wineId: string) =>
    req<{ id: string; number: string | null; issued_at: string | null; doc_hash: string; created_at: string }[]>(
      `/wine-lots/${wineId}/analyses`,
    ),
  analysisDownloadUrl: (id: string) => `/api/wine-analyses/${id}/download`,
  events: (lotId: string) =>
    req<{ id: string; kind: string; level: number; revoked: boolean; createdAt: string; actor: { name: string } | null; payload: { description?: string } | null; revocations: number }[]>(
      `/bottling-lots/${lotId}/events`,
    ),
  createEvent: (input: { lotId: string; kind: string; description: string; actorId?: string }) =>
    post<{ id: string }>("/events", input),
  revokeEvent: (id: string, reason: string) =>
    post<{ revoked: boolean }>(`/events/${id}/revoke`, { reason }),
  invite: (eventId: string, actorId: string) =>
    post<{ token: string; expiresAt: string }>(`/events/${eventId}/invitations`, { actorId }),
  revokeInvitation: (token: string) =>
    post<{ revoked: boolean; already?: boolean }>("/invitations/revoke", { token }),
  revokeDocument: (id: string, reason: string) =>
    post<{ id: string; revoked: boolean; already?: boolean }>(`/documents/${encodeURIComponent(id)}/revoke`, { reason }),
  revokeAnalysis: (id: string, reason: string) =>
    post<{ id: string; revoked: boolean; already?: boolean }>(`/wine-analyses/${encodeURIComponent(id)}/revoke`, { reason }),

  // público
  herbario: () =>
    req<{ id: string; product: string; cultivar: string | null; vintage: number | null; bottles: number | null; bottledOn: string | null; state: string; recalled: boolean }[]>(
      "/herbario",
    ),
  herbarioDemo: () =>
    req<{
      lotId: string; code: string; scanUrl: string; qrDataUrl: string;
      botellas?: { lotId: string; code: string; scanUrl: string; product: string; recalled: boolean }[];
    }>(
      "/herbario/demo",
    ),
  lotVerify: (id: string) =>
    req<{
      lot: string; state: string; recalled: boolean;
      local: { dataHash: string | null; merkleRoot: string | null; snapshotHashOk: boolean | null; registry: string };
      testnet: { status: string; code: string; error: string };
      note: string;
    }>(`/l/${encodeURIComponent(id)}/verify`),
  publicLot: (id: string) =>
    req<{
      payload: Record<string, unknown>; dataHash: string; merkleRoot: string | null;
      recalled: boolean; recalledReason: string | null; registry: string;
      hasReceipt?: boolean;
      chain?: ChainStatus | null;
      timeline: { kind: string; level: number; declaredBy: string; description: string | null; revoked: boolean; at: string }[];
      elabelI18n?: Record<string, Record<string, string>>;
    }>(`/l/${encodeURIComponent(id)}`),
  unit: (code: string) =>
    req<UnitInfo>(`/v/${encodeURIComponent(code)}`),
  unitVerify: (code: string) =>
    req<{
      verified: boolean; codeHash?: string;
      proof?: {
        leafIndex: number;
        treeSize: number;
        siblings: { position: "left" | "right"; hash: string }[];
      };
      root?: string; reason?: string; registry?: string;
    }>(`/v/${encodeURIComponent(code)}/verify`),
  scan: (code: string, scanId: string, country?: string) =>
    post<{ ok: boolean; state?: string; anomaly?: string | null; idempotent?: boolean }>(
      `/v/${encodeURIComponent(code)}/scan`, { scanId, ...(country ? { country } : {}) },
    ),
  // GET 200 solo para invitaciones vigentes — expirada/revocada responde
  // 410 con {error}, no un cuerpo con flags (alineado con el backend)
  invitation: (token: string) =>
    req<{
      event: { kind: string; description: string | null; lotRef: string };
      actor: { name: string; role: string };
      expiresAt: string; acknowledged: boolean;
      notice: string;
    }>(`/invitations/${encodeURIComponent(token)}`),
  acknowledge: (token: string) =>
    post<{ acknowledged: boolean; notice: string }>(`/invitations/${encodeURIComponent(token)}/acknowledge`, {}),
};
