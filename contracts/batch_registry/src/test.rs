use super::*;
use soroban_sdk::{testutils::Address as _, Env};

#[test]
fn register_batch_creates_batch() {
    let env = Env::default();
    let contract_id = env.register_contract(None, BatchRegistry);
    let _client = BatchRegistryClient::new(&env, &contract_id);

    let _producer = Address::generate(&env);
    // TODO SPEC §5: client.register_batch(&producer, &ProductType::Wine, &hash)
    // assert state == Created, event emitted
}
