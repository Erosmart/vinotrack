use soroban_sdk::{symbol_short, Address, BytesN, Env};

use crate::types::{ActorRole, EventKind, UnitState};

pub(crate) fn admin_proposed(env: &Env, current_admin: &Address, new_admin: &Address) {
    env.events().publish(
        (
            symbol_short!("adm_prop"),
            current_admin.clone(),
            new_admin.clone(),
        ),
        (),
    );
}

pub(crate) fn admin_accepted(env: &Env, old_admin: &Address, new_admin: &Address) {
    env.events().publish(
        (
            symbol_short!("adm_acc"),
            old_admin.clone(),
            new_admin.clone(),
        ),
        (),
    );
}

pub(crate) fn actor_registered(env: &Env, actor: &Address, role: ActorRole) {
    env.events()
        .publish((symbol_short!("act_reg"), actor.clone()), role);
}

pub(crate) fn actor_status_changed(env: &Env, actor: &Address, active: bool) {
    env.events()
        .publish((symbol_short!("act_stat"), actor.clone()), active);
}

pub(crate) fn operator_set(env: &Env, operator: &Address, enabled: bool) {
    env.events()
        .publish((symbol_short!("op_set"), operator.clone()), enabled);
}

pub(crate) fn batch_registered(
    env: &Env,
    batch_id: &BytesN<32>,
    winery: &Address,
    data_hash: &BytesN<32>,
    merkle_root: &BytesN<32>,
) {
    env.events().publish(
        (symbol_short!("bat_reg"), batch_id.clone(), winery.clone()),
        (data_hash.clone(), merkle_root.clone()),
    );
}

pub(crate) fn batch_exported(env: &Env, batch_id: &BytesN<32>, caller: &Address) {
    env.events()
        .publish((symbol_short!("bat_exp"), batch_id.clone()), caller.clone());
}

pub(crate) fn batch_recalled(env: &Env, batch_id: &BytesN<32>, caller: &Address) {
    env.events()
        .publish((symbol_short!("bat_rec"), batch_id.clone()), caller.clone());
}

pub(crate) fn event_added(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    kind: EventKind,
    author: &Address,
    doc_hash: &Option<BytesN<32>>,
    level: u32,
) {
    env.events().publish(
        (
            symbol_short!("evt_add"),
            batch_id.clone(),
            event_hash.clone(),
        ),
        (kind, author.clone(), doc_hash.clone(), level),
    );
}

pub(crate) fn event_attested(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    actor: &Address,
    role: ActorRole,
    level: u32,
) {
    env.events().publish(
        (
            symbol_short!("evt_att"),
            batch_id.clone(),
            event_hash.clone(),
            actor.clone(),
        ),
        (role, level),
    );
}

pub(crate) fn event_revoked(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    caller: &Address,
) {
    env.events().publish(
        (
            symbol_short!("evt_rev"),
            batch_id.clone(),
            event_hash.clone(),
        ),
        caller.clone(),
    );
}

pub(crate) fn attestation_revoked(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    actor: &Address,
    caller: &Address,
    new_level: u32,
) {
    env.events().publish(
        (
            symbol_short!("att_rev"),
            batch_id.clone(),
            event_hash.clone(),
            actor.clone(),
        ),
        (caller.clone(), new_level),
    );
}

pub(crate) fn unit_state_changed(
    env: &Env,
    code_hash: &BytesN<32>,
    old_state: Option<UnitState>,
    new_state: UnitState,
    operator: &Address,
) {
    env.events().publish(
        (symbol_short!("unit_st"), code_hash.clone()),
        (old_state, new_state, operator.clone()),
    );
}
