# #217 – isolated authority/Git reproducer

Status: 2026-11-16, independent Codex proof; not a Fable achievement. Approved scope: comment 6911717877. Exclusively `/tmp`, real product functions, synthetic `fake-indexeddb` in memory. No app, UI, tenant or runtime connection, no user caches or credentials, no product/test files modified.

## Confirmed result

An externally loaded Git document with the same document ID can be overwritten internally by an older IndexedDB CRDT state after installation of the new authority. On the actual store path, the interface stays with the new title and `saved`, while the controller contains the old cache title and revision 1. The real authority terminates with `AUTHORITY_DIVERGED`.

The controlled run at 08:55:39.019Z additionally confirms:

- `authority.bindActor()` fails with `AUTHORITY_DIVERGED`.
- Real store close listener + real `CloseHandshakeCoordinator`: `preventDefault`, response `cancel`, no `closeWindow`, no confirmed close.
- `store.save()` throws `AUTHORITY_DIVERGED` before `bridge.saveDocument()` is called (0 calls).
- Store message contains `AUTHORITY_DIVERGED`; `store.dispose()` throws the same error.
- The low-level path from real persistence, controller and authority shows the same cache fallback.

The output proves the described local product mechanism. It replaces neither the native restart test nor a recording of the concrete failed MCP-IPC stage in the user app. The existing native message and the missing discovery file are therefore consistent; the reproducer does not access that file.

## Reproduction and snapshot limit

`first-probe.cjs` is the frozen product snapshot of the first run at 08:51:49.118Z. First run: store error confirmed, low-level control case stayed healthy. Exit 2 was the consequence of an overly strict harness assertion that demanded both errors; not a green overall run. The earlier claim of deterministic winner order was wrong: a Yjs client ID changed only after bootstrap does not control the root entries created before it. Original files remain unchanged as `first-*`; the correction is also in `first-manifest.json`.

`controlled-probe.cjs` replaces only the synthetic `seeded()` function and the output details of the harness. All product code before it is byte-identical to the first bundle. The cache root entries are written before their creation with the largest 32-bit client ID, via the real `writeDocumentToCrdt` function; then the real controller loads this update. The new store controller continues to use unchanged product code with a fresh random ID. Theoretical equality of the random ID with the maximum value: 1/2^32; the concrete results prove the winner order actually exercised. No source bundle was created while Fable was still editing.

Execution: `node /tmp/sketchdraw-217-authority-probe/controlled-probe.cjs` → exit 0. No project tests were repeated. The hashes of the individual TS sources were not recorded before the first run; the exact bundle file executed and its product prefix are archived. Current workspace hashes must not be retroactively presented as hashes of this run.

## Source path evidence (pre-fix state)

- `whiteboard.ts:120–140`: same cache key `document:${document.id}`, asynchronous persistence is started, authority is created without waiting for `ready`.
- `whiteboard.ts:910–935,2197–2200`: external file is installed as new controller/authority, same document-ID cache.
- `persistence.ts:22–38`: cache is later applied directly via `controller.applyRemoteUpdate` or via the live Yjs persistence.
- `authority.ts:613–617`: unexpected controller mutation terminates the authority; `bindActor` checks consistency.
- `whiteboard.ts:974–988`: failed transition produces the error message and `cancel`; `close-handshake.ts:37–76` then does not close.
- `whiteboard.ts:872–879`: snapshot retrieval before the save-bridge call fails.

Line numbers refer to the reviewed pre-fix state; Fable is now editing the product sources. No second complete backend review.

## Minimal fix and regression requirements

File/Git content must remain authoritative. Merely including the persistence mutation in `authority.applyExternalUpdate` would allow the cache fallback and is not sufficient. Keep explicit recovery via `createPersistedCrdtController`; normal file/Git installation must not adopt an old cache as the authoritative state. Old/discarded generations must not carry late updates or side effects into new generations.

Regression with IndexedDB and the same document ID: older deviating cache data, newer file/Git data; after all asynchronous hydrations exactly the new contents, consistent authority, new agent binding with read/write, old binding invalid, normal save and close decision. Additionally check rapid document switches/dispose during pending persistence and explicit recovery. Native MCP discovery/restart remains a root acceptance item.

The prepared Fable prompt covers this fix scope, preserves security boundaries and sensibly limits changes; no additional product files or generic retry mechanisms are needed for this finding.

## Artifacts

- `first-probe.ts`, `first-probe.cjs`, `first-result.json`, `first-manifest.json`: unchanged first-run history.
- `controlled-probe.cjs`, `controlled-result.json`, `controlled-manifest.json`: corrected isolated reproducer and snapshot evidence.
