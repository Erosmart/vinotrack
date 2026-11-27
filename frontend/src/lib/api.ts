// Thin client for the backend API — spec técnica §6
const API = "";

export async function getLot(id: string) {
  const r = await fetch(`${API}/bottling-lots/${id}`);
  return r.json();
}

export async function getPublicByLot(lot: string) {
  const r = await fetch(`${API}/l/${lot}`);
  return r.json();
}

export async function getPublicByCode(code: string) {
  const r = await fetch(`${API}/v/${code}`);
  return r.json();
}

export async function verifyCode(code: string): Promise<{ verified: boolean; txUrl?: string }> {
  const r = await fetch(`${API}/v/${code}/verify`);
  return r.json();
}

export async function reportScan(code: string) {
  // fire-and-forget; nunca bloquea la vista del e-label
  return fetch(`${API}/v/${code}/scan`, { method: "POST" }).catch(() => {});
}
