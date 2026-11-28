use soroban_sdk::{contracttype, Address, BytesN, Vec};

/// Verified actor roles in the traceability chain.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum ActorRole {
    Winery = 1,
    Farm = 2,
    Supplier = 3,
    Lab = 4,
    Auditor = 5,
    Importer = 6,
}

/// On-chain bottling batch lifecycle states.
/// Pre-anchor states (`Draft`, `Bottling`, `Closed`) live exclusively off-chain.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum BatchState {
    Anchored = 1,
    Exported = 2,
    Recalled = 3,
}

/// On-chain anti-clone states for an individual serialized bottle/unit code.
/// Absence of a `UnitRecord` (`None`) represents a pre-on-chain / Merkle-active
/// code whose authenticity is verified against the batch's `merkle_root`.
/// `Opened` and `Voided` are terminal.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum UnitState {
    Active = 1,
    Scanned = 2,
    Opened = 3,
    Voided = 4,
    Suspicious = 5,
}

/// Controlled on-chain supply-chain event kinds.
#[contracttype]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u32)]
pub enum EventKind {
    Harvest = 1,
    Elaboration = 2,
    Aging = 3,
    Analysis = 4,
    Bottling = 5,
    Export = 6,
    Import = 7,
    Cert = 8,
    Correction = 9,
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
    pub kind: EventKind,
    pub doc_hash: Option<BytesN<32>>,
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
    pub batch_id: BytesN<32>,
    pub event_hash: BytesN<32>,
    pub actor: Address,
    pub role: ActorRole,
    pub level: u32,
    pub timestamp: u64,
    pub revoked: bool,
}

/// On-chain anti-clone unit record with last-update ledger timestamp.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UnitRecord {
    pub state: UnitState,
    pub updated_at: u64,
}

/// Internal contract storage keys.
/// `Admin` and `PendingAdmin` live in instance storage; all other keys live in
/// persistent storage. Kept `pub(crate)` so storage keys are not exported in
/// the public contract spec.
#[contracttype]
#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) enum DataKey {
    Admin,
    PendingAdmin,
    Actor(Address),
    Operator(Address),
    Batch(BytesN<32>),
    BatchEvents(BytesN<32>),
    Event(BytesN<32>, BytesN<32>),
    Attestation(BytesN<32>, BytesN<32>, Address),
    Unit(BytesN<32>),
}
