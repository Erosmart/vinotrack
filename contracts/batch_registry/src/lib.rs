#![no_std]
//! Vinotrack batch registry — spec técnica §3 (estados) y §4 (contrato mínimo).
//! On-chain: hashes, raíz Merkle, estados y firmas. Nunca datos comerciales.

use soroban_sdk::{contract, contractimpl, contracttype, Address, BytesN, Env, String, Vec};

/// Roles de actor (spec §4): bodega, finca, laboratorio, auditor, importador.
#[contracttype]
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum ActorRole {
    Winery,
    Farm,
    Supplier,
    Lab,
    Auditor,
    Importer,
}

/// Estado del lote de embotellado (spec §3).
#[contracttype]
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum BatchState {
    Draft,      // borrador
    Bottling,   // en embotellado
    Closed,     // cerrado — datos inmutables desde aquí
    Anchored,   // hash + raíz Merkle anclados
    Exported,   // VI-1 / embarque registrado
    Recalled,   // retirado — botellas muestran alerta
}

/// Estado de unidad/botella (spec §3). `Opened` es terminal.
#[contracttype]
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum UnitState {
    Generated,
    Active,
    Scanned,
    Opened,
    Voided,
    Suspicious,
}

#[contracttype]
#[derive(Clone)]
pub struct Batch {
    pub id: BytesN<32>,          // hash del nº de lote (ej. L-2026-0412)
    pub winery: Address,
    pub data_hash: BytesN<32>,   // sha256(canonical_json del lote)
    pub merkle_root: BytesN<32>, // raíz del árbol de códigos de botella
    pub state: BatchState,
    pub anchored_at: u64,
}

#[contracttype]
#[derive(Clone)]
pub struct ChainEvent {
    pub event_hash: BytesN<32>,
    pub batch_id: BytesN<32>,
    pub kind: String, // harvest|elaboration|aging|analysis|bottling|export|import|cert
    pub author: Address,
    pub timestamp: u64,
    pub level: u32,   // 1 autodeclarado .. 4 certificado por tercero
    pub revoked: bool,
}

#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    Actor(Address),
    Batch(BytesN<32>),
    BatchEvents(BytesN<32>), // Vec<BytesN<32>>
    Event(BytesN<32>),
    Unit(BytesN<32>), // sha256(código) -> UnitState
}

#[contract]
pub struct BatchRegistry;

#[contractimpl]
impl BatchRegistry {
    /// Alta de bodega, finca, laboratorio o auditor. Una sola vez por cuenta.
    pub fn register_actor(_env: Env, _actor: Address, _role: ActorRole) {
        unimplemented!("spec §4: actor.require_auth(), persist Actor role")
    }

    /// Ancla el lote cerrado: hash de datos + raíz Merkle de códigos.
    /// Lo firma la bodega; la tx llega fee-bumped (cuentas custodiadas).
    pub fn register_batch(
        _env: Env,
        _batch_id: BytesN<32>,
        _data_hash: BytesN<32>,
        _merkle_root: BytesN<32>,
        _winery: Address,
    ) {
        unimplemented!("spec §4/§8: winery.require_auth(), state -> Anchored")
    }

    /// Evento de cualquier etapa que apunta al lote.
    pub fn add_event(_env: Env, _batch_id: BytesN<32>, _event_hash: BytesN<32>, _kind: String) {
        unimplemented!("spec §4: persist ChainEvent{level:1}, append to BatchEvents")
    }

    /// Un tercero confirma un dato → sube su nivel de verificación.
    pub fn attest(_env: Env, _batch_id: BytesN<32>, _event_hash: BytesN<32>, _actor: Address) {
        unimplemented!("spec §4: actor.require_auth(), level = f(role), cap por etapa")
    }

    /// Anula un certificado o retira un lote (state -> Recalled).
    pub fn revoke(_env: Env, _batch_id: BytesN<32>, _event_hash: BytesN<32>) {
        unimplemented!("spec §4: mark revoked / recall batch")
    }

    /// Estado de botella por serial hasheado (anti-clone). Opened es terminal.
    pub fn set_unit_state(_env: Env, _code_hash: BytesN<32>, _new_state: UnitState) {
        unimplemented!("spec §3: reject transitions out of Opened")
    }

    pub fn get_batch(_env: Env, _batch_id: BytesN<32>) -> Batch {
        unimplemented!()
    }

    pub fn get_events(_env: Env, _batch_id: BytesN<32>) -> Vec<ChainEvent> {
        unimplemented!()
    }

    pub fn get_unit(_env: Env, _code_hash: BytesN<32>) -> UnitState {
        unimplemented!()
    }
}

#[cfg(test)]
mod test;
