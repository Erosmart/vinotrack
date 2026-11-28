use soroban_sdk::{Address, BytesN, Env, Vec};

use crate::errors::ContractError;
use crate::types::{Actor, Attestation, Batch, ChainEvent, DataKey, UnitRecord};

/// Approximate ledgers per day assuming 5-second ledger close times.
pub const LEDGERS_PER_DAY: u32 = 17_280;
/// Bump persistent/instance entries when remaining TTL is at or below 30 days.
pub const TTL_THRESHOLD_LEDGERS: u32 = 30 * LEDGERS_PER_DAY;
/// Extend persistent/instance entries to 120 days on bump.
pub const TTL_EXTEND_TO_LEDGERS: u32 = 120 * LEDGERS_PER_DAY;

pub(crate) fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

fn touch_persistent(env: &Env, key: &DataKey) {
    if env.storage().persistent().has(key) {
        bump_persistent(env, key);
    }
}

pub(crate) fn set_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&DataKey::Admin, admin);
    bump_instance(env);
}

/// Pure read: does not extend TTL.
pub(crate) fn get_admin(env: &Env) -> Result<Address, ContractError> {
    env.storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(ContractError::NotInitialized)
}

pub(crate) fn set_pending_admin(env: &Env, pending_admin: &Address) {
    env.storage()
        .instance()
        .set(&DataKey::PendingAdmin, pending_admin);
    bump_instance(env);
}

/// Pure read: does not extend TTL.
pub(crate) fn get_pending_admin(env: &Env) -> Option<Address> {
    env.storage().instance().get(&DataKey::PendingAdmin)
}

pub(crate) fn clear_pending_admin(env: &Env) {
    if env.storage().instance().has(&DataKey::PendingAdmin) {
        env.storage().instance().remove(&DataKey::PendingAdmin);
    }
    bump_instance(env);
}

pub(crate) fn has_actor(env: &Env, actor: &Address) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Actor(actor.clone()))
}

/// Pure read: does not extend TTL.
pub(crate) fn get_actor(env: &Env, actor: &Address) -> Result<Actor, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::Actor(actor.clone()))
        .ok_or(ContractError::ActorNotFound)
}

pub(crate) fn set_actor(env: &Env, actor: &Address, record: &Actor) {
    let key = DataKey::Actor(actor.clone());
    env.storage().persistent().set(&key, record);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub(crate) fn touch_actor(env: &Env, actor: &Address) {
    touch_persistent(env, &DataKey::Actor(actor.clone()));
}

/// Pure read: does not extend TTL.
pub(crate) fn is_operator(env: &Env, operator: &Address) -> bool {
    env.storage()
        .persistent()
        .get::<DataKey, bool>(&DataKey::Operator(operator.clone()))
        .unwrap_or(false)
}

pub(crate) fn set_operator(env: &Env, operator: &Address, enabled: bool) {
    let key = DataKey::Operator(operator.clone());
    if enabled {
        env.storage().persistent().set(&key, &true);
        bump_persistent(env, &key);
    } else if env.storage().persistent().has(&key) {
        env.storage().persistent().remove(&key);
    }
    bump_instance(env);
}

pub(crate) fn touch_operator(env: &Env, operator: &Address) {
    touch_persistent(env, &DataKey::Operator(operator.clone()));
}

pub(crate) fn has_batch(env: &Env, batch_id: &BytesN<32>) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Batch(batch_id.clone()))
}

/// Pure read: does not extend TTL.
pub(crate) fn get_batch(env: &Env, batch_id: &BytesN<32>) -> Result<Batch, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::Batch(batch_id.clone()))
        .ok_or(ContractError::BatchNotFound)
}

pub(crate) fn set_batch(env: &Env, batch: &Batch) {
    let key = DataKey::Batch(batch.id.clone());
    env.storage().persistent().set(&key, batch);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub(crate) fn touch_batch(env: &Env, batch_id: &BytesN<32>) {
    touch_persistent(env, &DataKey::Batch(batch_id.clone()));
}

/// Pure read: does not extend TTL.
pub(crate) fn get_batch_event_hashes(env: &Env, batch_id: &BytesN<32>) -> Vec<BytesN<32>> {
    env.storage()
        .persistent()
        .get::<DataKey, Vec<BytesN<32>>>(&DataKey::BatchEvents(batch_id.clone()))
        .unwrap_or_else(|| Vec::new(env))
}

pub(crate) fn set_batch_event_hashes(env: &Env, batch_id: &BytesN<32>, hashes: &Vec<BytesN<32>>) {
    let key = DataKey::BatchEvents(batch_id.clone());
    env.storage().persistent().set(&key, hashes);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub(crate) fn touch_batch_events(env: &Env, batch_id: &BytesN<32>) {
    touch_persistent(env, &DataKey::BatchEvents(batch_id.clone()));
}

pub(crate) fn has_event(env: &Env, batch_id: &BytesN<32>, event_hash: &BytesN<32>) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Event(batch_id.clone(), event_hash.clone()))
}

/// Pure read: does not extend TTL.
pub(crate) fn get_event(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
) -> Result<ChainEvent, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::Event(batch_id.clone(), event_hash.clone()))
        .ok_or(ContractError::EventNotFound)
}

pub(crate) fn set_event(env: &Env, event: &ChainEvent) {
    let key = DataKey::Event(event.batch_id.clone(), event.event_hash.clone());
    env.storage().persistent().set(&key, event);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub(crate) fn has_attestation(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    actor: &Address,
) -> bool {
    env.storage().persistent().has(&DataKey::Attestation(
        batch_id.clone(),
        event_hash.clone(),
        actor.clone(),
    ))
}

/// Pure read: does not extend TTL.
pub(crate) fn get_attestation(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    actor: &Address,
) -> Result<Attestation, ContractError> {
    env.storage()
        .persistent()
        .get(&DataKey::Attestation(
            batch_id.clone(),
            event_hash.clone(),
            actor.clone(),
        ))
        .ok_or(ContractError::AttestationNotFound)
}

pub(crate) fn set_attestation(env: &Env, attestation: &Attestation) {
    let key = DataKey::Attestation(
        attestation.batch_id.clone(),
        attestation.event_hash.clone(),
        attestation.actor.clone(),
    );
    env.storage().persistent().set(&key, attestation);
    bump_persistent(env, &key);
    bump_instance(env);
}

/// Pure read: does not extend TTL.
pub(crate) fn get_unit(env: &Env, code_hash: &BytesN<32>) -> Option<UnitRecord> {
    env.storage()
        .persistent()
        .get(&DataKey::Unit(code_hash.clone()))
}

pub(crate) fn set_unit(env: &Env, code_hash: &BytesN<32>, record: &UnitRecord) {
    let key = DataKey::Unit(code_hash.clone());
    env.storage().persistent().set(&key, record);
    bump_persistent(env, &key);
    bump_instance(env);
}
