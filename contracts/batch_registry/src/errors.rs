use soroban_sdk::contracterror;

/// Typed contract errors (blueprint §11 + G1 review remediation).
/// Numeric codes are part of the public ABI and must not be renumbered.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum ContractError {
    NotInitialized = 1,
    ActorAlreadyRegistered = 2,
    ActorNotFound = 3,
    ActorInactive = 4,
    UnauthorizedRole = 5,
    UnauthorizedOperator = 6,
    BatchAlreadyExists = 7,
    BatchNotFound = 8,
    EventAlreadyExists = 9,
    EventNotFound = 10,
    EventBatchMismatch = 11,
    EventRevoked = 12,
    AlreadyAttested = 13,
    SelfAttestation = 14,
    InvalidEventKind = 15,
    InvalidHash = 16,
    InvalidStateTransition = 17,
    BatchRecalled = 18,
    TooManyEvents = 19,
    TooManyAttestations = 20,
    AttestationNotFound = 21,
    UnauthorizedCaller = 22,
    NoPendingAdmin = 23,
    AttestationRevoked = 24,
}
