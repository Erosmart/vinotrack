#![no_std]
//! Vinotrack `batch_registry` Soroban contract (G1 immutable MVP).
//! On-chain storage is restricted to actor roles, hashes, Merkle roots, lifecycle
//! states, verification levels, and attestations. Commercial and personal data
//! never go on-chain.

mod errors;
mod events;
mod storage;
mod types;

use soroban_sdk::{contract, contractimpl, Address, BytesN, Env, Vec};

pub use errors::ContractError;
pub use storage::{LEDGERS_PER_DAY, TTL_EXTEND_TO_LEDGERS, TTL_THRESHOLD_LEDGERS};
pub use types::{
    Actor, ActorRole, Attestation, Batch, BatchState, ChainEvent, EventKind, UnitRecord, UnitState,
};

pub const MAX_EVENTS_PER_BATCH: u32 = 256;
pub const MAX_ATTESTATIONS_PER_EVENT: u32 = 32;
pub const MAX_PAGE_SIZE: u32 = 25;

#[contract]
pub struct BatchRegistry;

#[contractimpl]
impl BatchRegistry {
    /// Initializes the contract admin once during deployment.
    pub fn __constructor(env: Env, admin: Address) {
        admin.require_auth();
        storage::set_admin(&env, &admin);
    }

    /// Initiates a two-step admin transfer by recording a pending admin.
    pub fn propose_admin(env: Env, new_admin: Address) -> Result<(), ContractError> {
        let admin = storage::get_admin(&env)?;
        admin.require_auth();

        if new_admin == admin {
            return Err(ContractError::InvalidStateTransition);
        }

        storage::set_pending_admin(&env, &new_admin);
        events::admin_proposed(&env, &admin, &new_admin);
        Ok(())
    }

    /// Completes a two-step admin transfer. Must be authorized by the pending admin.
    pub fn accept_admin(env: Env) -> Result<(), ContractError> {
        let old_admin = storage::get_admin(&env)?;
        let pending = storage::get_pending_admin(&env).ok_or(ContractError::NoPendingAdmin)?;
        pending.require_auth();

        storage::set_admin(&env, &pending);
        storage::clear_pending_admin(&env);
        events::admin_accepted(&env, &old_admin, &pending);
        Ok(())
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

        if is_zero_hash(&batch_id) || is_zero_hash(&data_hash) {
            return Err(ContractError::InvalidHash);
        }

        require_active_winery(&env, &winery)?;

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
        storage::touch_actor(&env, &winery);
        events::batch_registered(&env, &batch_id, &winery, &data_hash, &merkle_root);
        Ok(())
    }

    /// Marks an anchored batch as exported (`Anchored -> Exported`).
    pub fn mark_exported(env: Env, batch_id: BytesN<32>) -> Result<(), ContractError> {
        let mut batch = storage::get_batch(&env, &batch_id)?;
        batch.winery.require_auth();
        require_active_winery(&env, &batch.winery)?;

        match batch.state {
            BatchState::Anchored => {
                batch.state = BatchState::Exported;
                storage::set_batch(&env, &batch);
                storage::touch_actor(&env, &batch.winery);
                events::batch_exported(&env, &batch_id, &batch.winery);
                Ok(())
            }
            BatchState::Recalled => Err(ContractError::BatchRecalled),
            BatchState::Exported => Err(ContractError::InvalidStateTransition),
        }
    }

    /// Recalls an anchored or exported batch (`Anchored | Exported -> Recalled`).
    /// Callable by the active batch winery or by admin (emergency recall).
    pub fn recall_batch(
        env: Env,
        batch_id: BytesN<32>,
        caller: Address,
    ) -> Result<(), ContractError> {
        caller.require_auth();

        let admin = storage::get_admin(&env)?;
        let mut batch = storage::get_batch(&env, &batch_id)?;

        if caller != admin {
            if caller != batch.winery {
                return Err(ContractError::UnauthorizedCaller);
            }
            require_active_winery(&env, &caller)?;
        }

        match batch.state {
            BatchState::Anchored | BatchState::Exported => {
                batch.state = BatchState::Recalled;
                storage::set_batch(&env, &batch);
                storage::touch_actor(&env, &caller);
                events::batch_recalled(&env, &batch_id, &caller);
                Ok(())
            }
            BatchState::Recalled => Err(ContractError::BatchRecalled),
        }
    }

    /// Adds a supply-chain event to an anchored or exported batch.
    /// `event_hash` is `sha256(canonical_event_json)` and must be non-zero.
    /// `doc_hash`: `Some(h)` (non-zero) initializes level 2; `None` initializes level 1.
    /// In this MVP, `author` must equal `batch.winery` and be an active `Winery`.
    pub fn add_event(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
        kind: EventKind,
        doc_hash: Option<BytesN<32>>,
        author: Address,
    ) -> Result<(), ContractError> {
        author.require_auth();

        if is_zero_hash(&event_hash) {
            return Err(ContractError::InvalidHash);
        }
        if let Some(ref doc) = doc_hash {
            if is_zero_hash(doc) {
                return Err(ContractError::InvalidHash);
            }
        }

        let batch = storage::get_batch(&env, &batch_id)?;
        if author != batch.winery {
            return Err(ContractError::UnauthorizedCaller);
        }
        require_active_winery(&env, &author)?;

        if batch.state == BatchState::Recalled {
            return Err(ContractError::BatchRecalled);
        }

        if storage::has_event(&env, &batch_id, &event_hash) {
            return Err(ContractError::EventAlreadyExists);
        }

        let mut hashes = storage::get_batch_event_hashes(&env, &batch_id);
        if hashes.len() >= MAX_EVENTS_PER_BATCH {
            return Err(ContractError::TooManyEvents);
        }

        let level = if doc_hash.is_some() { 2 } else { 1 };
        let event = ChainEvent {
            event_hash: event_hash.clone(),
            batch_id: batch_id.clone(),
            kind,
            doc_hash: doc_hash.clone(),
            author: author.clone(),
            timestamp: env.ledger().timestamp(),
            level,
            revoked: false,
            attestors: Vec::new(&env),
        };

        hashes.push_back(event_hash.clone());
        storage::set_event(&env, &event);
        storage::set_batch_event_hashes(&env, &batch_id, &hashes);
        storage::touch_batch(&env, &batch_id);
        storage::touch_actor(&env, &author);
        events::event_added(
            &env,
            &batch_id,
            &event_hash,
            kind,
            &author,
            &doc_hash,
            level,
        );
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

        let mut event = storage::get_event(&env, &batch_id, &event_hash)?;
        if event.revoked {
            return Err(ContractError::EventRevoked);
        }
        if event.author == actor {
            return Err(ContractError::SelfAttestation);
        }

        let contribution = attestation_level(event.kind, actor_record.role)?;

        if storage::has_attestation(&env, &batch_id, &event_hash, &actor) {
            return Err(ContractError::AlreadyAttested);
        }
        if event.attestors.len() >= MAX_ATTESTATIONS_PER_EVENT {
            return Err(ContractError::TooManyAttestations);
        }

        if contribution > event.level {
            event.level = contribution;
        }
        event.attestors.push_back(actor.clone());

        let attestation = Attestation {
            batch_id: batch_id.clone(),
            event_hash: event_hash.clone(),
            actor: actor.clone(),
            role: actor_record.role,
            level: contribution,
            timestamp: env.ledger().timestamp(),
            revoked: false,
        };

        storage::set_event(&env, &event);
        storage::set_attestation(&env, &attestation);
        storage::touch_actor(&env, &actor);
        storage::touch_batch(&env, &batch_id);
        storage::touch_batch_events(&env, &batch_id);
        events::event_attested(
            &env,
            &batch_id,
            &event_hash,
            &actor,
            actor_record.role,
            event.level,
        );
        Ok(event.level)
    }

    /// Revokes an event without deleting its history. Double revocation fails.
    /// Callable by the active batch winery or by admin (emergency revoke).
    pub fn revoke(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
        caller: Address,
    ) -> Result<(), ContractError> {
        caller.require_auth();

        let admin = storage::get_admin(&env)?;
        let batch = storage::get_batch(&env, &batch_id)?;

        if caller != admin {
            if caller != batch.winery {
                return Err(ContractError::UnauthorizedCaller);
            }
            require_active_winery(&env, &caller)?;
        }

        let mut event = storage::get_event(&env, &batch_id, &event_hash)?;
        if event.revoked {
            return Err(ContractError::EventRevoked);
        }

        event.revoked = true;
        storage::set_event(&env, &event);
        storage::touch_actor(&env, &caller);
        storage::touch_batch(&env, &batch_id);
        storage::touch_batch_events(&env, &batch_id);
        events::event_revoked(&env, &batch_id, &event_hash, &caller);
        Ok(())
    }

    /// Revokes an existing attestation and recomputes the event's verification level
    /// from its base level (`2` if `doc_hash.is_some()`, else `1`) and all remaining
    /// non-revoked attestations. Allowed even on revoked events or recalled batches.
    pub fn revoke_attestation(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
        actor: Address,
        caller: Address,
    ) -> Result<u32, ContractError> {
        caller.require_auth();

        let admin = storage::get_admin(&env)?;
        if caller != admin {
            if caller != actor {
                return Err(ContractError::UnauthorizedCaller);
            }
            let actor_record = storage::get_actor(&env, &actor)?;
            if !actor_record.active {
                return Err(ContractError::ActorInactive);
            }
        }

        let _batch = storage::get_batch(&env, &batch_id)?;
        let mut event = storage::get_event(&env, &batch_id, &event_hash)?;
        let mut attestation = storage::get_attestation(&env, &batch_id, &event_hash, &actor)?;
        if attestation.revoked {
            return Err(ContractError::AttestationRevoked);
        }

        attestation.revoked = true;
        storage::set_attestation(&env, &attestation);

        let mut recomputed = if event.doc_hash.is_some() { 2u32 } else { 1u32 };
        for attestor in event.attestors.iter() {
            if let Ok(att) = storage::get_attestation(&env, &batch_id, &event_hash, &attestor) {
                if !att.revoked && att.level > recomputed {
                    recomputed = att.level;
                }
            }
        }
        event.level = recomputed;

        storage::set_event(&env, &event);
        storage::touch_actor(&env, &actor);
        storage::touch_batch(&env, &batch_id);
        storage::touch_batch_events(&env, &batch_id);
        events::attestation_revoked(&env, &batch_id, &event_hash, &actor, &caller, event.level);
        Ok(event.level)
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

        let old_state = storage::get_unit(&env, &code_hash).map(|r| r.state);
        if !is_valid_unit_transition(old_state, new_state) {
            return Err(ContractError::InvalidStateTransition);
        }

        let record = UnitRecord {
            state: new_state,
            updated_at: env.ledger().timestamp(),
        };
        storage::set_unit(&env, &code_hash, &record);
        if operator != admin {
            storage::touch_operator(&env, &operator);
        }
        events::unit_state_changed(&env, &code_hash, old_state, new_state, &operator);
        Ok(())
    }

    /// Returns the contract admin address.
    pub fn get_admin(env: Env) -> Result<Address, ContractError> {
        storage::get_admin(&env)
    }

    /// Returns the pending admin address, if a transfer is in progress.
    pub fn get_pending_admin(env: Env) -> Result<Option<Address>, ContractError> {
        let _ = storage::get_admin(&env)?;
        Ok(storage::get_pending_admin(&env))
    }

    /// Returns a registered actor's record.
    pub fn get_actor(env: Env, actor: Address) -> Result<Actor, ContractError> {
        storage::get_actor(&env, &actor)
    }

    /// Returns an anchored batch record.
    pub fn get_batch(env: Env, batch_id: BytesN<32>) -> Result<Batch, ContractError> {
        storage::get_batch(&env, &batch_id)
    }

    /// Returns a single event scoped by `(batch_id, event_hash)`.
    pub fn get_event(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
    ) -> Result<ChainEvent, ContractError> {
        storage::get_event(&env, &batch_id, &event_hash)
    }

    /// Returns the total number of events recorded for a batch.
    pub fn get_event_count(env: Env, batch_id: BytesN<32>) -> Result<u32, ContractError> {
        let _batch = storage::get_batch(&env, &batch_id)?;
        Ok(storage::get_batch_event_hashes(&env, &batch_id).len())
    }

    /// Returns a paginated slice of events for a batch in insertion order.
    /// `limit` is clamped to `MAX_PAGE_SIZE` (25). Out-of-range `start` returns an empty `Vec`.
    pub fn get_events(
        env: Env,
        batch_id: BytesN<32>,
        start: u32,
        limit: u32,
    ) -> Result<Vec<ChainEvent>, ContractError> {
        let _batch = storage::get_batch(&env, &batch_id)?;
        let hashes = storage::get_batch_event_hashes(&env, &batch_id);
        let total = hashes.len();
        let capped_limit = limit.min(MAX_PAGE_SIZE);

        let mut result = Vec::new(&env);
        if start >= total || capped_limit == 0 {
            return Ok(result);
        }

        let end = start.saturating_add(capped_limit).min(total);
        for i in start..end {
            if let Some(hash) = hashes.get(i) {
                result.push_back(storage::get_event(&env, &batch_id, &hash)?);
            }
        }
        Ok(result)
    }

    /// Returns a specific actor's attestation scoped by `(batch_id, event_hash, actor)`.
    pub fn get_attestation(
        env: Env,
        batch_id: BytesN<32>,
        event_hash: BytesN<32>,
        actor: Address,
    ) -> Result<Attestation, ContractError> {
        storage::get_attestation(&env, &batch_id, &event_hash, &actor)
    }

    /// Returns a bottle unit's on-chain record, or `Ok(None)` if never written on-chain.
    /// Rejects an all-zero `code_hash` with `InvalidHash`.
    pub fn get_unit(env: Env, code_hash: BytesN<32>) -> Result<Option<UnitRecord>, ContractError> {
        if is_zero_hash(&code_hash) {
            return Err(ContractError::InvalidHash);
        }
        Ok(storage::get_unit(&env, &code_hash))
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

fn attestation_level(kind: EventKind, role: ActorRole) -> Result<u32, ContractError> {
    match (kind, role) {
        (EventKind::Harvest, ActorRole::Farm) => Ok(3),
        (EventKind::Harvest, ActorRole::Auditor) => Ok(4),
        (EventKind::Elaboration, ActorRole::Supplier | ActorRole::Auditor) => Ok(3),
        (EventKind::Aging, ActorRole::Supplier | ActorRole::Auditor) => Ok(3),
        (EventKind::Analysis, ActorRole::Lab | ActorRole::Auditor) => Ok(4),
        (EventKind::Bottling, ActorRole::Supplier | ActorRole::Auditor) => Ok(3),
        (EventKind::Export, ActorRole::Supplier | ActorRole::Importer) => Ok(3),
        (EventKind::Export, ActorRole::Lab | ActorRole::Auditor) => Ok(4),
        (EventKind::Import, ActorRole::Importer | ActorRole::Auditor) => Ok(3),
        (EventKind::Cert, ActorRole::Lab | ActorRole::Auditor) => Ok(4),
        (EventKind::Correction, ActorRole::Farm | ActorRole::Supplier | ActorRole::Importer) => {
            Ok(3)
        }
        (EventKind::Correction, ActorRole::Lab | ActorRole::Auditor) => Ok(4),
        _ => Err(ContractError::UnauthorizedRole),
    }
}

fn is_valid_unit_transition(from: Option<UnitState>, to: UnitState) -> bool {
    matches!(
        (from, to),
        (None, _)
            | (
                Some(UnitState::Active),
                UnitState::Scanned | UnitState::Opened | UnitState::Voided | UnitState::Suspicious
            )
            | (
                Some(UnitState::Scanned),
                UnitState::Opened | UnitState::Voided | UnitState::Suspicious
            )
            | (
                Some(UnitState::Suspicious),
                UnitState::Active | UnitState::Scanned | UnitState::Opened | UnitState::Voided
            )
    )
}

#[cfg(test)]
mod test;
