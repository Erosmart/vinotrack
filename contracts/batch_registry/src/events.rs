use soroban_sdk::{symbol_short, Address, BytesN, Env, String};

use crate::types::{ActorRole, UnitState};

pub fn actor_registered(env: &Env, actor: &Address, role: ActorRole) {
    env.events()
        .publish((symbol_short!("act_reg"), actor.clone()), role);
}

pub fn actor_status_changed(env: &Env, actor: &Address, active: bool) {
    env.events()
        .publish((symbol_short!("act_stat"), actor.clone()), active);
}

pub fn operator_set(env: &Env, operator: &Address, enabled: bool) {
    env.events()
        .publish((symbol_short!("op_set"), operator.clone()), enabled);
}

pub fn batch_registered(
    env: &Env,
    batch_id: &BytesN<32>,
    winery: &Address,
    data_hash: &BytesN<32>,
    merkle_root: &BytesN<32>,
) {
    env.events().publish(
        (symbol_short!("bat_reg"), batch_id.clone()),
        (winery.clone(), data_hash.clone(), merkle_root.clone()),
    );
}

pub fn batch_exported(env: &Env, batch_id: &BytesN<32>) {
    env.events()
        .publish((symbol_short!("bat_exp"), batch_id.clone()), ());
}

pub fn batch_recalled(env: &Env, batch_id: &BytesN<32>) {
    env.events()
        .publish((symbol_short!("bat_rec"), batch_id.clone()), ());
}

pub fn event_added(
    env: &Env,
    batch_id: &BytesN<32>,
    event_hash: &BytesN<32>,
    kind: &String,
    author: &Address,
    level: u32,
) {
    env.events().publish(
        (
            symbol_short!("evt_add"),
            batch_id.clone(),
            event_hash.clone(),
        ),
        (kind.clone(), author.clone(), level),
    );
}

pub fn event_attested(
    env: &Env,
    event_hash: &BytesN<32>,
    actor: &Address,
    batch_id: &BytesN<32>,
    level: u32,
) {
    env.events().publish(
        (symbol_short!("evt_att"), event_hash.clone(), actor.clone()),
        (batch_id.clone(), level),
    );
}

pub fn event_revoked(env: &Env, event_hash: &BytesN<32>, batch_id: &BytesN<32>) {
    env.events().publish(
        (symbol_short!("evt_rev"), event_hash.clone()),
        batch_id.clone(),
    );
}

pub fn unit_state_changed(env: &Env, code_hash: &BytesN<32>, state: UnitState, operator: &Address) {
    env.events().publish(
        (symbol_short!("unit_st"), code_hash.clone()),
        (state, operator.clone()),
    );
}
