# Codex implementation and self-review: Strict P2P v1

Status: 17.10.2026 17:07 Europe/Berlin, local working files based on `654a416e2f7c66112b751fc1107bae8c4892951a`; independent root overall acceptance and renewed Linux CI still pending. Tickets: [#14](https://github.com/J-ARTS/de.sketchdraw.io/issues/14), shared authority from [#13](https://github.com/J-ARTS/de.sketchdraw.io/issues/13). Actual tool: OpenAI Codex, delegated implementer `/root/domain_review`. This is not a Claude Code or Antigravity report. Their earlier P2P run had supplied no product code; the takeover was commissioned by root within the authorized scope.

## Result and limit of the statement

`src/collaboration/` contains the owner/guest factories on real browser WebCrypto and the native WebRTC API. There is no production dummy connection, no second owner controller, no server mediation and no STUN/TURN configuration. The native connection is **positively proven** on Linux: two real Chromium contexts and two real Electron windows passed in two CI runs. The second run additionally confirms the active Electron sandbox including the startup flag and window preferences; the Chromium run is a browser comparison without a sandbox claim. The complete two-app UI test reached pairing and removed mutation, then revealed a real operating defect: the status message covered the button for checking the pending result. The gateway and store both pass the two possible orders of result and mirror in two additional integration tests. The front-end agent corrected the layout. The independent local repetition passes the Chromium factory and the complete product UI; Electron still fails on this Mac with a direct connection without candidate pairs. The positive Linux sandbox evidence remains separate from this. The root overall acceptance is pending.

The native test requires a successful data exchange. A timeout is neither skipped nor counted as success. The complete two-app UI acceptance is run on root request in Linux CI; it treats a confirmed document element and a still-pending preview explicitly separately.

## Implemented contracts

- Public exports conform to [contracts-p2p.md](../contracts-p2p.md) §3: `createSessionIdentity`, `createOwnerSession`, `acceptInvitation`, the associated session/pairing types, and readonly source/gateway/lifecycle composition.
- P-256/SHA-256 with a non-exportable private key, runtime registration of valid identity handles, exactly signed UTF-8 JSON payloads, 64-byte WebCrypto signatures. Both signed pairing packages bind session, role, complete SDP, nonce, expiry time and DTLS fingerprint. Eight groups of four yield the complete 128-bit comparison code.
- The actual first remote DTLS certificate hash is checked against the signed SDP before document release. Both human confirmations and signed counter-confirmations are required. If the native certificate function/chain is missing, it closes. The successful native Linux factory tests also passed this certificate check; the rejection logic is checked separately in the protocol test.
- Additively approved by root: `PairingReview.ownerDtlsFingerprint?` and `peerDtlsFingerprint?`. Both factories deliver the complete verified signed values; tests compare them on both sides. §3 was supplemented accordingly.
- Timer correction after a root finding: the owner has 30 s from the imported answer; on the guest side the short network deadline only starts with its explicit code confirmation, if the transport is still missing. Before that, a limited local 5-minute deadline runs for manual answer transmission. The original monotonic owner invitation deadline remains authoritative and is not extended. The two minutes for fingerprint confirmation begin after verified DTLS setup. Repeated confirmation does not reset the deadline. Native terminal connection errors remain grounds for abort. Three regressions check the sequence.
- Exactly two reliable, ordered data channels; `iceServers: []`, no media, no additional transport type/channel/renegotiation. Manual complete gathering with deadline, new connection on reconnect, explicit timeouts and heartbeats.
- Strict, bounded JSON and wire validation including duplicate/dangerous keys, non-finite numbers, unknown fields and disallowed `null`; SDP import refuses media and relay/srflx candidates.
- Signed manifests, reservation before allocation, ready handshake before binary chunks, actual SCTP maximum and own 16 KiB maximum, header/offset/chunk count/duplicate checks, overall hash, fatal UTF-8 decoding and domain validation before mirror installation. The receive reservation is held until actual validation/use.
- A shared owner retention budget for hash queue, snapshots, commit log and referenced peer queues; the same commit bytes are counted once. Limits: 256 commits/64 MiB, at most four guests/two additional pairings, globally two inbound transfers/80 MiB, per connection one inbound/outbound transfer and a shared bounded send buffer. The result digests/outputs are limited owner-wide to 1,024; their closed small schemas lie under 4 MiB in total. No complete document in the result journal. Resource overflow closes the affected connection or the collaboration; local authority processing is preserved.
- A single owner-authority write path for guests and local actions. The guard binds role, currently authenticated connection, scope and session. An old waiting connection is not retroactively authorized by the reconnect. CAS, actor-related undo/redo, no-op without revision, ID/intent digest check, high-water mark and outputs use the shared authority. Three deviating reuses of an accepted request ID close the peer.
- Reconnect keeps identity, scope and unresolved intent. Original bytes/ID/digest remain stable until clarified; no automatic new ID, no optimistic canvas commit and no automatic CAS retry. Result and mirror come separately: `committed` confirms the owner revision; the UI must hold the respective draft until the matching confirmed mirror.
- Retained commit sequences are reloaded. Internal wire concretization: a fresh nonce-bound `checkpoint` with `transferId: null` confirms only an already locally validated identical revision/hash basis; it installs no other state. Afterwards gapless retention commits follow. If the sequence is incomplete, a fully validated snapshot follows. Stale/foreign checkpoints allow no mirror change.
- The guest has no domain controller. It holds a validated confirmed mirror and a local lifecycle barrier that synchronously freezes new transmission and mirror installation; cancel resumes processing. Sent unresolved IDs are held in the barrier. Revocation/leave keeps the last received state readable.
- An owner end revokes peer bindings synchronously and finalizes only the peer group; local history/bindings remain. An already completed or deviating authority does not prevent closing PCs, invitations, timers and subscriptions. A best-effort closing frame waits at most 250 ms without demanding a remote ACK. `getStatus()` remains readable after owner close.
- Guest MCP scope registration is deliberately refused with `ACCESS_DENIED` as long as the separate authorized local grant bridge is not delivered. No assumed or simulated guest MCP integration; this integration scope named in the contract remains open.

## Checks

Environment: macOS 14.6.1 (23G93), arm64, Node v22.16.0; installed package pins: TypeScript 6.0.3, Vitest 5.0.5, Playwright 1.64.1, Electron 44.9.0. The native browser run uses the installed Playwright Chromium; root diagnosed the browser state separately as Chromium 156.

| Check | Actual result |
| --- | --- |
| `npx vitest run tests/unit/collaboration tests/unit/session` | **Passed: 46/46**, 4 files, last run 17.10.2026 17:05:08 Europe/Berlin, 2.03 s. Of these 25 collaboration tests, 2 additional store integration tests and 19 existing authority tests. |
| Strict isolated typecheck, command below | Passed in the previous state before the additional store tests; current test state checked by the Node project typecheck. |
| `npx playwright test --config tests/p2p/playwright.config.ts --list` | Passed: all three native tests recognized. This is not an execution of the positive UI acceptance. |
| `npx playwright test --config tests/p2p/playwright.config.ts` in the earlier local intermediate state | **Failed: 2/2** (then Chromium and Electron factory tests), each `DIRECT_CONNECTION_TIMEOUT`, approximately 30 and 31 seconds respectively. |
| Linux CI on `f8c55fb2d8250b236aa133609462894a402db40a` | **2 passed / 1 failed**: Chromium factory 496 ms, Electron factory 6.7 s; OS sandbox not confirmed as active in this run. UI connected, replicated a guest ellipse and failed at `locator.getAttribute` due to a document element plus draft with the same ID. |
| Linux CI on `654a416e2f7c66112b751fc1107bae8c4892951a` | **2 passed / 1 failed**: Chromium factory 623 ms, Electron factory 1.3 s with an explicit sandbox proof. UI failed after pairing/mutation at the covered result-check button; cause confirmed locally with identical error and Playwright trace. |
| `npx playwright test --config tests/p2p/playwright.config.ts` after UI correction, local state 17.10.2026 approx. 17:07 | **2 passed / 1 failed**, 35.1 s: Chromium factory 366 ms, complete two-app UI 2.2 s. Electron starts with the checked sandbox but fails after 31 s with `DIRECT_CONNECTION_TIMEOUT`; no candidate pair. No fully green local overall run claimed. |
| `npx tsc -p tsconfig.node.json --noEmit` | **Passed**, last after additional store tests and limited UI error diagnostics. This checks the Node/test context; the complete product check remains with root. |

Strict targeted typecheck:

```sh
npx tsc --ignoreConfig --noEmit --strict --noUncheckedIndexedAccess --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2022,DOM --types node --skipLibCheck src/collaboration/index.ts tests/unit/collaboration/*.spec.ts tests/p2p/native.spec.ts
```

The 25 collaboration tests use a paired RTC transport double only in the tests. WebCrypto, protocol, domain controller and authority remain real. The double can prove neither ICE nor native DTLS compatibility. Essential cases: bilateral confirmation before release, real signature/transcript check, wrong certificate, viewer bypass at the owner, CAS/no-op/actor-related undo/redo, duplicate and abusively reused IDs, lost response/identical reconnect, retention replay and snapshot fallback after 258 offline commits, lifecycle freeze/cancel, already closed authority, corrupt bulk transfer, small negotiated 4,096-byte limit with Unicode, and a valid document within 1 KiB of 32 MiB including an embedded PNG/image element (several thousand chunks).

The two new tests in `tests/unit/collaboration/store.spec.ts` combine the actual whiteboard store with owner/guest factories and the shared authority. Only the RTC transport is doubled: (1) owner receipt before a delayed mirror, direct terminal `queryOutcome` response, afterwards a matching mirror revision and explicit resolution of exactly this draft; (2) mirror before a delayed signed receipt and automatic resolution after its delivery. Both check empty pending/draft/conflict state and renewed possible editing. Thus the originally suspected backend starting defect was not reproduced in these concrete orders.

## Native diagnosis and next proof

Both native factory tests use real PeerConnections; the fixture only observes the native API. No mDNS mitigations or ICE services are used. Electron uses separate sessions, explicit window preferences `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true` and refuses all permissions. **Correction of the early test proof:** Playwright automatically added `--no-sandbox` at the earlier Electron start for lack of `chromiumSandbox: true`. The early Linux pass proves real P2P data exchange, but not an active operating-system sandbox. The revised test sets `chromiumSandbox: true`, checks `app.commandLine.hasSwitch('no-sandbox') === false` and the three relevant WebPreferences of both windows. The second Linux run passed these assertions. A startup error must not be circumvented by weakening. The Chromium factory and the product UI test use Playwright's browser standard and serve as a browser comparison; they claim no operating-system sandbox proof.

Historical diagnosis at the first local factory run on both ends: ICE gathering complete, two local/two remote candidates each, ICE/connection state remain `new`, no candidate pairs and no remote certificates. The Electron permission observation contains four checks for `media`, no `local-network` request. The source of a media permission is thus not proven to be a necessary grant for DataChannels; nothing was granted. An mDNS/environment cause is a hypothesis, not a confirmed error cause. This earlier local diagnosis does not refute the positive Linux proof; the later local product UI reproduction likewise established a native connection. The successful Linux DTLS connection went through the real remote certificate check.

Local artifacts (ignored `test-results`, to be uploaded permanently for CI):

- `test-results/p2p/native-two-native-Chromium-68c47--no-configured-ICE-services/native-peer-0.json` and `native-peer-1.json`
- `test-results/p2p/native-two-sandboxed-Elect-82169--and-exercise-native-WebRTC/electron-peer-0.json`, `electron-peer-1.json`, `electron-permission-events.json`
- Corresponding Playwright attachments/error contexts under the same directories. Diagnoses contain states/counts instead of complete SDP/IP dumps.

The revised UI test, after the guest commit, waits for `[data-render-state=document]` at both ends and resolves a visible pending outcome via "Ausgang prüfen" ("check outcome"), until no `draft` remains. A preview is neither counted as a confirmed element nor ignored with `first()`.

The complete UI test under `tests/p2p/native.spec.ts` uses two separate browser contexts with the real app at `/`: owner draws a rectangle, UI invitation/answer with editor role, complete code comparison and checkboxes, no diagram at the guest before confirmation, new guest ellipse with the same element ID at the owner, leave dialog and afterwards an independently editable local copy. No direct test mutation of the product store and no simulated release.

Verified Linux evidence: [Run 39041998555, Job 117423198082](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39041998555/job/117423198082), checkout `f8c55fb2d8250b236aa133609462894a402db40a`, 17.10.2026 14:44 UTC, Node 22.16.0 / Chrome Headless Shell 156.0.8078.4. The log deposited by root `/tmp/sketchdraw-p2p-ci.log` was checked directly (test outputs from line 397). [Diagnostic artifact](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39041998555/artifacts/12104288122), ZIP SHA-256 `ee27282db5b0a78d93d767a504ded2c72063ebd3728ae6283c30a652a4598524`. The later timer/UI test/sandbox changes are not yet checked by this earlier CI result.

Second verified Linux evidence: [Run 39042878369, Job 117425815814](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39042878369/job/117425815814), checkout `654a416e2f7c66112b751fc1107bae8c4892951a`, 17.10.2026 14:57 UTC. Log `/tmp/sketchdraw-p2p-second.log`: both factory tests successful, Electron start without `--no-sandbox`; assertions additionally confirm both isolated windows. [Diagnostic artifact](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39042878369/artifacts/12104349400), ZIP SHA-256 `27ba8b9ff5f146a92ef560c3b77d16b79b7d88c61b9a08e1d80f924e33fc836d`. Artifacts checked locally under `/tmp/sketchdraw-p2p-second-artifacts`.

Concrete UI finding: the guest had the same confirmed ellipse element as the owner, additionally the associated held draft and a visible "Ausgang prüfen" ("check outcome") button. The first synchronization message remained unchanged. The Playwright trace captured locally by the front-end agent shows 14 repetitions of `.notices … subtree intercepts pointer events`: the status bar lay over the recovery action. Neither a longer timeout nor forced clicks nor ignoring the draft fixes the product defect. The front-end agent corrected the layout through a shared vertical feedback stack; the test keeps normal clicks and the complete draft resolution. The independent complete repetition passes the UI test in 2.2 s including leave/copy and subsequent independent local editing. The new error diagnostics store only element states, feedback texts and the hit test of the button, no invitations/answers. They are written only on failure.

Current local repetition run on macOS, 17.10.2026 approx. 17:07 Europe/Berlin: the Chromium factory test now also passes. The Electron factory test starts without `--no-sandbox` and passes the isolation assertions, but again reaches no candidate pairs: two local/two remote candidates each, gathering complete, no remote certificate, timeout after 31 s. Four `media` permission checks, no grant; no new cause attribution. The current local artifacts above come from this run. The new UI error diagnosis was not generated with a successful UI. Checked front-end fix `src/renderer/App.vue`: SHA-256 `1fb89d9e0ec28b13c462a02bc8797eaacdad7ca09004912de1f2ee5b0bbea735`; the author/implementer of the fix is the responsible Codex front-end agent, not this reviewer.

Linux CI prerequisites and command (root manages the workflow):

```sh
npm ci
npx playwright install --with-deps chromium
xvfb-run --auto-servernum node scripts/linux-sandbox.mjs -- npx playwright test --config tests/p2p/playwright.config.ts
```

Port 5184 must be free; the configuration starts Vite itself. Upload all `test-results/p2p/**` even on failure. Tests require a real positive connection/mutation; no conditional skips, no TURN/STUN fallbacks. Windows, real separate machines/LAN, restrictive NAT networks and a large document via an actually connected native transport are not yet accepted.

## Read-only UI review for root

The `CollaborationPanel.vue` delivered in parallel was only read. Concrete integration findings reported back: owner cleanup after an already completed authority (here fixed plus regression), obsolete owner creation after an epoch change, pairing cancel during a successful guest join and readiness subscriptions (root had already been working on these), outdated completion status at `endOwner`, and a guest changed afterwards in the leave dialog (root added capturing/busy/epoch checks). Last reported and fixed by root with an epoch check: an unconditional `confirm` finally must not release the busy lock of a younger operation. The targeted panel race regressions and their release belong to the root integration; this self-report proves the complete product sequence described above, not all race cases of the panel.

## Sources of the technical check

- [W3C WebRTC: RTCDtlsTransport and getRemoteCertificates](https://www.w3.org/TR/webrtc/#rtcdtlstransport-interface)
- [W3C WebRTC: RTCDataChannel and bufferedAmount](https://www.w3.org/TR/webrtc/#rtcdatachannel)
- [Electron Session: permission handler](https://www.electronjs.org/docs/latest/api/session) – `local-network` is a documented permission name; this is no proof that a corresponding request took place here.
- [WebRTC primary source: local network access permission](https://webrtc.googlesource.com/src/+/refs/heads/main/api/local_network_access_permission.h)

## Checked working files (SHA-256)

The hashes reference local files, not a claimed integrated commit. Follow-up changes require renewed affected checks.

| File | SHA-256 |
| --- | --- |
| `src/collaboration/crypto.ts` | `49d76366f9d6715849d817bf7e47c093636ef2177566e7da5489538373633d47` |
| `src/collaboration/guest.ts` | `7678c31fcc9c5adae4d6c57441d672c81a20d3624262c5dd6b1457a14429c059` |
| `src/collaboration/index.ts` | `7c2841043c7524a893baf7079100e305f70a2a6ab8148a8a74d1000774c20017` |
| `src/collaboration/link.ts` | `c326369692ec6e64de7eb0f84715ecb3973b9859b32b5c63ad10e373cb3b8db3` |
| `src/collaboration/owner.ts` | `a0622fde42e8045e11af056760759869561e115756517e00a956f2a3006acad4` |
| `src/collaboration/primitives.ts` | `4e84d1b36be6627e68574e089805b604746c6797af7a677b77f28db00b1b8432` |
| `src/collaboration/sessions.ts` | `c4c46fd861cd9c09dbc89090e61672a809ddd0b7229b055197e3d5128a019c47` |
| `src/collaboration/types.ts` | `ef2d8464d13a2996a72ab71ca657f2c76da542209a2ed717e2dee96c72e34c64` |
| `src/collaboration/wire.ts` | `667d96478b6cf482297ef807da02eea2ae2b006b6d649ff8f91b99a6763ed726` |
| `tests/unit/collaboration/protocol.spec.ts` | `05ab929578c484fabe5fe85b02c72960ff455a0618c8b3c6bfe6623b062fcfe9` |
| `tests/unit/collaboration/rtc-double.ts` | `6b7fb324e439a12b5e6e92c7f8adb34b820c07ddd31330b37e5525096ce02092` |
| `tests/unit/collaboration/session.spec.ts` | `150b197c1061969cbcdb009201b24b9ca738804f124e84442241ddd8042c613a` |
| `tests/unit/collaboration/store.spec.ts` | `d8f76a4df4f0b775719efa45302a4766d7a8149fa2f8d32255cebe68df6ce407` |
| `tests/p2p/electron-main.cjs` | `87c687c2888be42319c703402e2b9db6d041d1f00197a5db669891ca2ffd6c95` |
| `tests/p2p/fixture.html` | `401e70153d3ce4782e0332bcb75aca23fe1134c9a968bb169c8136b47fb9b0d6` |
| `tests/p2p/native.spec.ts` | `f417c92fa86471429048fffb63a3a3b5415a5563f46a11a9776664770e23d8bf` |
| `tests/p2p/playwright.config.ts` | `c6a7a83ae14a0e0dbbba6163941b0bb8e00f7a962336792adeb52a012f4462ab` |
| `docs/contracts-p2p.md` | `c2204565064940cb2fd2b2dba88573dc05522a2e773c386a842891c45853b434` |
