# Fable 5.2 / high – independent ticket review

Actual tool: Claude Code 2.1.323, read-only. Original report; Codex cross-check separate.

# Ticket acceptance review 13.11.2026: #176, #177, #178, #122

**Short summary:** None of the four tickets is ready for closure today. #177 and #122 depend only on evidence still missing, #176 has two material remaining gaps on the document change, #178 has not been started.

**Limit of evidence:** Everything here is pure source reading of the working tree (40 read/search steps); nothing was executed. Findings are hypotheses for Codex. I could not run the Graphify CLI (no shell tool); the report contained nothing on the symbols.

Not read:
- `src/mcp/guide.ts`, `src/agent-access/errors.ts`, `types.ts`, `renderer-session.ts`
- the host side of the rotation in `electron/`
- `backend.spec.ts` and `agent-commands.spec.ts`
- the function bodies of `scripts/release.mjs`
- the section "Agent ergonomics" in `docs/contracts-mcp.md`

## Findings

### F1 – Medium (#176, finding 4): A waiting write call can land in the new document
- **Location:** `src/mcp/tooling.ts:61-70`, `src/mcp/server.ts:37`.
- **Failure pattern:** `acknowledged` is checked only when the call leaves the queue, not when it arrives. A read that in the meantime succeeds on the new document sets `acknowledged = B`; a previously sent, waiting write call without `documentId` then passes the check.
- **Reproduction (unit):** Couple Limiter(2) and Requester as in `server.ts:37`. First read on A, then switch `connect` to B. In the same tick send two reads and one write call (`expectedRevision: 0`, without `documentId`). Expected `SESSION_CHANGED`, actually sent to B.
- **Real condition:** Parallel batch with a write call behind at least two to three reads, and the revisions match. This is plausible on the first write, because both documents start at 0. Rare, but the human cannot undo the change (finding 7).
- **Smallest correction:** Make `documentId` in `mcpWrite` (`src/agent-access/schema.ts:71`) mandatory; `parseMcpOperationInput` then returns `DOCUMENT_MISMATCH`. Alternatively, record `acknowledged` on arrival before the limiter.

### F2 – Low to medium (#176): First write call after adapter restart is unchecked
- **Location:** `src/mcp/tooling.ts:59-66`; tested as intended in `tests/unit/mcp/tooling.spec.ts:139`.
- **Failure pattern:** If the client restarts the adapter in the middle of a conversation, `acknowledged` is empty. A write call with a remembered revision and without `documentId` then goes to the document that is currently open.
- **Contradiction:** `docs/concerns.md:289` says "no silent carrying over".
- **Correction:** As F1 (mandatory field), or reword the line as an accepted residual risk.

### F3 – Medium (#176, finding 5): Parallel reconnections tear each other down
- **Location:** `src/mcp/server.ts:20-24`, `src/mcp/client.ts:40`.
- **Failure pattern:** After a rotation, two active calls fail and both call `getClient(true)`. The second closes the connection the first has just established.
- **Consequence:** A read ends with `ACCESS_REVOKED` although the app is running; `SKILL.md:69` then lets the agent ask the user. If it hits a write call (same document after app restart), `OUTCOME_UNKNOWN` comes up although the frame may already have been sent.
- **Repetition not deduplicated:** The journal is attached to the grant (`src/agent-access/renderer-handler.ts:43`). A repetition with the same `commandId` is therefore executed again; only `expectedRevision` protects.
- **Reproduction:** Built app, read once, change document, call two or more read tools in parallel. Expected: exactly one fails.
- **Smallest correction:** Reconnect only if the cached connection is still the failed one.
- **Coupling:** This tear-down currently hides F1 for small batches. Fixing F3 alone makes F1 easier to trigger, so correct both together.

### F4 – Low to medium (#176, criterion 4): Skill delivery checked only on the configuration
- **Location:** `tests/unit/release.test.mjs:191-192` checks only `electron-builder.json`. `scripts/release-installer-smoke.mjs:137-141` checks `app.asar` and `dist-mcp`, but not `resources/skills/sketchdraw-desktop/SKILL.md`.
- **Gap:** `docs/concerns.md:294` requires the check on the actually produced package.
- **Smallest correction:** Add existence and hash equality in `smokeInstalledApp`, or list a `--dir` package once and document it in the ticket.
- **Correctly documented:** v0.1.3 does not contain the skill (`docs/agent-integration.md:66`).

### F5 – Low (#176): Non-domain rejections appear as `VALIDATION_FAILED`
- **Location:** `src/agent-access/renderer-handler.ts:146-151`.
- **Failure pattern:** `TRANSITION_PENDING`, `SEQUENCE_GAP` and `HISTORY_*` are mapped to `VALIDATION_FAILED`. The second run finds nothing, the agent reads "command is wrong" (`SKILL.md:64`), and the `commandId` is used up. This concerns in particular write attempts during a document-change dialog.
- **Correction:** Map `TRANSITION_PENDING` to `BUSY`, or with empty `issues` name the original code.
- **Validation side effect:** The second run (`src/agent-access/agent-commands.ts:125-131`) lies behind `check()` and does not commit, as far as `applyCommand` is pure. Codex has to prove this by test.

### F6 – Low (#176): Pre-check works on the current instead of the expected state
- **Location:** `src/agent-access/renderer-handler.ts:136-143`, `src/agent-access/agent-commands.ts:117-118`.
- **Failure pattern:** With an outdated revision, `UNKNOWN_CONNECTOR_TARGET` can come instead of `REVISION_CONFLICT`.
- **Second case:** In the `batch` consisting of a move and a new connection, the route is computed from the old position. I did not check whether the domain updates it.

### F7 – Low (#176): Limiter can briefly admit three calls
- **Location:** `src/mcp/tooling.ts:35-41`.
- **Failure pattern:** `release` counts down and then wakes a waiter. A call in between takes the slot, and `src/mcp/client.ts:59` answers with `BUSY`. Theoretical, not reproduced.
- **Correction:** Hand the slot to the waiter without counting down.

### F8 – Low (#176, finding 1 against 8): Read results appear twice in the response
- **Location:** `src/mcp/tooling.ts:13-16`.
- **Failure pattern:** Clients that pass on both text and `structuredContent` pay the doubled context.
- **Correction:** Add to the line MCP-176-08 in `docs/concerns.md`.

### F9 – Low (#177): Catalog fallback guesses the first page
- **Location:** `src/catalog/index.ts:1171`; the domain refuses to guess when there are several pages (`src/domain/commands.ts:198-212`).
- **Assessment:** No effect today, because the only caller passes the active page (`src/renderer/state/whiteboard.ts:2091`). The ticket explicitly requested the fallback.
- **Correction:** Note it in the contract as a deliberate deviation; no blocker.

## Closing assessment

### #176 – not ready for closure
- **Fulfilled in the working tree, but uncommitted:** Criterion 1 (decisions MCP-176-01 to -09, `docs/concerns.md:280-294`) and criterion 4 (`extraResources`, documentation, configuration test).
- **Finding 4:** The normal case is fixed. However, F1 and F2 contradict the wording of decision MCP-176-04. Either fix (I recommend the mandatory field `documentId` together with F3) or explicitly record as residual risk.
- **Needed before closure:** Commit, CI on this state, package evidence for the skill (F4).
- **Scope of the CI:** Run 43388981883 covers `8df3006`, not the local changes.

### #177 – Fix correct after reading, evidence missing
- **Fix:** `state.activePageId` is passed synchronously with `state.document`. `onActivePage` remains equivalent in effect; the batch yields one commit and one undo step.
- **Tests:** `tests/unit/renderer/whiteboard.spec.ts:47-66` and `tests/unit/catalog/catalog.test.ts:197-224` hit the failure case.
- **Test gaps (not blocking):** Revision exactly +1 and no error message are not checked; drop into a container on page 2 is missing.
- **Open:** Whether `pageId` is among the allowed request keys is decided by the test run (I did not find the definition).
- **Checked:** Preview paths use only `delete`/`update` and are not affected.
- **Needed before closure:** Test run by Codex, commit on `main`, CI, live acceptance in a freshly started Electron instance, criterion 5 in GitHub.

### #178 – open, no evidence
- **Status:** No comments, all five criteria open. This review replaces none of them.
- **Prerequisite:** #177 must be committed and the instance running in a rebuilt state.
- **Risk when publishing:** The working tree contains foreign uncommitted changes (relay, plugin service, ProfileDialog). Commit selectively and record HEAD before and after.
- **Evidence:** Jira key, `pageId` of the inserted component in the saved file, undo live, no tokens in logs or screenshots.

### #122 – closable as soon as Codex's asset check is available
- **Workflow:** The structure is coherent. All jobs build `commit_sha` from the preflight (`.github/workflows/release.yml:94,203`), only the publish job has write permission, and it checks exactly three assets and uploaded bytes.
- **Evidence expires:** Smoke JSON and manifests are only Actions artifacts with seven days of retention (`release.yml:170-186`). Store hashes and smoke result permanently in the issue or repo now.
- **Independence:** The comparison of public asset against manifest from the same run proves upload integrity. Check format and architecture with foreign tools (`file`, `lipo`, `dpkg-deb`).
- **Signing:** Document the status (`electron-builder.json:55`, signing optional).
- **Separate revisions:** Run 43282773347 proves script and workflow on `c45e892`. Later `main` changes, such as the listing-lag branch in `scripts/release.mjs:1462-1469` and the skill, are proven only by unit tests. Clarify the difference with `git log c45e892..main -- scripts/release.mjs .github/workflows/release.yml`.
- **Ticket body outdated:** It names `e3b91bc` and run 39165632342; the ticks for criteria 2 and 4 refer to a different revision. Update before closing, plus criterion 1 (#126/#127) and ledger/Graphify.
- **Clean up:** Mention the temporary branch `codex/ci-retry-c45e892` and the reserved tag `v0.1.2` in the closure.
