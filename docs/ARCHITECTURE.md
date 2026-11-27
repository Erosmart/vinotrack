# Vinotrack — Architecture

Spec canónica: `spec técnica.md` (este doc es solo el resumen visual).

```
Bodega / Finca / Lab / Auditor                Consumidor
        │                                       │
        ▼                                       ▼
┌──────────────────┐                  ┌──────────────────┐
│ frontend panel   │                  │ frontend pública │
│ (React+Vite)     │                  │ /l/:lot /v/:code │
└────────┬─────────┘                  └────────┬─────────┘
         └──────────────┬───────────────────────┘
                        ▼
             ┌──────────────────┐   ┌──────────┐   ┌─────┐
             │ backend Express  │──▶│ SQLite → │   │ S3  │
             │ hash, Merkle, QR │   │ Postgres │   │PDFs │
             └────────┬─────────┘   └──────────┘   └─────┘
                      │ stellar-sdk — fee-bump patrocinado
                      ▼
             ┌──────────────────┐
             │ Soroban contract │  batch_registry (Rust)
             │ hashes+Merkle+   │  register_actor, register_batch,
             │ firmas+estados   │  add_event, attest, revoke
             └──────────────────┘
```

## Principios

- **Hash on-chain, datos off-chain**: Stellar guarda `sha256(payload)`, raíz
  Merkle, estados y firmas. La DB guarda el documento completo.
- **Tres niveles de producto**: catálogo (cepa/SKU) → lotes
  (cosecha → vino → **embotellado**) → unidades (botellas con código único).
  El lote de embotellado es el que vale para la etiqueta y la UE.
- **Nivel de verificación por dato (1–4)**: autodeclarado → documentado →
  firmado por proveedor → certificado por tercero.
- **Códigos por botella → Merkle**: una sola raíz on-chain prueba N botellas.
  Los códigos nacen `generated` y no valen hasta el cierre del lote.
- **Cuentas custodiadas + fee-bump**: nadie maneja XLM.
- **E-label aislado**: sin marketing ni tracking; escaneos por endpoint aparte.

## Estados (spec §3)

- Lote: `draft → bottling → closed → anchored → exported` (o `recalled`)
- Unidad: `generated → active → scanned → opened` (o `voided`, `suspicious`)
- Documento/evento: `uploaded → signed → anchored` (o `revoked`)

## Estructura

- `contracts/batch_registry/` — contrato Soroban (Rust)
- `backend/` — Express+TS: rutas (spec §6), Merkle, códigos, e-label, QR
- `frontend/` — panel bodega + portal de firma + página pública QR
- `docs/` — este archivo, TASKS.md
- `assets/` — logos y plantillas QR
