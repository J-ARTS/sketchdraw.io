# #217 – competing cache holders: isolated proof

Checked on 16.11.2026 at 09:08:46 UTC by Codex `/root/live_correction_review`; delegated scope in comment 6912104646. Fable implementation run was in progress in parallel. Exclusively a limited case under `/tmp`, real product functions and `fake-indexeddb` in memory. No product/test file change, no app, native UI, tenant, profile, runtime, GitHub, ledger or graph action.

## Result: material finding confirmed (P2)

Two active persistence handles use the same cache key. The second attach deletes the database and thereby closes the database connection of the first handle. Its next valid document change is indeed committed in the authority, but can no longer be persisted. The first handle reports a persistence error; the subsequent explicit recovery does not contain the change.

Sequence of the only executed case:

1. Two real CRDT controllers and authorities start with exactly the same synthetic document: same ID, title `Shared initial state`, content and revision 0.
2. Attach the first cache and wait for `ready`. Attach the second cache under the same key and wait for `ready`. Both handles remain active.
3. Via the real authority binding of the first instance, change the title to `Unsaved edit in still-active first instance`. Response `committed`, revision 1.
4. First handle now reports `error` after `loading`/`ready` with the InvalidStateError message from fake-indexeddb. Second handle remains at `ready`; no authority reports a fatal error. Both authority snapshots are still readable; the first contains the new change.
5. Destroy both handles regularly. Real `createPersistedCrdtController` recovery on the same key returns `recovered:true`, but still `Shared initial state`. The valid unsaved change of the first instance is missing from the recovery state.

Execution `node /tmp/sketchdraw-217-concurrency-probe/probe.cjs`: **exit 0 means successful error reproduction, not a correction approval**. Start 09:08:46.363Z, end 09:08:46.475Z. No further case or test run.

## Cause and scope

- `src/crdt/persistence.ts:61–67`: every normal attach calls `clearDocument(name)` and then binds the new mirror.
- `node_modules/y-indexeddb/src/y-indexeddb.js:49`: clearDocument uses deleteDB.
- `node_modules/lib0/indexeddb.js:45–50`: existing database connections close on versionchange.
- `node_modules/y-indexeddb/src/y-indexeddb.js:107–110`: the older handle keeps a non-null db reference and tries, on its next change, a transaction on the meanwhile closed connection.
- `src/crdt/persistence.ts:51–53`: forward reports the error and ends the cache handle. In the renderer this event is currently not observed as user status.

The one-way mirroring protects the living authorities in the case examined. The concrete residual error is lost recovery persistence of a still active instance after a competing attach. From this, neither a renewed AUTHORITY_DIVERGED finding nor an actual data loss in the user tenant nor a native multi-window run is derived.

The new foreign-connection test in `tests/unit/crdt.spec.ts` checks the controller of the newly attached instance and then ends the foreign handle. A further change via this still active older handle and its recovery result are missing. The new regression should cover exactly the case executed above. Cache ownership and competing generations must be deliberately regulated: no silently closed old connection with a persistence promise that remains valid. The correction must not feed the old cache back into the authoritative file/Git authority.

## Snapshot and evidence

All **28 bundled product source files** were hashed before and after the bundle build as well as after the run: unchanged. The captured y-indexeddb/lib0/yjs/fake-indexeddb dependencies also remained unchanged. The finding applies exactly to this intermediate state; a later Fable final state requires a separate reconciliation.

- Persistence SHA-256: `727cd5490975d45d8d25e2581290cff0555b19d00e17850256c5d7035c4242fd`
- Executed bundle SHA-256: `cd343b7556f1b1a0f86a427b3432f86bd0f7a10c2a59a1ebbae5aed391057a95`
- Result SHA-256: `35a1f9da3f9887f122551fa6a6236a44353d00c86adcad66a9aa9e6ef844a15c`
- Harness: `/tmp/sketchdraw-217-concurrency-probe/probe.ts`
- Result: `/tmp/sketchdraw-217-concurrency-probe/result.json`
- Full hash limit: `/tmp/sketchdraw-217-concurrency-probe/source-manifest.json`
- Executed bundle remains local: `/tmp/sketchdraw-217-concurrency-probe/probe.cjs`

No final #217, native MCP/quit, restart or tenant acceptance from this partial assignment.
