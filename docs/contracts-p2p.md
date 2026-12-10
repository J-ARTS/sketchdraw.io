# Strict P2P collaboration — S4 contract draft

Issues [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6) and [#14](https://github.com/J-ARTS/de.sketchdraw.io/issues/14), Codex, 17.10.2026. **Draft for architecture approval**, no implemented API and no passed P2P test. Basis: [ADR 0002](decisions/0002-direct-peer-session-order.md), [Architecture](architecture.md), [Domain contract](contracts.md), [MCP contract](contracts-mcp.md) and its [independent review](reviews/codex-mcp-contract-review.md). Antigravity implements transport, IAM and replication; Claude Code integrates the agreed store contract and the user interface; Codex checks the acceptance.

## 1. Authority and the integration boundaries that actually exist

An owner peer orders the shared changes. Each guest connects directly to it; guests do not need connections to each other. The owner is a participating desktop app, not an external service. Without an owner, no new shared commits are created. There is no automatic election of a replacement owner and no claimed offline convergence.

The `DocumentController` that actually exists in `src/domain/controller.ts` works synchronously: `dispatch(command, context)`, `undo(actorId)`, `redo(actorId)`, `getSnapshot()`, `getHistoryState(actorId)`, `subscribe(listener)`. `dispatch` checks CAS and leaves semantic no-ops unchanged. Undo/redo have no `expectedRevision` parameter themselves. Subscribers receive detached snapshots, without operation or actor metadata. Therefore they alone cannot produce a complete P2P commit protocol.

The owner uses **exactly the existing controller of its open document**. All human, code, import, MCP and peer writes, including undo/redo, pass through a shared WriteGateway. Nobody keeps a second direct write path. The domain API remains synchronous; the gateway takes care of asynchronous queuing, checking, transport and result resolution. A controller change creates a new, never reused `controllerEpoch`, even when the document ID is identical.

A guest holds a validated, detached read-only mirror of the confirmed owner state. It creates no writable controller for this and keeps no local authoritative history. `applyCommand` may internally be used to check a change **that the owner has already confirmed**; this is not a local acceptance of a proposal. Pointer, text and code drafts remain separate. Explicit local continued work after leaving the session creates a new local controller from a chosen snapshot; it is separate work, not a continuation of shared commits.

## 2. Shared gateway types

The following types are exported from `src/session/index.ts`. They add to the store/adapter layer without changing `DocumentController`. The `DocumentSessionKey` epoch describes the local controller instance; `PeerSessionKey` binds the network release to exactly this instance. The implementation uses the domain types directly.

```ts
import type {
  CommandContext, DocumentCommand, DocumentController, DocumentSession,
  HistoryAvailability,
} from '../domain';

export interface DocumentSessionKey {
  documentId: string;
  controllerEpoch: string; // random 128-bit hex; never reused
}
export interface PeerSessionKey extends DocumentSessionKey {
  sessionId: string;       // random 128-bit hex; never reused
  permissionEpoch: number; // non-negative safe integer
}
export type WriteAction =
  | { kind: 'dispatch'; command: DocumentCommand }
  | { kind: 'undo' }
  | { kind: 'redo' };
export interface WriteIntent {
  requestId: string;       // scopeId + ':' + clientSequence; stable across retries
  expectedRevision: number;
  action: WriteAction;
}
export type WriteOutcome =
  | { status: 'committed'; requestId: string; revision: number }
  | { status: 'no-op'; requestId: string; revision: number }
  | { status: 'rejected'; requestId: string; code: WriteErrorCode;
      accepted: boolean; currentRevision?: number }
  | { status: 'outcome-unknown'; requestId: string };
export interface DocumentSnapshotSource {
  getSnapshot(): DocumentSession; // detached validated copy
  subscribe(listener: (snapshot: DocumentSession) => void): () => void;
}
export interface ReadonlyDocumentSource extends DocumentSnapshotSource {
  getHistoryState(): HistoryAvailability; // for this bound actor
}
export interface BoundWriteGateway {
  readonly session: DocumentSessionKey;
  nextRequestId(): string | null; // no new ID while this actor has an unresolved write
  submit(intent: WriteIntent): Promise<WriteOutcome>;
  queryOutcome(requestId: string): Promise<WriteOutcome
    | { status: 'pending'; requestId: string } | { status: 'not-seen' }>;
}
export interface TransitionBarrier {
  readonly token: string;
  readonly session: DocumentSessionKey;
  readonly snapshot: DocumentSession;
  readonly draftGeneration: number;
  readonly unresolvedRequestIds: readonly string[]; // guest only; never implicitly saved
}
export interface DocumentLifecycleGate {
  beginTransition(reason: 'close' | 'replace' | 'revoke',
    draftGeneration: number): Promise<TransitionBarrier>;
  isCurrent(barrier: TransitionBarrier, draftGeneration: number): boolean;
  cancelTransition(token: string): void;
  completeTransition(token: string): void;
}
```

```ts
export type WriteErrorCode =
  | 'ACCESS_DENIED' | 'ACCESS_REVOKED' | 'SESSION_CHANGED' | 'DOCUMENT_MISMATCH'
  | 'REVISION_CONFLICT' | 'HISTORY_EMPTY' | 'HISTORY_CONFLICT' | 'VALIDATION_FAILED'
  | 'REQUEST_TOO_LARGE' | 'BUSY' | 'TRANSITION_PENDING' | 'NOT_CONNECTED'
  | 'PEER_NOT_READY' | 'SEQUENCE_GAP' | 'REQUEST_ID_REUSED' | 'REQUEST_TIMEOUT'
  | 'PROTOCOL_ERROR' | 'AUTHORITY_DIVERGED' | 'INTERNAL_ERROR';
export declare class SessionAccessError extends Error {
  readonly code: WriteErrorCode;
  constructor(code: WriteErrorCode);
}
```

`OUTCOME_UNKNOWN` is not a proven failure. Unauthorized responses contain no document state. Source, factory and lifecycle methods that do not return a `WriteOutcome` report errors as `SessionAccessError extends Error` with `readonly code: WriteErrorCode`; no arbitrary exceptions or error texts are serialized across the wire boundary.

A `BoundWriteGateway` is created only by the trusted store/IAM composition of the app itself. Neither `actorId` nor `source`, grant or role come freely from `WriteIntent`. Local bindings internally own actor, source, grant ID and grant generation. `human`, `code` and `import` may use the same local human actor; local MCP grants get their own agent actor. A peer gateway binds session, key and the registered actor scope. A binding rebuilt from JavaScript is not proof of authorization: network boundaries check the signature and the server-side assignment again.

Before **every** synchronous controller call, the active session, current grant generation, write right, actor binding, CAS and lifecycle gate are checked again synchronously. There is no `await` between this check and `dispatch`/`undo`/`redo`. Undo/redo keep CAS through this gateway check; their existing synchronous domain call remains unchanged. A subscriber may not trigger a direct reentrant controller mutation. Unexpected revisions caused by a bypassed gateway stop the session with `AUTHORITY_DIVERGED`, instead of inventing commit metadata for them.

`beginTransition` blocks input already when it is called, before its promise waits. Operations not yet linearized are discarded/rejected; operations already linearized and applied are included in the barrier snapshot. Draining waits for local commit resolution, **not** for remote ACKs, network timeouts or an MCP client. An external response can be lost even though the commit is known locally.

Before the final close/open decision, local text/code drafts must either be confirmed as applied or explicitly kept/discarded. The store blocks new UI input during this preparation. An unresolved draft or unknown write outcome prevents the claim "everything saved". The barrier snapshot, `controllerEpoch`, token, revision and `draftGeneration` are checked again after every asynchronous dialog/save continuation. The gate remains until the actual close or controller change. Cancellation or save/IPC errors release only the matching token, never a newer barrier. Discarding happens only through the corresponding user decision.

UI revocation blocks the local gateway before the first `await` to main. A revocation triggered by main requires the confirmed renderer/gateway block; "revoked" may not be claimed merely by sending the signal. Changes confirmed before the linear blocking point stay confirmed. These rules apply equally to MCP; details MC-01–MC-04 in the linked review.

### Shared authority without an import cycle

`src/session` imports only domain types/functions and platform foundations; neither `src/collaboration`, MCP, Vue nor Electron main. MCP, collaboration and renderer adapters import `src/session`. The trusted renderer composition creates exactly one authority per open document and hands the same instance to these adapters. The following exports also belong in `src/session/index.ts`:

```ts
export interface GrantCheck {
  readonly session: DocumentSessionKey;
  readonly bindingId: string;
  readonly bindingGeneration: number; // authority-assigned, never reused in this session
  readonly grantId: string;
  readonly grantGeneration: number;
  readonly actorId: string;
  readonly source: CommandContext['source'];
  readonly permission: 'read' | 'write';
}
export type GrantDecision = { allowed: true }
  | { allowed: false; code: 'ACCESS_DENIED' | 'ACCESS_REVOKED' | 'SESSION_CHANGED' };
export type GrantGuard = (check: GrantCheck) => GrantDecision; // synchronous, no I/O
export interface ActorBindingOptions {
  actorId: string; // trusted composition only; never copied from untrusted intent
  source: CommandContext['source'];
  grantId: string;
  grantGeneration: number;
  guard: GrantGuard;
  peerSessionId?: string; // required exactly for source: 'peer'; trusted OwnerSession ID
}
export interface ActorBinding {
  readonly bindingId: string;
  readonly bindingGeneration: number;
  readonly scopeId: string; // authority-generated 128-bit request namespace
  readonly actorId: string;
  readonly source: ReadonlyDocumentSource;
  readonly gateway: BoundWriteGateway;
}
export interface DocumentCommit {
  readonly session: DocumentSessionKey;
  readonly bindingId: string;
  readonly requestId: string;
  readonly actorId: string;
  readonly source: CommandContext['source'];
  readonly action: WriteAction;
  readonly previousRevision: number;
  readonly snapshot: DocumentSession; // exact result; revision = previousRevision + 1
}
export interface DocumentAuthority {
  readonly session: DocumentSessionKey;
  readonly source: DocumentSnapshotSource; // trusted adapters; no unbound history access
  readonly lifecycleGate: DocumentLifecycleGate;
  bindActor(options: ActorBindingOptions): ActorBinding;
  revokeBinding(bindingId: string): void; // synchronous; queued writes lose permission
  finalizePeerSession(peerSessionId: string): void; // trusted irreversible session end
  subscribeCommits(listener: (commit: DocumentCommit) => void): () => void;
}
export interface DocumentAuthorityOptions {
  controller: DocumentController; // exclusive ownership transferred to this authority
  onFatal?: (error: { code: 'AUTHORITY_DIVERGED' | 'INTERNAL_ERROR' }) => void;
}
export declare function createDocumentAuthority(
  options: DocumentAuthorityOptions,
): DocumentAuthority;
```

`createDocumentAuthority` reads and validates the current controller state, generates the `controllerEpoch` itself via `crypto.getRandomValues`, and takes over the controller exclusively. There is no export of the controller, no freely chosen epoch and no public `dispatch` on the authority. In an existing application, the previous controller is taken over at this one point; its previous writers are switched to bindings. The domain constructor and its synchronous signatures do not change as a result.

`bindActor` is a trusted composition function, not an IPC/MCP/peer endpoint. It validates all IDs and generations, creates a new binding/scope ID and a `bindingGeneration` that is never reused within the authority, and keeps session, grant ID, both generations, actor and source immutable and private. The guard reads a local IAM table and checks exactly the requested values; its signature may not return a Promise. It may not trigger mutation, reentrancy or external communication. On throw, invalid return value or no longer matching generation, access is denied. The authority additionally checks its own binding status and the session; a guard cannot revive revoked bindings. Source reads, history, subscriber delivery and result queries check read rights again. A revoked source delivers no new data and ends its subscription; copies already detached are not claimed to be retrievable.

`revokeBinding` blocks synchronously before returning, discards not yet linearized orders of this binding and removes its subscribers. Repeated revocation of the same known binding is idempotent; old gateway objects remain blocked. Commits already executed and their journal are not rolled back. Changes to the grant table likewise take effect synchronously before an asynchronous main ACK. Repeatedly creating new bindings must not circumvent limits: at most 64 live bindings, or bindings still needed for deduplication, per authority, of which at most 40 are peer scopes and 16 local bindings. Old peer journals may be dropped only after the entire peer session has irrevocably ended; their old gateway objects remain locally blocked. Within a still valid session, high-water marks are not forgotten to gain space. On exhaustion: `BUSY` and a visible new session start, with no silent re-acceptance of old IDs.

`subscribeCommits` delivers only revision increases that were actually applied, exactly once and in commit order; no-ops and rejections have only their gateway outcome. Action and result snapshot come from the intent detached and validated before mutation, or from the exact controller result, respectively. External listeners receive immutable or again detached values. The internal result journal is already updated before a listener notification becomes visible. Listeners are served without waiting for their asynchronous follow-up work; exceptions are isolated and produce neither rollback nor a false reject. Reentrant `submit` calls reach at most the end of the same queue. Hashing/signing attach a separate bounded processing step to these commit metadata; they do not read a later snapshot as a substitute. A client that synchronizes only from revision `r` ignores already captured older notifications and then requires a gapless sequence.

Human, code and import bindings may keep the same human actor for shared history; their request scopes and sources remain separate. The store uses their bound sources for history. A local MCP grant receives its own actor/scope. The collaboration adapter creates peer bindings only from a confirmed key, owner role and assigned scope; its synchronous guard also checks the current channel binding and the permission epoch. `DocumentAuthority.source` and `bindActor` are passed only to trusted adapters, never to tool/diagram payloads.

`completeTransition` depends on the reason stored internally: `close`/`replace` permanently silences the old authority; only a new factory can write again. For `revoke`, the affected bindings are revoked before completion; after the peer session ends, local bindings that are still authorized are re-admitted on the same authority. `cancelTransition` releases only the active matching token. A second transition does not silently replace an active block; it receives `TRANSITION_PENDING`. The native close IPC is sent while a block is active; an ACK alone does not lift it. When the window actually ends, the authority is disposed of; on a clearly cancelled close, it is unblocked in a controlled way.

`peerSessionId` is allowed only for peer bindings and is required there; it is the validated, irrevocably bound 128-bit session ID of the trusted owner composition. After the irrevocable end of the entire peer session, only the collaboration adapter calls `finalizePeerSession(peerSessionId)`. All group bindings must previously be revoked synchronously and their local work terminated; otherwise `BUSY` without partial release. Completion does not wait for remote ACKs. It removes only the group journals/high-water marks from the retention budgets and has no effect when repeated. Old gateway/source objects remain permanently revoked; late processing or rebinding of the same completed session must not revive them. Local bindings, MCP grants, controller revision and history are preserved. Completion is not a public IPC/MCP/peer call and not a document mutation. Released by root after [PP-01](reviews/codex-p2p-contract-review.md).

### Local exit boundary at the guest

The guest uses the same gateway/source/gate types, but no `DocumentAuthority`. Its gate cannot freeze the remote owner. It synchronously blocks new local submissions and new mirror installations, takes the last fully validated mirror as barrier snapshot, and waits only for local processing. In-flight signature/chunk checks must check the gate again before installation. Incoming data stays bounded in buffering; when the budget is exhausted, the connection is closed and a resync becomes necessary, instead of changing the frozen snapshot.

At the guest, the barrier contains all already transmitted but still unresolved request IDs. When the barrier copy is saved, these count explicitly as **not saved**; incoming results are processed only after the barrier is lifted. Close/replace is permissible only after a visible decision: abort and clarify outcomes, or explicitly discard these pending local drafts. No unlimited waiting for an owner response, no implicit discarding. A cancel processes valid buffered data or starts a resync with a fresh nonce and clarifies the same request IDs. A confirmed leave/close ends the connection; the saved file describes only the confirmed revision of the barrier snapshot. P2P-14 must check the owner and guest variants separately.

## 3. Public collaboration API

Planned exports from `src/collaboration/index.ts`:

```ts
import type {
  BoundWriteGateway, DocumentAuthority, DocumentLifecycleGate,
  DocumentSnapshotSource, PeerSessionKey, ReadonlyDocumentSource,
} from '../session';

export type PeerRole = 'owner' | 'editor' | 'viewer';
export type PeerState = 'pairing' | 'awaiting-confirmation' | 'syncing' | 'ready'
  | 'disconnected' | 'resync-required' | 'revoked' | 'closed';
export interface PairingText { invitationId: string; text: string; expiresAt: number }
export interface PairingReview {
  invitationId: string;
  ownerKeyFingerprint: string;
  peerKeyFingerprint: string;
  ownerDtlsFingerprint?: string;
  peerDtlsFingerprint?: string;
  comparisonCode: string;
  role: 'editor' | 'viewer';
}
export interface CollaborationStatus {
  mode: 'owner' | 'guest';
  state: PeerState;
  session: PeerSessionKey;
  role: PeerRole;
  confirmedRevision: number;
  pendingWrites: number;
  hasUnresolvedOutcome: boolean;
  peers: readonly { peerId: string; role: PeerRole; state: PeerState }[];
}
export interface OwnerSession {
  source: DocumentSnapshotSource;
  createInvitation(role: 'editor' | 'viewer',
    options?: { resumePeerId: string }): Promise<PairingText>;
  acceptAnswer(text: string): Promise<PairingReview>;
  confirmPeer(invitationId: string, comparisonCode: string): Promise<void>;
  // Ends the current permission/session generation; see lifecycle policy below.
  revokePeer(peerId: string): Promise<void>;
  getStatus(): CollaborationStatus;
  subscribeStatus(listener: (status: CollaborationStatus) => void): () => void;
  close(): Promise<void>;
}
export interface GuestPairing {
  answer: PairingText;
  review: PairingReview;
  confirmOwner(comparisonCode: string): Promise<GuestSession>;
  cancel(): void;
}
export interface GuestSession {
  source: ReadonlyDocumentSource;
  gateway: BoundWriteGateway; // role checked at owner; viewer never gains write
  lifecycleGate: DocumentLifecycleGate; // local mirror/submission barrier, not owner freeze
  getStatus(): CollaborationStatus;
  subscribeStatus(listener: (status: CollaborationStatus) => void): () => void;
  acceptReconnectOffer(text: string): Promise<GuestPairing>; // same live identity, new PC
  leave(): Promise<void>;
}
declare const identityBrand: unique symbol;
export interface SessionIdentity {
  readonly [identityBrand]: true; // private runtime registry, not just a TypeScript cast
  readonly publicKeyBase64Url: string;
  readonly keyHash: string;
}
export interface OwnerSessionOptions {
  authority: DocumentAuthority;
  identity: SessionIdentity;
  onStatus?: (status: CollaborationStatus) => void;
}
export interface GuestOptions {
  identity: SessionIdentity;
  onStatus?: (status: CollaborationStatus) => void;
}
export declare function createSessionIdentity(): Promise<SessionIdentity>;
export declare function createOwnerSession(options: OwnerSessionOptions): Promise<OwnerSession>;
export declare function acceptInvitation(text: string, options: GuestOptions): Promise<GuestPairing>;
```

`DocumentAuthority`, gateway, source and gate types are imported exclusively from `../session`. `OwnerSessionOptions.authority` is the already existing local authority, not a second model copy. `GuestOptions` contains **no** controller. `SessionIdentity` is a handle registered by the factory; private key and signing functions remain in a private registry. A rebuilt object or foreign handle is rejected. The production factories use WebCrypto, the platform clock and `RTCPeerConnection`; an internal test adapter may replace these, but it is not exported as a user-configurable transport. Status callbacks are optional, detached, and may not block a commit. An owner has at most one active peer session per authority; a second factory call returns `BUSY`. The owner UI continues to use its local ActorBinding for history and writes, not a new collaboration controller.

On reconnect, the owner creates a new offer with `resumePeerId`. The guest imports it via `acceptReconnectOffer` under its still living identity and returns a new answer. `acceptAnswer`/`confirmPeer` and `confirmOwner` complete the same confirmation process. The existing role is not silently changed in the process. Old channel bindings lose their permission before the new connection is activated; waiting old messages are checked against this binding again immediately before commit.

## 4. Transport and manual pairing

Product configuration: `new RTCPeerConnection({ iceServers: [], iceTransportPolicy: 'all', iceCandidatePoolSize: 0 })`. No hidden `setConfiguration` with ICE services, no cloud identity provider and no fetch/WebSocket signaling route. The owner creates exactly two reliable, ordered DataChannels: `sketchdraw-control-v1` and `sketchdraw-bulk-v1`, both with protocol `sketchdraw.p2p.v1`; `maxRetransmits` and `maxPacketLifeTime` remain unset. The guest accepts only these two channels. Media tracks, further channels and renegotiation are rejected in v1.

`iceServers: []` means no configured STUN/TURN **services**. ICE connectivity checks nevertheless use STUN messages directly between the peers. The setting therefore may not be presented as "not a single STUN packet". [W3C RTCConfiguration](https://www.w3.org/TR/webrtc/#rtcconfiguration-dictionary), [RFC 8445, Connectivity Checks](https://www.rfc-editor.org/rfc/rfc8445.html#section-2.2).

Offer/answer flow:

1. The owner creates a one-time invitation and PeerConnection, creates the channels, creates the offer and sets it locally. Only after `iceGatheringState === 'complete'` is **`pc.localDescription`** exported, not the earlier result of `createOffer()`. Register listeners before waiting, check the state again immediately, and attach the error/close path. Gathering without completion after 20 seconds: `GATHERING_TIMEOUT`, close the connection, offer a fresh invitation.
2. The guest checks sizes, version, signature, session binding and SDP structure, sets exactly this complete offer, creates/sets the answer, likewise waits for complete gathering and exports its current local description. Incomplete or empty candidate sets are not described as a successful connection. Do not rely on a single `icecandidate` event alone. [W3C ICE gathering](https://www.w3.org/TR/webrtc/#dom-rtcicegatheringstate).
3. The owner imports the answer, which is bound to its still open invitation. The invitation is usable only once and expires after five minutes; the owner checks its locally measured runtime so that clock deviations at the guest cannot extend an invitation. A second guest receives its own offer/its own PeerConnection.
4. After transport setup, only authentication messages are accepted. Both people compare the code defined below over an independently trusted channel and explicitly confirm. Only then does the owner transfer the grant and the document. Open channels alone mean neither authentication nor finished synchronization.

The SDP import allows exactly one DataChannel `m=application` section with DTLS/SCTP and SHA-256 fingerprint; no audio/video sections, no further transports. At most 64 candidates, unambiguous required SDP fields and matching offer/answer types. `relay`/`srflx` candidates in imported packets are rejected in the strict profile; peer-reflexive candidates arising during direct ICE checks are not an external STUN service. SDP is validated and then passed unchanged to WebRTC, not "repaired" by arbitrary truncation.

Direct paths are possible, among others, in a suitable LAN or with reachable direct IPv6 addresses. NAT, firewalls, mDNS addressing and browser/OS privacy policies can prevent them. The app reports this limit and activates no relay fallback. It changes no firewall, browser security or network privacy settings. Pairing packets can contain local addresses and do not belong in public issues or telemetry. [RFC 8828, IP Address Handling](https://www.rfc-editor.org/rfc/rfc8828.html).

## 5. Identity, fingerprints and roles

V1 uses WebCrypto ECDSA with P-256/SHA-256. The public key is imported/exported as a 65-byte raw point; `peerKeyHash` is the SHA-256 of these bytes. Signatures use the WebCrypto format `r || s` with 64 bytes, not ASN.1 DER. Private keys remain non-exportable in memory for the running session. No `Math.random` for keys, IDs or nonces, and no self-made cryptography fallback. Missing WebCrypto functions are an explainable abort. [W3C Web Cryptography, ECDSA](https://www.w3.org/TR/2017/REC-WebCryptoAPI-20170126/#ecdsa-operations).

Every pairing packet contains version, type, complete session/document binding, invitation ID, 256-bit nonce, creation/expiry time, public key, the exact SDP string, the SHA-256 DTLS fingerprint and a signature. The offer names the offered role; the answer additionally the hash of the complete signed offer. The outer transport is Base64url of UTF-8 JSON, without compression. At most 256 KiB decoded and 350 KiB of entered text; SDP at most 192 KiB.

Signed objects use `SignedPayload { payload: string, signature: string }`. The signature covers exactly `UTF8('sketchdraw.p2p.v1\n' + payload)`. `payload` remains the original JSON string: for verification never re-serialize, normalize or mix fields of different packets. The outer envelope and payload are each strictly parsed once with size limits and schema-validated; this is necessary during first pairing to read the offered public key. Parsed fields count as unconfirmed until successful signature verification and the required human confirmation. Duplicate JSON keys, unknown fields, invalid numbers/IDs, forbidden record keys and overly deep structures are discarded. The stable intent digest for retries is defined separately (§6); mutable connection envelopes and ECDSA signature bytes do not belong to it.

`offerHash = SHA256(UTF8(exact signed offer JSON))`, and likewise `answerHash`. The comparison code consists of the first 128 bits of `SHA256(UTF8('sketchdraw.pair.v1\n' + offerHash + '\n' + answerHash))`, displayed as eight groups of four hex digits. In addition, both complete key/DTLS fingerprints remain viewable. The code is compared in full, not truncated to six digits. A self-signed key from the same unconfirmed exchange does not prove identity; the independent human comparison is necessary. Binding identity checking to the DTLS fingerprints follows the security problem from [RFC 8827](https://www.rfc-editor.org/rfc/rfc8827.html#section-5.1), without adopting its external identity provider.

Before document release: compare the SHA-256 fingerprint from the SDP with the packet value; after the DTLS connection, check `pc.sctp.transport.getRemoteCertificates()` and compare the SHA-256 of the first DER certificate with this value. Missing certificates, other keys or fingerprint deviations close the connection. Both sides exchange signed `pair-confirm` messages with a transcript hash; local human confirmation and counter-confirmation must both be present. Fingerprints are certificate hashes, not SDP hashes. [RFC 8122](https://www.rfc-editor.org/rfc/rfc8122.html#section-5), [W3C RTCDtlsTransport](https://www.w3.org/TR/webrtc/#rtcdtlstransport-interface).

The owner then signs a grant over session, document, `permissionEpoch`, `peerKeyHash`, role and permitted actor scope IDs. Owner rights remain local and cannot be requested. Viewers receive snapshot/commit data, but neither dispatch nor undo/redo. Editors receive these write operations only for their bound actors. The owner cannot be impersonated via a foreign peer actor.

The human peer actor is `peer:<64-hex-keyhash>:human`. Agents on this peer receive, after registration, a separate owner-assigned actor `peer:<64-hex-keyhash>:agent:<16-hex-scope>`. This keeps all actors below the domain limit of 128 and within its character set. At most one human and seven agent scopes per peer. The owner checks every time peer key, permitted scope, current role and epoch. Local MCP release and peer editor role must both grant write permission; the weaker release wins. Without an established scope/grant bridge, guest MCP writes are explicitly answered with `ACCESS_DENIED`. A guest may never write directly into its mirror. Local MCP revocations block the associated scope before further submission; previously confirmed agent changes remain.

## 6. Proposals, sequence and commit point

An authenticated proposal contains the complete `PeerSessionKey`, `requestId`, monotonic `clientSequence` per actor scope, `expectedRevision`, the owner-assigned scope ID, and the action or the hash of its transmitted payload. The owner derives `actorId` from the channel/key/scope binding; an additionally claimed actor ID is at most checked for equality. Peer dispatch runs as domain source `peer`; the human/agent separation is kept in the actor namespace.

The gateway separates a stable intent from its connection envelope. On the first submit, the command data is detached, validated and stored once as compact UTF-8 JSON; retries use exactly these bytes. For dispatch, `commandHash` is their SHA-256; for undo/redo, `null`. The intent digest is the SHA-256 over `UTF8('sketchdraw.intent.v1\n' + JSON.stringify([documentId, controllerEpoch, scopeId, requestId, expectedRevision, action.kind, commandHash]))`. The fixed tuple order prevents ambiguity; IDs, safe numbers and the action kind are checked beforehand. On the wire the command is transported as exactly this text or as a transfer of the same bytes. The same ID with differently serialized command bytes counts as a deviating reuse; for this reason the gateway keeps the original until clarified. Channel ID, pairing nonce and signature are solely part of the current signed transport envelope. A reconnect may re-sign this envelope without changing the intent digest, request ID or payload. Objects handed to the gateway may not be mutable by the caller after enqueueing.

`submit` reserves `(Binding, requestId)` and the bounded original intent bytes synchronously before the first `await`, including before WebCrypto hashing. An identical retry shares the same pending entry; deviating fields/bytes are rejected against this entry already. A timeout of an individual waiter does not remove the reservation. Size/capacity errors before acceptance return `accepted:false`; an accepted reservation ends exactly once as a local commit, a no-op or a terminal rejection. In this way no second execution path arises even during asynchronous preparation.

The owner authority maintains a bounded FIFO over **all** write sources. After upload and validation of a command, it waits in the same queue as local UI/MCP actions. The immediate commit point is the synchronous controller call after the final authorization/CAS/barrier checks. Local preparations such as signature checking or hash computation before it grant no later write permission. During a synchronous transaction, no other mutation intervenes.

At revision `r` the following applies:

| Outcome | Domain | Protocol/result |
| --- | --- | --- |
| Change accepted | exactly `r + 1` | signed commit with `previousRevision=r`, `revision=r+1`, previous/next state hash |
| Semantic no-op | unchanged `r`, no history/notification | signed `no-op` result; **no** invented commit, no mirror rewriting |
| CAS/validation/role/history rejected | unchanged | terminal structured result, draft is retained |
| Commit applied, response/signing/transport fails afterwards | local change stays applied | no rollback; request journal knows the commit point, remote caller possibly `outcome-unknown` |

Session start does not reset the existing domain state: `baseRevision` is the current controller revision. Wire revisions are these absolute revisions; an optional commit counter is `revision - baseRevision`. All values are safe non-negative JavaScript integers. Before overflow a new controller/peer session is required, never wraparound.

The owner stores the intent digest and status before the controller call and sets the local outcome immediately afterwards without network waiting. Hash/signature/broadcast may not roll back the already applied commit. Each commit captures an immutable snapshot of the exact result; later asynchronous hash computation may not substitute a newer state. An internal serialization/signing fault after commit stops further shared writes, retains the local state and reports the technical fault. The UI may distinguish local application from pending peer delivery.

Normal dispatch commits transmit the validated command and the hash chain. Guests compute the following state via `applyCommand`, check domain invariants, canonical size and hash, and adopt it only then atomically. Undo/redo are executed **only at the owner** through `controller.undo(boundActor)`/`redo(boundActor)`; guests call no undo of their own. Because the domain provides no transportable inverse operation, such a commit contains a signed snapshot reference to the result. Adopting it requires the same next revision and the correct predecessor hash. No free "snapshot replace" from guest to owner.

History availability is confirmed separately by the owner for the respective scope with a revision and updated on changes. A guest shows it as reliable only for its current mirror state. A history conflict overwrites neither foreign changes nor parts of a transaction.

### Wire messages and role direction

All control messages are `SignedPayload`; their payload contains `version: 1`, `type`, `PeerSessionKey` and the current `connectionId` (invitation ID of the confirmed PeerConnection). An allowed key alone does not make a packet valid on a superseded connection. Each message type has a closed schema; missing or additional fields are errors.

| Type | Direction / additional payload |
| --- | --- |
| `pair-confirm` | both; transcript hash; the only kind before release, alongside limited ping/error |
| `grant` | owner → guest; peer key, role, permitted scopes, permission epoch |
| `register-agent-scope` / `actor-scope` | guest → owner / response; local grant reference without capability secret / owner-assigned scope ID; editor role required |
| `proposal` | editor → owner; scope, sequence, request ID, base revision, action or command transfer hash |
| `result` | owner → origin; request ID, digest, terminal outcome and revision; no proof of file saving |
| `commit` | owner → guests; predecessor/successor revision and hash, actor/request ID, command or result snapshot reference |
| `history` | owner → respective scope; revision and its history availability |
| `query-outcome` / `outcome` | guest → owner / response; scope/request ID/digest / pending, not-seen or stored outcome |
| `resume` / `checkpoint` | guest → owner / response; last revision/hash and resync nonce / snapshot manifest and the same nonce |
| `transfer-manifest`, `transfer-ready`, `transfer-abort` | direction according to purpose; transfer ID and checked metadata; viewer may not open command transfers |
| `applied` | guest → owner; fully validated revision/hash; allows no additional mutation |
| `ping` / `pong` | both; one-time nonce, at most one open request; no document content |
| `session-ended` | owner → guests; reason and generation; closes shared write rights |

A newly joining guest sends, after the grant, an initial `resume` request without existing state but with a fresh nonce. The owner answers with a signed checkpoint. After a normal commit gap, a new nonce is required; an old checkpoint packet is no general permission to switch snapshots.

## 7. Limited transfer of large states

A document hash is `SHA256(UTF8(serializeDocument(document)))` with the existing deterministic domain format. Documents including assets must be fully transferable up to **32 MiB**. Small DataChannel messages are therefore a framing limit, not a hidden document limit. Snapshot/command are transferred uncompressed; no decompression bomb and no remote URL for assets.

Large payloads receive a signed manifest control set: transfer ID, purpose `snapshot | command`, byte count, SHA-256, chunk size/count, session binding, and revision/predecessor hash or request ID. After checking and capacity reservation, the recipient answers `transfer-ready`. Only then do binary chunks arrive on the bulk channel. This avoids assuming an ordering between two DataChannels.

Binary header: four bytes magic/version `53 44 50 01`, 16 bytes transfer ID, `uint32` chunk index, `uint32` byte offset, `uint32` payload length, each big endian; 32 bytes in total. The maximum **total** message is `min(16_384, pc.sctp.maxMessageSize)` bytes; the payload length correspondingly smaller. An unavailable/too-small value leads to `TRANSPORT_LIMIT_UNSUPPORTED`, not to sending an oversized block. Infinity still means the own 16 KiB limit. Control messages likewise fit into this negotiated limit; at least 4,096 bytes are presupposed. The 16 KiB policy avoids unnecessarily large SCTP messages; it does not replace checking the actually negotiated maximum. [RFC 8831, Data Channels](https://www.rfc-editor.org/rfc/rfc8831.html#section-6.6), [RFC 8841, max-message-size](https://www.rfc-editor.org/rfc/rfc8841.html#section-6).

The recipient reserves only after a checked manifest. Check exact offsets, count, length, transfer binding and duplicates; overlapping/contradictory chunks, unexpected IDs or more bytes than announced close the transfer. Identical duplicates within one transfer are counted once. After complete receipt, first the total hash, then UTF-8 decoding with `fatal: true`, then JSON/domain validation. For snapshots additionally check document ID, exact canonical serialization and revision. Only then is the mirror atomically replaced and `applied` confirmed. Until then, the last valid state remains visible, and an upload is not yet a commit.

Initial sync takes a consistent snapshot at the owner at `r`, while later commits are collected in a bounded way. The guest confirms `r`, then receives the gapless sequence and becomes `ready` only upon successful catch-up. If the log segment is missing, it restarts with a newer signed snapshot. At most two automatic resync attempts per connection; after that a visible `RESYNC_REQUIRED`. A slow peer never blocks the entire local editing.

| Resource | Initial limit / behavior |
| --- | --- |
| Active guests | 4 per owner; 2 additional pairings, no unlimited PC pool |
| Snapshot bytes | 32 MiB, identical to the domain limit |
| Command payload | 40 MiB including the command envelope; result document remains at most 32 MiB |
| Transfer chunks | at most 65,536; the actual count is checked exactly from byte/chunk size |
| Concurrent transfers | 1 inbound + 1 outbound per peer; globally at most 2 inbound; others `BUSY` |
| Raw data reservation inbound | globally at most 80 MiB; on reservation error apply nothing |
| Pending writes | per actor 1 transmitted; locally at most 32; owner globally 64 and 40 MiB of waiting payloads |
| DataChannel send buffers | together at most 1 MiB per peer; resume producing at 256 KiB remaining; abort waiting on close/error |
| Commit/blob retention | at most 256 commits or 64 MiB, count shared referenced bytes once |
| Request result journal | at most 1,024 entries or 4 MiB, no complete documents in it |
| Frame check | limits before parse/decode; control schemas depth 16, strings per field limited; domain payload with domain limits |

The byte budgets refer to held wire payloads, not to a guaranteed overall RAM ceiling. JS strings, parsers, domain clones and history need additional memory; this must be measured with large real documents. The buffer fill level is checked before **every** send; `bufferedamountlow` is a wakeup, not a delivery confirmation. [W3C RTCDataChannel](https://www.w3.org/TR/webrtc/#dom-rtcdatachannel-bufferedamount).

## 8. Idempotence, reconnection and unclear outcome

Each actor scope has a randomly assigned 128-bit `scopeId` assigned by the owner and a monotonic `clientSequence`, starting at 1. The wire/gateway `requestId` is exactly `<32-hex-scopeId>:<canonical-decimal-clientSequence>`; other IDs are rejected. Thus the same ID cannot be reused with a new sequence even after cache eviction. `nextRequestId()` returns the next slot not yet accepted and remains unchanged until its acceptance; while a predecessor is unresolved it returns `null`. Not yet transmitted UI actions remain bounded drafts, instead of producing sequence gaps through premature ID reservation. An MCP adapter maps its external client ID stably onto this gateway ID via its own grant journal. The owner permanently stores, for the **living session**, the highest accepted value per scope; at most 40 peer scopes under the above limits, including reserved extension. The large result journal may lose older results; this small high-water mark may not. Reuse after restart is excluded: a new owner process/controller means a new session.

- Same sequence/request ID and same intent digest with an existing result: the same response, no second execution.
- Same ID/sequence, different digest: `REQUEST_ID_REUSED`, no mutation; close the connection on repeated violation.
- Sequence less than or equal to the high-water mark, result already discarded: `outcome-unknown`, **never execute again**. CAS alone is no substitute for this journal.
- Sequence greater than the next permitted value: `SEQUENCE_GAP`; no execution. New operations wait until the previous outcome is clarified.
- `BUSY` before acceptance consumes no sequence and names `accepted:false`. After registered acceptance, domain rejections are also stored as terminal results and the sequence is consumed.
- A `query-outcome` first checks current rights, session and scope. Registered, not yet terminal intents return `pending`; after the response deadline the caller turns this into `outcome-unknown`. `not-seen` only means that this intent has not been registered so far; a retry uses identical ID, sequence and payload. A first copy still on its way thus remains deduplicable.

Deadline before transmission: `REQUEST_TIMEOUT`/`NOT_CONNECTED`, provided that no proposal was certainly sent. After transmission a missing response is `outcome-unknown`, not a proven failure. Retransmission under a new ID is then forbidden. The UI keeps the draft with request ID, base revision and digest, shows "outcome still unclear", and offers a status query/reconnection or an explicitly separate local copy.

Reconnection within the same living session requires a new PeerConnection, a new invitation and new DTLS binding; the peer proves the same session key. Roles/scopes are read from the current owner table, not from a carried-over old grant. Afterwards clarify request outcomes and send `resume { lastRevision, lastHash }`. If the stored chain matches, deliver the missing commits; otherwise transfer the signed current snapshot. No state takeover on wrong hash, wrong owner identity or missing session. A snapshot may never reset a confirmed revision; the same revision with a different hash leads to a protocol error. Revision jumps are permitted only as a response to one's own pending resync request with a matching one-time nonce. Old connections may not remain a second writing connection of the same peer after replacement.

| Deadline | Meaning |
| --- | --- |
| ICE gathering 20 s | no complete packet: abort, new invitation |
| Pairing 5 min | one-time invitation expired; measured locally at the owner |
| Transport setup 30 s | owner: from the imported answer. Guest: from its own explicit code confirmation, if the transport is still missing. Before that at most 5 min manual answer transmission from offer import; the original 5-min owner deadline remains authoritative. Repeated confirmation starts no new deadline. Visible connection error, no ICE service supplement. |
| Fingerprint confirmation 2 min from verified DTLS setup | without bilateral confirmation close the connection, release no document; do not start already at the local answer export |
| Inactive transfer 15 s / total duration 120 s | abort, release reservation; old mirror remains |
| Outcome wait 15 s after transmitted proposal | possibly `outcome-unknown`; no automatic second commit |
| Heartbeat 5 s / no response 15 s | `disconnected`, no new shared writes; a timer suspend can produce a false alarm, therefore no owner change |

## 9. Opening, revocation and owner loss

Opening/creating a document, renderer/owner restart, confirmed controller change and complete release revocation end the peer session. Old invitations, grants, transfers and waiting requests become invalid. A new release receives a new `controllerEpoch` or `sessionId` and a new permission epoch; the same document ID is no proof of resumption.

Conservative v1 policy for release: **a peer revocation or a role reduction ends the entire current peer session**. Remaining participants can then be released with new invitations; an old grant is not silently carried over into a new generation. Root confirmed this v1 rule on 17.10.2026. The UI clearly announces before revocation/demotion that all participants will be disconnected and remaining participants must be invited again. Role changes without complete disconnection later require their own atomically tested epoch/rekey protocol. A new invitation for an additional peer without existing rights does not require a global restart to reduce.

Owner loss freezes the guest mirror at the last confirmed state. Already received data remain readable/exportable, local drafts are preserved. No guest write-through, no takeover of the owner role, no resetting of the revision to 0. "Continue working locally" visibly separates from the session and creates a local controller; upon later owner contact this copy is not automatically overwritten or merged back. The old pending outcome remains traceable.

After a revocation, an app may not describe copies already received as deleted or retrieved. Cryptography protects transport and verified identity; it does not prevent authorized participants from copying content they read earlier. A malicious owner is no trustworthy consensus authority: guests can check structure/hashes, but cannot prove the owner's benign intent.

## 10. Concrete renderer connection

`src/renderer/state/contract.ts` today contains `WhiteboardState.document/revision`, separate `displayElements`, `draftElement`, `textEdit`, `gestureConflict`, `history`, `file` and local viewport/selection values. `WhiteboardStore` offers predominantly synchronous mutation methods, `commitTextEdit(): boolean` and `undo()/redo(): void`. These signatures are not in themselves proof that a remote write is already confirmed.

Reconciliation with Claude before implementation:

| Existing point | Required integration |
| --- | --- |
| Store creation / controller ownership | inject `source + bound gateway + lifecycleGate`; owner keeps private authority, guest only mirror source |
| `pointerUp`, `endNudge`, properties, groups, delete, title | form a local intent and submit asynchronously; components may keep event methods `void`, success comes from store status/outcome |
| `commitTextEdit(): boolean` | boolean means at most "locally accepted/composition ended", never a remote commit; add `pendingTextCommit`/outcome and draft retention until confirmation |
| `undo` / `redo` | use the same gateway; in guest mode owner-confirmed history and CAS, no local history replication |
| Canvas/code/import drafts | keep base revision and draft generation; on conflict no automatic new ID/revision; explicit re-application with new guards |
| `document/revision` | only confirmed source snapshots; no optimistically written elements in the canonical list; previews separately |
| `file`, `saveStatus` | a peer commit is not file saving. Guest saving exports a local copy; the owner file handle remains exclusively with the owner |
| `newDocument`, `openDocument`, `resolveDialog`, close | integrate lifecycle barrier/token/revision/draft generation check; end the session before the actual controller change |
| Native menu / shortcuts / MCP | one shared mutation path; focus still decides between native text input undo and document undo |
| UI state | `collaboration`, `pendingWrites`, `unresolvedOutcomes`, `canWrite`, `connectionNotice`; viewer blocks editing, owner enforces rights independently of it |

The join dialog does not overwrite an unsaved local document: beforehand the same save/discard/cancel check as when opening. Creating an invitation, copying/importing a package, confirming the comparison code, viewing role and connection, and leaving/revoking are separate recognizable steps. No document title/content before fingerprint confirmation. A missing internet pairing receives an understandable message "Direct connection not possible" with the network limit, not an endless loading indicator.

## 11. Acceptance matrix

All evidence is **planned**, not executed. Unit tests for protocol/queue complement real browser/Electron clients; a mock DataChannel alone does not satisfy the integration.

| ID | Real two-client check / expected result |
| --- | --- |
| P2P-01 | Two separate app/browser contexts, offer/answer transferred manually through a test driver; actual WebRTC DataChannels, ICE configuration empty, no signaling request; both identical confirmed hash |
| P2P-02 | Owner draws, guest edits, owner MCP changes the same document; both mirrors follow the same revision, human can edit the result |
| P2P-03 | Both send on the same base revision: exactly one commit, one conflict; the losing draft remains unchanged and present |
| P2P-04 | Viewer sends dispatch/undo/redo despite a manipulated UI; owner rejects. Guest attempts foreign actor/scope/owner role: state unchanged |
| P2P-05 | Guest human undo preserves guest-agent/owner changes; a change to the same affected field produces a history conflict. Stale undo basis is rejected before the domain call |
| P2P-06 | Repetition of the same request ID/sequence, changed payload, no-op, lost response and journal eviction: no double mutation, no new revision for a no-op |
| P2P-07 | Interrupt the connection after commit, before result; `outcome-unknown`, then reconnect with the same living session and successful status clarification without a second mutation |
| P2P-08 | Document near 32 MiB including permitted assets; several thousand chunks, controlled backpressure, hash equality; reject 32 MiB + 1 without losing the old mirror |
| P2P-09 | Wrong chunk hash/offset, duplicate with other bytes, wrong session, incomplete transfer, invalid document reference: no partial mirror commit, reservation afterwards free |
| P2P-10 | Reconnect with gapped retention: snapshot + catch-up, existing text/code draft remains unchanged. Wrong predecessor hash leads to resynchronization |
| P2P-11 | Fingerprint/transcript deviation, different signature, expired/reused invitation: no document bytes released |
| P2P-12 | Terminate the owner process: guest remains readable, drafts preserved, new writes blocked, local copy possible, no automatic new owner |
| P2P-13 | Revocation/role reduction during queue/upload; late frames and old invitation do not change the new session. Local and main-initiated MCP revocation are checked at the same commit point |
| P2P-14 | Owner: nest close/open barrier against peer/MCP write and save response; no late commit after the checked state. Guest: freeze mirror during save, keep unknown write visible, limit incoming commits; cancel releases only its own token and fetches a valid state |
| P2P-15 | Unreachable direct connection/firewall and suspended timer: limited visible error, no STUN/TURN/relay fallback, no false commit status |
| P2P-16 | Second connection with the same peer identity, more permitted peers/queues/bytes and request flood: limits are enforced; the running owner UI remains controllable |

Two processes on the same machine prove the protocol path, not cross-network reachability. Additionally check two real machines in the LAN and each available Windows/Linux/macOS combination. Browser acceptance uses real `RTCPeerConnection`, separate contexts, and automates only the manual copying/confirmation. Network evidence must also check ICE traffic/selected candidates; a fetch spy alone does not prove the absence of a STUN service. Host and peer-reflexive paths are permitted, relay paths are not. No unproven "works everywhere" statement.

## 12. Open decisions and limits for root release

| Concern | Decision proposal / remaining evidence |
| --- | --- |
| P2P-C01: sync store and Claude work already running | align gateway/barrier types with MCP and Claude, then a one-time store adjustment; keep the domain synchronous. Do not operate current synchronous signatures with invented immediate remote results |
| P2P-C02: fingerprint/mDNS support in Electron | check `getRemoteCertificates`, secure WebCrypto contexts and ICE without servers on the actually installed Electron/Chromium version; decline a missing capability with an explanation, do not switch off security flags |
| P2P-C03: large documents / history | raw data limits are fixed; still measure peak RAM and UI latency from domain clones/history. Snapshot for undo/redo is correct but expensive with 32 MiB documents; do not invent an unproven delta format |
| P2P-C04: global restart on single revocation | confirmed for v1 by root on 17.10.2026; the UI must explain the disconnection of all participants before the decision. Tests for revocation and role reduction remain open |
| P2P-C05: session identity not persistent | no resumption after owner/renderer process loss; confirmed files remain, in-memory history/grants do not. Persistent keys/resumption are separate later contracts, no implicit installation in the operating system keychain |
| P2P-C06: independent fingerprint comparison | the same unconfirmed message path for packets and a mere "looks fine" prove no counter-identity. The UI must enable the full comparison; product texts may not promise absolute security with a short code |
| P2P-C07: guest MCP bridge not yet implemented | peer-bound human/agent scopes are specified; until both grants and the gateway are integrated, explicitly deny guest MCP writes. This is a openly tracked integration gap, not finished agent collaboration |
| P2P-C08: strict wording without STUN | root confirmed on 17.10.2026: no central STUN/TURN services; direct ICE protocol packets are permitted. Network acceptance must check this actual limit |

The API sketches, limits and UX decisions of this document are our own architecture proposals. The linked primary sources document WebRTC/cryptography properties, not the security or successful implementation of this Sketchdraw protocol.

## 13. Automatic P2P extension with Yjs and Trystero

The implemented automatic P2P mode supplements this strict direct contract, but does not replace it. `src/collaboration/transport.ts` forms the shared transport boundary; `automatic.ts` uses `@trystero-p2p/mqtt@0.26.0` for explicitly configured MQTT/WSS signaling endpoints and WebRTC DataChannels. `src/collaboration/crdt.ts` synchronizes Yjs state vectors and validated updates. Trystero is loaded dynamically only when this mode is opened.

The automatic invitation is valid for five minutes and signs room ID, password, invitation ID, role, document/controller/session/permission epoch as well as the visible MQTT and ICE/TURN settings. Room ID and password each have 256 bits of randomness. Before every action, a P-256 handshake checks the Sketchdraw identity and the current grant. Actions bind channel, session, identity, role, grant ID and generation, monotonic sequence, length and SHA-256 to the signature. Viewers may send only sync and awareness.

| Channel | Inbound limit | Meaning |
| --- | ---: | --- |
| `sync` | 256 KiB | Yjs state vector and initial reconciliation |
| `update` | 4 MiB | validated Yjs update |
| `awareness` | 64 KiB | volatile presence data |
| `asset` | 8 MiB | separate asset transfer |

Pending outgoing data is limited to 16 MiB in total. Rejected roles, wrong sessions, unknown identities, repeated sequences, wrong hashes and oversized messages never reach the CRDT controller. The controller additionally checks remote updates in a shadow projection against schema, document binding and domain rules.

The interface requires at least one credential-free `wss://` endpoint and an explicit RTC configuration. There are no built-in public STUN/TURN addresses and no WSS data fallback. WSS runs in the renderer over Chromium's system network path; without real platform testing this yields no promise for PAC, NTLM, Kerberos or manual proxy login. Real broker, proxy, TURN, failure and load tests remain the open release gates in issue #72; the plan for them is in `docs/network-test-plan.md`.

### Participant limit, restart and error behavior (20.10.2026)

- **Participant limit:** A room is a full mesh. The transport accepts by default at most 25 participants including oneself (`AUTOMATIC_DEFAULT_MAX_PARTICIPANTS`); `maxParticipants` allows 2 to 100 (`AUTOMATIC_MAX_PARTICIPANTS_CEILING`). Anyone who wants to join beyond that fails in the handshake with `ROOM_FULL`; existing connections remain untouched. Rationale, measured values and the path to a higher limit are in `docs/network-test-plan.md`.
- **Sequences across restarts:** The sequence per channel starts at the current time in microseconds instead of zero. A newly created transport with the same identity thus remains above its predecessor's sequences and is not rejected as a replay. The wire format does not change.
- **Rejected joins:** A failed handshake (unknown identity, wrong session, full session) sets the state only to `error` as long as no peer is connected. A running session remains `ready`. A peer that passed the handshake on our side but never joined is removed again; a handshake that the other side has already abandoned registers nothing further.
- **Logging:** `src/collaboration`, `src/crdt`, `src/session` and the panel contain no `console.*` (checked automatically). According to the test, signaling publishes only hashed topics and the random peer ID.

## Start a session and join via link (18.10.2026)

The interface no longer has a mode switch: "Start session" creates a room via the automatic P2P transport and shows a link. The manual strict direct path remains available under "Connect manually without server".

- **Link:** `<web app address>#sketchdraw-session=<signed invitation>`. The invitation sits in the URL fragment, which the browser never sends to a server. On opening, the app evaluates the fragment, removes it from the address and joins automatically. The web app address is changeable (default: own page address in the browser, otherwise `DEFAULT_WEB_APP_URL`); the hosted web version must be reachable under this address.
- **Default endpoints:** Two public MQTT brokers (peer discovery only) and one public STUN server, both visible and changeable under "Network and link address". No TURN credentials are built in, and there is no data relay; behind symmetric NAT the connection can fail.
- **Lifetime:** The invitation is valid as long as the session runs, at most 12 hours (`MAX_INVITATION_TTL_MS`). The handshake time deviation remains at five minutes.
- **Document reference:** Whoever joins needs no copy. `bootstrapRoomDocument` requests the complete state with an empty state vector, collects updates until a valid document results, and checks the document ID of the invitation. Afterwards the store replaces the open document (query on unsaved work) and binds the transport to this document.
- **Authority:** Incoming Yjs updates run via `DocumentAuthority.applyExternalUpdate`; direct controller changes continue to lead to `AUTHORITY_DIVERGED`.
- **CSP:** `connect-src` allows `wss:` (signaling), `worker-src` allows `blob:` (Trystero). The adapter accepts only credential-free `wss://` endpoints.
- **Binary data received:** Trystero delivers `Uint8Array`; the transport accepts `ArrayBuffer` and `ArrayBufferView`.
- **Test (historical):** `tests/ui/session-network.spec.ts` tested up to #162 two browsers via the public brokers. With [ADR 0007](decisions/0007-app-link-and-session-relay-helper.md) this WebRTC path no longer has an interface; the test has been removed. Not tested: corporate proxies, TURN, load, viewer enforcement in the guest browser.

## Connection path of a session: direct or relay (#300)

Applies to sessions with link and PIN (`hyperdht-relay`). Decision: [ADR 0010](decisions/0010-session-route-cloudflare-relay.md). Implementation: `src/collaboration/hdht/cloud-relay.ts`, `relay/hub.mjs`, `relay/cloudflare/`.

- **The invitation carries the path.** `d` (direct key) set, `r` empty: direct path (HyperDHT, helper). `r` set, `d` empty: relay path – the guest opens exclusively the WebSocket connection to `r` and starts neither DHT nor helper. Both set occurs only via the development key and behaves as before (direct first, relay as second attempt).
- **Room address:** `<Relay>/v1/<topic>` with `topic = SHA-256("sketchdraw-relay-topic-v1\0" ‖ host key)` (hex, 64 characters). `wss://` is mandatory, `ws://` only for loopback; no credentials, query or fragment (`checkedRelayUrl`).
- **Protocol unchanged:** `sketchdraw-relay.v1` – `host`/`challenge`/`proof`/`ready`, `guest`/`ready`/`guest-join`/`guest-leave`, binary records with a 16-byte guest identifier on the host side. New: a hub with `acceptTopic` closes joins for foreign topics with 1008 `bad-topic`; a host with WebSocket registration sends `{t:'ping'}` every 20 s (response `{t:'pong'}`), because a worker cannot ping itself.
- **Multiple participants:** Star via the host as on the direct path; up to 24 guests per room.
- **Testing:** `tests/unit/collaboration/hdht/cloud-relay.spec.ts`, `cloudflare-worker.spec.ts` (real Workers runtime, local), `tests/ui/session-route.spec.ts`. Not tested: operation in the Cloudflare network, corporate proxies.

## Presence in the session and reconnecting (#222)

Applies to sessions with link and PIN (`hyperdht-relay`). Implementation: `src/collaboration/presence.ts`, `src/collaboration/hdht/session.ts`.

- **The host writes the participant list.** Guests reach only the host (star). Therefore presence does not run via Yjs awareness, but as a small JSON protocol on the channel `awareness`. A guest speaks only for itself; the host assigns ID, color and state of each entry.
- **Guest → host:** `{t:'hello', key, name}` (128-bit secret of the guest for this participation, name at most 40 characters), `{t:'cursor', p, x, y}` (page and document coordinates, `p: null` when the pointer leaves the area), `{t:'bye'}` (deliberate leaving). At most 512 bytes.
- **Host → guest:** `{t:'roster', you, members:[{id, name, number, role, color, state}]}` and `{t:'cursors', c:[{id, p, x, y}]}`. At most 32 KiB.
- **Visible viewport (#223):** `{t:'view', p, x, y, w, h}` from the guest (page and rectangle in document coordinates, `p: null` withdraws it) and `{t:'views', v:[{id, p, x, y, w, h}]}` from the host, at most every 100 ms. Whoever follows a person fits that person's rectangle into their own window and switches to their page. Following is pure view: no rights, no document change. Whoever follows itself reports no own viewport (`p: null`) – otherwise two people following each other would zoom each other out. Own moving, zooming, a page change or Esc end following.
- **Limits:** Pointers are sent at most every 80 ms and passed on in bundled form. The host accepts at most 40 messages per second per connection. Faulty, too large or too frequent messages are discarded and disconnect no one; names are stripped of control and direction characters on both sides.
- **Interruption:** If a guest's connection drops, its entry remains as `reconnecting` for five minutes (`PRESENCE_RECONNECT_WINDOW_MS`). If it reconnects with the same `key`, it keeps entry, number and color. A `bye` or removal by the host deletes the entry immediately.
- **Guest reconnecting:** After an abort, the guest tries for five minutes to rejoin (`HDHT_RECONNECT_WINDOW_MS`, previously eight attempts in about 50 seconds), then `CONNECTION_LOST`. The window begins with the end of the last connection that lasted at least 30 seconds; shorter connections open no new window. A PIN waiting time demanded by the host is waited out completely. During this time the guest is read-only.
- **Removing and ending:** `kick` sends `KICKED`, closing the session `SESSION_ENDED`; both are final for the guest and reported to it separately. Removal is not a block: guests are anonymous, whoever knows link and PIN can join again. A new PIN prevents this, but also interrupts the automatic reconnection of the remaining guests, because it uses the PIN entered previously.
- **Not tested:** behavior with more than a few participants over real relay helpers (bandwidth of the pointers) and reconnecting over a real network change; both are evidenced only with test doubles or a local relay.

## Pages in the shared state (schema v2)

With ADR 0006, `pages` (JSON register per page plus ranking `pagesOrder`) and `pageId` of each element belong to the CRDT state; `CRDT_SCHEMA_VERSION` is 2 and `documentSchemaVersion` 2. A peer with an older schema fails when reading with `CRDT_SCHEMA_VERSION_UNSUPPORTED` and receives no document data. The active page is local per participant. Repair after simultaneous changes (deterministic on every replica): if every page is missing, `page:1` is created; elements of a deleted page move to the first page; `parentId`, connector endpoints and comment `pageId` that point to another or deleted page are resolved. If a peer deletes a page that another is viewing, that person's view switches to the nearest page.
