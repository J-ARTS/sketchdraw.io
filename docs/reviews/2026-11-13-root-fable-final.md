# Fable 5.2 / high — final MCP source review

Continuation after the documented tool-turn limit; actual result `is_error=false`. Original report, cross-check/tests by Codex separately.

# Final review F1–F7 (#176)

**Verdict:** After source review accepted, no remaining blockers. Two low residual points and one naming correction below. Tests and integration still need to be done separately; I have run nothing; "48 MCP tests green, typecheck green" is your statement.

## Status of the findings

| Finding | Status | Evidence |
|---|---|---|
| F1/F2 `documentId` mandatory | fixed | `schema.ts:71` applies to both write tools. A waiting write call with an old document ends in `DOCUMENT_MISMATCH` (`schema.ts:102`) or `SESSION_CHANGED` (`tooling.ts:70`) before being sent. Tests: `tooling.spec.ts:46,68`, `backend.spec.ts:199`. |
| F3 competing reconnects | main case fixed | `server.ts:25` closes only if the cached connection is still the failed one. Residual case R1. |
| F5 `BUSY` during transition | fixed | `renderer-handler.ts:147,151`, test `mcp-review-boundaries.spec.ts:45`. |
| F6 revision before completion | fixed | Check in `renderer-handler.ts:127` lies before `prepareAgentCommand` (`:137`) and before `parseDiagram`. Test `mcp-review-boundaries.spec.ts:57`. |
| F6 second case move+add | endpoints fixed | `commands.ts:236-248`, test `agent-commands.spec.ts:88`. Residual case R2. |
| F7 limiter | fixed | `tooling.ts:35-38` hands over the slot without counting down; `BUSY` is thrown before the slot is taken. |
| F4 skill in package | not checked | Outside the files read. |

## Remaining points

**R1 – Low: `getClient` closes a foreign fresh connection if the initial setup already failed**
- **Location:** `src/mcp/server.ts:25`, condition `!failed ||`; `failed` remains empty if `connect` itself throws (`tooling.ts:68-69`).
- **Trigger:** Two parallel calls without a cached connection, whose initial setup fails with `ACCESS_DENIED`, while the setup via the runtime file succeeds. This affects an adapter with an outdated grant in the environment variables (`client.ts:26`) after a rotation.
- **Impact:** The second call closes the replacement connection of the first. The first ends with `ACCESS_REVOKED`, a write call with `OUTCOME_UNKNOWN`, although the app is running.
- **Correction:** Replace `(!failed || client === failed)` with `failed !== undefined && client === failed`. A rejected initial setup cleans itself up via `server.ts:33`.
- **Classification:** Derived from reading, not reproduced. `backend.spec.ts:199` covers only the case with an existing connection.

**R2 – Low, cosmetic: anchor choice in the batch from the old position**
- **Location:** `src/agent-access/agent-commands.ts:98-99,117-118`; `known` is not updated by `update` in the same batch.
- **Trigger:** Batch of moving across the target (left to right) and a slim connection without anchor.
- **Impact:** The endpoints sit correctly at the element, but on the averted sides; the route runs around the outside. The document remains valid and editable.
- **Correction:** In `completeCommand` apply numeric `x/y/width/height/rotation` patches of an `update` to `known`. Alternatively note it as a known limit in `docs/concerns.md`.

**R3 – Evidence text:** I did not find a symbol `canonicalizeConnector` in `src/`. Effective is `syncConnectorEndpoints` (`src/domain/geometry.ts:94`, call `commands.ts:240`). Name it so in the ticket and in `concerns.md`.

**Test sharpness (not a blocker):** `backend.spec.ts:216` checks only `isError` for `stale` and `unbound`; checking the expected codes would be more precise.

## Evidence limits

- **Not executed:** tests, typecheck, build and the graphify CLI (no shell tool).
- **Not seen:** the subsequent change of the `BUSY` message when `nextRequestId` is missing. My reading status of `renderer-handler.ts:143` still contained the old text.
- **Read only in excerpts:**
  - `agent-commands.ts`, `commands.ts` (232-248), `guide.ts`, `SKILL.md`
  - `backend.spec.ts` (from line 138), `agent-commands.spec.ts` (up to 104), `mcp-review-boundaries.spec.ts` (up to 75)
- **Not read:** `errors.ts`, `types.ts`, session, gateway and `lifecycleGate`, the host side in `electron/`, the release audit JSON.
- **Not re-checked:** F8, F9, #177, #178, #122.
