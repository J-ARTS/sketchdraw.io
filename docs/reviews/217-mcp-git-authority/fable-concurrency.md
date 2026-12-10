# #217 – Correction: multiple cache holders under one key

- Ticket #217, continuation of the same run (Claude Code, `claude-fable-5-2`, requested: high). Time, tokens, costs: unknown.
- Reference: `docs/reviews/217-mcp-git-authority/concurrency-review.md` (P2, reproduced against persistence SHA `727cd549…`).
- The first report `/tmp/sketchdraw-217-fable-implementation.md` is unchanged. Deviations from it are stated below.
- Not done: native tests, app, UI, tenant, profiles, runtime, GitHub, ledger/Graphify, commit/push, subagents.

## Summary

The finding is correct and has been fixed. Two simultaneously active handles under the same key no longer disturb each other: neither loses its connection, neither reports an error, and recovery delivers the complete state of the handle that wrote last. Nothing from the cache still reaches a controller. Unit tests, typecheck and build are green; nothing has run natively.

## Finding confirmed, regression archived

My statement in the first report ("the second window remains in the state loading until the other connection closes") was wrong: `lib0` closes existing connections on `versionchange`. `clearDocument` of the second attach therefore silently closed the connection of the first handle.

New tests were first run against the state `727cd549…`
(`npx vitest run --config vitest.config.ts tests/unit/crdt.spec.ts`, result in
`/tmp/sketchdraw-217-fable-concurrency-before.json`): **4 failed, 20 passed**. All four with
`['loading', 'ready', 'error']` in the affected handle:

- last writer holds the cache (two handles, alternating changes)
- the exact review case (first changes after attach of the second, regular teardown, recovery)
- last change of a handle that ends directly afterwards
- cache is cleared under an active handle

## Chosen semantics

**The cache holds exactly one complete state: that of the handle that wrote last. Attaching counts as writing.**

- Every change is a transaction via `updates` and `custom`. The cache carries a note of whose state it holds
  (`writer`, running number, number of appended changes).
- If the cache continues this handle's state without gaps, only the change is appended. Otherwise the same
  transaction replaces the cache with the complete state of the handle. "Otherwise" means: another handle has
  written in between, an earlier write has failed, the cache was cleared, or 500 changes have been appended
  (compaction).
- Checking and writing are atomic. There is no longer any deletion of the database when appending, so also no
  closed foreign connection and no empty intermediate window.
- If the cache is explicitly cleared (`clearIndexedDbPersistence`), an active handle releases its connection
  instead of blocking, and rewrites its state with the next change.
- A failed write is reported as `error` and repaired by the next change (full state), then `ready` again. No
  timers, no retry loops: at most one attempt per change.

For the review case this means: after the attach of the second, the cache holds its state. If the first changes
afterwards, it takes over the cache with its complete state; recovery delivers its change. Two independent CRDT
lines cannot sensibly be mixed, therefore always exactly one wins, namely the most recent.

## Implementation

Only `src/crdt/persistence.ts` (logic) and `src/crdt/types.ts` (comment). No further product file needed.

- `y-indexeddb` no longer writes. The handle writes itself via IndexedDB into the layout that the recovery reads via `y-indexeddb` (`updates` with Yjs updates in insertion order, note in `custom`).
- The writer only encodes (`Y.encodeStateAsUpdate`) and listens to `update`. It never applies anything to a document. The one-way rule therefore holds without the copy of the CRDT state from the first version; the copy is omitted.
- `createPersistedCrdtController` continues to read via `y-indexeddb` unchanged and then appends normally. The takeover is one transaction; the special case `keepCache` is omitted.
- `destroy()` ends the flow immediately, waits for writes already begun and then closes. Changes before teardown land in the cache, even if the controller is destroyed directly afterwards.

Deviations from the first report: the limit "double memory" is omitted. The limit "second window waits" is replaced by the semantics above.

## Tests

New in `tests/unit/crdt.spec.ts` (real controllers, real authorities with binding as in the probe):

- two handles, alternating changes: no error message, no fatal, no controller altered by the other's cache; recovery = complete state of the last writer, nothing from the other
- exact review case: recovery contains the change of the first
- handle ends directly after its last change: change is recoverable
- cache cleared under an active handle: no error, next change restores the cache
- 1100 changes (over the compaction limit): recovery = final state

New in `tests/unit/renderer/document-cache.spec.ts`: two stores on the same file, alternating changes, both authorities healthy, no error notices, recovery = state of the store that changed last.

Passed unchanged: Git replacement (6 rounds), MCP grant (6 rounds), opening despite an older cache, fast replacements, teardown at six points in time without late messages, detached controller, foreign state in the database, existing recovery test.

## Executed commands (after the correction)

| Command | Result |
| --- | --- |
| `npx vitest run --config vitest.config.ts tests/unit/crdt.spec.ts tests/unit/renderer/document-cache.spec.ts` | 30/30, four times in a row |
| the same plus `tests/unit/crdt`, `renderer/{whiteboard,plugin-store,room-adopt,room-connection,room-permissions,guest-store,confluence-live-store}.spec.ts`, `mcp/renderer-session.spec.ts`, `mcp-review-boundaries.spec.ts`, `tests/unit/session`, `tests/unit/collaboration` | 43 files, 433/433 |
| `npm run typecheck` | passed |
| `npm run build` | passed |

Not run: complete unit suite, `test:ui`, `test:electron`, the reviewer's bundled probe (`probe.cjs` contains the old state; the folder under `/tmp` is not listable for me). The review case instead runs as a test in the repository.

## Hashes (SHA-256)

```
581dd836497f1cd31b8454932cdbf901bffeb990742fad32585f4b4c708c23dd  src/crdt/persistence.ts            (changed)
b32e7575e7d46deae93defd7af4282b372809cd6b854abfae4edc374a4a9a8bb  src/crdt/types.ts                  (comment)
15d5c73211c878d372c351b23c469ff58493d67983f7d65a7ab18d4b76229567  tests/unit/crdt.spec.ts            (changed)
43b739ff0b25957e4f25285a823e83e9bd2ecb99ae4c73dadb4921983ea76547  tests/unit/renderer/document-cache.spec.ts (changed)
fa3747dc91839da9cb3e308580c5df5ced12c0bf48472a99e04d50d60421dce6  src/renderer/state/whiteboard.ts   (as in first report)
1b9f18add79f28467d7cfa5e3bec57334219f45175c9f4093547b0f76fcd76db  src/agent-access/renderer-session.ts (unchanged)
cfdfb294fbdec5e8b3b70a22121e39d22d3f30be7e414d71c47609caa3825d60  src/renderer/design-system/pages/WorkspacePage.vue (unchanged)
fc98a538196537a4cf72b95a303752cb3afb540dc2958f0e2cc3f3d32665ed1d  src/session/authority.ts           (unchanged)
dcce42fad5ec3764edc15ce1f95f22460d02cde32385d8b692ae2a464fc1ba0b  electron/main.ts                   (unchanged)
3477e116ade73304a6d1a6e631a02d77d47077671e668814886b1238bb25cb37  tests/electron/confluence-fixture.ts (unchanged)
66325edc64db474a5d0e2ca6b9421a1093a3a48fd445f2b47e5721217f12a00f  tests/electron/confluence-live.spec.ts
38c9998741ae28af2877f2de99155c4e66730b4e6b80813cc65fd8b9d50a2ee5  dist-electron/main.cjs
a4f86f229a0683fa7716766328873807032f704ac637167c1ad4b1d178332169  dist-mcp/server.cjs
```

`tests/electron/confluence-live.spec.ts` had `3fe01cae…` in the first report. I did not touch the file in this pass; the change does not originate from me.

## Limits

- **Only `fake-indexeddb`.** Transaction ordering across connections and `versionchange` in Chromium have not been checked natively.
- **One state, not two.** With two active handles the cache holds only the state of the last writer. The unsaved state of the other is recoverable again only after its next change.
- **Cost on switching.** If two handles change alternately, every switch writes the complete state (effort in proportion to document size). A single handle continues to append only changes, as before.
- **Layout coupling.** The writer uses the store names and the update format of `y-indexeddb` 9.0.12, because the recovery reads through it. The recovery tests secure this; a library version change requires them. A foreign, directly bound `y-indexeddb` writer (not present in the product) does not know the note.
- **Errors remain events.** `error` is reported on the controller; the interface still does not evaluate it. A failed write is repaired only with the next change.
- Control run against the baseline is available for the four CRDT tests, not for the new store test.
- No native and no real acceptance; the prepared native test remains with Root.
