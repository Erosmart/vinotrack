// Etiquetas y formatos legibles en español compartidos por el Herbario y el panel.
// Los valores enviados a la API siguen siendo las claves canónicas (farm, harvest, vi1…);
// aquí solo se traduce la presentación al usuario.

export const EVENT_KIND_ES: Record<string, string> = {
  harvest: "Cosecha",
  elaboration: "Elaboración",
  aging: "Crianza",
  analysis: "Análisis",
  bottling: "Embotellado",
  export: "Exportación",
  import: "Importación",
  cert: "Sello / certificación",
  note: "Nota",
  recall: "Retiro",
};

export const ACTOR_ROLE_ES: Record<string, string> = {
  winery: "bodega",
  farm: "finca",
  supplier: "proveedor",
  lab: "laboratorio",
  auditor: "auditoría",
  importer: "importador",
};

export const DOC_TYPE_ES: Record<string, string> = {
  vi1: "Certificado VI-1",
  lab_analysis: "Análisis de laboratorio",
  invoice: "Factura comercial",
  conformity: "Declaración de conformidad",
  ig_cert: "Certificado IG / DOC",
  remito: "Remito de traslado",
};

export function labelEventKind(kind: string): string {
  return EVENT_KIND_ES[kind] ?? kind;
}

export function labelActorRole(role: string): string {
  return ACTOR_ROLE_ES[role] ?? role;
}

export function labelActorRoleCap(role: string): string {
  const s = labelActorRole(role);
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export function labelDocType(type: string): string {
  return DOC_TYPE_ES[type] ?? type;
}

// Formatea marcas de tiempo ISO (2026-11-29T02:25:35.676Z) como "2026-11-29 02:25".
// Si ya viene una fecha corta (YYYY-MM-DD), la devuelve intacta.
export function formatTimestamp(raw: string | null | undefined): string {
  if (!raw) return "—";
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s)) {
    return s.replace("T", " ").slice(0, 16);
  }
  return s;
}
