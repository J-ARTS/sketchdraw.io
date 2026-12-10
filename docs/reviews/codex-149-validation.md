# Independent review: HyperDHT / relay (#149)

Status: ongoing implementation review; several defects proven and returned for correction. No overall acceptance yet.

## Starting state

`bd610f6`, macOS/Node locally. `npx vitest run --config vitest.config.ts tests/unit/collaboration tests/unit/session`: 9 files / 85 tests passed (11.11.2026). This covers the previous state only; it is no HyperDHT/relay evidence.

## Read-only architecture review

Actual tool: Codex subagent `/root/hyperdht_architecture_review`; no Claude output. The actual implementer is a separate Claude CLI, Sonnet 5.5/high.

- Keep the native HyperDHT runtime in Electron main. Peer discovery and UDX hole punching alone do not resolve blocked UDP. A separate encrypted WSS data path must also be ready when the host has no DHT access.
- The link pins the host identity. Only after an authenticated E2E channel is the PIN checked. No captured public PIN check value, and no PIN in the link or in logs. A host-wide attempt limit must not be bypassed by new peer IDs.
- A new connection after a path change or reconnect receives fresh keys and sequences. An old generation must no longer deliver messages or state changes.
- `bootstrapRoomDocument` so far only remembers `requested=true`; a lost first sync before a reconnect is not repeated. Check this in #149 on the new fallback/reconnect path.
- The existing automatic join installs the guest document as a local authority without a role. Viewer local editing and agent connection were recorded separately in #150. The new mode must correctly govern the store write gate and agent authority.
- Native packages must load from the built Electron artifact. A passing typecheck or a Node test alone does not prove a working Electron packaging.

## Open acceptance criteria

- Real local HyperDHT connection and bidirectional Yjs sync.
- Real local WebSocket relay when the direct path is unreachable; PIN, bootstrap and bidirectional sync.
- PIN errors, link/host manipulation, expired invitation, replay, viewer, and size/queue/connection limits.
- Abort/reconnect during bootstrap, relay failure, direct timeout, and late results after a document switch.
- The relay sees no PIN or plaintext; the UI reports a connection only after authentication and document sync.
- Browser/Electron connection, native package runtime, typecheck/regression/build.

Not proven by local loopback testing: different real NATs, corporate proxy/PAC/NTLM/Kerberos, a production WSS/TLS endpoint, and platforms other than the environments actually run. #72 remains open separately.

## First concrete implementation review

A read-only subagent reproduced three defects in the emerging code using in-memory bundling and Node: (1) six parallel incorrect PIN checks bypass the cooldown through completion modulo; (2) an old result after `renew()` blocks the new PIN; (3) `WireInbox.drain().failure` is discarded during the handshake and delivers a channel that appears open after the wire has closed. In addition, limits for the handshake inbox buffer were missing. These findings were handed to Claude at the first checkpoint for correction and regression; no fix proof yet.

The Claude session remains `7fcd65b3-bd16-4c09-8731-18ec7a9f4487`. The first run was interrupted in a controlled way and continued with the same model/`--effort high` plus concrete feedback. No other agent edits the implementation files.

## Second review checkpoint / ongoing feedback

- First PIN/handshake races re-checked independently: parallel attempts limited; a renewed PIN remains unchanged by old results (`PIN_STALE`); a closed wire aborts the handshake; inbox overflow detected.
- Reproduced with a real local relay: unauthenticated host registration displaces host/guests; a rejected WebSocket upgrade permanently consumes an IP slot. Returned as R2, with proof of ownership and full reservation release required.
- Further concrete cases returned as R3/R5/R6: a waiting `WireInbox.next()` on dispose; a large permitted message exceeds the relay burst without pacing; control messages without backpressure; native connects not closed on dispose; a hanging BYE prevents a real close; an asynchronous decrypt delivers a message after close.
- Partial positive proof: `WireInbox.dispose()` is now repaired; early DirectBridge events before the `connect` response are buffered in order. No overall acceptance derived from this.
- Ongoing explicit feedback path for Claude: `/tmp/sketchdraw-149-live-review.md` (R1–R6). Claude checks it before component/test completion. A second reviewer, `/root/hyperdht_lifecycle_review`, examined only the direct/channel lifecycle; no parallel edits.

## Third checkpoint: real relay and native runtime

- Codex independently ran `npx vitest run --config vitest.config.ts tests/unit/collaboration/hdht/relay-server.spec.ts`: **5/5 passed**, macOS, local working state 11.11.2026, log `/tmp/sketchdraw-149-root-relay-check.log`. Checked: data forwarding, foreign host takeover/preclaim/replay, authorized host reconnect, faulty/aborted upgrades followed by a valid connection. No full URL/PIN/Yjs acceptance test derived from this.
- A reviewing agent transferred 8,388,609 bytes (8 MiB plus message type) over the real local relay and encrypted channel after the pacing correction. The original burst defect is fixed.
- R7 still pending acceptance: a host stop must actually end existing channels, pacers, and the session promise; an oversized control message must close the real WebSocket, not just report a close.
- R8/R9/R10 native findings: stop/dispose during a pending `listen` does not reach the resources; `server.close()` can wait on listen and block destroy; an intermediate fix even closes a regularly successful listen before activation. The real SecretStream has no `writableLength`; its Streamx `write` also does not support a Node write callback. Reproductions with real Streamx/SecretStream prove an ineffective buffer limit and a never-ending send promise respectively. Claude received concrete correction hints and must prove real native regressions.
- Positive from the lifecycle review: framing for split headers/payloads, multiple frames and oversize rejection checked. This does not replace a working direct channel.
- Two separate Codex reviewers read the core transport/auth and the native lifecycle/IPC. Live feedback `/tmp/sketchdraw-149-live-review.md`, now R1–R10. Claude remains the sole implementation author.

## Fourth checkpoint: session authentication

- Independent Codex run: `npx vitest run --config vitest.config.ts tests/unit/collaboration/hdht/{pin-gate,relay-channel,channel-io,relay-server}.spec.ts`: **4 files / 31 tests passed**, 11.11.2026 19:39 local, log `/tmp/sketchdraw-149-root-protocol-check.log`. No full direct/UI proof yet.
- R7 independently passed: a host stop closes encrypted channels and later sends fail; oversized control messages close the actual WebSocket.
- R11 real relay reproductions: abort during auth leaves the host peer/socket behind; parallel PIN successes exceed the participant limit; the first sync message hits a guest host peer that is still being built asynchronously and triggers `PROTOCOL_ERROR`. For the last two cases the digest was deliberately delayed to produce regular async interleavings deterministically.
- R13 real relay reproductions: a kick is automatically reverted (the guest reconnects); an explicit host end terminates the relay before the closing message, so only `CONNECTION_LOST` instead of `SESSION_ENDED` appears.
- R14 real relay reproduction: an expired original link is rejected locally, while only an extended `e` field still allows login at the host. A binding host expiry time and a check after asynchronous authentication are required; existing authorized sessions may remain.
- R12 native restart after an aborted start still takes over the old start promise. R15 adds acceptance for guest role/MCP even with the same document ID and an atomic document transition.
- Claude was explicitly resumed with all R1–R15 in the same CLI/model/effort run before the next test phase; implementation continues exclusively through Claude. New findings are not yet accepted as fixed.

## Independent native re-check passed

A Codex lifecycle reviewer examined `electron/direct-service.ts`, snapshot SHA-256 `0d641a3ec3e4f87fa2387aa50aef67daf91239f046cdb3afaeed2fd323528f58`, with its own reproduction `/tmp/sketchdraw-review149-direct.mjs` (no repository edits):

- Successful hosting stays active; a stop during startup followed by an immediate restart produces separate generations; a late old `listen` stays inert.
- A never-ending native close/destroy is bounded after 2,004 ms.
- Real Streamx: drain resolves the send, 7 MiB + 7 MiB reserve correctly, and a further large send is rejected; close ends waiting sends; host stop preserves outgoing channels.
- Real local HyperDHT test network: both ends have the same handshake binding, bidirectional transfer including 8,388,609 bytes exactly, stop closes the connection, restart rotates keys, and re-joining works.
- `streamx@2.28.1` is a direct runtime dependency, deduplicated with SecretStream. Native packaging is statically matching, but there is no actual Electron package proof yet.

R8/R9/R10/R12 are thereby confirmed fixed within the checked native scope. New UI/transport changes and the final overall regression must be checked separately.

## Review checkpoint: decentralized helper addition (local, no acceptance yet)

A user correction and a further community relay attachment require native voluntary helpers without their own fixed endpoint. Architecture rationale: `149-decentralized-relay-decision.md`. The Claude session remains `7fcd65b3-bd16-4c09-8731-18ec7a9f4487`, Sonnet 5.5/high, segment 5 running. Root and the Codex reviewers change no implementation code.

New independent reproducible findings returned to Claude before overall integration:
- R20: synchronous host replacement deletes the room; the shared hub forwards an oversized binary record.
- R21/R25: hub/helper dispose depends on transport close callbacks that were already discarded; connections/timers are retained.
- R22: a delayed DHT announcement resets status after stop; refresh rejection unhandled.
- R23: an asynchronous unannounce before detach leaves the old host key during an immediate restart.
- R24: parallel discovery requests without an overall budget.
- R26: a synchronous close replay still produces open and a keepalive interval.
- R27: an abort during helper connection setup can leave a registered ghost host.

Reproductions (local temporary check working files, not a finished product acceptance): `/tmp/sketchdraw-149-hub-review.mjs` (0/3), `/tmp/sketchdraw-review149-helper.mjs`, `/tmp/sketchdraw-149-peer-relay-review.mjs` (0/2). The authoritative items remain the checked file snapshots in the respective report; ongoing Claude changes may correct them later. New three-/multi-peer acceptance, UI, and the final overall state remain open.

### Confirmed positive additions to the helper review
- `/tmp/sketchdraw-review149-helper-real.mjs`: real isolated HyperDHT network with three bootstrap nodes; default-off 0 nodes, start exactly 1 helper node, correct service discovery, session ad only after signed host registration, withdrawal after host leave and opt-out; exit 0.
- `/tmp/sketchdraw-149-session-race-review.mjs`: 4/4 passed. R16 buffered AUTH, BYE SESSION_ENDED, AUTH_OK + early sync in the real DirectLink with controlled bridge replay. A real local WSS host/guest connects despite a deliberately never-completed native connection and discovery.
- `/tmp/sketchdraw-149-peer-relay-review.mjs`, only the test `session helper discovery`: two real shared hubs with real E2E/PIN/session logic, controlled native adapter. Failure of the first helper, stale key still in discovery, yet a connection and reception succeed via another helper. No replacement for a real DHT/Yjs multi-peer acceptance.
- Main/preload built in memory with real esbuild options; both passed. Native helper/hub only in the main bundle. New IPC validation: 5 valid + 7 invalid requests handled correctly. No installer proof.
- Claude reports 17 files / 138 tests of the existing set passed. The root interrupted segment 5 after that at the review checkpoint (CLI error_during_execution by SIGINT, no successful overall completion), and started segment 6 with R17–R27 and the complete remaining task. Model unchanged: Sonnet 5.5/high.

## Claude limit and confirmed substitution

Segment 6 ended with API 429/is_error=true: "session limit", reset 00:40 Europe/Berlin. No successful completion despite CLI subtype success. Under the existing AGENTS.md substitution approval of 17.10.2026, Codex takes over the open implementation fixes, UI and tests. Actual roles kept separate: the previous code was by Claude CLI Sonnet 5.5/high; the following changes are by Codex. Separate areas of ownership before the start: native/lifecycle + tests; hub/ChannelSocket/PeerRelayHosts + tests; guest store/CRDT/UI + tests; root session integration/multi-peer acceptance/tracking. No further Claude call before the reset and no circumvention of the limit.

## Codex final review and supplementary regressions

After the Claude limit, Codex carried R17–R28 to completion in separate areas. Native partial acceptance: 26/26; hub/adapter 53/53; guest/CRDT 34 targeted unit cases. Frontend: 11/11 combined browser cases; then two new delayed race reproductions were added and all 6 HDHT UI cases passed again. The two UI fixes prevent a host start for a document that has since changed, and a retroactive reset after a double stop. Browser WSS is real; native IPC is simulated in these UI tests; the root checks the built Electron application separately.

- **R29:** an own encrypted reproduction could hold 10,000 empty continuation fragments without raising the byte budget. Codex enforces canonical 60 KiB continuations and non-empty final fragments and clears partial buffers on close. After the repro, the first record gives `RECORD_INVALID`, retainedFragments 0. 52/52 focused crypto/PIN/invitation/session/coordinator tests passed. The previously ineffective R6 test now holds the actual AES decryption and checks suppressed output after close.
- **R30:** user review of `relayThrough` checked: not setting the option is not enough against foreign handshakes. The documented HyperDHT firewall hook is used in DirectService for targeted rejection; full upstream protection remains outside this claim. Evidence to be added in the native regression.
- **CSP:** real browser check revealed local relay ports that the validator allowed and CSP blocked. Only `ws://127.0.0.1:*` and `ws://localhost:*` added; remote remains WSS. A native Chromium 152 probe confirms that IPv6 literals in CSP are ignored and that localhost reaches a pure ::1 server. IPv6 loopback URLs are therefore normalized to localhost.
- **Initial overall unit run:** 680/683 passed; three first real DHT cases under overall load failed with a timeout. Complete subsequent HDHT run 16 files / 113 tests passed. Local test nodes are explicitly bound to 127.0.0.1 like the upstream testnet factory; final overall acceptance still separate.
- **Build lifecycle:** `node --test tests/unit/*.test.mjs`: 61/61 passed, 11.16 s, log `/tmp/sketchdraw-149-build-lifecycle-tests.log`.

All figures refer to the respective local snapshot; final tests and platform limits follow. No public relay pool, internet NAT evidence, or signing/release derived from this.

## Built desktop app and macOS package: confirmed acceptance

Status: 11.11.2026, local working branch before commit. Complete unit suite after the loopback correction: **91 files / 692 tests passed** (root 7.10 s, independent native reviewer 6.93 s). Complete typecheck and production build passed. The loops/candidate limits were not relaxed for this.

**Electron:** Six existing product/MCP/sandbox/IPC cases passed. The new seventh case starts two real Electron processes with unchanged product bundles; only app storage and DHT bootstrap are local fixtures. It confirmed native URL/PIN connection, editor sync, guest MCP withdrawal and helper opt-in. On the first run the final state failed: R31, native `hostStop` ran in parallel before the intended final flush. After orderly cleanup, the additional delayed browser repro (7/7 HDHT UI cases) and the real Electron case (2.5 s) passed. Afterwards the guest remains read-only/MCP-locked; an explicit local copy restores local authority. Logs: `/tmp/sketchdraw-149-final-electron.log`, `/tmp/sketchdraw-149-electron-r31.log`, `/tmp/sketchdraw-149-ui-r31.log`.

**Native packaging:** `CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --config electron-builder.json --dir --publish never --config.directories.output=/tmp/sketchdraw-149-package` succeeded. Actually started macOS arm64 package: `app.isPackaged=true`, sandbox/contextIsolation active, NodeIntegration off; bundle hashes match the checked build. The MCP SDK initializes all six tools and refuses access without active authority. HyperDHT 6.36.0 / Streamx 2.28.1 / native addons actually loaded from `app.asar` transferred 8,388,608 bytes byte-for-byte in the isolated DHT. Compact machine-readable evidence: `149-local-validation.json`.

The first temporary package checks failed on check-script/path assumptions (Streamx forbids the package.json subpath; on macOS `/tmp` is a symlink to `/private/tmp`). Calls corrected; successful results above; no product change resulting from this. No published installer, no signing/notarization evidence, and no Windows/Linux package start. These platforms require separate CI runs.

## Final acceptance after Fable sparring and overall sync (#149/#150/#151)

Status: 11.11.2026, local branch `codex/149-hyperdht-relay`, base `bd610f6`, not yet committed or integrated. This section replaces older intermediate figures for the current acceptance; previously failed checks and corrections remain above as history. The concrete source and package hashes are in `149-local-validation.json`.

**Sparring actually used:** Claude Code 2.1.321, `claude-fable-5-2 --effort high`, session `5db4e51b-d87f-4bd2-a71a-44ca84903e8c`, completed, 50 turns, 508.246 s. The older CLI could not run this model; no model switch was reported as Fable. The original review, a separate Codex counter-review and measured CLI costs/tokens are preserved in `claude-149-fable-sparring.md` and `149-fable-metrics.json`. Fable read code; implementation fixes and all tests come from Codex.

**Corrected:** all five material Fable finding groups (overall state/silent sending, control frame backlog, hub total buffer, premature direct abort/link, PIN reconnect/flapping) as well as the remaining native completion window R31. An early relay link remains available as an explicit action while the native start is still running; the working gateway path is not blocked by blocked UDP. Grace until close or one second is not a remote ACK.

**Images and overall document state:** new user requirement in #151 implemented. Normal deltas remain limited to 4 MiB. Larger exact Yjs states/deltas are transported up to 64 MiB in 48 KiB payload packets with a 60-byte header, SHA-256 and offset/length checks. Eight receive reservations, 64 MiB in total, 30 s idle, 120 s overall deadline; standard join deadline still 35 s. No JSON regeneration with foreign Yjs IDs. The document format remains unchanged (32 MiB JSON, 8 MiB per image, 20 MiB image data in total, 100 pages). Old four-MiB APIs and role checks are retained.

The independent counter-review reproduced three defects in the first transfer draft: hash buffer released too early, incremental document-ID change possible, blocked send hanging on abort. All original repros pass after the root correction; the regressions are stored as tests in the local working state. The multi-peer test also found an impermissible sync-response request to a viewer after reconnect; binding corrected. Queues distinguish connection generations and do not retransmit partial broadcasts to recipients who have already succeeded.

**Real document proof:** two integration tests transfer a complete PNG with 1024 × 896 RGBA pixels, valid CRCs/zlib and a Yjs state above 4 MiB. Compared are the entire document content and hashes of the actually decoded image bytes. Included are two pages, shape, freehand path, text, sticky note, annotation, comment and task. Via the real local encrypted WebSocket relay, editor and viewer receive the same content; after a new large graphic from the editor, host change and viewer interruption with a new connection, everything converges. Via the real isolated HyperDHT network, host/guest content, note change and a second large guest PNG are likewise identical. This checks the host as a document participant; relay helpers receive no decrypted document state.

| Check of the final local state | Result | Evidence |
| --- | --- | --- |
| `npm run test:unit` | 96 files, **751/751 passed** | `/tmp/sketchdraw-151-final-unit.log` |
| `npm run typecheck` and `npm run build` | both passed | `/tmp/sketchdraw-151-final-typecheck.log`, `/tmp/sketchdraw-151-final-build.log` |
| `node --test tests/unit/*.test.mjs` | **61/61 passed** | `/tmp/sketchdraw-151-build-lifecycle.log` |
| `python3 -m unittest discover -s tools/tests -v` | **22/22 passed** | `/tmp/sketchdraw-151-python-graphify.log` |
| `npx playwright test tests/ui/hdht-session.spec.ts --config playwright.config.ts --project=ui` | **10/10 passed**, 21.5 s | `/tmp/sketchdraw-151-final-ui-confirmed.log` |
| `npx playwright test --config playwright.config.ts --project=electron` | **7/7 passed**, 23.5 s; real native two-process connection included | `/tmp/sketchdraw-151-final-electron.log` |
| New local macOS arm64 directory package and `smokeInstalledApp` | built, real `isPackaged`, sandbox, MCP initialization/missing authority checked | `/tmp/sketchdraw-151-package.log`, `/tmp/sketchdraw-151-package-smoke.log` |
| HyperDHT/Streamx from the new actual `app.asar` | **8,388,608 bytes byte-for-byte** in the isolated network | `/tmp/sketchdraw-151-native-package.log` |

The first final UI run had 8/10 passed: two tests wrongly demanded a permanent abort after a one-time socket error. The corrected connection-generation path had already recovered. Only these expectations were adjusted: actual interruption, guest write lock/MCP withdrawal, delivery of the initially unsent ellipse and a new reverse-direction change must be proven. Both individual cases and then all ten cases passed. A non-recoverable active send error remains covered by a unit test. Another call used the non-existent Playwright project name `chromium` and started no tests; it was carried out with the existing project `ui`, as stated above. No product limits or test time budgets relaxed.

**Open limits and continuation:** public NAT/CGNAT/proxy/scaling checks remain with #72. No public helper fleet, universal reachability, maximum document load, or RSS/UDX/kernel limit proven. Fable's remaining search-load/suitability/forwarding check is recorded as a separate follow-up task #152, not a completed implementation. Windows/Linux package start, signature, notarization, installer and release were not performed for this state. All three implementation tickets remain open until integration into the target branch.

**Graphify:** `graphify update .` extracted 444 files but refused to overwrite because of 5,801 new nodes against 6,036 existing ones. It was not booked as a success and was not bypassed with `--force`; #145 was updated with a new repro. The separate ledger/traceability projection is regenerated and checked after the latest GitHub updates; it is not a fresh complete code graph.
