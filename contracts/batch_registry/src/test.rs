extern crate std;

use super::*;
use crate::types::DataKey;
use soroban_sdk::testutils::storage::{Instance as _, Persistent as _};
use soroban_sdk::testutils::{
    Address as _, AuthorizedFunction, AuthorizedInvocation, Events as _, Ledger as _, MockAuth,
    MockAuthInvoke,
};
use soroban_sdk::{symbol_short, IntoVal, InvokeError, Symbol, TryFromVal, Val};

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
fn constructor_sets_admin_and_bumps_instance_ttl() {
    let env = Env::default();
    let ctx = setup(&env);

    assert_eq!(ctx.client.get_admin(), ctx.admin);
    assert_eq!(ctx.client.get_pending_admin(), None);

    let instance_ttl = env.as_contract(&ctx.contract_id, || env.storage().instance().get_ttl());
    assert_eq!(instance_ttl, TTL_EXTEND_TO_LEDGERS);
}

#[test]
#[should_panic]
fn constructor_without_auth_panics() {
    let env = Env::default();
    let admin = Address::generate(&env);
    let _ = env.register(BatchRegistry, (&admin,));
}

#[test]
fn admin_two_step_rotation_and_negative_cases() {
    let env = Env::default();
    let ctx = setup(&env);
    let new_admin = Address::generate(&env);
    let stranger = Address::generate(&env);

    // Accepting before any proposal fails.
    assert_eq!(
        ctx.client.try_accept_admin(),
        Err(Ok(ContractError::NoPendingAdmin))
    );

    // Proposing current admin fails.
    assert_eq!(
        ctx.client.try_propose_admin(&ctx.admin),
        Err(Ok(ContractError::InvalidStateTransition))
    );

    // Propose new admin.
    ctx.client.propose_admin(&new_admin);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, ctx.admin);
    assert_eq!(ctx.client.get_pending_admin(), Some(new_admin.clone()));
    assert_eq!(ctx.client.get_admin(), ctx.admin);

    // Stranger authorizing accept_admin fails auth.
    let wrong_accept = ctx
        .client
        .mock_auths(&[MockAuth {
            address: &stranger,
            invoke: &MockAuthInvoke {
                contract: &ctx.contract_id,
                fn_name: "accept_admin",
                args: ().into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_accept_admin();
    assert_eq!(wrong_accept, Err(Err(InvokeError::Abort)));

    // Pending admin accepts transfer.
    ctx.client.accept_admin();
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, new_admin);
    assert_eq!(ctx.client.get_admin(), new_admin);
    assert_eq!(ctx.client.get_pending_admin(), None);

    // Second accept fails because pending admin was cleared.
    assert_eq!(
        ctx.client.try_accept_admin(),
        Err(Ok(ContractError::NoPendingAdmin))
    );

    // Old admin lost admin privileges.
    assert_eq!(
        ctx.client
            .try_set_unit_state(&hash_with(&env, 7), &UnitState::Active, &ctx.admin),
        Err(Ok(ContractError::UnauthorizedOperator))
    );
    let old_propose = ctx
        .client
        .mock_auths(&[MockAuth {
            address: &ctx.admin,
            invoke: &MockAuthInvoke {
                contract: &ctx.contract_id,
                fn_name: "propose_admin",
                args: (&stranger,).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_propose_admin(&stranger);
    assert_eq!(old_propose, Err(Err(InvokeError::Abort)));

    // New admin holds privileges.
    ctx.client
        .set_unit_state(&hash_with(&env, 7), &UnitState::Active, &new_admin);
    assert_eq!(
        ctx.client.get_unit(&hash_with(&env, 7)).unwrap().state,
        UnitState::Active
    );
}

#[test]
fn explicit_auths_and_precise_negative_auth_checks() {
    let env = Env::default();
    let ctx = setup(&env);
    let winery = Address::generate(&env);
    let lab = Address::generate(&env);
    let op = Address::generate(&env);

    // 1. register_actor requires BOTH admin and actor: missing actor fails.
    let only_admin = ctx
        .client
        .mock_auths(&[MockAuth {
            address: &ctx.admin,
            invoke: &MockAuthInvoke {
                contract: &ctx.contract_id,
                fn_name: "register_actor",
                args: (&winery, ActorRole::Winery).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_register_actor(&winery, &ActorRole::Winery);
    assert_eq!(only_admin, Err(Err(InvokeError::Abort)));

    // Missing admin also fails.
    let only_actor = ctx
        .client
        .mock_auths(&[MockAuth {
            address: &winery,
            invoke: &MockAuthInvoke {
                contract: &ctx.contract_id,
                fn_name: "register_actor",
                args: (&winery, ActorRole::Winery).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_register_actor(&winery, &ActorRole::Winery);
    assert_eq!(only_actor, Err(Err(InvokeError::Abort)));

    // Full env.auths() assertion on register_actor.
    ctx.client.register_actor(&winery, &ActorRole::Winery);
    let expected_args: Vec<Val> = (&winery, ActorRole::Winery).into_val(&env);
    assert_eq!(
        env.auths(),
        std::vec![
            (
                ctx.admin.clone(),
                AuthorizedInvocation {
                    function: AuthorizedFunction::Contract((
                        ctx.contract_id.clone(),
                        Symbol::new(&env, "register_actor"),
                        expected_args.clone(),
                    )),
                    sub_invocations: std::vec![],
                },
            ),
            (
                winery.clone(),
                AuthorizedInvocation {
                    function: AuthorizedFunction::Contract((
                        ctx.contract_id.clone(),
                        Symbol::new(&env, "register_actor"),
                        expected_args,
                    )),
                    sub_invocations: std::vec![],
                },
            ),
        ]
    );

    ctx.client.register_actor(&lab, &ActorRole::Lab);

    // 2. set_operator(..., true) requires admin + operator; missing operator fails.
    let enable_only_admin = ctx
        .client
        .mock_auths(&[MockAuth {
            address: &ctx.admin,
            invoke: &MockAuthInvoke {
                contract: &ctx.contract_id,
                fn_name: "set_operator",
                args: (&op, true).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_set_operator(&op, &true);
    assert_eq!(enable_only_admin, Err(Err(InvokeError::Abort)));

    ctx.client.set_operator(&op, &true);
    assert_eq!(env.auths().len(), 2);
    assert_eq!(env.auths()[0].0, ctx.admin);
    assert_eq!(env.auths()[1].0, op);

    // 3. set_operator(..., false) requires ONLY admin (compromised operator revocable).
    let disable_only_admin = ctx
        .client
        .mock_auths(&[MockAuth {
            address: &ctx.admin,
            invoke: &MockAuthInvoke {
                contract: &ctx.contract_id,
                fn_name: "set_operator",
                args: (&op, false).into_val(&env),
                sub_invokes: &[],
            },
        }])
        .try_set_operator(&op, &false);
    assert_eq!(disable_only_admin, Ok(Ok(())));
    assert!(!ctx.client.is_operator(&op));

    // Re-enable operator for downstream checks.
    ctx.client.set_operator(&op, &true);

    // 4. Verify unauthenticated calls abort on all remaining mutators.
    let batch_id = hash_with(&env, 10);
    let data_hash = hash_with(&env, 11);
    let ev_hash = hash_with(&env, 12);
    let code_hash = hash_with(&env, 13);

    assert_eq!(
        ctx.client
            .mock_auths(&[])
            .try_set_actor_active(&winery, &false),
        Err(Err(InvokeError::Abort))
    );
    assert_eq!(
        ctx.client.mock_auths(&[]).try_register_batch(
            &batch_id,
            &data_hash,
            &zero_hash(&env),
            &winery
        ),
        Err(Err(InvokeError::Abort))
    );

    ctx.client
        .register_batch(&batch_id, &data_hash, &zero_hash(&env), &winery);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, winery);

    assert_eq!(
        ctx.client.mock_auths(&[]).try_add_event(
            &batch_id,
            &ev_hash,
            &EventKind::Analysis,
            &None,
            &winery,
        ),
        Err(Err(InvokeError::Abort))
    );
    ctx.client
        .add_event(&batch_id, &ev_hash, &EventKind::Analysis, &None, &winery);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, winery);

    assert_eq!(
        ctx.client
            .mock_auths(&[])
            .try_attest(&batch_id, &ev_hash, &lab),
        Err(Err(InvokeError::Abort))
    );
    ctx.client.attest(&batch_id, &ev_hash, &lab);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, lab);

    assert_eq!(
        ctx.client
            .mock_auths(&[])
            .try_revoke_attestation(&batch_id, &ev_hash, &lab, &lab),
        Err(Err(InvokeError::Abort))
    );
    ctx.client
        .revoke_attestation(&batch_id, &ev_hash, &lab, &lab);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, lab);

    assert_eq!(
        ctx.client
            .mock_auths(&[])
            .try_revoke(&batch_id, &ev_hash, &winery),
        Err(Err(InvokeError::Abort))
    );
    ctx.client.revoke(&batch_id, &ev_hash, &winery);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, winery);

    assert_eq!(
        ctx.client.mock_auths(&[]).try_mark_exported(&batch_id),
        Err(Err(InvokeError::Abort))
    );
    ctx.client.mark_exported(&batch_id);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, winery);

    assert_eq!(
        ctx.client
            .mock_auths(&[])
            .try_recall_batch(&batch_id, &winery),
        Err(Err(InvokeError::Abort))
    );
    ctx.client.recall_batch(&batch_id, &winery);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, winery);

    assert_eq!(
        ctx.client
            .mock_auths(&[])
            .try_set_unit_state(&code_hash, &UnitState::Active, &op),
        Err(Err(InvokeError::Abort))
    );
    ctx.client
        .set_unit_state(&code_hash, &UnitState::Active, &op);
    assert_eq!(env.auths().len(), 1);
    assert_eq!(env.auths()[0].0, op);
}

#[test]
fn all_actor_roles_duplicates_and_inactive_behavior() {
    let env = Env::default();
    let ctx = setup(&env);

    let roles = [
        ActorRole::Winery,
        ActorRole::Farm,
        ActorRole::Supplier,
        ActorRole::Lab,
        ActorRole::Auditor,
        ActorRole::Importer,
    ];
    let mut actors = std::vec::Vec::new();
    for role in roles {
        let addr = Address::generate(&env);
        assert_eq!(
            ctx.client.try_get_actor(&addr),
            Err(Ok(ContractError::ActorNotFound))
        );
        ctx.client.register_actor(&addr, &role);
        let stored = ctx.client.get_actor(&addr);
        assert_eq!(stored.role, role);
        assert!(stored.active);
        assert_eq!(stored.registered_at, 1_750_000_000);

        // Duplicate registration fails.
        assert_eq!(
            ctx.client.try_register_actor(&addr, &ActorRole::Auditor),
            Err(Ok(ContractError::ActorAlreadyRegistered))
        );
        actors.push(addr);
    }

    let winery = &actors[0];
    let lab = &actors[3];

    // Unknown actor status change fails.
    assert_eq!(
        ctx.client
            .try_set_actor_active(&Address::generate(&env), &false),
        Err(Ok(ContractError::ActorNotFound))
    );

    // Anchor batch and event before deactivating winery.
    let batch_id = hash_with(&env, 20);
    let ev_hash = hash_with(&env, 21);
    ctx.client.register_batch(
        &batch_id,
        &hash_with(&env, 22),
        &hash_with(&env, 23),
        winery,
    );
    ctx.client
        .add_event(&batch_id, &ev_hash, &EventKind::Analysis, &None, winery);
    ctx.client.attest(&batch_id, &ev_hash, lab);

    // Deactivate winery: history preserved, all winery mutations blocked.
    ctx.client.set_actor_active(winery, &false);
    assert!(!ctx.client.get_actor(winery).active);
    assert_eq!(ctx.client.get_batch(&batch_id).winery, *winery);
    assert_eq!(ctx.client.get_event(&batch_id, &ev_hash).author, *winery);

    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 24),
            &hash_with(&env, 25),
            &zero_hash(&env),
            winery,
        ),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_add_event(
            &batch_id,
            &hash_with(&env, 26),
            &EventKind::Harvest,
            &None,
            winery,
        ),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_mark_exported(&batch_id),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_revoke(&batch_id, &ev_hash, winery),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client.try_recall_batch(&batch_id, winery),
        Err(Ok(ContractError::ActorInactive))
    );

    // Deactivate lab: attest and self-revoke_attestation blocked, admin revoke_attestation allowed.
    ctx.client.set_actor_active(lab, &false);
    assert_eq!(
        ctx.client.try_attest(&batch_id, &ev_hash, lab),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client
            .try_revoke_attestation(&batch_id, &ev_hash, lab, lab),
        Err(Ok(ContractError::ActorInactive))
    );
    assert_eq!(
        ctx.client
            .revoke_attestation(&batch_id, &ev_hash, lab, &ctx.admin),
        1
    );

    // Re-enable winery restores permissions.
    ctx.client.set_actor_active(winery, &true);
    ctx.client.add_event(
        &batch_id,
        &hash_with(&env, 26),
        &EventKind::Harvest,
        &None,
        winery,
    );
}

#[test]
fn operator_enable_disable_and_unit_authorization() {
    let env = Env::default();
    let ctx = setup(&env);
    let op = Address::generate(&env);
    let stranger = Address::generate(&env);
    let code_a = hash_with(&env, 30);
    let code_b = hash_with(&env, 31);

    assert!(!ctx.client.is_operator(&op));
    assert_eq!(
        ctx.client
            .try_set_unit_state(&code_a, &UnitState::Active, &stranger),
        Err(Ok(ContractError::UnauthorizedOperator))
    );

    // Admin accepted directly.
    ctx.client
        .set_unit_state(&code_a, &UnitState::Active, &ctx.admin);
    assert_eq!(
        ctx.client.get_unit(&code_a).unwrap().state,
        UnitState::Active
    );

    // Enable operator.
    ctx.client.set_operator(&op, &true);
    assert!(ctx.client.is_operator(&op));
    ctx.client.set_unit_state(&code_b, &UnitState::Scanned, &op);
    assert_eq!(
        ctx.client.get_unit(&code_b).unwrap().state,
        UnitState::Scanned
    );

    // Disable operator.
    ctx.client.set_operator(&op, &false);
    assert!(!ctx.client.is_operator(&op));
    assert_eq!(
        ctx.client
            .try_set_unit_state(&code_b, &UnitState::Opened, &op),
        Err(Ok(ContractError::UnauthorizedOperator))
    );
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

    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 1),
            &hash_with(&env, 2),
            &hash_with(&env, 3),
            &unregistered,
        ),
        Err(Ok(ContractError::ActorNotFound))
    );
    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 1),
            &hash_with(&env, 2),
            &hash_with(&env, 3),
            &lab,
        ),
        Err(Ok(ContractError::UnauthorizedRole))
    );
    assert_eq!(
        ctx.client.try_register_batch(
            &zero_hash(&env),
            &hash_with(&env, 2),
            &hash_with(&env, 3),
            &winery,
        ),
        Err(Ok(ContractError::InvalidHash))
    );
    assert_eq!(
        ctx.client.try_register_batch(
            &hash_with(&env, 1),
            &zero_hash(&env),
            &hash_with(&env, 3),
            &winery,
        ),
        Err(Ok(ContractError::InvalidHash))
    );

    // Non-zero merkle root succeeds.
    let batch_serialized = hash_with(&env, 1);
    ctx.client.register_batch(
        &batch_serialized,
        &hash_with(&env, 2),
        &hash_with(&env, 3),
        &winery,
    );
    assert_eq!(
        ctx.client.get_batch(&batch_serialized).state,
        BatchState::Anchored
    );

    // Zero merkle root succeeds (Option A single batch QR).
    let batch_qr = hash_with(&env, 4);
    ctx.client
        .register_batch(&batch_qr, &hash_with(&env, 5), &zero_hash(&env), &winery);
    let stored = ctx.client.get_batch(&batch_qr);
    assert_eq!(stored.merkle_root, zero_hash(&env));
    assert_eq!(stored.state, BatchState::Anchored);
    assert_eq!(stored.anchored_at, 1_750_000_000);

    // Duplicate batch rejected.
    assert_eq!(
        ctx.client
            .try_register_batch(&batch_qr, &hash_with(&env, 9), &zero_hash(&env), &winery),
        Err(Ok(ContractError::BatchAlreadyExists))
    );
}

#[test]
fn batch_lifecycle_exported_operations_and_admin_emergency_recall() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_a) = register_winery_and_batch(&ctx);
    let other_winery = Address::generate(&env);
    let importer = Address::generate(&env);
    let lab = Address::generate(&env);
    ctx.client.register_actor(&other_winery, &ActorRole::Winery);
    ctx.client.register_actor(&importer, &ActorRole::Importer);
    ctx.client.register_actor(&lab, &ActorRole::Lab);

    let batch_b = hash_with(&env, 40);
    ctx.client.register_batch(
        &batch_b,
        &hash_with(&env, 41),
        &hash_with(&env, 42),
        &winery,
    );

    // Missing batches fail.
    assert_eq!(
        ctx.client.try_mark_exported(&hash_with(&env, 99)),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client
            .try_recall_batch(&hash_with(&env, 99), &ctx.admin),
        Err(Ok(ContractError::BatchNotFound))
    );

    // Anchored -> Exported.
    ctx.client.mark_exported(&batch_a);
    assert_eq!(ctx.client.get_batch(&batch_a).state, BatchState::Exported);

    // Exported -> Exported fails with InvalidStateTransition.
    assert_eq!(
        ctx.client.try_mark_exported(&batch_a),
        Err(Ok(ContractError::InvalidStateTransition))
    );

    // Events and attestations remain allowed when Exported (e.g., Import event).
    let import_ev = hash_with(&env, 43);
    ctx.client.add_event(
        &batch_a,
        &import_ev,
        &EventKind::Import,
        &Some(hash_with(&env, 44)),
        &winery,
    );
    assert_eq!(ctx.client.attest(&batch_a, &import_ev, &importer), 3);

    // Unauthorized caller cannot recall.
    assert_eq!(
        ctx.client.try_recall_batch(&batch_a, &other_winery),
        Err(Ok(ContractError::UnauthorizedCaller))
    );
    assert_eq!(
        ctx.client.try_recall_batch(&batch_a, &importer),
        Err(Ok(ContractError::UnauthorizedCaller))
    );

    // Exported -> Recalled by winery.
    ctx.client.recall_batch(&batch_a, &winery);
    assert_eq!(ctx.client.get_batch(&batch_a).state, BatchState::Recalled);

    // Recalled -> Recalled and Recalled -> Exported return BatchRecalled.
    assert_eq!(
        ctx.client.try_recall_batch(&batch_a, &winery),
        Err(Ok(ContractError::BatchRecalled))
    );
    assert_eq!(
        ctx.client.try_recall_batch(&batch_a, &ctx.admin),
        Err(Ok(ContractError::BatchRecalled))
    );
    assert_eq!(
        ctx.client.try_mark_exported(&batch_a),
        Err(Ok(ContractError::BatchRecalled))
    );

    // Recalled batch blocks new events and new attestations.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_a,
            &hash_with(&env, 45),
            &EventKind::Correction,
            &None,
            &winery,
        ),
        Err(Ok(ContractError::BatchRecalled))
    );
    assert_eq!(
        ctx.client.try_attest(&batch_a, &import_ev, &lab),
        Err(Ok(ContractError::BatchRecalled))
    );

    // Admin emergency recall works even if the batch winery is deactivated.
    ctx.client.set_actor_active(&winery, &false);
    assert_eq!(
        ctx.client.try_recall_batch(&batch_b, &winery),
        Err(Ok(ContractError::ActorInactive))
    );
    ctx.client.recall_batch(&batch_b, &ctx.admin);
    assert_eq!(ctx.client.get_batch(&batch_b).state, BatchState::Recalled);
}

#[test]
fn events_doc_hash_levels_composite_key_and_pagination() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_1) = register_winery_and_batch(&ctx);
    let other_winery = Address::generate(&env);
    ctx.client.register_actor(&other_winery, &ActorRole::Winery);

    let batch_2 = hash_with(&env, 50);
    ctx.client.register_batch(
        &batch_2,
        &hash_with(&env, 51),
        &zero_hash(&env),
        &other_winery,
    );

    // Zero event_hash rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_1,
            &zero_hash(&env),
            &EventKind::Harvest,
            &None,
            &winery,
        ),
        Err(Ok(ContractError::InvalidHash))
    );

    // Some(ZERO) doc_hash rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_1,
            &hash_with(&env, 52),
            &EventKind::Analysis,
            &Some(zero_hash(&env)),
            &winery,
        ),
        Err(Ok(ContractError::InvalidHash))
    );

    // Wrong author rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_1,
            &hash_with(&env, 52),
            &EventKind::Harvest,
            &None,
            &other_winery,
        ),
        Err(Ok(ContractError::UnauthorizedCaller))
    );

    // doc_hash: None -> level 1.
    let shared_ev_hash = hash_with(&env, 52);
    ctx.client.add_event(
        &batch_1,
        &shared_ev_hash,
        &EventKind::Analysis,
        &None,
        &winery,
    );
    let ev1 = ctx.client.get_event(&batch_1, &shared_ev_hash);
    assert_eq!(ev1.level, 1);
    assert_eq!(ev1.doc_hash, None);
    assert_eq!(ev1.kind, EventKind::Analysis);

    // Duplicate (batch_1, shared_ev_hash) rejected.
    assert_eq!(
        ctx.client.try_add_event(
            &batch_1,
            &shared_ev_hash,
            &EventKind::Analysis,
            &None,
            &winery,
        ),
        Err(Ok(ContractError::EventAlreadyExists))
    );

    // Composite-key regression (F-03): same event_hash on batch_2 succeeds with doc_hash -> level 2.
    let doc_hash = hash_with(&env, 53);
    ctx.client.add_event(
        &batch_2,
        &shared_ev_hash,
        &EventKind::Analysis,
        &Some(doc_hash.clone()),
        &other_winery,
    );
    let ev2 = ctx.client.get_event(&batch_2, &shared_ev_hash);
    assert_eq!(ev2.level, 2);
    assert_eq!(ev2.doc_hash, Some(doc_hash));
    assert_eq!(ev2.author, other_winery);

    // Attestations are also scoped per (batch_id, event_hash, actor).
    let lab = Address::generate(&env);
    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.attest(&batch_1, &shared_ev_hash, &lab);
    assert_eq!(ctx.client.get_event(&batch_1, &shared_ev_hash).level, 4);
    assert_eq!(ctx.client.get_event(&batch_2, &shared_ev_hash).level, 2);
    assert_eq!(
        ctx.client
            .try_get_attestation(&batch_2, &shared_ev_hash, &lab),
        Err(Ok(ContractError::AttestationNotFound))
    );
    ctx.client.attest(&batch_2, &shared_ev_hash, &lab);
    assert_eq!(ctx.client.get_event(&batch_2, &shared_ev_hash).level, 4);
}

#[test]
fn event_pagination_and_256_limit() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    assert_eq!(ctx.client.get_event_count(&batch_id), 0);
    assert_eq!(ctx.client.get_events(&batch_id, &0, &10).len(), 0);

    // Add 60 events and verify pagination boundaries and clamping to MAX_PAGE_SIZE (25).
    for i in 1..=60u32 {
        ctx.client.add_event(
            &batch_id,
            &hash_from_u32(&env, i),
            &EventKind::Elaboration,
            &None,
            &winery,
        );
    }
    assert_eq!(ctx.client.get_event_count(&batch_id), 60);

    // Requesting limit > MAX_PAGE_SIZE clamps to 25.
    let page1 = ctx.client.get_events(&batch_id, &0, &100);
    assert_eq!(page1.len(), MAX_PAGE_SIZE);
    assert_eq!(page1.get(0).unwrap().event_hash, hash_from_u32(&env, 1));
    assert_eq!(page1.get(24).unwrap().event_hash, hash_from_u32(&env, 25));

    let page2 = ctx.client.get_events(&batch_id, &25, &25);
    assert_eq!(page2.len(), 25);
    assert_eq!(page2.get(0).unwrap().event_hash, hash_from_u32(&env, 26));
    assert_eq!(page2.get(24).unwrap().event_hash, hash_from_u32(&env, 50));

    let page3 = ctx.client.get_events(&batch_id, &50, &25);
    assert_eq!(page3.len(), 10);
    assert_eq!(page3.get(0).unwrap().event_hash, hash_from_u32(&env, 51));
    assert_eq!(page3.get(9).unwrap().event_hash, hash_from_u32(&env, 60));

    // Out-of-range start or zero limit returns empty Vec.
    assert_eq!(ctx.client.get_events(&batch_id, &60, &25).len(), 0);
    assert_eq!(ctx.client.get_events(&batch_id, &999, &25).len(), 0);
    assert_eq!(ctx.client.get_events(&batch_id, &0, &0).len(), 0);

    // Fill up to MAX_EVENTS_PER_BATCH (256) and assert 257th fails.
    for i in 61..=MAX_EVENTS_PER_BATCH {
        ctx.client.add_event(
            &batch_id,
            &hash_from_u32(&env, i),
            &EventKind::Harvest,
            &None,
            &winery,
        );
    }
    assert_eq!(ctx.client.get_event_count(&batch_id), MAX_EVENTS_PER_BATCH);
    assert_eq!(
        ctx.client.try_add_event(
            &batch_id,
            &hash_from_u32(&env, MAX_EVENTS_PER_BATCH + 1),
            &EventKind::Harvest,
            &None,
            &winery,
        ),
        Err(Ok(ContractError::TooManyEvents))
    );
}

#[test]
fn full_event_kind_x_actor_role_attestation_matrix() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    let other_winery = Address::generate(&env);
    let farm = Address::generate(&env);
    let supplier = Address::generate(&env);
    let lab = Address::generate(&env);
    let auditor = Address::generate(&env);
    let importer = Address::generate(&env);

    ctx.client.register_actor(&other_winery, &ActorRole::Winery);
    ctx.client.register_actor(&farm, &ActorRole::Farm);
    ctx.client.register_actor(&supplier, &ActorRole::Supplier);
    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.register_actor(&auditor, &ActorRole::Auditor);
    ctx.client.register_actor(&importer, &ActorRole::Importer);

    let kinds = [
        EventKind::Harvest,
        EventKind::Elaboration,
        EventKind::Aging,
        EventKind::Analysis,
        EventKind::Bottling,
        EventKind::Export,
        EventKind::Import,
        EventKind::Cert,
        EventKind::Correction,
    ];
    let actors = [
        (ActorRole::Winery, &other_winery),
        (ActorRole::Farm, &farm),
        (ActorRole::Supplier, &supplier),
        (ActorRole::Lab, &lab),
        (ActorRole::Auditor, &auditor),
        (ActorRole::Importer, &importer),
    ];

    let mut counter: u32 = 1;
    for kind in kinds {
        for (role, actor) in actors {
            let ev_hash = hash_from_u32(&env, counter);
            counter += 1;
            ctx.client
                .add_event(&batch_id, &ev_hash, &kind, &None, &winery);

            let expected = match (kind, role) {
                (EventKind::Harvest, ActorRole::Farm) => Some(3u32),
                (EventKind::Harvest, ActorRole::Auditor) => Some(4),
                (EventKind::Elaboration, ActorRole::Supplier | ActorRole::Auditor) => Some(3),
                (EventKind::Aging, ActorRole::Supplier | ActorRole::Auditor) => Some(3),
                (EventKind::Analysis, ActorRole::Lab | ActorRole::Auditor) => Some(4),
                (EventKind::Bottling, ActorRole::Supplier | ActorRole::Auditor) => Some(3),
                (EventKind::Export, ActorRole::Supplier | ActorRole::Importer) => Some(3),
                (EventKind::Export, ActorRole::Lab | ActorRole::Auditor) => Some(4),
                (EventKind::Import, ActorRole::Importer | ActorRole::Auditor) => Some(3),
                (EventKind::Cert, ActorRole::Lab | ActorRole::Auditor) => Some(4),
                (
                    EventKind::Correction,
                    ActorRole::Farm | ActorRole::Supplier | ActorRole::Importer,
                ) => Some(3),
                (EventKind::Correction, ActorRole::Lab | ActorRole::Auditor) => Some(4),
                _ => None,
            };

            let res = ctx.client.try_attest(&batch_id, &ev_hash, actor);
            match expected {
                Some(lvl) => {
                    assert_eq!(res, Ok(Ok(lvl)));
                    let att = ctx.client.get_attestation(&batch_id, &ev_hash, actor);
                    assert_eq!(att.batch_id, batch_id);
                    assert_eq!(att.event_hash, ev_hash);
                    assert_eq!(att.actor, *actor);
                    assert_eq!(att.role, role);
                    assert_eq!(att.level, lvl);
                    assert!(!att.revoked);
                    assert_eq!(ctx.client.get_event(&batch_id, &ev_hash).level, lvl);
                }
                None => {
                    assert_eq!(res, Err(Ok(ContractError::UnauthorizedRole)));
                }
            }
        }
    }
}

#[test]
fn attestation_monotonicity_self_duplicate_and_32_limit() {
    let env = Env::default();
    env.cost_estimate().budget().reset_unlimited();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    let lab = Address::generate(&env);
    let importer = Address::generate(&env);
    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.register_actor(&importer, &ActorRole::Importer);

    let export_ev = hash_with(&env, 60);
    ctx.client
        .add_event(&batch_id, &export_ev, &EventKind::Export, &None, &winery);

    // Self-attestation fails.
    assert_eq!(
        ctx.client.try_attest(&batch_id, &export_ev, &winery),
        Err(Ok(ContractError::SelfAttestation))
    );

    // Lab raises Export to level 4; Importer (level 3) keeps event level at 4.
    assert_eq!(ctx.client.attest(&batch_id, &export_ev, &lab), 4);
    assert_eq!(ctx.client.attest(&batch_id, &export_ev, &importer), 4);
    assert_eq!(ctx.client.get_event(&batch_id, &export_ev).level, 4);
    assert_eq!(
        ctx.client
            .get_attestation(&batch_id, &export_ev, &importer)
            .level,
        3
    );

    // Duplicate fails.
    assert_eq!(
        ctx.client.try_attest(&batch_id, &export_ev, &lab),
        Err(Ok(ContractError::AlreadyAttested))
    );

    // 32-attestor limit on a separate event.
    let limit_ev = hash_with(&env, 61);
    ctx.client
        .add_event(&batch_id, &limit_ev, &EventKind::Correction, &None, &winery);
    for _ in 0..MAX_ATTESTATIONS_PER_EVENT {
        let a = Address::generate(&env);
        ctx.client.register_actor(&a, &ActorRole::Farm);
        ctx.client.attest(&batch_id, &limit_ev, &a);
    }
    let extra = Address::generate(&env);
    ctx.client.register_actor(&extra, &ActorRole::Lab);
    assert_eq!(
        ctx.client.try_attest(&batch_id, &limit_ev, &extra),
        Err(Ok(ContractError::TooManyAttestations))
    );
    assert_eq!(
        ctx.client.get_event(&batch_id, &limit_ev).attestors.len(),
        MAX_ATTESTATIONS_PER_EVENT
    );
}

#[test]
fn revoke_event_and_revoke_attestation_recomputation() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);

    let lab = Address::generate(&env);
    let importer = Address::generate(&env);
    let auditor = Address::generate(&env);
    let stranger = Address::generate(&env);
    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.register_actor(&importer, &ActorRole::Importer);
    ctx.client.register_actor(&auditor, &ActorRole::Auditor);

    // Case A: documented event (base level 2) with Lab (4) + Importer (3).
    let ev_doc = hash_with(&env, 70);
    ctx.client.add_event(
        &batch_id,
        &ev_doc,
        &EventKind::Export,
        &Some(hash_with(&env, 71)),
        &winery,
    );
    assert_eq!(ctx.client.get_event(&batch_id, &ev_doc).level, 2);
    assert_eq!(ctx.client.attest(&batch_id, &ev_doc, &lab), 4);
    assert_eq!(ctx.client.attest(&batch_id, &ev_doc, &importer), 4);

    // Unauthorized caller cannot revoke attestation.
    assert_eq!(
        ctx.client
            .try_revoke_attestation(&batch_id, &ev_doc, &lab, &stranger),
        Err(Ok(ContractError::UnauthorizedCaller))
    );
    // Nonexistent attestation fails.
    assert_eq!(
        ctx.client
            .try_revoke_attestation(&batch_id, &ev_doc, &auditor, &auditor),
        Err(Ok(ContractError::AttestationNotFound))
    );

    // Lab revokes its Level 4 attestation -> recomputes down to 3 (Importer still active).
    assert_eq!(
        ctx.client
            .revoke_attestation(&batch_id, &ev_doc, &lab, &lab),
        3
    );
    assert!(ctx.client.get_attestation(&batch_id, &ev_doc, &lab).revoked);
    assert_eq!(ctx.client.get_event(&batch_id, &ev_doc).level, 3);

    // Double revoke_attestation fails.
    assert_eq!(
        ctx.client
            .try_revoke_attestation(&batch_id, &ev_doc, &lab, &lab),
        Err(Ok(ContractError::AttestationRevoked))
    );

    // Importer revokes -> recomputes down to base level 2 (because doc_hash.is_some()).
    assert_eq!(
        ctx.client
            .revoke_attestation(&batch_id, &ev_doc, &importer, &importer),
        2
    );
    assert_eq!(ctx.client.get_event(&batch_id, &ev_doc).level, 2);

    // Case B: undocumented event (base level 1) + revoke event + recall batch:
    // attestor can STILL withdraw endorsement even after event revoked AND batch recalled.
    let ev_plain = hash_with(&env, 72);
    ctx.client
        .add_event(&batch_id, &ev_plain, &EventKind::Cert, &None, &winery);
    assert_eq!(ctx.client.attest(&batch_id, &ev_plain, &auditor), 4);

    // Stranger cannot revoke event.
    assert_eq!(
        ctx.client.try_revoke(&batch_id, &ev_plain, &stranger),
        Err(Ok(ContractError::UnauthorizedCaller))
    );
    // Admin emergency revoke works.
    ctx.client.revoke(&batch_id, &ev_plain, &ctx.admin);
    assert!(ctx.client.get_event(&batch_id, &ev_plain).revoked);
    // Double revoke fails.
    assert_eq!(
        ctx.client.try_revoke(&batch_id, &ev_plain, &winery),
        Err(Ok(ContractError::EventRevoked))
    );
    // Post-revoke attest fails.
    assert_eq!(
        ctx.client.try_attest(&batch_id, &ev_plain, &lab),
        Err(Ok(ContractError::EventRevoked))
    );

    // Recall batch, then Auditor withdraws endorsement -> recomputes down to base level 1.
    ctx.client.recall_batch(&batch_id, &winery);
    assert_eq!(
        ctx.client
            .revoke_attestation(&batch_id, &ev_plain, &auditor, &auditor),
        1
    );
    assert_eq!(ctx.client.get_event(&batch_id, &ev_plain).level, 1);
}

#[test]
fn unit_first_writes_and_exhaustive_transition_matrix() {
    let env = Env::default();
    let ctx = setup(&env);
    let op = Address::generate(&env);
    ctx.client.set_operator(&op, &true);

    // Zero code_hash rejected on both get_unit and set_unit_state.
    assert_eq!(
        ctx.client.try_get_unit(&zero_hash(&env)),
        Err(Ok(ContractError::InvalidHash))
    );
    assert_eq!(
        ctx.client
            .try_set_unit_state(&zero_hash(&env), &UnitState::Active, &op),
        Err(Ok(ContractError::InvalidHash))
    );

    // Unknown code returns Ok(None).
    assert_eq!(ctx.client.get_unit(&hash_with(&env, 90)), None);

    let all_states = [
        UnitState::Active,
        UnitState::Scanned,
        UnitState::Opened,
        UnitState::Voided,
        UnitState::Suspicious,
    ];

    // 1. Direct first writes (None -> any on-chain UnitState) must all succeed (F-02 fix).
    let mut counter: u32 = 2000;
    for &first in &all_states {
        counter += 1;
        let code = hash_from_u32(&env, counter);
        assert_eq!(ctx.client.get_unit(&code), None);
        ctx.client.set_unit_state(&code, &first, &op);
        let rec = ctx.client.get_unit(&code).unwrap();
        assert_eq!(rec.state, first);
        assert_eq!(rec.updated_at, 1_750_000_000);
    }

    // 2. Exhaustive 5x5 matrix over all (Some(from), to) pairs.
    for &from in &all_states {
        for &to in &all_states {
            counter += 1;
            let code = hash_from_u32(&env, counter);
            ctx.client.set_unit_state(&code, &from, &op);
            assert_eq!(ctx.client.get_unit(&code).unwrap().state, from);

            let expected_valid = matches!(
                (from, to),
                (
                    UnitState::Active,
                    UnitState::Scanned
                        | UnitState::Opened
                        | UnitState::Voided
                        | UnitState::Suspicious
                ) | (
                    UnitState::Scanned,
                    UnitState::Opened | UnitState::Voided | UnitState::Suspicious
                ) | (
                    UnitState::Suspicious,
                    UnitState::Active | UnitState::Scanned | UnitState::Opened | UnitState::Voided
                )
            );

            let res = ctx.client.try_set_unit_state(&code, &to, &op);
            if expected_valid {
                assert_eq!(res, Ok(Ok(())));
                assert_eq!(ctx.client.get_unit(&code).unwrap().state, to);
            } else {
                assert_eq!(res, Err(Ok(ContractError::InvalidStateTransition)));
                assert_eq!(ctx.client.get_unit(&code).unwrap().state, from);
            }
        }
    }
}

#[test]
fn read_endpoints_not_found_cases() {
    let env = Env::default();
    let ctx = setup(&env);
    let missing = hash_with(&env, 250);

    assert_eq!(
        ctx.client.try_get_actor(&Address::generate(&env)),
        Err(Ok(ContractError::ActorNotFound))
    );
    assert_eq!(
        ctx.client.try_get_batch(&missing),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client.try_get_event_count(&missing),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client.try_get_events(&missing, &0, &10),
        Err(Ok(ContractError::BatchNotFound))
    );
    assert_eq!(
        ctx.client.try_get_event(&missing, &hash_with(&env, 251)),
        Err(Ok(ContractError::EventNotFound))
    );
    assert_eq!(
        ctx.client
            .try_get_attestation(&missing, &hash_with(&env, 251), &Address::generate(&env),),
        Err(Ok(ContractError::AttestationNotFound))
    );
}

#[test]
fn indexing_events_topics_and_payloads() {
    let env = Env::default();
    let ctx = setup(&env);

    let new_admin = Address::generate(&env);
    let winery = Address::generate(&env);
    let lab = Address::generate(&env);
    let op = Address::generate(&env);
    let batch_id = hash_with(&env, 80);
    let data_hash = hash_with(&env, 81);
    let merkle_root = hash_with(&env, 82);
    let ev_hash = hash_with(&env, 83);
    let doc_hash = hash_with(&env, 84);
    let code_hash = hash_with(&env, 85);

    let last_event = || {
        let all = env.events().all();
        all.get(all.len() - 1).unwrap()
    };

    let assert_topic0 = |expected: Symbol| {
        let (contract, topics, _data) = last_event();
        assert_eq!(contract, ctx.contract_id);
        assert!(topics.len() <= 4);
        let first: Val = topics.get(0).unwrap();
        assert_eq!(Symbol::try_from_val(&env, &first).unwrap(), expected);
    };

    ctx.client.propose_admin(&new_admin);
    assert_topic0(symbol_short!("adm_prop"));

    ctx.client.accept_admin();
    assert_topic0(symbol_short!("adm_acc"));

    ctx.client.register_actor(&winery, &ActorRole::Winery);
    assert_topic0(symbol_short!("act_reg"));
    let (_, _, d) = last_event();
    assert_eq!(
        ActorRole::try_from_val(&env, &d).unwrap(),
        ActorRole::Winery
    );

    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.set_actor_active(&lab, &false);
    assert_topic0(symbol_short!("act_stat"));
    ctx.client.set_actor_active(&lab, &true);

    ctx.client.set_operator(&op, &true);
    assert_topic0(symbol_short!("op_set"));

    ctx.client
        .register_batch(&batch_id, &data_hash, &merkle_root, &winery);
    assert_topic0(symbol_short!("bat_reg"));
    let (_, topics, d) = last_event();
    assert_eq!(topics.len(), 3);
    assert_eq!(
        <(BytesN<32>, BytesN<32>)>::try_from_val(&env, &d).unwrap(),
        (data_hash.clone(), merkle_root.clone())
    );

    ctx.client.add_event(
        &batch_id,
        &ev_hash,
        &EventKind::Analysis,
        &Some(doc_hash.clone()),
        &winery,
    );
    assert_topic0(symbol_short!("evt_add"));
    let (_, topics, d) = last_event();
    assert_eq!(topics.len(), 3);
    assert_eq!(
        <(EventKind, Address, Option<BytesN<32>>, u32)>::try_from_val(&env, &d).unwrap(),
        (EventKind::Analysis, winery.clone(), Some(doc_hash), 2u32)
    );

    ctx.client.attest(&batch_id, &ev_hash, &lab);
    assert_topic0(symbol_short!("evt_att"));
    let (_, topics, d) = last_event();
    assert_eq!(topics.len(), 4);
    assert_eq!(
        <(ActorRole, u32)>::try_from_val(&env, &d).unwrap(),
        (ActorRole::Lab, 4u32)
    );

    ctx.client
        .revoke_attestation(&batch_id, &ev_hash, &lab, &lab);
    assert_topic0(symbol_short!("att_rev"));
    let (_, topics, d) = last_event();
    assert_eq!(topics.len(), 4);
    assert_eq!(
        <(Address, u32)>::try_from_val(&env, &d).unwrap(),
        (lab.clone(), 2u32)
    );

    ctx.client.revoke(&batch_id, &ev_hash, &winery);
    assert_topic0(symbol_short!("evt_rev"));
    let (_, _, d) = last_event();
    assert_eq!(Address::try_from_val(&env, &d).unwrap(), winery);

    ctx.client.mark_exported(&batch_id);
    assert_topic0(symbol_short!("bat_exp"));
    let (_, _, d) = last_event();
    assert_eq!(Address::try_from_val(&env, &d).unwrap(), winery);

    ctx.client.recall_batch(&batch_id, &new_admin);
    assert_topic0(symbol_short!("bat_rec"));
    let (_, _, d) = last_event();
    assert_eq!(Address::try_from_val(&env, &d).unwrap(), new_admin);

    // First unit write emits old_state = None, new_state = Scanned.
    ctx.client
        .set_unit_state(&code_hash, &UnitState::Scanned, &op);
    assert_topic0(symbol_short!("unit_st"));
    let (_, _, d) = last_event();
    assert_eq!(
        <(Option<UnitState>, UnitState, Address)>::try_from_val(&env, &d).unwrap(),
        (None, UnitState::Scanned, op.clone())
    );

    // Subsequent unit write emits old_state = Some(Scanned), new_state = Opened.
    ctx.client
        .set_unit_state(&code_hash, &UnitState::Opened, &op);
    assert_topic0(symbol_short!("unit_st"));
    let (_, _, d) = last_event();
    assert_eq!(
        <(Option<UnitState>, UnitState, Address)>::try_from_val(&env, &d).unwrap(),
        (Some(UnitState::Scanned), UnitState::Opened, op)
    );
}

#[test]
fn ttl_reads_do_not_extend_and_writes_extend_instance_and_persistent() {
    let env = Env::default();
    let ctx = setup(&env);
    let (winery, batch_id) = register_winery_and_batch(&ctx);
    let lab = Address::generate(&env);
    let op = Address::generate(&env);
    let ev_hash = hash_with(&env, 95);
    let code_hash = hash_with(&env, 96);

    ctx.client.register_actor(&lab, &ActorRole::Lab);
    ctx.client.set_operator(&op, &true);
    ctx.client
        .add_event(&batch_id, &ev_hash, &EventKind::Analysis, &None, &winery);
    ctx.client.attest(&batch_id, &ev_hash, &lab);
    ctx.client
        .set_unit_state(&code_hash, &UnitState::Active, &op);

    // Verify all keys start at TTL_EXTEND_TO_LEDGERS right after writes.
    env.as_contract(&ctx.contract_id, || {
        assert_eq!(env.storage().instance().get_ttl(), TTL_EXTEND_TO_LEDGERS);
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Actor(winery.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Operator(op.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Batch(batch_id.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::BatchEvents(batch_id.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Event(batch_id.clone(), ev_hash.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage().persistent().get_ttl(&DataKey::Attestation(
                batch_id.clone(),
                ev_hash.clone(),
                lab.clone(),
            )),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Unit(code_hash.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
    });

    // Advance ledger past threshold window so remaining TTL < TTL_THRESHOLD_LEDGERS.
    let advance = TTL_EXTEND_TO_LEDGERS - TTL_THRESHOLD_LEDGERS + 10;
    env.ledger().with_mut(|li| {
        li.sequence_number += advance;
    });
    let expected_decayed = TTL_EXTEND_TO_LEDGERS - advance;

    // Call EVERY read endpoint: NONE of them may extend instance or persistent TTL.
    let _ = ctx.client.get_admin();
    let _ = ctx.client.get_pending_admin();
    let _ = ctx.client.get_actor(&winery);
    let _ = ctx.client.is_operator(&op);
    let _ = ctx.client.get_batch(&batch_id);
    let _ = ctx.client.get_event(&batch_id, &ev_hash);
    let _ = ctx.client.get_event_count(&batch_id);
    let _ = ctx.client.get_events(&batch_id, &0, &10);
    let _ = ctx.client.get_attestation(&batch_id, &ev_hash, &lab);
    let _ = ctx.client.get_unit(&code_hash);

    env.as_contract(&ctx.contract_id, || {
        assert_eq!(env.storage().instance().get_ttl(), expected_decayed);
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Actor(winery.clone())),
            expected_decayed
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Operator(op.clone())),
            expected_decayed
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Batch(batch_id.clone())),
            expected_decayed
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::BatchEvents(batch_id.clone())),
            expected_decayed
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Event(batch_id.clone(), ev_hash.clone())),
            expected_decayed
        );
        assert_eq!(
            env.storage().persistent().get_ttl(&DataKey::Attestation(
                batch_id.clone(),
                ev_hash.clone(),
                lab.clone(),
            )),
            expected_decayed
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Unit(code_hash.clone())),
            expected_decayed
        );
    });

    // Write operations bump instance AND touched persistent entries back to TTL_EXTEND_TO_LEDGERS.
    let ev_hash_2 = hash_with(&env, 97);
    ctx.client
        .add_event(&batch_id, &ev_hash_2, &EventKind::Export, &None, &winery);
    ctx.client
        .set_unit_state(&code_hash, &UnitState::Scanned, &op);

    env.as_contract(&ctx.contract_id, || {
        assert_eq!(env.storage().instance().get_ttl(), TTL_EXTEND_TO_LEDGERS);
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Actor(winery.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Batch(batch_id.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::BatchEvents(batch_id.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Event(batch_id.clone(), ev_hash_2.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Operator(op.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
        assert_eq!(
            env.storage()
                .persistent()
                .get_ttl(&DataKey::Unit(code_hash.clone())),
            TTL_EXTEND_TO_LEDGERS
        );
    });
}
