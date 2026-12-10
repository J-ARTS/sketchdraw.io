# MCP and skill: practical test and improvement

Issue #176, Claude Code, 13.11.2026. The user's assignment: check whether MCP and the skill work, assess the implementation, implement the improvements and test with Sonnet subagents.

## Initial finding

Checked against the built desktop app (`0d50898`, Linux, xvfb, unprivileged, sandbox active) with the official SDK client.

| No. | Failure case | Impact |
| --- | --- | --- |
| 1 | Read results were only in `structuredContent`; the text block was a placeholder. | Clients that pass only the text to their model received no data. |
| 2 | The schema of `command` was empty; rejections always read "Change was rejected by the shared document authority." | Seven of nine plausible commands failed without a hint. The domain issues were lost in the catch branch of `src/session/authority.ts`. |
| 3 | Four read tools and two write tools each had the same description text; no server instructions. | No basis for choosing the tool. |
| 4 | The adapter reconnected after a document change and also resent write calls; revisions start at 0 per document. | A rename with `expectedRevision: 0` landed in the newly opened document. |
| 5 | More than two simultaneous calls ended with `BUSY`. | Four of six parallel reads failed. |
| 6 | Connections required complete geometry. | The most common task with architecture diagrams could only be solved with calculation work. |
| 7 | Agent changes cannot be undone by the human (CL-03, intended). | No protection against a faulty `apply_code`. Fixed, see addendum. |
| 8 | 300 elements: `read_document` 93,481 characters, `read_code` 83,649 characters; no filter. | High context consumption. Open. |

Skill: formally valid, but not in any skill directory of a client and not in the installer; without a command catalog, element fields and a connection recipe.

## Implementation

Contract: section "Agent ergonomics" in `docs/contracts-mcp.md`. `DocumentAuthority`, `WriteOutcome`, host and authentication are unchanged.

- `src/mcp/tooling.ts`: result as JSON in the text block, queue, write lock after document change.
- `src/mcp/guide.ts`: server instructions and a separate description for each tool.
- `src/agent-access/schema.ts`: flat, described schema for `command` without unions.
- `src/agent-access/agent-commands.ts`: completion of lean `add` elements via `createElement`, computed connection geometry, explanation of a rejection via a trial run of `applyCommand`.
- `src/agent-access/renderer-handler.ts`: integration; search hits name `fromElementId`/`toElementId`; analysis lists pages with ID and no longer reports a missing label for connections and paths.
- `src/codec/index.ts`: header messages name `sketchdraw 2`.
- `skills/sketchdraw-desktop/SKILL.md`: rewritten.

Deviations that Codex should assess:

1. Simple shapes of an agent receive centered text. The code path keeps `SCRIPT_V1_DEFAULT_STYLE` (left-aligned), the interface draws centered; thus there are still different default styles.
2. The explanation of a rejection applies the command a second time without commit. This only costs time in the error case, but is a second evaluation alongside the authority.
3. A rejected call also uses up its `commandId` (journal unchanged). The message now says so; the behavior was not changed.
4. The change lies in the interfaces area (regularly Antigravity) and was implemented on user instruction by Claude Code; an independent review is pending.

## Test with subagents

Five subagents (model Sonnet 5.5) worked against running instances of the built app. A temporary bridge (not checked in) passed on to them only what an MCP client shows its model: server instructions, tool list with schemas and the text block of each response. Source code and documentation were forbidden to them; one subagent was additionally allowed to read the skill. Each result was then checked independently against the document state of the app, partly by screenshot, not adopted from the report.

| Subagent | Task | Calls / errors | Verified result |
| --- | --- | --- | --- |
| Blind, rebuild | Architecture diagram with container, four boxes, database, four connections, note; then recolor, rename, move | 4 / 0 | All eleven elements correct, all connections bound. |
| With skill, edit | Ten changes to an existing diagram, including deletion with connection, second page, atomic double change, provoked revision conflict | 12 / 1 (provoked) | All changes present, untouched elements unchanged, no loose connection. |
| Blind, disturbances | Concurrent user change, repetition, document change, eight parallel reads, faulty inputs, text with an embedded instruction | 30 / 10 (all provoked) | No write access in the wrong document; eight of eight parallel reads successful; every error message named the cause. |
| Blind, code and size | Changes only via diagram code; second page with 30 boxes and 25 connections; search and coloring | 13 / 2 | 55 elements in one call; exactly eleven boxes colored. One connection in the code succeeded only with manually calculated geometry. |
| Blind, confirmation of final state | Process with two pages, deletion with connections without full read, repetition, document change | 18 / 7 | Task solved; four errors traced back to two gaps (see below), one was provoked. |

Adopted from the reports: connection ends in search hits, own text for a repetition, default sizes and page rule in instructions and schema, page list in the analysis, clearer message for a used `commandId`, note that the code path does not calculate connections. The two gaps of the confirmation run (page ID not findable, used `commandId` after rejection) were subsequently fixed; this final state is proven by unit and integration tests, but not by a further subagent run.

Not adopted and open: IDs of the created elements in the write result, page and field filters for large documents, a uniform form for schema errors of the SDK layer, meaning of `retryable`. (Calculated connections in the code path: see addendum.)

## Addendum: open points 7, code connections and skill in the installer

Implemented on the user's request the same day.

- **Undo by the user.** Failure case: Ctrl+Z after an agent change had no effect; a faulty `apply_code` could not be taken back. Solution: `ActorBindingOptions.historyActorId` (only for `source: 'agent'`); the renderer binds local agents to the user's actor, the authority records their changes in that user's history. Peers cannot name a foreign history; CL-03 continues to apply to them unchanged. Consequence: an agent change, like any new change, clears the user's redo stack, and one agent call is exactly one undo step. This is a change in `src/session` and belongs in Codex's review.
- **Connections in the diagram code.** `parseDiagram` computes a `connector` line with both ends and without `points`, like the command path; the calculation now lies in `src/domain/connectors.ts` (`routeBoundConnector`). This also applies to the app's code panel.
- **Skill in the installer.** `extraResources` places `skills/**/SKILL.md` next to `app.asar`; the installer smoke checks existence and hash; the adapter names the found path at the end of the server instructions.

Checked: unit tests for the authority (shared history, rejection for peers and other sources), handler and parser; `tests/electron/agent-product.spec.ts` presses Ctrl+Z in the real app after an agent change, restores it and inserts a connection as a code line. A local package build up to the unpacked Linux directory contained `resources/skills/sketchdraw-desktop/SKILL.md`; the complete installer build and the installer smoke run only in the next release. A further Sonnet subagent (blind, 13 calls, one provoked error) wrote the connection line in the first attempt only with `from`/`to` and, after two simulated Ctrl+Z of the user, found that first the code change and then the whole first batch call had been taken back; the document state in the app confirmed this. Its note that an undo increases the revision and removes an entire call is now in the instructions and the skill.

## Checks

Cloud Linux, Node 22, state before the commit.

- `npm run typecheck`: passed.
- `npx vitest run`: 892 of 892 in 103 files; of these 44 in `tests/unit/mcp` and `tests/unit/mcp-review-boundaries.spec.ts` (new: `agent-commands.spec.ts`, `tooling.spec.ts`, three cases in `backend.spec.ts` via real host, renderer handler and built stdio adapter).
- `node --test tests/unit/*.test.mjs`: 69 of 69.
- `npx playwright test --project=electron` (xvfb, unprivileged, sandbox active): 11 of 11.
- `npx playwright test --project=ui`: 189 of 190 on the state before the last text changes; the one failure (`whiteboard.spec.ts`, rendering of all basic shapes) occurred while an app instance with a subagent ran in parallel, and passed in a single run (15 of 15). On the final state only `agent-access.spec.ts` (2 of 2) ran from this; the complete suite runs in CI.
- Not checked: real clients (Claude Code, Codex, Antigravity), Windows and macOS by hand, runtime costs. Time, tokens and costs of the subagents: unknown apart from the token counts reported by the tool per run (around 93,000 to 101,000).
- Addendum (state after the three additions): `npx vitest run` 898 of 898 in 103 files, `node --test` 69 of 69, Electron 11 of 11. Complete UI suite 189 of 190; the failure (`comments-tasks.spec.ts`, comments with pins) passed in a single run with and without the changes (5 of 5). In both complete runs of this day, a different test failed each time, with a run time of around 9.5 minutes; the CI on three platforms is authoritative.
