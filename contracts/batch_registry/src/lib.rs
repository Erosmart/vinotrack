#![no_std]
//! Vinotrack `batch_registry` Soroban contract (spec técnica §3–§4, G1 blueprint).
//! On-chain storage is restricted to actor roles, hashes, Merkle roots, lifecycle
//! states, verification levels, and attestations. Commercial and personal data
//! never go on-chain.

mod errors;
mod events;
mod storage;
mod types;

use soroban_sdk::{contract, contractimpl, Address, BytesN, Env, String, Vec};

pub use errors::ContractError;
pub use storage::{LEDGERS_PER_DAY, TTL_EXTEND_TO_LEDGERS, TTL_THRESHOLD_LEDGERS};
pub use types::{Actor, ActorRole, Attestation, Batch, BatchState, ChainEvent, DataKey, UnitState};

pub const MAX_EVENTS_PER_BATCH: u32 = 256;
pub const MAX_ATTESTATIONS_PER_EVENT: u32 = 32;
const MAX_EVENT_KIND_LEN: usize = 32;

#[contract]
pub struct BatchRegistry;

#[contractimpl]
impl BatchRegistry {
    /// Initializes the contract admin once during deployment.
    pub fn __constructor(env: Env, admin: Address) {
        admin.require_auth();
        storage::set_admin(&env, &admin);
    }

    /// Registers a new actor with a verified role.
    /// Requires authorization from both the admin and the actor.
    pub fn register_actor(env: Env, actor: Address, role: ActorRole) -> Result<(), ContractError> {
        let admin = storage::get_admin(&env)?;
        admin.require_auth();
        actor.require_auth();

        if storage::has_actor(&env, &actor) {
            return Err(ContractError::ActorAlreadyRegistered);
        }

        let record = Actor {
            role,
            active: true,
            registered_at: env.ledger().timestamp(),
        };
        storage::set_actor(&env, &actor, &record);
        events::actor_registered(&env, &actor, role);
        Ok(())
    }

    /// Enables or disables a registered actor without erasing historical records.
    pub fn set_actor_active(env: Env, actor: Address, active: bool) -> Result<(), ContractError> {
        let admin = storage::get_admin(&env)?;
        admin.require_auth();

        let mut record = storage::get_actor(&env, &actor)?;
        record.active = active;
        storage::set_actor(&env, &actor, &record);
        events::actor_status_changed(&env, &actor, active);
        Ok(())
    }

    /// Enables or disables an operator authorized to update bottle unit states.
    /// Enabling requires both admin and operator authorization; disabling requires admin.
    pub fn set_operator(env: Env, operator: Address, enabled: bool) -> Result<(), ContractError> {
        let admin = storage::get_admin(&env)?;
        admin.require_auth();
        if enabled {
            operator.require_auth();
        }

        storage::set_operator(&env, &operator, enabled);
        events::operator_set(&env, &operator, enabled);
        Ok(())
    }

    /// Anchors a closed bottling batch with its canonical data hash and Merkle root.
    /// `merkle_root` may be all-zeros when the batch uses a single batch-level QR code.
    pub fn register_batch(
        env: Env,
        batch_id: BytesN<32>,
        data_hash: BytesN<32>,
        merkle_root: BytesN<32>,
        winery: Address,
    ) -> Result<(), ContractError> {
        winery.require_auth();
        require_active_winery(&env, &winery)?;

        if is_zero_hash(&batch_id) || is_zero_hash(&data_hash) {
            return Err(ContractError::InvalidHash);
        }

        if storage::has_batch(&env, &batch_id) {
            return Err(ContractError::BatchAlreadyExists);
        }

        let batch = Batch {
            id: batch_id.clone(),
            winery: winery.clone(),
            data_hash: data_hash.clone(),
            merkle_root: merkle_root.clone(),
            state: BatchState::Anchored,
            anchored_at: env.ledger().timestamp(),
        };
        storage::set_batch(&env, &batch);
        events::batch_registered(&env, &batch_id, &winery, &data_hash, &merkle_root);
        Ok(())
    }

    /// Marks an anchored batch as exported (`Anchored -> Exported`).
    pub fn mark_exported(env: Env, batch_id: BytesN<32>) -> Result<(), ContractError> {
        let mut batch = storage::get_batch(&env, &batch_id)?;
        batch.winery.require_auth();
        require_active_winery(&env, &batch.winery)?;

        if batch.state != BatchState::Anchored {
            return Err(ContractError::InvalidStateTransition);
        }

        batch.state = BatchState::Exported;
        storage::set_batch(&env, &batch);
        events::batch_exported(&env, &batch_id);
        Ok(())
    }

    /// Recalls an anchored or exported batch (`Anchored | Exported -> Recalled`).
    /// `Recalled` is terminal.
    pub fn recall_batch(env: Env, batch_id: BytesN<32>) -> Result<(), ContractError> {
        let mut batch = storage::get_batch(&env, &batch_id)?;
        batch.winery.require_auth();
        require_active_winery(&env, &batch.winery)?;

        match batch.state {
            BatchState::Anchored | BatchState::Exported => {
                batch.state = BatchState::Recalled;
                storage::set_batch(&env, &batch);
                events::batch_recalled(&env, &batch_id);
                Ok(())
            }
            _ => Err(ContractError::InvalidStateTransition),
        }
    }

    /// Adds a supply-chain event to a non-recalled batch.
    /// Initial verification level is 2 when `documented` is true, otherwise 1.
    pub fn add_event(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
        kind: String,
        documented: bool,
    ) -> Result<(), ContractError> {
        let batch = storage::get_batch(&env, &batch_id)?;
        batch.winery.require_auth();
        require_active_winery(&env, &batch.winery)?;

        if batch.state == BatchState::Recalled {
            return Err(ContractError::BatchRecalled);
        }

        if is_zero_hash(&event_hash) {
            return Err(ContractError::InvalidHash);
        }

        // Validate controlled event kind vocabulary.
        let _cap = event_kind_cap(&kind)?;

        if storage::has_event(&env, &event_hash) {
            return Err(ContractError::EventAlreadyExists);
        }

        let mut hashes = storage::get_batch_event_hashes(&env, &batch_id);
        if hashes.len() >= MAX_EVENTS_PER_BATCH {
            return Err(ContractError::TooManyEvents);
        }

        let level = if documented { 2 } else { 1 };
        let event = ChainEvent {
            event_hash: event_hash.clone(),
            batch_id: batch_id.clone(),
            kind: kind.clone(),
            author: batch.winery.clone(),
            timestamp: env.ledger().timestamp(),
            level,
            revoked: false,
            attestors: Vec::new(&env),
        };

        hashes.push_back(event_hash.clone());
        storage::set_event(&env, &event);
        storage::set_batch_event_hashes(&env, &batch_id, &hashes);
        events::event_added(&env, &batch_id, &event_hash, &kind, &batch.winery, level);
        Ok(())
    }

    /// Records a third-party attestation on an event and returns the resulting verification level.
    pub fn attest(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
        actor: Address,
    ) -> Result<u32, ContractError> {
        actor.require_auth();

        let actor_record = storage::get_actor(&env, &actor)?;
        if !actor_record.active {
            return Err(ContractError::ActorInactive);
        }

        let batch = storage::get_batch(&env, &batch_id)?;
        if batch.state == BatchState::Recalled {
            return Err(ContractError::BatchRecalled);
        }

        let mut event = storage::get_event(&env, &event_hash)?;
        if event.batch_id != batch_id {
            return Err(ContractError::EventBatchMismatch);
        }
        if event.revoked {
            return Err(ContractError::EventRevoked);
        }
        if event.author == actor {
            return Err(ContractError::SelfAttestation);
        }

        let role_cap = match actor_record.role {
            ActorRole::Farm | ActorRole::Supplier | ActorRole::Importer => 3,
            ActorRole::Lab | ActorRole::Auditor => 4,
            ActorRole::Winery => return Err(ContractError::UnauthorizedRole),
        };

        if storage::has_attestation(&env, &event_hash, &actor) {
            return Err(ContractError::AlreadyAttested);
        }
        if event.attestors.len() >= MAX_ATTESTATIONS_PER_EVENT {
            return Err(ContractError::TooManyAttestations);
        }

        let kind_cap = event_kind_cap(&event.kind)?;
        let contribution = role_cap.min(kind_cap);
        if contribution > event.level {
            event.level = contribution;
        }
        event.attestors.push_back(actor.clone());

        let attestation = Attestation {
            event_hash: event_hash.clone(),
            actor: actor.clone(),
            role: actor_record.role,
            level: contribution,
            timestamp: env.ledger().timestamp(),
        };

        storage::set_event(&env, &event);
        storage::set_attestation(&env, &attestation);
        events::event_attested(&env, &event_hash, &actor, &batch_id, event.level);
        Ok(event.level)
    }

    /// Revokes an event without deleting its history. Double revocation fails.
    pub fn revoke(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
    ) -> Result<(), ContractError> {
        let batch = storage::get_batch(&env, &batch_id)?;
        batch.winery.require_auth();
        require_active_winery(&env, &batch.winery)?;

        let mut event = storage::get_event(&env, &event_hash)?;
        if event.batch_id != batch_id {
            return Err(ContractError::EventBatchMismatch);
        }
        if event.revoked {
            return Err(ContractError::EventRevoked);
        }

        event.revoked = true;
        storage::set_event(&env, &event);
        events::event_revoked(&env, &event_hash, &batch_id);
        Ok(())
    }

    /// Updates a serialized bottle code's anti-clone state according to the unit state machine.
    pub fn set_unit_state(
        env: Env,
        code_hash: BytesN<32>,
        new_state: UnitState,
        operator: Address,
    ) -> Result<(), ContractError> {
        operator.require_auth();

        let admin = storage::get_admin(&env)?;
        if operator != admin && !storage::is_operator(&env, &operator) {
            return Err(ContractError::UnauthorizedOperator);
        }

        if is_zero_hash(&code_hash) {
            return Err(ContractError::InvalidHash);
        }

        let current_state = storage::get_unit(&env, &code_hash);
        if !is_valid_unit_transition(current_state, new_state) {
            return Err(ContractError::InvalidStateTransition);
        }

        storage::set_unit(&env, &code_hash, new_state);
        events::unit_state_changed(&env, &code_hash, new_state, &operator);
        Ok(())
    }

    /// Returns the contract admin address.
    pub fn get_admin(env: Env) -> Result<Address, ContractError> {
        storage::get_admin(&env)
    }

    /// Returns a registered actor's record.
    pub fn get_actor(env: Env, actor: Address) -> Result<Actor, ContractError> {
        storage::get_actor(&env, &actor)
    }

    /// Returns an anchored batch record.
    pub fn get_batch(env: Env, batch_id: BytesN<32>) -> Result<Batch, ContractError> {
        storage::get_batch(&env, &batch_id)
    }

    /// Returns a single event by hash.
    pub fn get_event(env: Env, event_hash: BytesN<32>) -> Result<ChainEvent, ContractError> {
        storage::get_event(&env, &event_hash)
    }

    /// Returns all events recorded for a batch in insertion order.
    pub fn get_events(env: Env, batch_id: BytesN<32>) -> Result<Vec<ChainEvent>, ContractError> {
        let _batch = storage::get_batch(&env, &batch_id)?;
        let hashes = storage::get_batch_event_hashes(&env, &batch_id);
        let mut result = Vec::new(&env);
        for hash in hashes.iter() {
            result.push_back(storage::get_event(&env, &hash)?);
        }
        Ok(result)
    }

    /// Returns a specific actor's attestation for an event.
    pub fn get_attestation(
        env: Env,
        event_hash: BytesN<32>,
        actor: Address,
    ) -> Result<Attestation, ContractError> {
        storage::get_attestation(&env, &event_hash, &actor)
    }

    /// Returns a bottle unit's state, defaulting to `UnitState::Generated` when unset.
    pub fn get_unit(env: Env, code_hash: BytesN<32>) -> UnitState {
        storage::get_unit(&env, &code_hash)
    }

    /// Returns whether an address is currently an enabled unit-state operator.
    pub fn is_operator(env: Env, operator: Address) -> bool {
        storage::is_operator(&env, &operator)
    }
}

fn is_zero_hash(hash: &BytesN<32>) -> bool {
    hash.to_array() == [0u8; 32]
}

fn require_active_winery(env: &Env, winery: &Address) -> Result<(), ContractError> {
    let actor = storage::get_actor(env, winery)?;
    if !actor.active {
        return Err(ContractError::ActorInactive);
    }
    if actor.role != ActorRole::Winery {
        return Err(ContractError::UnauthorizedRole);
    }
    Ok(())
}

fn event_kind_cap(kind: &String) -> Result<u32, ContractError> {
    let len = kind.len() as usize;
    if len == 0 || len > MAX_EVENT_KIND_LEN {
        return Err(ContractError::InvalidEventKind);
    }
    let mut buf = [0u8; MAX_EVENT_KIND_LEN];
    kind.copy_into_slice(&mut buf[..len]);
    match &buf[..len] {
        b"analysis" | b"cert" => Ok(4),
        b"harvest" | b"elaboration" | b"aging" | b"bottling" | b"export" | b"import"
        | b"correction" => Ok(3),
        _ => Err(ContractError::InvalidEventKind),
    }
}

fn is_valid_unit_transition(from: UnitState, to: UnitState) -> bool {
    matches!(
        (from, to),
        (UnitState::Generated, UnitState::Active | UnitState::Voided)
            | (
                UnitState::Active,
                UnitState::Scanned | UnitState::Opened | UnitState::Suspicious | UnitState::Voided
            )
            | (
                UnitState::Scanned,
                UnitState::Opened | UnitState::Suspicious
            )
            | (
                UnitState::Suspicious,
                UnitState::Active | UnitState::Opened | UnitState::Voided
            )
    )
}

#[cfg(test)]
mod test;
