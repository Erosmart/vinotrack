use super::*;
use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{Address as _, Events as _, Ledger as _};
use soroban_sdk::{symbol_short, TryFromVal, Val};

fn hash_with(env: &Env, tag: u8) -> BytesN<32> {
    let mut bytes = [0u8; 32];
    bytes[0] = tag;
    bytes[31] = tag.wrapping_mul(3).wrapping_add(1);
    BytesN::from_array(env, &bytes)
}

fn hash_from_u32(env: &Env, n: u32) -> BytesN<32> {
    let mut bytes = [0u8; 32];
    bytes[0..4].copy_from_slice(&n.to_be_bytes());
    bytes[31] = 1;
    BytesN::from_array(env, &bytes)
}

fn zero_hash(env: &Env) -> BytesN<32> {
    BytesN::from_array(env, &[0u8; 32])
}

struct TestCtx<'a> {
    env: &'a Env,
    contract_id: Address,
    client: BatchRegistryClient<'a>,
    admin: Address,
}

fn setup(env: &Env) -> TestCtx<'_> {
    env.mock_all_auths();
    env.ledger().with_mut(|li| {
        li.timestamp = 1_750_000_000;
        li.sequence_number = 100_000;
        li.max_entry_ttl = 6_312_000;
    });
    let admin = Address::generate(env);
    let contract_id = env.register(BatchRegistry, (&admin,));
    let client = BatchRegistryClient::new(env, &contract_id);
    TestCtx {
        env,
        contract_id,
        client,
        admin,
    }
}

fn register_winery_and_batch(ctx: &TestCtx<'_>) -> (Address, BytesN<32>) {
    let winery = Address::generate(ctx.env);
    ctx.client.register_actor(&winery, &ActorRole::Winery);
    let batch_id = hash_with(ctx.env, 1);
    let data_hash = hash_with(ctx.env, 2);
    let merkle_root = hash_with(ctx.env, 3);
    ctx.client
        .register_batch(&batch_id, &data_hash, &merkle_root, &winery);
    (winery, batch_id)
}

#[test]
fn constructor_sets_admin_and_requires_admin_auth() {
    let env = Env::default();
    let ctx = setup(&env);

    assert_eq!(ctx.client.get_admin(), ctx.admin);
}

#[test]
#[should_panic]
fn constructor_without_auth_panics() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let _ = env.register(BatchRegistry, (&admin,));
}

#[test]
fn actor_registration_duplicate_and_status_management() {
    let env = Env::default();
    let ctx = setup(&env);
    let winery = Address::generate(&env);

    // Unregistered read returns ActorNotFound.
    assert_eq!(
        ctx.client.try_get_actor(&winery),
        Err(Ok(ContractError::ActorNotFound))
    );

    ctx.client.register_actor(&winery, &ActorRole::Winery);

    // Verify dual auth (admin + actor) was required on register_actor.
    let auths = env.auths();
    assert_eq!(auths.len(), 2);
    assert_eq!(auths[0].0, ctx.admin);
    assert_eq!(auths[1].0, winery);

    let actor = ctx.client.get_actor(&winery);
    assert_eq!(actor.role, ActorRole::Winery);
    assert!(actor.active);
    assert_eq!(actor.registered_at, 1_750_000_000);

    // Duplicate registration fails.
    assert_eq!(
        ctx.client.try_register_actor(&winery, &ActorRole::Lab),
        Err(Ok(ContractError::ActorAlreadyRegistered))
    );

    // Disabling nonexistent actor fails.
    let unknown = Address::generate(&env);
    assert_eq!(
        ctx.client.try_set_actor_active(&unknown, &false),
        Err(Ok(ContractError::ActorNotFound))
    );

    // Disable and re-enable winery; history remains intact.
    let batch_id = hash_with(&env, 10);
    ctx.client.register_batch(
        &batch_id,
        &hash_with(&env, 11),
        &hash_with(&env, 12),
        &winery,
    );

    ctx.client.set_actor_active(&winery, &false);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, ctx.admin);
    assert!(!ctx.client.get_actor(&winery).active);

    // History is preserved while inactive.
    assert_eq!(ctx.client.get_batch(&batch_id).winery, winery);

    // Inactive winery cannot create batches, add events, export, revoke, or recall.
    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 13),
            &hash_with(&env, 14),
            &zero_hash(&env),
            &winery,
        ),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_add_event(
            &batch_id,
            &hash_with(&env, 15),
            &String::from_str(&env, "harvest"),
            &false,
        ),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_mark_exported(&batch_id),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_recall_batch(&batch_id),
        Err(Ok(ContractError::ActorInactive))
    );

    // Re-enable winery restores permissions.
    ctx.client.set_actor_active(&winery, &true);
    assert!(ctx.client.get_actor(&winery).active);
    ctx.client.add_event(
        &batch_id,
        &hash_with(&env, 15),
        &String::from_str(&env, "harvest"),
        &false,
    );
}

#[test]
fn operator_lifecycle_and_unit_authorization() {
    let env = Env::default();
    let ctx = setup(&env);
    let op = Address::generate(&env);
    let stranger = Address::generate(&env);
    let code_a = hash_with(&env, 20);
    let code_b = hash_with(&env, 21);

    assert!(!ctx.client.is_operator(&op));
    assert!(!ctx.client.is_operator(&stranger));

    // Stranger cannot update units.
    assert_eq!(
        ctx.client
            .try_set_unit_state(&code_a, &UnitState::Active, &stranger),
        Err(Ok(ContractError::UnauthorizedOperator))
    );

    // Admin can update units directly without being in Operator storage.
    ctx.client
        .set_unit_state(&code_a, &UnitState::Active, &ctx.admin);
    assert_eq!(ctx.client.get_unit(&code_a), UnitState::Active);

    // Enable operator: requires admin + operator auth.
    ctx.client.set_operator(&op, &true);
    let auths = env.auths();
    assert_eq!(auths.len(), 2);
    assert_eq!(auths[0].0, ctx.admin);
    assert_eq!(auths[1].0, op);
    assert!(ctx.client.is_operator(&op));

    // Enabled operator can update units.
    ctx.client.set_unit_state(&code_b, &UnitState::Active, &op);
    assert_eq!(ctx.client.get_unit(&code_b), UnitState::Active);

    // Disable operator: requires admin auth only.
    ctx.client.set_operator(&op, &false);
    let auths = env.auths();
    assert_eq!(auths.len(), 1);
    assert_eq!(auths[0].0, ctx.admin);
    assert!(!ctx.client.is_operator(&op));

    // Disabled operator can no longer update units.
    assert_eq!(
        ctx.client
            .try_set_unit_state(&code_b, &UnitState::Scanned, &op),
        Err(Ok(ContractError::UnauthorizedOperator))
    );
}

#[test]
#[should_panic]
fn set_unit_state_without_operator_auth_panics() {
    let env = Env::default();
    let admin = Address::generate(&env);
    env.mock_all_auths();
    let contract_id = env.register(BatchRegistry, (&admin,));
    let client = BatchRegistryClient::new(&env, &contract_id);

    // Clear mocked auths so require_auth() rejects unauthenticated invocation.
    env.set_auths(&[]);
    client.set_unit_state(&hash_with(&env, 99), &UnitState::Active, &admin);
}

#[test]
fn batch_registration_validations_and_zero_merkle_root_allowed() {
    let env = Env::default();
    let ctx = setup(&env);
    let winery = Address::generate(&env);
    let lab = Address::generate(&env);
    let unregistered = Address::generate(&env);

    ctx.client.register_actor(&winery, &ActorRole::Winery);
    ctx.client.register_actor(&lab, &ActorRole::Lab);

    // Unregistered actor rejected.
    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 1),
            &hash_with(&env, 2),
            &hash_with(&env, 3),
            &unregistered,
        ),
        Err(Ok(ContractError::ActorNotFound))
    );

    // Non-winery actor rejected.
    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 1),
            &hash_with(&env, 2),
            &hash_with(&env, 3),
            &lab,
        ),
        Err(Ok(ContractError::UnauthorizedRole))
    );

    // Zero batch_id rejected.
    assert_eq!(
        ctx.client.try_register_batch(
            &zero_hash(&env),
            &hash_with(&env, 2),
            &hash_with(&env, 3),
            &winery,
        ),
        Err(Ok(ContractError::InvalidHash))
    );

    // Zero data_hash rejected.
    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 1),
            &zero_hash(&env),
            &hash_with(&env, 3),
            &winery,
        ),
        Err(Ok(ContractError::InvalidHash))
    );

    // Zero merkle_root is allowed (batch-level QR mode).
    let batch_id = hash_with(&env, 1);
    let data_hash = hash_with(&env, 2);
    let zero_root = zero_hash(&env);
    ctx.client
        .register_batch(&batch_id, &data_hash, &zero_root, &winery);

    let batch = ctx.client.get_batch(&batch_id);
    assert_eq!(batch.id, batch_id);
    assert_eq!(batch.winery, winery);
    assert_eq!(batch.data_hash, data_hash);
    assert_eq!(batch.merkle_root, zero_root);
    assert_eq!(batch.state, BatchState::Anchored);
    assert_eq!(batch.anchored_at, 1_750_000_000);

    // Duplicate batch_id rejected.
    assert_eq!(
        ctx.client
            .try_register_batch(&batch_id, &hash_with(&env, 9), &zero_root, &winery),
        Err(Ok(ContractError::BatchAlreadyExists))
    );
}

#[test]
fn batch_lifecycle_export_recall_and_terminal_behavior() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_a) = register_winery_and_batch(&ctx);

    let batch_b = hash_with(&env, 40);
    ctx.client.register_batch(
        &batch_b,
        &hash_with(&env, 41),
        &hash_with(&env, 42),
        &winery,
    );

    let lab = Address::generate(&env);
    ctx.client.register_actor(&lab, &ActorRole::Lab);

    // Missing batch fails.
    assert_eq!(
        ctx.client.try_mark_exported(&hash_with(&env, 99)),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client.try_recall_batch(&hash_with(&env, 99)),
        Err(Ok(ContractError::BatchNotFound))
    );

    // Add event before recall to test post-recall attestation rejection.
    let ev_hash = hash_with(&env, 43);
    ctx.client.add_event(
        &batch_a,
        &ev_hash,
        &String::from_str(&env, "analysis"),
        &true,
    );

    // Anchored -> Exported -> Recalled (terminal).
    ctx.client.mark_exported(&batch_a);
    assert_eq!(ctx.client.get_batch(&batch_a).state, BatchState::Exported);

    // Double export fails.
    assert_eq!(
        ctx.client.try_mark_exported(&batch_a),
        Err(Ok(ContractError::InvalidStateTransition))
    );

    // Exported -> Recalled succeeds.
    ctx.client.recall_batch(&batch_a);
    assert_eq!(ctx.client.get_batch(&batch_a).state, BatchState::Recalled);

    // Recalled is terminal.
    assert_eq!(
        ctx.client.try_recall_batch(&batch_a),
        Err(Ok(ContractError::InvalidStateTransition))
    );
    assert_eq!(
        ctx.client.try_mark_exported(&batch_a),
        Err(Ok(ContractError::InvalidStateTransition))
    );

    // Recalled batch blocks new events and new attestations.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_a,
            &hash_with(&env, 44),
            &String::from_str(&env, "correction"),
            &false,
        ),
        Err(Ok(ContractError::BatchRecalled))
    );
    assert_eq!(
        ctx.client.try_attest(&batch_a, &ev_hash, &lab),
        Err(Ok(ContractError::BatchRecalled))
    );

    // Direct Anchored -> Recalled also succeeds.
    ctx.client.recall_batch(&batch_b);
    assert_eq!(ctx.client.get_batch(&batch_b).state, BatchState::Recalled);
}

#[test]
fn events_controlled_vocabulary_levels_and_duplicates() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    let valid_kinds = [
        "harvest",
        "elaboration",
        "aging",
        "analysis",
        "bottling",
        "export",
        "import",
        "cert",
        "correction",
    ];

    for (i, kind_str) in valid_kinds.iter().enumerate() {
        let ev_hash = hash_from_u32(&env, (i as u32) + 1);
        let documented = i % 2 == 1;
        ctx.client.add_event(
            &batch_id,
            &ev_hash,
            &String::from_str(&env, kind_str),
            &documented,
        );
        let stored = ctx.client.get_event(&ev_hash);
        assert_eq!(stored.event_hash, ev_hash);
        assert_eq!(stored.batch_id, batch_id);
        assert_eq!(stored.author, winery);
        assert_eq!(stored.level, if documented { 2 } else { 1 });
        assert!(!stored.revoked);
        assert_eq!(stored.attestors.len(), 0);
    }

    let all_events = ctx.client.get_events(&batch_id);
    assert_eq!(all_events.len(), valid_kinds.len() as u32);

    // Invalid kinds rejected.
    let invalid_kinds = [
        "",
        "Harvest",
        "ANALYSIS",
        "harvest ",
        " bottling",
        "shipping",
        "a_very_long_invalid_event_kind_exceeding_32_bytes",
    ];
    for (i, bad_kind) in invalid_kinds.iter().enumerate() {
        let ev_hash = hash_from_u32(&env, 100 + i as u32);
        assert_eq!(
            ctx.client.try_add_event(
                &batch_id,
                &ev_hash,
                &String::from_str(&env, bad_kind),
                &false,
            ),
            Err(Ok(ContractError::InvalidEventKind))
        );
    }

    // Zero event hash rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_id,
            &zero_hash(&env),
            &String::from_str(&env, "harvest"),
            &false,
        ),
        Err(Ok(ContractError::InvalidHash))
    );

    // Duplicate event hash rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_id,
            &hash_from_u32(&env, 1),
            &String::from_str(&env, "harvest"),
            &true,
        ),
        Err(Ok(ContractError::EventAlreadyExists))
    );

    // Nonexistent batch rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &hash_with(&env, 200),
            &hash_from_u32(&env, 500),
            &String::from_str(&env, "harvest"),
            &false,
        ),
        Err(Ok(ContractError::BatchNotFound))
    );
}

#[test]
fn event_max_256_per_batch_limit() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let ctx = setup(&env);
    let (_winery, batch_id) = register_winery_and_batch(&ctx);
    let kind = String::from_str(&env, "harvest");

    for i in 1..=MAX_EVENTS_PER_BATCH {
        ctx.client
            .add_event(&batch_id, &hash_from_u32(&env, i), &kind, &false);
    }

    assert_eq!(
        ctx.client.try_add_event(
            &batch_id,
            &hash_from_u32(&env, MAX_EVENTS_PER_BATCH + 1),
            &kind,
            &false,
        ),
        Err(Ok(ContractError::TooManyEvents))
    );
    assert_eq!(ctx.client.get_events(&batch_id).len(), MAX_EVENTS_PER_BATCH);
}

#[test]
fn attestations_levels_caps_non_decreasing_and_rejections() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    let other_winery = Address::generate(&env);
    let farm = Address::generate(&env);
    let supplier = Address::generate(&env);
    let importer = Address::generate(&env);
    let lab = Address::generate(&env);
    let auditor = Address::generate(&env);
    let unregistered = Address::generate(&env);

    ctx.client.register_actor(&other_winery, &ActorRole::Winery);
    ctx.client.register_actor(&farm, &ActorRole::Farm);
    ctx.client.register_actor(&supplier, &ActorRole::Supplier);
    ctx.client.register_actor(&importer, &ActorRole::Importer);
    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.register_actor(&auditor, &ActorRole::Auditor);

    // Cap-4 events: analysis and cert.
    let analysis_ev = hash_with(&env, 50);
    let cert_ev = hash_with(&env, 51);
    // Cap-3 events: harvest and export.
    let harvest_ev = hash_with(&env, 52);
    let export_ev = hash_with(&env, 53);

    ctx.client.add_event(
        &batch_id,
        &analysis_ev,
        &String::from_str(&env, "analysis"),
        &true,
    );
    ctx.client
        .add_event(&batch_id, &cert_ev, &String::from_str(&env, "cert"), &false);
    ctx.client.add_event(
        &batch_id,
        &harvest_ev,
        &String::from_str(&env, "harvest"),
        &false,
    );
    ctx.client.add_event(
        &batch_id,
        &export_ev,
        &String::from_str(&env, "export"),
        &true,
    );

    // Self-attestation by author winery rejected.
    assert_eq!(
        ctx.client.try_attest(&batch_id, &analysis_ev, &winery),
        Err(Ok(ContractError::SelfAttestation))
    );

    // Another winery cannot attest in MVP.
    assert_eq!(
        ctx.client
            .try_attest(&batch_id, &analysis_ev, &other_winery),
        Err(Ok(ContractError::UnauthorizedRole))
    );

    // Unregistered actor rejected.
    assert_eq!(
        ctx.client
            .try_attest(&batch_id, &analysis_ev, &unregistered),
        Err(Ok(ContractError::ActorNotFound))
    );

    // Lab brings `analysis` to level 4.
    let new_level = ctx.client.attest(&batch_id, &analysis_ev, &lab);
    assert_eq!(new_level, 4);
    assert_eq!(ctx.client.get_event(&analysis_ev).level, 4);
    let lab_att = ctx.client.get_attestation(&analysis_ev, &lab);
    assert_eq!(lab_att.role, ActorRole::Lab);
    assert_eq!(lab_att.level, 4);
    assert_eq!(lab_att.actor, lab);

    // Farm attesting the same level-4 analysis contributes 3, and event level stays 4 (never decreases).
    let level_after_farm = ctx.client.attest(&batch_id, &analysis_ev, &farm);
    assert_eq!(level_after_farm, 4);
    assert_eq!(ctx.client.get_event(&analysis_ev).level, 4);
    assert_eq!(ctx.client.get_event(&analysis_ev).attestors.len(), 2);
    assert_eq!(ctx.client.get_attestation(&analysis_ev, &farm).level, 3);

    // Duplicate attestation rejected.
    assert_eq!(
        ctx.client.try_attest(&batch_id, &analysis_ev, &lab),
        Err(Ok(ContractError::AlreadyAttested))
    );

    // Auditor brings `cert` to level 4.
    assert_eq!(ctx.client.attest(&batch_id, &cert_ev, &auditor), 4);
    assert_eq!(ctx.client.get_event(&cert_ev).level, 4);

    // Lab/Auditor on cap-3 event (`harvest`, `export`) are capped at 3.
    assert_eq!(ctx.client.attest(&batch_id, &harvest_ev, &lab), 3);
    assert_eq!(ctx.client.get_attestation(&harvest_ev, &lab).level, 3);
    assert_eq!(ctx.client.attest(&batch_id, &export_ev, &auditor), 3);
    assert_eq!(ctx.client.attest(&batch_id, &export_ev, &importer), 3);
    assert_eq!(ctx.client.attest(&batch_id, &harvest_ev, &supplier), 3);

    // Event/batch mismatch rejected.
    let other_batch = hash_with(&env, 59);
    ctx.client.register_batch(
        &other_batch,
        &hash_with(&env, 60),
        &zero_hash(&env),
        &winery,
    );
    assert_eq!(
        ctx.client.try_attest(&other_batch, &cert_ev, &farm),
        Err(Ok(ContractError::EventBatchMismatch))
    );

    // Inactive actor rejected.
    ctx.client.set_actor_active(&importer, &false);
    assert_eq!(
        ctx.client.try_attest(&batch_id, &cert_ev, &importer),
        Err(Ok(ContractError::ActorInactive))
    );

    // Missing event / attestation reads return proper errors.
    assert_eq!(
        ctx.client
            .try_attest(&batch_id, &hash_with(&env, 88), &farm),
        Err(Ok(ContractError::EventNotFound))
    );
    assert_eq!(
        ctx.client.try_get_attestation(&cert_ev, &farm),
        Err(Ok(ContractError::AttestationNotFound))
    );
}

#[test]
fn attestation_max_32_per_event_limit() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let ctx = setup(&env);
    let (_winery, batch_id) = register_winery_and_batch(&ctx);
    let ev_hash = hash_with(&env, 70);
    ctx.client.add_event(
        &batch_id,
        &ev_hash,
        &String::from_str(&env, "analysis"),
        &false,
    );

    for _ in 0..MAX_ATTESTATIONS_PER_EVENT {
        let actor = Address::generate(&env);
        ctx.client.register_actor(&actor, &ActorRole::Farm);
        ctx.client.attest(&batch_id, &ev_hash, &actor);
    }

    let extra_actor = Address::generate(&env);
    ctx.client.register_actor(&extra_actor, &ActorRole::Lab);
    assert_eq!(
        ctx.client.try_attest(&batch_id, &ev_hash, &extra_actor),
        Err(Ok(ContractError::TooManyAttestations))
    );
    assert_eq!(
        ctx.client.get_event(&ev_hash).attestors.len(),
        MAX_ATTESTATIONS_PER_EVENT
    );
}

#[test]
fn revoke_marks_revoked_preserves_history_and_blocks_attest_and_double_revoke() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    let lab = Address::generate(&env);
    let auditor = Address::generate(&env);
    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.register_actor(&auditor, &ActorRole::Auditor);

    let ev_hash = hash_with(&env, 75);
    ctx.client.add_event(
        &batch_id,
        &ev_hash,
        &String::from_str(&env, "analysis"),
        &true,
    );
    ctx.client.attest(&batch_id, &ev_hash, &lab);

    // Wrong batch mismatch fails.
    let other_batch = hash_with(&env, 76);
    ctx.client.register_batch(
        &other_batch,
        &hash_with(&env, 77),
        &zero_hash(&env),
        &winery,
    );
    assert_eq!(
        ctx.client.try_revoke(&other_batch, &ev_hash),
        Err(Ok(ContractError::EventBatchMismatch))
    );

    // Revoke succeeds and preserves history.
    ctx.client.revoke(&batch_id, &ev_hash);
    let ev = ctx.client.get_event(&ev_hash);
    assert!(ev.revoked);
    assert_eq!(ev.level, 4);
    assert_eq!(ev.attestors.len(), 1);
    assert_eq!(ctx.client.get_attestation(&ev_hash, &lab).level, 4);
    assert_eq!(ctx.client.get_events(&batch_id).len(), 1);

    // Double revoke fails.
    assert_eq!(
        ctx.client.try_revoke(&batch_id, &ev_hash),
        Err(Ok(ContractError::EventRevoked))
    );

    // Post-revoke attestation fails.
    assert_eq!(
        ctx.client.try_attest(&batch_id, &ev_hash, &auditor),
        Err(Ok(ContractError::EventRevoked))
    );
}

#[test]
fn unit_state_machine_exhaustive_valid_and_invalid_transitions() {
    let env = Env::default();
    let ctx = setup(&env);
    let op = Address::generate(&env);
    ctx.client.set_operator(&op, &true);

    // Zero code_hash rejected.
    assert_eq!(
        ctx.client
            .try_set_unit_state(&zero_hash(&env), &UnitState::Active, &op),
        Err(Ok(ContractError::InvalidHash))
    );

    // Default state for unset code_hash is Generated.
    assert_eq!(
        ctx.client.get_unit(&hash_with(&env, 120)),
        UnitState::Generated
    );

    let all_states = [
        UnitState::Generated,
        UnitState::Active,
        UnitState::Scanned,
        UnitState::Opened,
        UnitState::Voided,
        UnitState::Suspicious,
    ];

    let mut counter: u32 = 1000;
    for &from in &all_states {
        for &to in &all_states {
            counter += 1;
            let code = hash_from_u32(&env, counter);

            // Drive `code` from Generated into `from`.
            match from {
                UnitState::Generated => {}
                UnitState::Active => {
                    ctx.client.set_unit_state(&code, &UnitState::Active, &op);
                }
                UnitState::Scanned => {
                    ctx.client.set_unit_state(&code, &UnitState::Active, &op);
                    ctx.client.set_unit_state(&code, &UnitState::Scanned, &op);
                }
                UnitState::Opened => {
                    ctx.client.set_unit_state(&code, &UnitState::Active, &op);
                    ctx.client.set_unit_state(&code, &UnitState::Opened, &op);
                }
                UnitState::Voided => {
                    ctx.client.set_unit_state(&code, &UnitState::Voided, &op);
                }
                UnitState::Suspicious => {
                    ctx.client.set_unit_state(&code, &UnitState::Active, &op);
                    ctx.client
                        .set_unit_state(&code, &UnitState::Suspicious, &op);
                }
            }
            assert_eq!(ctx.client.get_unit(&code), from);

            let expected_valid = matches!(
                (from, to),
                (UnitState::Generated, UnitState::Active | UnitState::Voided)
                    | (
                        UnitState::Active,
                        UnitState::Scanned
                            | UnitState::Opened
                            | UnitState::Suspicious
                            | UnitState::Voided
                    )
                    | (
                        UnitState::Scanned,
                        UnitState::Opened | UnitState::Suspicious
                    )
                    | (
                        UnitState::Suspicious,
                        UnitState::Active | UnitState::Opened | UnitState::Voided
                    )
            );

            let res = ctx.client.try_set_unit_state(&code, &to, &op);
            if expected_valid {
                assert_eq!(res, Ok(Ok(())));
                assert_eq!(ctx.client.get_unit(&code), to);
            } else {
                assert_eq!(res, Err(Ok(ContractError::InvalidStateTransition)));
                assert_eq!(ctx.client.get_unit(&code), from);
            }
        }
    }
}

#[test]
fn read_endpoints_not_found_and_empty_events() {
    let env = Env::default();
    let ctx = setup(&env);
    let (_winery, batch_id) = register_winery_and_batch(&ctx);

    assert_eq!(ctx.client.get_events(&batch_id).len(), 0);
    assert_eq!(
        ctx.client.try_get_batch(&hash_with(&env, 250)),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client.try_get_events(&hash_with(&env, 250)),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client.try_get_event(&hash_with(&env, 251)),
        Err(Ok(ContractError::EventNotFound))
    );
    assert_eq!(
        ctx.client
            .try_get_attestation(&hash_with(&env, 251), &Address::generate(&env)),
        Err(Ok(ContractError::AttestationNotFound))
    );
}

#[test]
fn indexing_events_emitted_with_expected_topics_and_data() {
    let env = Env::default();
    let ctx = setup(&env);

    let winery = Address::generate(&env);
    let lab = Address::generate(&env);
    let op = Address::generate(&env);
    let batch_id = hash_with(&env, 80);
    let data_hash = hash_with(&env, 81);
    let merkle_root = hash_with(&env, 82);
    let ev_hash = hash_with(&env, 83);
    let code_hash = hash_with(&env, 84);

    let assert_last_topic = |expected_tag: soroban_sdk::Symbol| {
        let all = env.events().all();
        assert!(!all.is_empty());
        let (contract, topics, _data) = all.get(all.len() - 1).unwrap();
        assert_eq!(contract, ctx.contract_id);
        let first_val: Val = topics.get(0).unwrap();
        let sym = soroban_sdk::Symbol::try_from_val(&env, &first_val).unwrap();
        assert_eq!(sym, expected_tag);
    };

    ctx.client.register_actor(&winery, &ActorRole::Winery);
    assert_last_topic(symbol_short!("act_reg"));

    ctx.client.register_actor(&lab, &ActorRole::Lab);
    assert_last_topic(symbol_short!("act_reg"));

    ctx.client.set_actor_active(&lab, &false);
    assert_last_topic(symbol_short!("act_stat"));
    ctx.client.set_actor_active(&lab, &true);

    ctx.client.set_operator(&op, &true);
    assert_last_topic(symbol_short!("op_set"));

    ctx.client
        .register_batch(&batch_id, &data_hash, &merkle_root, &winery);
    assert_last_topic(symbol_short!("bat_reg"));

    ctx.client.add_event(
        &batch_id,
        &ev_hash,
        &String::from_str(&env, "analysis"),
        &true,
    );
    assert_last_topic(symbol_short!("evt_add"));

    ctx.client.attest(&batch_id, &ev_hash, &lab);
    assert_last_topic(symbol_short!("evt_att"));
    let (_, _, att_data) = env
        .events()
        .all()
        .get(env.events().all().len() - 1)
        .unwrap();
    let decoded_att = <(BytesN<32>, u32)>::try_from_val(&env, &att_data).unwrap();
    assert_eq!(decoded_att, (batch_id.clone(), 4u32));

    ctx.client.revoke(&batch_id, &ev_hash);
    assert_last_topic(symbol_short!("evt_rev"));
    let (_, _, rev_data) = env
        .events()
        .all()
        .get(env.events().all().len() - 1)
        .unwrap();
    let decoded_rev = BytesN::<32>::try_from_val(&env, &rev_data).unwrap();
    assert_eq!(decoded_rev, batch_id);

    ctx.client.mark_exported(&batch_id);
    assert_last_topic(symbol_short!("bat_exp"));

    ctx.client.recall_batch(&batch_id);
    assert_last_topic(symbol_short!("bat_rec"));

    ctx.client
        .set_unit_state(&code_hash, &UnitState::Active, &op);
    assert_last_topic(symbol_short!("unit_st"));
    let (_, _, unit_data) = env
        .events()
        .all()
        .get(env.events().all().len() - 1)
        .unwrap();
    let decoded_unit = <(UnitState, Address)>::try_from_val(&env, &unit_data).unwrap();
    assert_eq!(decoded_unit, (UnitState::Active, op));
}

#[test]
fn ttl_is_extended_on_write_and_access() {
    let env = Env::default();
    let ctx = setup(&env);
    let (_winery, batch_id) = register_winery_and_batch(&ctx);

    let initial_batch_ttl = env.as_contract(&ctx.contract_id, || {
        env.storage()
            .persistent()
            .get_ttl(&DataKey::Batch(batch_id.clone()))
    });
    let initial_instance_ttl =
        env.as_contract(&ctx.contract_id, || env.storage().instance().get_ttl());

    assert!(initial_batch_ttl >= TTL_EXTEND_TO_LEDGERS);
    assert!(initial_instance_ttl >= TTL_EXTEND_TO_LEDGERS);

    // Advance ledger past (120 - 30) = 90 days so remaining TTL falls below threshold.
    env.ledger().with_mut(|li| {
        li.sequence_number += TTL_EXTEND_TO_LEDGERS - TTL_THRESHOLD_LEDGERS + 10;
    });

    let decayed_ttl = env.as_contract(&ctx.contract_id, || {
        env.storage()
            .persistent()
            .get_ttl(&DataKey::Batch(batch_id.clone()))
    });
    assert!(decayed_ttl < TTL_THRESHOLD_LEDGERS);

    // Reading the batch bumps both persistent batch TTL and instance TTL back to 120 days.
    let _ = ctx.client.get_batch(&batch_id);

    let bumped_batch_ttl = env.as_contract(&ctx.contract_id, || {
        env.storage()
            .persistent()
            .get_ttl(&DataKey::Batch(batch_id.clone()))
    });
    let bumped_instance_ttl =
        env.as_contract(&ctx.contract_id, || env.storage().instance().get_ttl());

    assert!(bumped_batch_ttl >= TTL_EXTEND_TO_LEDGERS);
    assert!(bumped_instance_ttl >= TTL_EXTEND_TO_LEDGERS);
}
