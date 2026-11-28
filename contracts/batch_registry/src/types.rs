use soroban_sdk::{contracttype, Address, BytesN, String, Vec};

/// Verified actor roles in the traceability chain (spec §4, blueprint §5.1).
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ActorRole {
    Winery,
    Farm,
    Supplier,
    Lab,
    Auditor,
    Importer,
}

/// Bottling batch lifecycle states (spec §3, blueprint §5.1).
///
/// `Draft`, `Bottling`, and `Closed` are off-chain/pre-anchor backend states
/// retained for §3 ABI parity and cannot be assigned via public on-chain
/// transitions. On-chain batches start at `Anchored`.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BatchState {
    Draft,
    Bottling,
    Closed,
    Anchored,
    Exported,
    Recalled,
}

/// Anti-clone state for an individual bottle/unit code (spec §3, blueprint §5.1).
/// `Opened` and `Voided` are terminal.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UnitState {
    Generated,
    Active,
    Scanned,
    Opened,
    Voided,
    Suspicious,
}

/// Registered actor metadata (no commercial or personal data).
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Actor {
    pub role: ActorRole,
    pub active: bool,
    pub registered_at: u64,
}

/// Anchored bottling batch record.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Batch {
    pub id: BytesN<32>,
    pub winery: Address,
    pub data_hash: BytesN<32>,
    /// Merkle root of active serialized bottle codes, or all-zeros when the
    /// batch operates in single batch-QR mode (no serialized unit codes).
    pub merkle_root: BytesN<32>,
    pub state: BatchState,
    pub anchored_at: u64,
}

/// Supply-chain event anchored to a batch.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ChainEvent {
    pub event_hash: BytesN<32>,
    pub batch_id: BytesN<32>,
    pub kind: String,
    pub author: Address,
    pub timestamp: u64,
    pub level: u32,
    pub revoked: bool,
    pub attestors: Vec<Address>,
}

/// Third-party attestation on an anchored event.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Attestation {
    pub event_hash: BytesN<32>,
    pub actor: Address,
    pub role: ActorRole,
    pub level: u32,
    pub timestamp: u64,
}

/// Contract storage keys (blueprint §5.3).
/// `Admin` lives in instance storage; all other keys live in persistent storage.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum DataKey {
    Admin,
    Actor(Address),
    Operator(Address),
    Batch(BytesN<32>),
    BatchEvents(BytesN<32>),
    Event(BytesN<32>),
    Attestation(BytesN<32>, Address),
    Unit(BytesN<32>),
}
