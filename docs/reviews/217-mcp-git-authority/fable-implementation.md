# #217 – Authority after Git/file replacement: implementation report

- Ticket: #217 (blocks the acceptance of #210). Run: session `64f445c3-ea0d-4cab-9925-03e9d2364df9`.
- Tool: Claude Code, model `claude-fable-5-2` (requested: high). Time, tokens, cost: unknown.
- Working directory: only `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`.
- Not done: commit/push, GitHub, ledger/Graphify, native tests, real app, real tenant, subagents.

## Summary

The cause has been reproduced and fixed in `src/crdt/persistence.ts`. The cache now follows only the controller and never writes into it any more. Unit regressions, typecheck and build are green. The native test is prepared, but **not run**; acceptance in the real app is still outstanding.

## Reproduction (before the fix)

`npx vitest run --config vitest.config.ts tests/unit/renderer/document-cache.spec.ts` against the unchanged code:

- After the Git replacement with the same document ID, the controller held the **old** state from the cache (title `Local`, both old elements), revision 1 instead of 0. The Git state had been completely overwritten.
- `SessionAccessError: AUTHORITY_DIVERGED` (`src/session/authority.ts:115`), also from `store.dispose()`.
- MCP: `AgentAccessError: Application rejected access change.` (`electron/agent-access/host.ts:80`) when registering the new session.
- Writing afterwards was ineffective (`setTitle` changed nothing).

Control run of the finished tests against `git show HEAD:src/crdt/persistence.ts` (file briefly reset, then restored): **5 failed, 19 passed** (`/tmp/sketchdraw-217-fable-before.json`). Failed: Git replacement, writing after replacement, "older cache version is replaced", "open file despite cache of an earlier run" and the teardown test (timeout 5 s: `destroy()` never returned).

Important for classification: which of two independent CRDT states wins a merge depends on the random Yjs client IDs. The error therefore occurred per replacement only in about half of the cases. The tests therefore repeat the replacement (6 rounds); individual tests may by chance pass against the old code.

## Cause

1. `managedController` attaches `attachIndexedDbPersistence` under `document:<id>` and creates the authority immediately.
2. The old persistence read the cache and applied it via `controller.applyRemoteUpdate` directly, bypassing the authority. In addition, `y-indexeddb` was bound live to `controller.ydoc`; on binding and at every compaction (from 500 updates) it writes everything from the database into the bound document.
3. Every installation (`install`) creates with `createCrdtController(document)` a new, independent CRDT line. The cache of the same ID contains the previous line. Merging two lines is not a restoration, but replaces keys depending on the client ID with old or new values.
4. Consequence: unannounced controller change → `AUTHORITY_DIVERGED` → authority stopped → MCP registration rejected, closing answers `cancel`.

This affected not only Git: reopening the same file after a restart also ran into the same path.

## Chosen semantics

**The controller is the truth, the cache follows it. Nothing from the cache flows into a controller.**

- `attachIndexedDbPersistence(controller, key)`: discards an older state under the key and writes the controller's state into it. No import. Thus a file that is open, reopened or replaced by Git remains exactly as loaded, and the authority sees no foreign change.
- `createPersistedCrdtController(key, fallback)` remains the explicit restoration path: it builds the controller **from** the cache (same line) and then leaves the cache in place. Behaviour and existing test unchanged.
- Technically, `y-indexeddb` now binds to a copy of the CRDT state that follows the controller via `updateV2`, never to `controller.ydoc`. The return path is thereby structurally excluded, even if a second connection (second window, same ID) writes into the same database. Only "empty the database and bind directly" would have left the return path open during binding and compaction.
- Teardown: `destroy()` ends the flow immediately (synchronously), subsequently reports nothing more to the controller, and returns even if the controller has already been destroyed or the database is still blocked. If only the controller is destroyed, the cache closes itself.

Why no waiting for `persistence.ready` before the authority and no retries: since nothing flows back from the cache any more, there is no order dependency. MCP and closing work without changes to `renderer-session.ts`, `WorkspacePage.vue`, `authority.ts` or the quit gates.

Unsaved changes: the protection against them is unchanged before `install` (dialog „ungespeichert“ (unsaved), no automatic reloading of drafts). In the product, nothing read the cache apart from the faulty import so far; `createPersistedCrdtController` has no caller in the product code.

## Changed files

| File | Change |
| --- | --- |
| `src/crdt/persistence.ts` | One-way cache (`mirrorToCache`), no import, robust teardown; restoration keeps the cache |
| `src/crdt/types.ts` | Comments only on `CrdtPersistenceHandle` |
| `src/renderer/state/whiteboard.ts` | One comment line in `managedController`, no logic change |
| `tests/unit/crdt.spec.ts` | 5 new tests "cache of a controller in use" |
| `tests/unit/renderer/document-cache.spec.ts` | New, 5 tests across store, authority, MCP and closing |
| `tests/electron/confluence-live.spec.ts` | New native test for #217 appended, **not run** |

Unchanged (hash equal to `source-before.json`): `src/agent-access/renderer-session.ts`, `WorkspacePage.vue`, `src/session/authority.ts`, `electron/main.ts`, `tests/electron/confluence-fixture.ts`.

## Tests

New in `document-cache.spec.ts` (real store with own controller, `fake-indexeddb`, real `createAgentHost` and `connectAgent` as in `renderer-session.spec.ts`; no discovery runtime file):

- Git replacement with the same ID, 6 rounds: document exactly equal to the file, revision 0, authority readable, no error notice, close request answered with `close`.
- Writing after the replacement; the state is then restorable via `createPersistedCrdtController`.
- MCP, 6 rounds: old grant `ACCESS_DENIED`, new grant reads exactly the Git state (revision 0) and writes.
- Opening a file even though the cache holds unsaved changes from an earlier run, 6 rounds.
- Quick replacements without waiting and document change: no cross-talk; cache holds the last version.

New in `crdt.spec.ts`: an older cache version is replaced rather than mixed (with authority, 6 rounds); changes before and after "ready", including undo/redo, land in the cache; teardown at six points in time without late notices; a detached, still living controller no longer writes into the cache; foreign state in the same database never reaches the controller (4 rounds).

## Commands run (after the fix)

| Command | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npx vitest run --config vitest.config.ts tests/unit/crdt.spec.ts tests/unit/renderer/document-cache.spec.ts` | 24/24, four times in a row |
| the same plus `tests/unit/crdt`, `renderer/{whiteboard,plugin-store,room-adopt,room-connection,room-permissions,guest-store,confluence-live-store}.spec.ts`, `mcp/renderer-session.spec.ts`, `mcp-review-boundaries.spec.ts`, `tests/unit/session`, `tests/unit/collaboration` | 43 files, 427/427 |
| `tests/unit/desktop-review.spec.ts`, `desktop-security.spec.ts`, `tests/unit/mcp`, `domain-review.spec.ts` | 9 files, 69/69 |
| `npm run build` | passed (`dist`, `dist-electron`, `dist-mcp`) |

Not run: complete unit suite, `test:ui`, `test:electron`, Storybook build.

Intermediate errors during the work, all in my tests and fixed: invalid element IDs with spaces, a wait for an already reported "ready", a comparison with `assets` (the agent reads without assets), a direct `dispatch` bypassing the authority, wrong field `tone` instead of `kind` (the check would otherwise have been empty).

## Native test for root (prepared)

`tests/electron/confluence-live.spec.ts`: "the local agent and a normal quit survive file and Git replacements of the open diagram, also after restart (#217)". It uses the existing fixture with its own profile, its own session and its own runtime file (`<root>/agent-runtime/active-v1.json`; the fixture entry point refuses any other path) and the official SDK client via the `clientConfiguration` of this runtime file.

Sequence: draw, save, activate the Git plugin via the UI (automation off), two replacements of the file in place, one real Git replacement (`git pull --ff-only` after a commit from a second clone), each time: canvas shows the file, new grant, agent reads revision 0 with exact width. Then agent writes, save, **normal quit without signal** (`app.quit()`, the process must end by itself), restart, open file, agent reads, another replacement, again normal quit.

Type-checked, but never run. Possible stumbling points: UI texts and selectors are taken from the first test; whether the file watcher reports further changes to the same file after Git's "delete and recreate" is unverified, which is why the Git replacement is at the end of the first run.

## Hashes (SHA-256)

```
727cd5490975d45d8d25e2581290cff0555b19d00e17850256c5d7035c4242fd  src/crdt/persistence.ts
9e42349eb0b38982389ff2256d69608ede90fd9d36333336b7ad9cef7f92525a  src/crdt/types.ts
fa3747dc91839da9cb3e308580c5df5ced12c0bf48472a99e04d50d60421dce6  src/renderer/state/whiteboard.ts
5933ec0308fbd6c57ecb4c939a4a84c234acb60a3417fedc3a174148ee2a0e7c  tests/unit/crdt.spec.ts
cf8aba8df3e59a24854defdec298431955cd86a54007543854dbe42b9bafe5f8  tests/unit/renderer/document-cache.spec.ts
3fe01caec1ee4b8ab603dcbed265c3568c740d34fc6d1cc89f3bdd52980c04a3  tests/electron/confluence-live.spec.ts
1b9f18add79f28467d7cfa5e3bec57334219f45175c9f4093547b0f76fcd76db  src/agent-access/renderer-session.ts (unchanged)
cfdfb294fbdec5e8b3b70a22121e39d22d3f30be7e414d71c47609caa3825d60  src/renderer/design-system/pages/WorkspacePage.vue (unchanged)
fc98a538196537a4cf72b95a303752cb3afb540dc2958f0e2cc3f3d32665ed1d  src/session/authority.ts (unchanged)
dcce42fad5ec3764edc15ce1f95f22460d02cde32385d8b692ae2a464fc1ba0b  electron/main.ts (unchanged)
3477e116ade73304a6d1a6e631a02d77d47077671e668814886b1238bb25cb37  tests/electron/confluence-fixture.ts (unchanged)
38c9998741ae28af2877f2de99155c4e66730b4e6b80813cc65fd8b9d50a2ee5  dist-electron/main.cjs (build of this run)
a4f86f229a0683fa7716766328873807032f704ac637167c1ad4b1d178332169  dist-mcp/server.cjs (build of this run)
```

## Limits and open points

- **No native and no real acceptance.** Only the behaviour in unit tests with `fake-indexeddb` is proven. The behaviour of Chromium's IndexedDB (deletion while the connection is open) is not natively checked.
- **Memory:** The CRDT state lies twice in memory per managed document (controller and cache copy), embedded images included. That is the price for the structurally excluded return path.
- **Second window with the same document ID:** Deleting the database waits until the other connection closes. While it does, the cache of the second window remains in the "loading" state; document, authority and teardown are not affected by this (tested).
- **Behavioural change for rooms:** An adopted room document now replaces the local cache of the same ID. Previously a local cache was mixed into the room document. Guest restrictions and the path without a local controller (`GuestSession`) are unchanged.
- **Unsaved state after crash:** It remains in the cache until a document with the same ID is installed; then the file applies. A recovery dialog does not exist in the product; it would have to read the cache before `install` via `createPersistedCrdtController`.
- **Existing cache in the real profile:** no migration needed; on the next opening the database of the document is replaced.
- Observed, not changed: `store.dispose()` throws `AUTHORITY_DIVERGED` if an authority has already been stopped; `WorkspacePage` still swallows a rejected MCP registration. Both no longer occur in this sequence after the fix. Orphaned cache databases of unnamed documents continue to accumulate as before.
- `docs/architecture.md` (line 76) still describes the cache only as "recovery cache"; the one-way rule so far stands only in the code. Graphify, ledger and ticket are not updated (root).
