# #149 / #150 / #151 — Fable 5.2: independent sparring

The actual call was made with Claude Code 2.1.321, `--model claude-fable-5-2 --effort high`. Init, assistant messages and the completion metric confirm the model. The older CLI 2.1.185 was first rejected with API400; this attempt produced no review. No model change.

Session: `5db4e51b-d87f-4bd2-a71a-44ca84903e8c`. Read/Grep/Glob only; no tests, code changes or GitHub writes by Fable. Brief: `/tmp/sketchdraw-149-fable-sparring.md`, raw log: `/tmp/sketchdraw-149-fable-sparring-v2.jsonl`.

## Actual completion metric

- Completed successfully, is_error=false, 50 turns, 508.246 s runtime.
- Costs reported by the CLI (list price): 4.702750 USD; no separate payment record.
- Input: 28; cache creation: 158621; cache read: 1175151; output: 48239 tokens.

## Unaltered Fable completion report

The following statement that run metrics/effort are unknown to the reviewer describes the reviewer's view. The call and the actual completion metric are documented separately above by Codex.

# Review #149 – HyperDHT relay (read-only)

**Run:** Claude Code, model according to runtime `claude-fable-5-2` (Fable 5.2). I cannot read the effort level from the runtime. Time, tokens and cost are unknown. I changed nothing and ran nothing: no tests, no network, no issue updates. I could not start `graphify query` for lack of a shell, and `graphify-out/` contains no hits for the uncommitted #149 files, so I read the sources directly.

There are five material findings. The most severe is silent data loss for documents or updates over 4 MiB.

## Findings

### 1 · P1 · Silent loss and permanent divergence from 4 MiB
- **Location:**
  - `src/collaboration/crdt.ts:33-43` and `:62` swallow every send error; `:55-57` swallows rejected remote updates.
  - `src/collaboration/hdht/session.ts:227`, `:230` and `:511` throw `TRANSPORT_MESSAGE_LIMIT` or `TRANSPORT_BACKPRESSURE` before anything is sent; the channel remains open.
  - `src/crdt/controller.ts:181-188` does not check local updates for size.
- **Trigger:** Image assets lie as `dataUrl` in the Yjs document (`src/crdt/projection.ts:657`) and may be 8 MiB large (`src/domain/limits.ts:29`). The `update` channel and `CRDT_UPDATE_LIMIT_BYTES` end at 4 MiB. An image from about 3 MiB or a total state over 4 MiB is enough; with five guests, a 3.3 MiB update suffices for the 16 MiB budget.
- **Impact:**
  - The guest runs into `DIRECT_CONNECTION_TIMEOUT` (`crdt.ts:123`) for 35 s on joining and sees the misleading message "Keine Verbindung erreichbar … WSS-Gateway" (no connection reachable … WSS gateway) (`HdhtSession.vue:58`).
  - During operation the counterpart misses the update. All subsequent changes of the same Yjs client remain as pending structs there, while the status shows "Connected".
  - A reconnect does not heal this, because the diff is again above 4 MiB.
- **Smallest correction:**
  - Check the size at session start and for local changes, and refuse it visibly.
  - Treat a rejected `update` send as a sync error: close the peer with a named reason (e.g. `SYNC_TOO_LARGE`) and show the reason in the UI.
- **Test:** Host document with a 3.5 MiB PNG: `bootstrapRoomDocument` must fail in under 2 s with a specific code. Connected editor: large asset, then rename; today the title stays old at the guest with `state: ready`.
- **Evidence gap:** The 8 MiB test (`session-peer-relay.spec.ts:129-135`) sends via the `asset` channel, which no production code uses. It does not prove the document path.

### 2 · P1/P2 · Hub disconnects healthy connections on control frames under backpressure
- **Location:** `relay/hub.mjs:99` closes with `slow-consumer` as soon as more than 64 KiB are buffered and a control frame is pending. This concerns `pong` (`:149`), `guest-join` (`:193`) and `guest-leave` (`:233`). For the helper, `bufferedAmount` is the write backpressure of the same channel (`electron/peer-relay-service.ts:224`).
- **Trigger:** Every helper client sends a text ping every 20 s (`channel-socket.ts:47`). Two records in backpressure (about 123 KiB) suffice. This occurs with every transfer of several MiB if the receiver is slower than the sender.
- **Impact:** The guest drops in the middle of the sync. At the host the registration falls, all guests of this helper are disconnected and the helper is blocked for 60 s. This is probabilistic, not data loss, but flapping.
- **Smallest correction:** For joined connections apply `maxBufferedBytes` to control frames; keep the 64 KiB limit only before the join. Alternatively count only control bytes.
- **Test:** `relay-hub.spec.ts:113-120` fixes the faulty behaviour. Counter-case: a host with 200 KiB buffer receives `guest-join` and stays connected.

### 3 · P2 · The helper limits the rate, not the memory
- **Location:** `HELPER_DEFAULT_LIMITS` (`electron/peer-relay-service.ts:26-32`) does not override `maxBufferedBytes`. 12 MiB per target apply (`relay/hub.mjs:22`, `:215`) with 48 connections.
- **Trigger:** An attacker registers two own hosts with 46 non-reading guests and fills each buffer just below 12 MiB. Small records every 60 s keep the connections open for up to 13 h.
- **Impact:** About 0.5 GiB in the Electron main process of a volunteer, filled in about 46 s; plus UDX buffers that are not counted.
- **Smallest correction:** A total budget in the hub (e.g. 64 MiB across all connections), checked in `forward()`. In addition, the per-target limit can drop to the real maximum message size, since the 8 MiB channel is unused.
- **Test:** Fake stream without drain, 2 hosts and N guests; the sum of `pendingBytes` must stay below the budget.

### 4 · P2 · The direct path is discarded unnecessarily
- **4-s abort:** `session.ts:346` aborts the direct attempt after 4 s. The client DHT node is only created at the first lookup or connect (`electron/direct-service.ts:292`, `:323`). A cold start, peer search and hole punching must therefore fit within 4 s, three times, then it is over. Without a helper and gateway this is the only route. The tests run only on a local DHT without NAT; the budget is unverified.
  - **Correction:** Remove the special abort. The parallel start after 1.5 s and the 20-s overall limit already bound it.
- **Link without direct key:** The link is built before `hostStart` (`HdhtSession.vue:90`) and only supplemented afterwards (`:96`). It is visible as soon as a gateway or helper reports "ready" (`:198-200`, `session.ts:90`). A link copied early has `d: ""` permanently.
  - **Correction:** Release link and copy only once `hostStart` has been decided.
- **Test:** Delayed `hostStart` with a fast gateway; the copyable link must contain `d`.

### 5 · P2 · Reconnect depends on the PIN and has no end
- **PIN lock affects authenticated users:** `PinGate.attempt` returns `PIN_LOCKED` during the cool-down period, even with the correct PIN (`invitation.ts:178-179`). The guest interprets this as final (`session.ts:19`, `:448-451`). Anyone who only knows the URL guesses wrongly five times; every guest with a short dropout in the window is permanently excluded. The same applies after "New PIN" and after 20 failed attempts.
  - **Smallest correction:** For guests who are already connected, do not treat `PIN_LOCKED` as fatal; retry after `retryAfterMs`. Cleaner would be a resume secret in `AUTH_OK` that is checked bypassing the PIN counter.
- **Flapping without limit:** `session.ts:485` resets the error counter to 0 after every authentication. If something disconnects right afterwards (findings 1 to 3), the loop runs endlessly at a 500 ms rhythm.
  - **Correction:** Reset only after a stable session (e.g. 30 s).
- **Test:** Connected guest, five failed attempts by a third party, cut the channel; expected `ready`, today `error: PIN_LOCKED`.

## R31 – residual gap, not a new finding
The order in `HdhtSession.vue:138-139` is now correct. However, `flushed` only means "handed over to UDX". The subsequent `hostStop` destroys the node immediately with `force` (`direct-service.ts:214`, `:454`) and lifts the 1-s window from `:434-436`. If the one bye datagram is lost, the guest runs through up to eight reconnects instead of showing "Gastgeber hat beendet" (host has ended).

## Decentralisation and reliability

**Fixable (engineering):**
- The helper advertises itself without a reachability check (`peer-relay-service.ts:124`). `dht-rpc` knows `firewalled` and `randomized`, but is not queried. A helper behind random NAT is of no use to exactly the pairs that need a relay.
- The host queries the DHT every 3 s without backoff as long as fewer than two helpers are registered (`peer-relay.ts:211`). Without a fleet this is the permanent state, up to 12 h.
- A host cannot tell whether a helper merely reports "ready" and forwards nothing. A bounded loop test through the helper is missing.
- `new DHT()` runs without stored nodes (`direct-service.ts:89`); up to three separate DHT instances arise per app.

**Not developable away:**
- The entry point depends on three external bootstrap nodes of hyperdht.org (`node_modules/hyperdht/lib/constants.js:17-21`).
- The helper search is open to Sybil entries. A DHT node returns at most 20 entries per topic (`persistent.js:32`); the lookup takes the first 8 in arrival order (`direct-service.ts:304-306`). Every helper with which a host registers knows that host's session topic. With about 12 dummy keys (4 candidates × 3 attempts, each 8 s) it can block the helper path of this session.
- Anyone who knows the URL without the PIN can occupy the 8 auth slots (`session.ts:16`, `:105`) and thereby block joins.
- Without UDP and without a reachable gateway there is no route. Two symmetric NATs need a genuinely reachable third party.
- Helpers see IP addresses, times, topics and data volumes.

## Unverified
Passed local tests are no production approval. Not proven are:
- Behaviour behind real NAT, CGNAT or proxy, and the real time budgets (4 s, 8 s, 20 s).
- Discovery in the public DHT and the existence of a helper fleet.
- The firewall order I have only traced in the installed source (`node_modules/hyperdht/lib/server.js:270` before `:429`), not executed. Resources before the hook (upstream #296) remain open.
- The actual memory behaviour of UDX under backpressure.
- Convergence for documents near 4 MiB and with several simultaneous joins.

## Codex cross-check and corrections

The original report is preserved above unchanged. Codex checked the findings against the working state and implemented the following changes itself; Fable wrote no code and ran no tests.

| Fable finding | Cross-check and decision |
| --- | --- |
| 1: valid large documents / silent send error | Independently reproduced with 4,526,689 Yjs bytes. On an additional user instruction, complete transfer for images, pages, notes and other elements instead of a mere 4-MiB rejection: versioned 48-KiB chunks, exact Yjs IDs, SHA-256, time/total budgets, validated snapshot import. The normal delta limit remains 4 MiB. Send errors become visible. #151. |
| 2: control frame under normal backpressure | New regressions were red before the fix. After join the normal target budget also applies to controls. 200 KiB of backpressure no longer alone leads to a connection abort. |
| 3: shared memory budget | Before every data/control send the shared adapter buffer budget of 64 MiB, including framing reserve, is checked. 12 MiB per target remain. No guarantee for total RSS/UDX/kernel consumption. |
| 4a: direct attempt ended after four seconds | Default deadline unified to the already limited shared connection deadline; secondary paths still start in parallel with delay. Controlled delayed direct path checked. |
| 4b: link copied early without direct key | Blanket waiting would make the already tested gateway path inaccessible when UDP is blocked. Instead, during native start preparation is shown first; the relay link is released only via an explicit action. As soon as the direct key is present, the complete link is shown. |
| 5: PIN lock and unlimited flapping | Only already authenticated guests retry for a temporary PIN_LOCKED, within limits; PIN renewal/final locks are not circumvented. Error budget reset only after 30 seconds of stable connection. Before/after regressions confirmed. |
| R31: native teardown before stream completion | Already closed native streams remain considered until close or at most one second before node teardown. Focused test confirms that hostStop does not abort the window immediately. This is no remote ACK and no guarantee on packet loss. |

### Further independent checks of the new large transfer

The separate Codex review found and reproduced three errors in the first draft: buffer release while the hash check was still running; incremental change of the document ID; abort during a blocked send. The root corrected them and added regressions. All three original reproductions pass after the correction. A further multi-peer test found the viewer reconnect error: the host asked the viewer for updates, whose role check rightly rejected the answer. Host/viewer now send no impermissible answers; queues check the concrete connection generation and do not duplicate chunks to healthy recipients on partial errors.

Confirmed: an independent valid 4,526,550-byte state is transferred byte-identically in 93 frames, the subsequent normal delta converges. The old 4-MiB import and viewer protection remain effective. Browser: 10 HDHT cases including a valid large document and subsequent change passed. Real native large-image test: complete multi-page content and a second PNG inserted by the guest arrive byte-identical at the host; annotations, comments, tasks and notes are part of the checked document. Final evidence: 751 unit, 10 browser and 7 Electron tests passed; new macOS arm64 package including sandbox/MCP and 8 MiB native transfer passed. Source/package hashes and limits are in `149-local-validation.json` and `codex-149-validation.md`.

### Remaining open limits

No `relayThrough`/`blind-relay` switch. No invented relay fleet and no guaranteed connection with completely blocked UDP without a reachable alternative transport path. Public discovery remains Sybil-vulnerable; auth slots and reachability of suitable helpers remain availability limits. Bootstrap nodes are external infrastructure of the library. Real NAT, CGNAT, proxy, scaling and packet-loss tests remain open in #72. Do not treat claimed capacities as checked provider commitments. All product changes are local on `codex/149-hyperdht-relay`, not yet integrated or published.

Fable's further engineering notes on durable helper search, suitability and actual forwarding are recorded as the planned follow-up task [#152](https://github.com/J-ARTS/de.sketchdraw.io/issues/152). They are not completed fixes of this run.
