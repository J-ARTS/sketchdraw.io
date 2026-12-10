# Network and load test plan for Automatic P2P

Reference: issue #72, ADR 0003, `docs/contracts-p2p.md`. This document strictly separates what is deterministically proven locally from what requires a real environment. **Nothing from section 3 has been run; no entry there counts as passed.**

## 1. Deterministically proven locally

Test environment for the measured values: macOS 14 (Darwin 23.6), Apple M1 Pro (10 cores), Node 22.16, Vitest 5, state after commit `9d40f33` plus changes from #72. The tests use real P-256 signatures, SHA-256 and the real envelopes of the transport over an in-memory network (`tests/unit/collaboration/fake-trystero.ts`). They cannot demonstrate ICE/DTLS or a real broker, proxy or TURN server.

| Criterion from #72 | Test | What is proven | Limit |
| --- | --- | --- | --- |
| Connection loss and reconnection | `automatic-resilience.spec.ts` | Lost peers disappear from the status, sending to them fails with `PEER_NOT_AUTHORIZED`, after rediscovery the handshake runs again, sequences continue, old envelopes remain rejected | Network is simulated |
| Broker outage | `automatic-resilience.spec.ts` | Existing connections continue without the broker; new ones are discovered and admitted only after the broker returns | Simulated broker |
| Broker outage with the real Trystero strategy | `automatic-signaling.spec.ts` | After disconnection and `connect`, Trystero resubscribes to the same topics and announces itself again | MQTT client is a stub, not a real broker |
| Restart with the same identity | `automatic-resilience.spec.ts` | A newly created transport starts above the sequence of its predecessor and is not rejected as a replay | Precondition: clock does not run backwards |
| Rejected joins | `automatic-resilience.spec.ts`, `automatic-load.spec.ts` | A rejected stranger or the 26th participant does not disturb a running session and leaves no peer entry | |
| Duplicate and out-of-order reception | `automatic-resilience.spec.ts` | Repeated and older envelopes are rejected per channel; the next valid one is accepted | |
| Backpressure | `automatic-resilience.spec.ts` | 16 MiB of pending outgoing data is the limit (`TRANSPORT_BACKPRESSURE`), after which sending resumes | No real DataChannel buffer |
| Abort of large transfers | `automatic-resilience.spec.ts` | If the sender or receiver leaves the room in the middle of an 8 MiB transfer, it aborts, delivers nothing and releases the outgoing budget | |
| Roles and sizes at the receiver | `automatic-resilience.spec.ts` | A claimed role ≠ assigned role is rejected on every channel; empty and oversized messages do not leave the device | |
| No secrets in signaling | `automatic-signaling.spec.ts` | The real Trystero MQTT strategy publishes only hashed topics and `{"peerId": …}`; password, room ID, invitation ID, keys, session/document IDs and TURN credentials appear neither in topics, messages nor subscriptions | SDP/ICE offers arise only with real WebRTC connections; their encryption is provided by Trystero and is not checked here |
| No secrets in console and error texts | `automatic-signaling.spec.ts`, `automatic-resilience.spec.ts` | Errors are pure codes; during errors, replays, connection loss and broker errors the console contains no secrets, and the transport writes nothing; a static test forbids `console.*` in `src/collaboration`, `src/crdt`, `src/session` and in the panel | Broker logs of foreign operators cannot be checked |
| Load 25/50/100 | `automatic-load.spec.ts` | A full mesh of 25, 50 and 100 participants is built; a 64 KiB update reaches all others exactly once; everyone sends awareness to everyone | Only protocol and cryptographic costs, no WebRTC costs |

Measured protocol load (one run, guide values; the tests check only generous upper limits):

| Participants | Connections (n·(n−1)/2) | Building the full mesh | 64 KiB update to all | Awareness of all to all |
| ---: | ---: | ---: | ---: | ---: |
| 25 | 300 | ≈ 100 ms | ≈ 8 ms | ≈ 40 ms (600 deliveries) |
| 50 | 1,225 | ≈ 370 ms | ≈ 12 ms | ≈ 150 ms (2,450 deliveries) |
| 100 | 4,950 | ≈ 1.5 s | ≈ 20 ms | ≈ 530 ms (9,900 deliveries) |

Derivation: The signature, hash and verification effort of the protocol grows quadratically as expected, but remains uncritical up to 100 participants (all 100 participants together need about 1.5 s of CPU time on a laptop for all handshakes). The protocol is therefore not the bottleneck. The bottleneck is the real WebRTC connections: each person holds n−1 ICE/DTLS/SCTP connections, and every change is uploaded n−1 times. This was not measured.

## 2. Decision on topology and product commitment

- Automatic P2P is a **full mesh** (everyone with everyone). By default a room admits **at most 25 participants including oneself** (`AUTOMATIC_DEFAULT_MAX_PARTICIPANTS`). The configuration `maxParticipants` allows 2 to 100 (`AUTOMATIC_MAX_PARTICIPANTS_CEILING`); anything above is rejected.
- The transport rejects the participant above the limit during the handshake (`ROOM_FULL`), without existing connections or the session status suffering. The rejected person sees the generic connection error; the reason is not transmitted.
- **Product commitment until real measurement:** at most 25 simultaneous participants, and even that only after test R11 has passed. For 26 to 100 participants there is no commitment; there a different topology would be needed (for example a hub participant that forwards updates, or a visibly operated relay). It is not implemented and is compatible with the requirement "no central servers" only as an explicit operational decision.
- The limit is raised only when R11 has passed for the respective stage with the thresholds from section 4.

## 3. Open real-environment matrix (plan, not run)

Each test is to be documented in issue #72 with the app version and commit, operating system including version, network setup, result (passed / failed / restricted) and evidence (log excerpt without secrets, screenshot, measured values).

| ID | Scenario | Setup | Execution | Expectation | Status |
| --- | --- | --- | --- | --- | --- |
| R1 | Two devices, direct connection | Two devices in the same LAN, public brokers or own WSS broker | Start session, join via link, draw in both directions | Join, document retrieval, live sync | open (browser-to-browser via public brokers proven on 18.10.2026; this WebRTC path and its test have been removed from the interface since #162 / ADR 0007) |
| R2 | System proxy without sign-in | Corporate or test proxy (for example Squid), HTTP CONNECT, set manually in the operating system | App as Electron application and in the browser; start and join session | WSS signaling runs via the proxy; result per platform (macOS, Windows, Linux) | open |
| R3 | PAC file | Proxy configuration via PAC URL | As R2 | Chromium evaluates the PAC rules; a PAC with `DIRECT` for the broker works likewise | open |
| R4 | Manual proxy login | Proxy with basic authentication | As R2 | Sign-in happens via the operating system or browser dialog; a rejected login gives an understandable connection error. The Electron application does not register its own `login` handler (`electron/main.ts`); the behavior needs clarification | open |
| R5 | NTLM | Proxy with NTLM, Windows domain | As R2 | Sign-in with Windows credentials or documented restriction | open |
| R6 | Kerberos | Proxy with Kerberos/Negotiate, domain | As R2 (Windows and macOS) | Sign-in via ticket or documented restriction | open |
| R7 | TURN over TLS on port 443 | Own TURN server (for example coturn) with `turns:…:443?transport=tcp`, short-lived credentials; network blocks UDP | Create invitation with this ICE configuration, connect two devices behind separate NATs | Connection is established via TURN; without TURN it fails with symmetric NAT with a clear message | open |
| R8 | Symmetric NAT without TURN | Two mobile or corporate networks | Attempt to join | Documented failure with an understandable message | open |
| R9 | Real broker outage | Own MQTT WSS broker (for example Mosquitto or EMQX) | Connect three devices, stop the broker, keep drawing, start the broker, a fourth person joins, a device briefly loses network and returns | Existing connections continue without the broker; join only after return; reconnection within the broker's time limits | open |
| R10 | Multiple hosts and platforms | Windows, macOS, Linux; Electron and Chromium browsers | Mixed session with three platforms | Same document states (hash comparison), roles are enforced, also in the guest browser (viewer) | open |
| R11 | Load with real connections | Stages 25, 50, 100: headless Chromium instances on several hosts | Build full mesh, each instance draws at a fixed rhythm, then network loss of individual instances | Thresholds from section 4; the result determines the participant limit | open |
| R12 | Broker log review | Own broker with verbose logging | One session with join and reconnection | Log contains only hashed topics, peer IDs and encrypted offers; neither password, room ID nor document data | open |

## 4. Metrics and thresholds for R11

Proposal, to be agreed with Codex before the run:

- Building the full mesh: 95 % of participants connected within at most 30 s.
- Convergence: after a change, 95 % of participants hold the same state within 2 s, after 60 s all (hash comparison).
- Stability: at most 1 % unplanned connection drops in 10 minutes; each drop recovers without reloading.
- Resources per participant: memory and CPU below a previously defined limit on the weakest target device; upload per change is (n−1) × update size and is measured.
- Each stage receives its own result; if a stage fails, the limit remains below it.

## 5. Acceptance rule for #72

The ticket is closed only when R2 to R12 have each passed or have been adopted into the product commitment with a documented restriction (for example "Kerberos proxies are not supported"), and the participant limit is evidenced by R11.
