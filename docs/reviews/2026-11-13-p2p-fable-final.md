# Fable 5.2 / high: limited P2P final review

Original output of the actual Claude Code run. This run found two concrete blockers; both were then independently confirmed with red regressions and minimally corrected. The evidence and limits are in the P2P audit. The review itself ran no tests.

**Result: 2 blockers (one in #182, one in B3). B1 and B2 without blocker.**

I executed nothing. I read `relay/hub.mjs` and `relay/hub.d.mts`; in addition I made three targeted greps on the B3 call path (`crdt.ts`, `session.ts`), so something slightly beyond your specification.

## Blockers

### 1. #182: Global queue limit drifts after shedding (`relay/hub.mjs:156-170` with `:99-106`)

`paceForwarding` fetches `queue` before the shed loop. If the loop closes a victim, `forgetForwarding` also removes the records of other sources to this target. If the queue of the current source becomes completely empty in the process, it is only deleted from the map; `records` and `bytes` remain on the object (`:104`). Afterward `:169-170` appends the new record to this stale object and registers it again.

- **Error case:** Host H has only records to guest G1 in the queue. G1 is the largest producer. H sends to G2 while the global queue is full. G1 is closed, H and G2 remain alive.
- **Numerical example** (burst/rate 100, `maxAggregateQueuedBytes` 250):
  1. G1 sends 3×84 bytes: one goes straight through, 200 bytes lie in the queue.
  2. H sends 30 bytes to G1: 230 bytes in the queue.
  3. H sends 30 bytes to G2: 260 > 250, G1 is closed, `queuedBytes` falls to 0.
  4. H's queue now contains the dead G1 record plus the new one: `queue.bytes` = 60, `queuedBytes` = 30.
  5. After the drain `queuedBytes` stands at −30.
- **Impact:** The counter permanently undercounts, up to about 1 MiB per repetition. On a volunteer helper an attacker can set up H, G1 and G2 themselves; after about eight rounds the 8 MiB limit is ineffective. Dead records also consume aggregate tokens.
- **Correction:** After the shed loop re-read `queue = forwarding.get(source) ?? { records: [], bytes: 0 }`, or reset the object in the delete branch of `forgetForwarding`. Plus a regression test with the sequence above that checks that the shed threshold still applies unchanged afterward.

### 2. B3: Per-peer limit hits honest, directly consecutive transfers (`crdt-transfer.ts`, new line with `[...reservations].some(...)`)

The reservation deliberately persists until the end of `digest`. The new check however counts all reservations of the peer, including those fully received during verification. `crdt.ts:138` and `:293` call `receiver.accept` without serialization (`void …then`).

- **Error case:** A peer sends two large updates directly one after another, for example a sync answer plus an image paste. Chunk 0 of transfer 2 arrives while transfer 1 is still being hashed. This yields `SYNC_TRANSFER_LIMIT`.
- **Impact on the host:** `onPeerError` leads to `kick` (KICKED) for a correct guest.
- **Impact on the guest:** There is no `onPeerError` there, so `reportError` and `SYNC_FAILED` for the whole binding (`crdt.ts:62`).
- **Classification:** Regression of this patch; previously several parallel transfers were allowed up to `MAX_TRANSFERS`. Whether the sending side always obscures the window in time, I have not read. The receiver may not rely on that, because a relay can deliver the frames bundled.
- **Correction:** Restrict the per-peer check to `!value.verifying`, which corresponds to "1 incomplete snapshot per peer". Several verifying entries remain covered by the global budget and then yield `SYNC_TRANSFER_BUSY`. Plus a test: last chunk of T1 and first of T2 without `await` in between.

## Confirmed without blocker

- **B1:** Quarantine only on `AUTH_TIMEOUT` and `HEARTBEAT_TIMEOUT`, only for helper channels and not on abort. `SYNC_BUSY` is not marked. If all candidates are blocked, exactly one (the oldest) is retried; a further failure rotates to the next.
- **B2:** The lower bound `base * 0.8` is recomputed after every wake. Wake happens only still when an active helper is lost. `emptyRounds` increases independently of the discovery result; fluttering registrations are limited to one lookup per about 2.4 s.
- **B3 reconnect:** `peerId` is random per connection (`session.ts:151`), and the quarantine is deleted when the peer is absent (`crdt.ts:186`). A guest released via `SYNC_BUSY` does not stay mute after reconnection.
- **#182 order:** The fast path applies only with an empty queue; FIFO per source, one record per round.
- **#182 budget:** Controls, drop frames and unknown targets consume no tokens. The `Infinity` bypass is unchanged.
- **#182 cleanup:** `closed()` removes source and target records synchronously. `dispose` deletes the timer, and afterward nothing is scheduled again. The shed loop terminates.
- **`hub.d.mts`:** Matches the limits.

## Limitations

**Not checked:**
- Whether `ended.reason` in B1 arises only locally or can also carry a remote Bye reason.
- Whether `establishChannel` returns the same channel object that lies in the `WeakMap`; with a wrapper the quarantine would be ineffective.
- Whether the guest treats `SYNC_BUSY` as repeatable and how quickly it repeats. The host sends no `retryAfterMs`; under sustained pressure a reconnect loop at base backoff is possible.
- The helper configuration: records larger than `aggregateByteBurst` separate the source immediately, so the burst must be at least `maxRecordBytes`.

**Behavioral change in B1:** `error` is now also set in the state `reconnecting` with raw reasons. Consumers that treat `status.error` as final or have no translation for these codes should be checked.

**Design limits of #182 (not errors of this patch):**
- **Fairness without identity:** Fairness applies per connection. Many small Sybil connections can fill the global queue; the honest largest producer is then discarded.
- **Hosts disproportionately affected:** A host shares 1 MiB and 128 records across all its guests. It is typically the largest producer, and its abort ends the session for up to 24 guests. An 8 MiB snapshot (about 137 records) does not fit into the queue under saturation.
- **Byte limit is not a memory measure:** With 1-byte frames only 128 × `maxConnections` limits the number of record objects.
- **CPU under saturation:** Every incoming message costs O(waiting sources), every connection teardown O(all records). With default `maxConnections` 2000 in the main process this is noticeable but finite.

**B3 under attack:** Authenticated malicious guests can occupy the shared receive slots. Honest guests then experience repeated disconnections instead of KICKED.

**L1:** As documented accepted, not re-assessed.
