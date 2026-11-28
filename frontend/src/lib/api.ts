import type { LotRow, LotReceipt, PublicLot } from "./types";

// Cliente tipado del API local /api (proxy vite → 127.0.0.1:3000).
// Todas las llamadas verifican r.ok y lanzan ApiError con mensaje útil.
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, "sin conexión con el backend local");
  }
  if (!r.ok) {
    let msg = `error ${r.status}`;
    try {
      const j = (await r.json()) as { error?: string };
      if (j.error) msg = j.error;
    } catch {
      /* cuerpo no JSON */
    }
    throw new ApiError(r.status, msg);
  }
  return (await r.json()) as T;
}

const post = (path: string, body: unknown) =>
  req<LotRow>(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export const api = {
  listHerbario: () => req<LotRow[]>("/herbario"),
  listLots: () => req<LotRow[]>("/bottling-lots"),
  getLot: (id: string) => req<LotRow>(`/bottling-lots/${encodeURIComponent(id)}`),
  createLot: (input: {
    product: "Malbec" | "Chardonnay";
    vintage: number;
    plannedQty: number;
    bottledOn: string;
  }) => post("/bottling-lots", input),
  closeLot: (id: string, actualQty: number) =>
    post(`/bottling-lots/${encodeURIComponent(id)}/close`, { actualQty }),
  publishLot: (id: string) =>
    post(`/bottling-lots/${encodeURIComponent(id)}/publish`, {}),
  getPublicLot: (id: string) =>
    req<PublicLot>(`/l/${encodeURIComponent(id)}`),
  // Evidencia G1 del lote (solo lectura Testnet, fresca en cada llamada).
  lotReceipt: (id: string) =>
    req<LotReceipt>(`/l/${encodeURIComponent(id)}/receipt`),
  qrUrl: (id: string) =>
    `/api/bottling-lots/${encodeURIComponent(id)}/qr`,
};
