# ADR 0002 — Direct peer sessions with validated order

Status: architecture decision for S4, protocol and implementation still to be checked. Tickets #6/#14; source Antigravity AG-04/AG-08 and Codex review.

## Context

Strict P2P allows no central document, signaling or relay infrastructure. At the same time, container references, roles, revisions and undo require a clearly valid sequence of changes. A signature or Lamport time alone proves neither convergence nor that earlier commands arriving later are correctly incorporated. The proposal from AG-04 leaves exactly this finality open.

## Decision

The user who opens a session is its `owner`. The owner's running desktop app coordinates the order of this session; it is a participating peer, not a separately operated central service. Each participant connects directly to the owner via an encrypted WebRTC DataChannel. No STUN/TURN or signaling servers. Offer and answer are fully collected and exchanged manually. A gathering timeout returns an error and re-pairing; no hidden incomplete package is output as successful.

Write proposals contain session/document ID, actor, unique command ID, base revision and validated command. The owner checks the authenticated peer identity, role, size limits and base revision before each application. It confirms exclusively a monotone commit sequence with previous/next revision and state hash. Recipients check the bound owner identity, sequence and document invariants. Duplicate confirmed commands are not applied again; a deviating reuse of the same ID is rejected.

A proposal on an old base is returned as a conflict. Non-overlapping changes may later be merged in a targeted way, as soon as the necessary guards and tests exist; there is no silent last-writer-wins. Local, not yet confirmed work remains preserved as a draft. After a gap, the last confirmed revision is used to reload or an authenticated and locally validated snapshot is adopted. Existing local drafts are not discarded in the process.

Peer key and DTLS fingerprint are bound to the pairing package and checked via a visible fingerprint confirmation. Role approvals are bound to session, document, peer key and current authorization epoch. A viewer cannot have write operations confirmed; role changes are owner actions. Concrete signature/serialization contracts are implemented and negatively tested before #14.

## Consequences and limits

The owner is the authority of this running session. If he fails, shared commits stop; local work remains possible and is marked as separated/unconfirmed. Automatic owner election, split-brain merging and general offline merge guarantees are not part of this first protocol decision. The app must not promise them. Continuation with another owner is an explicit new session with a chosen valid state.

The network topology contains direct peer connections and no relay server; it does not promise to route every participant over every other peer. If the user requirement beyond this demands a completely symmetrical replication without session authority, this decision must be replaced before S4 and proven with a complete convergence/rights protocol.

## Required proofs

Two real peers without external ICE servers; role violation; competing write proposals; duplicate/swapped packets; invalid snapshot; reconnection with missing revisions; owner failure without local data loss; fingerprint deviation; expired and unreachable pairing. None of these checks is already passed by this ADR.
