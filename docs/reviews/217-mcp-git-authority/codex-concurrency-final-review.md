# #217 – independent final review of the cache-competition correction

Codex `/root/live_correction_review`, delegated in comment 6912405878. Reviewed freeze: `native-final-source-before.json` from 16.11.2026 09:21:02.962005 UTC. The Fable correction run was terminal; Root ran only its native tests in parallel. Here only source review and an in-memory fake-indexeddb probe. No product/test file, app/UI, tenant, profile, runtime, GitHub, ledger or graph changed.

## Result

**The independently reproduced competition error previously found is confirmed fixed for the frozen state. No new material finding within the limited review scope.**

The original probe of our own was rebuilt from its TypeScript harness. Sequence unchanged: two active controllers/authorities with exactly the same document and cache key, first attach ready, second attach ready, then one valid change via the real authority binding of the first instance; regular end of both handles and explicit recovery. The expected assertions and the separate output path were adapted.

Result at 16.11.2026 09:22:46.378–09:22:46.496 UTC, exit 0:

- Both handles report only loading/ready, no persistence error.
- Both authorities remain readable and without a fatal event; the second retains its unchanged document state.
- The first change is committed with revision 1.
- `createPersistedCrdtController` reports recovered:true and delivers exactly the new title of the first instance: `Unsaved edit in still-active first instance`.
- The earlier error probe and its results remain byte-identical. Its exit 0 meant error reproduction; this new exit 0 means passed correction check.

## Source comparison

`src/crdt/persistence.ts:85–114` reads the writer note and writes either an update or a complete replacement in a single readwrite transaction over updates/custom. With a different last writer, a sequence gap or compaction, the same transaction replaces the complete state. Normal attach no longer deletes any database and therefore closes no foreign connection.

The writer encodes only the source controller; there is no cache→controller return channel. Listeners are removed immediately on release. Transactions already begun are awaited before the final close. After an external database deletion the connection is released; a further change reopens it and writes the complete state.

The explicit recovery still reads the y-indexeddb layout. `updates` contains Yjs V1 updates (`update` / `Y.encodeStateAsUpdate`), which the existing y-indexeddb reader processes via `Y.applyUpdate`. The own writer note lies separately in custom. The format therefore matches the existing reader; the own successful recovery probe confirms the path exercised.

The established semantics keep one complete document state of the last writer per cache key; attach counts as a write. It does not merge independent document states. The additional Fable regression evidence was read but not re-executed here. This review does not confirm native transaction ordering, MCP/quit acceptance, actual restart or tenant acceptance; these remain with Root.

## Snapshot evidence

All **28 bundled product source files** match the Root freeze and remained unchanged before/after the bundle build as well as after the run. The captured dependencies also remained unchanged.

- Persistence SHA-256: `581dd836497f1cd31b8454932cdbf901bffeb990742fad32585f4b4c708c23dd`
- Harness SHA-256: `8e9b65b34e60fcb524870c322cfbfef2e00f5eba5938683847e6a530d615d885`
- Executed bundle SHA-256: `9b7472b33adfaaba8ecea967c0d7dc6b72895384996001a0a131c7e580c7f0b8`
- Result SHA-256: `594f0c1ad8d438039a609bd86463811ea2079b702548a4e1caffe82be311b7fc`

Evidence under `/tmp/sketchdraw-217-concurrency-final-probe/`: `probe.ts`, `probe.cjs`, `result.json`, `source-manifest.json`, `historical-integrity-before.json`. Exact history under `/tmp/sketchdraw-217-concurrency-probe/` unchanged. No large bundle files copied into the repository.
