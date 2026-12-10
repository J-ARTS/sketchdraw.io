# Independent review of the P2P and session contracts

Status: 17.10.2026. Issues [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6), [#14](https://github.com/J-ARTS/de.sketchdraw.io/issues/14). Reviewer: internal **Codex** subagent `domain_review`; no Claude Code/Antigravity contribution.

Checked: [P2P contract](../contracts-p2p.md), [MCP contract including adopted additions](../contracts-mcp.md), [Codex MCP review MC-01–MC-06](codex-mcp-contract-review.md), [ADR 0002](../decisions/0002-direct-peer-session-order.md) and the existing public domain APIs in `src/domain/types.ts`/`controller.ts`. Graphify was queried before the targeted file check; the current files were authoritative.

**Result:** The shared session authority is compatible with the synchronous controller and the adopted MCP rules. A concrete lifecycle connection must be added before its peer integration. No further blocking contradictions found in the limited review scope. This is an architecture review, not a passed network, cryptography, platform or product run.

## PP-01 — P2: Peer journals cannot be released after session end via the public authority API

**Places in the checked state:** `docs/contracts-p2p.md:117–160` (binding/authority API), `:167` (retention and limits), `:173` (same authority after peer revocation), `:375` (high-water marks), `:400–402` (end of the whole peer session).

The authority manages peer scopes and their deduplication. Old journals may only be dropped after the irrevocable end of the **entire peer session**. `ActorBindingOptions` however contains no peer session assignment, and `DocumentAuthority` offers only `revokeBinding(bindingId)`, no completion call for the retention group. The collaboration adapter is supposed to import from `src/session` without an import cycle; the authority therefore cannot itself observe the closing of a collaboration session.

**Concrete counterexample:** Four guests each use their human and seven agent scopes: 32 peer bindings. An explicitly confirmed peer revocation ends the whole peer session according to v1; the local controller and local MCP grants should remain. Afterwards four new guests are invited with the same eight scopes. If the authority keeps the old journals, it reaches the 40-peer-scope limit after only eight new bindings. If it deletes the journals on every individual `revokeBinding`, the contractually required proof of the overall end is missing. Creating a new controller merely to release storage would additionally interrupt local history/grants unnecessarily.

### Smallest proposed addition

Only an assignment at the existing binding and a trusted completion call; no new controller, no new wire message and no additional product mode:

```ts
export interface ActorBindingOptions {
  // Existing fields remain unchanged.
  peerSessionId?: string;
  // Required exactly when source === 'peer'.
  // The active OwnerSession's sessionId, supplied by trusted composition.
}

export interface DocumentAuthority {
  // Existing members remain unchanged.
  finalizePeerSession(peerSessionId: string): void;
}
```

Proposed binding semantics:

1. `peerSessionId` is validated at `bindActor` and bound internally, immutably. It is required for `source: 'peer'` and forbidden for local human/code/import/agent bindings. The collaboration adapter passes its confirmed owner session ID; the field does not come from a free peer intent.
2. The collaboration adapter irrevocably ends the entire associated peer session before `finalizePeerSession`: no new invitations or scopes of this session, no new valid channel/grant bindings, all affected bindings revoked synchronously. Only this trusted call confirms to the authority the permitted retention release. It is not a method on a gateway and is not made accessible via IPC/MCP/peer payloads.
3. The authority accepts completion only if **all** bindings belonging to the group are already revoked and no queue/commit work of this group that is not yet locally completed exists. Otherwise `SessionAccessError('BUSY')`; no partial release. The waiting does not depend on remote ACKs. Local terminal results that already exist may be released after the irrevocable session end.
4. Successful completion removes exclusively the associated journals, original payloads and high-water marks from the retention/binding budgets. Local bindings, local MCP grant journals, controller revision, document and domain history remain unchanged. A repeated completion of the same already completed group has no effect.
5. Old gateway/source objects remain permanently locked independently of deleted journal data. Missing journal/binding entries are no permission for re-registration. A hash/signature preparation that finishes late may neither recreate the scope nor commit. A new peer session receives new session/scope IDs; an old request is not carried into its namespace.

This supplements exclusively the retention limit already adopted in the contract. Ending whole peer sessions on individual revocation is an already made v1 decision and is not questioned again by this review.

**Required evidence after implementation:**

- Create 32 peer scopes plus local human/MCP bindings; revoke/finalize the entire peer session; again create 32 peer scopes on the same authority. No artificial `BUSY` caused by the old journals.
- Refuse completion while a binding is still active, without partially deleting journals. Refuse completion during locally unresolved work, or terminalize that work beforehand according to the existing revocation contract.
- After completion, use old gateway objects, sources, request IDs and late-finishing preparations: no new document data and no mutation.
- Local MCP bindings keep their grant; document revision and existing local history remain. A session finalization is itself no document mutation.

## Confirmed consistency points

- **One commit path:** The existing controller can be taken over exclusively. `dispatch` remains synchronous; immediately before it the authority can perform its grant/session/CAS checks. The subsequent signing uses the captured result snapshot. A lost response path is not presented as a rollback.
- **Undo/Redo:** The existing domain methods have no revision parameter. The explicitly synchronous gateway CAS check directly before them closes this gap without requiring a domain API change. Guest mirrors do not perform competing local undo.
- **MCP and lifecycle:** The adopted MC-01–MC-04 rules are taken over: local lock before asynchronous revocation, barrier until the actual closing, new epoch with every controller re-creation, and pending deduplication before the first `await`.
- **Separated limits:** A peer revocation ends the peer session according to the adopted v1 policy; it requires neither a new local controller nor the discarding of local MCP grants. Exactly for this reason the retention cleanup needs the small explicit limit above.

## Check scope and handover

No product files were changed, no tests of the not yet existing session implementation were run, and no GitHub/graph write operations were performed. The counterexamples are walkthroughs of the contracts, not claimed runtime reproductions. WebRTC/crypto basic assumptions were not independently verified again in this assignment; the already named real two-client/platform tests remain required.

Root decides on PP-01 and adopts the released API into the contract. Thereafter, from this targeted review, the limited implementation of `src/session` is releasable; guest MCP connection and renderer conversion remain the already documented separate integration assignments.
