use soroban_sdk::{Address, BytesN, Env, Vec};

use crate::errors::ContractError;
use crate::types::{Actor, Attestation, Batch, ChainEvent, DataKey, UnitState};

/// Approximate ledgers per day assuming 5-second ledger close times.
pub const LEDGERS_PER_DAY: u32 = 17_280;
/// Bump persistent/instance entries when remaining TTL is at or below 30 days.
pub const TTL_THRESHOLD_LEDGERS: u32 = 30 * LEDGERS_PER_DAY;
/// Extend persistent/instance entries to 120 days on bump.
pub const TTL_EXTEND_TO_LEDGERS: u32 = 120 * LEDGERS_PER_DAY;

pub fn bump_instance(env: &Env) {
    env.storage()
        .instance()
        .extend_ttl(TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

fn bump_persistent(env: &Env, key: &DataKey) {
    env.storage()
        .persistent()
        .extend_ttl(key, TTL_THRESHOLD_LEDGERS, TTL_EXTEND_TO_LEDGERS);
}

pub fn set_admin(env: &Env, admin: &Address) {
    env.storage().instance().set(&DataKey::Admin, admin);
    bump_instance(env);
}

pub fn get_admin(env: &Env) -> Result<Address, ContractError> {
    let admin = env
        .storage()
        .instance()
        .get(&DataKey::Admin)
        .ok_or(ContractError::NotInitialized)?;
    bump_instance(env);
    Ok(admin)
}

pub fn has_actor(env: &Env, actor: &Address) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Actor(actor.clone()))
}

pub fn get_actor(env: &Env, actor: &Address) -> Result<Actor, ContractError> {
    let key = DataKey::Actor(actor.clone());
    let record = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(ContractError::ActorNotFound)?;
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(record)
}

pub fn set_actor(env: &Env, actor: &Address, record: &Actor) {
    let key = DataKey::Actor(actor.clone());
    env.storage().persistent().set(&key, record);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn is_operator(env: &Env, operator: &Address) -> bool {
    let key = DataKey::Operator(operator.clone());
    match env.storage().persistent().get::<DataKey, bool>(&key) {
        Some(enabled) => {
            bump_persistent(env, &key);
            bump_instance(env);
            enabled
        }
        None => false,
    }
}

pub fn set_operator(env: &Env, operator: &Address, enabled: bool) {
    let key = DataKey::Operator(operator.clone());
    if enabled {
        env.storage().persistent().set(&key, &true);
        bump_persistent(env, &key);
    } else if env.storage().persistent().has(&key) {
        env.storage().persistent().remove(&key);
    }
    bump_instance(env);
}

pub fn has_batch(env: &Env, batch_id: &BytesN<32>) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Batch(batch_id.clone()))
}

pub fn get_batch(env: &Env, batch_id: &BytesN<32>) -> Result<Batch, ContractError> {
    let key = DataKey::Batch(batch_id.clone());
    let batch = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(ContractError::BatchNotFound)?;
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(batch)
}

pub fn set_batch(env: &Env, batch: &Batch) {
    let key = DataKey::Batch(batch.id.clone());
    env.storage().persistent().set(&key, batch);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn get_batch_event_hashes(env: &Env, batch_id: &BytesN<32>) -> Vec<BytesN<32>> {
    let key = DataKey::BatchEvents(batch_id.clone());
    match env
        .storage()
        .persistent()
        .get::<DataKey, Vec<BytesN<32>>>(&key)
    {
        Some(hashes) => {
            bump_persistent(env, &key);
            hashes
        }
        None => Vec::new(env),
    }
}

pub fn set_batch_event_hashes(env: &Env, batch_id: &BytesN<32>, hashes: &Vec<BytesN<32>>) {
    let key = DataKey::BatchEvents(batch_id.clone());
    env.storage().persistent().set(&key, hashes);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn has_event(env: &Env, event_hash: &BytesN<32>) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Event(event_hash.clone()))
}

pub fn get_event(env: &Env, event_hash: &BytesN<32>) -> Result<ChainEvent, ContractError> {
    let key = DataKey::Event(event_hash.clone());
    let event = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(ContractError::EventNotFound)?;
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(event)
}

pub fn set_event(env: &Env, event: &ChainEvent) {
    let key = DataKey::Event(event.event_hash.clone());
    env.storage().persistent().set(&key, event);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn has_attestation(env: &Env, event_hash: &BytesN<32>, actor: &Address) -> bool {
    env.storage()
        .persistent()
        .has(&DataKey::Attestation(event_hash.clone(), actor.clone()))
}

pub fn get_attestation(
    env: &Env,
    event_hash: &BytesN<32>,
    actor: &Address,
) -> Result<Attestation, ContractError> {
    let key = DataKey::Attestation(event_hash.clone(), actor.clone());
    let attestation = env
        .storage()
        .persistent()
        .get(&key)
        .ok_or(ContractError::AttestationNotFound)?;
    bump_persistent(env, &key);
    bump_instance(env);
    Ok(attestation)
}

pub fn set_attestation(env: &Env, attestation: &Attestation) {
    let key = DataKey::Attestation(attestation.event_hash.clone(), attestation.actor.clone());
    env.storage().persistent().set(&key, attestation);
    bump_persistent(env, &key);
    bump_instance(env);
}

pub fn get_unit(env: &Env, code_hash: &BytesN<32>) -> UnitState {
    let key = DataKey::Unit(code_hash.clone());
    match env.storage().persistent().get::<DataKey, UnitState>(&key) {
        Some(state) => {
            bump_persistent(env, &key);
            bump_instance(env);
            state
        }
        None => UnitState::Generated,
    }
}

pub fn set_unit(env: &Env, code_hash: &BytesN<32>, state: UnitState) {
    let key = DataKey::Unit(code_hash.clone());
    env.storage().persistent().set(&key, &state);
    bump_persistent(env, &key);
    bump_instance(env);
}
