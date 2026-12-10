# Fable 5.2 / high: P2P follow-up review

Original output of the actual Claude Code run. No tests by the reviewer. Subsequent Codex corrections are documented separately in the P2P audit.

# Final diff review P2P (#152, #179), read-only

**Frame:** Claude Code, `claude-fable-5-2`, high. No edits, commands or tests; all findings are static and not reproduced. Read were the diff, the preliminary report and targeted places in `crdt.ts`, `hdht/session.ts`, plus grep hits in `hdht/peer-relay.ts` and `crdt-transfer.ts`, thus slightly above the 3-file limit. The Graphify hook could not be fulfilled without a command tool. Time, tokens, cost: unknown.

## Conclusion

The core correction of #179 is conclusive; I find no blocker in it. Two defects in the #152 part should be fixed before closing (B1, B2). In addition a medium defect in the receive budget (B3).

## Blockers

**B1: The guest blocks its helper at almost every connection end (`session.ts:509-515`, `:530`).**
- **Error case:** The condition excludes only fatal auth codes, `SESSION_ENDED`/`KICKED` and sync byes. Everything else marks the helper as defective for 60 s: host idle or crashed, the guest's own WLAN change, any other `PEER_BYE:*`, local errors such as `INTERNAL_ERROR` or `SEND_FAILED`.
- **Contradiction:** A `PEER_BYE` proves precisely that the helper is forwarding.
- **Impact:** If there is only one helper, `peer-relay.ts:103-104` then delivers `NO_HELPER` for 60 s. Previously the same helper was retried immediately. With a brief host outage all guests block their helper simultaneously, and the UI reports `HELPER_FORWARDING_FAILED` for a host outage.
- **Open:** Whether this leads to `CONNECTION_LOST` depends on the backoff sum and `maxReconnect`; I have not read that.
- **Fix:**
  - Mark only on locally observed silence (auth or heartbeat timeout), never on `PEER_BYE:*` or local errors.
  - If all found candidates are blocked, try the one blocked longest instead of throwing `NO_HELPER`.
- **Missing test:** One helper, host paused briefly, guest reconnects via the same helper.

**B2: The minimum interval between lookups can be circumvented (`peer-relay.ts:225-227`, wake at `:286-290`).**
- **Error case:** The interval wait runs via the same wakeable `wait()`. Two active Sybil helpers drop one after the other: the first loss wakes the loop into the interval wait, the second terminates that early, and the lookup starts immediately.
- **Impact:** Register new keys, report `ready` and drop off yields a lookup rate limited only by the registration duration. `emptyRounds` is reset to 0 each time. The comment at `:224` and decision D1 do not match for `target ≥ 2`.
- **Fix:** Execute the lower bound as a loop: `while ((remaining = …) > 0) { await this.wait(remaining); if (!this.current(generation)) return; }`.
- **Missing test:** Two helpers become `ready` and close with a time offset; the lookup times lie at least `0.8·base` apart.

**B3 (medium): `SYNC_TRANSFER_LIMIT` hits the wrong party (`crdt-transfer.ts:97-99`).**
- **Error case:** The first 48 KiB frame immediately reserves the declared `total`, and there is no limit per peer. An editor can thus occupy the entire 64 MiB budget or all transfer slots for 30 s.
- **Impact:** The next large snapshot of an uninvolved editor receives the error. With `onPeerError` this editor is now kicked, and permanently, because `PEER_BYE:KICKED` is final (`session.ts:18`).
- **Classification:** Better than the earlier session-wide abort, but a targeted displacement. Fix before closing #179 or record it there explicitly as open.
- **Fix:** At most one simultaneous transfer per peer, and with an aggregate-related limit do not remove the requester permanently.

## No finding

- **Generation cleanup:** In order. `peerId` is random per connection, `keyHash` is the channel binding (`session.ts:149-150`). The close handler publishes the status (`:175`), thereupon queues, quarantine and sync counters are cleared (`crdt.ts:185-187`). An old timeout cannot hit a new connection.
- **Bookkeeping:** Every reservation has exactly one `finally`; early returns reserve nothing. On abort waiting and running jobs are released. `syncPending` is resolved in all paths. On `close()` no timers remain.
- **Coalescing and 8/s:** The legitimate guest sends one bootstrap request per connection (`crdt.ts:260-265`) plus one binding request. A discarded second request costs no data, because broadcasts continue to land in the peer queue.
- **Guest behavior:** Without `onPeerError` everything falls back to `reportError`. Errors of already disconnected peers are now discarded, which matches the old send path.
- **API:** The second `onError` parameter is compatible with the bootstrap caller (`crdt.ts:242`). `externalAddressKnown` is only a boolean; the IP is not exported.

## Limitations (not a blocker, name in ticket)

- **L1, session-wide budget (`crdt.ts:75`):** Sync answers are separate arrays per peer without a shared reference. Several authenticated guests, including viewers, each with one waiting full-state answer, still end the session for everyone once the sum exceeds 64 MiB. #179 applies therefore for large documents only in a restricted way. Narrowly bounded remedy: when the budget is exhausted, skip the peer-specific answer instead of calling `reportError`; the guest asks again.
- **L2, kick reason:** A slow uplink (30 s idle, 120 s total) or 32 waiting updates lead to a final `KICKED` without automatic re-establishment, indistinguishable from manual removal. `kick(peerId)` knows no reason; a dedicated, non-final reason would be a contract change and belongs in a follow-up ticket.
- **L3, fluttering helper:** `ready` resets the backoff but is only one registration. A helper that accepts and drops off keeps the host at the lower bound of about 2.4 s after the B2 fix permanently. That is limited and compatible with D1.
- **L4, hardening:** `onPeerError` runs unprotected from timer and promise paths (`crdt.ts:66`). The current handler does not throw; a `try/catch` would nevertheless be appropriate.
- **L5, not verified:**
  - Other host callers of `bindCrdtTransport` without `onPeerError` keep the session-wide abort.
  - Guest consumers who check exactly for `SYNC_FAILED` now see `SYNC_PEER_BACKPRESSURE`.

## Closing assessment

- **#179:** Core fulfilled. Closable when B3 is fixed or documented as open, and L1 is in the ticket.
- **#152:** Not ready to close until B1 and B2 are fixed and proven with the named tests.
