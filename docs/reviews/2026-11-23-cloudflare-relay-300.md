# Review: connection route "Cloudflare relay" (#300)

Status 23.11.2026, Cloud session Claude Code (model Claude Fable 5.2). Decision: [ADR 0010](../decisions/0010-session-route-cloudflare-relay.md). This report names concerns with error case, impact and alternative, as well as what is not checked.

## What is built

- Choice "Direkt (P2P)" (direct, P2P) / "Cloudflare-Relay" (Cloudflare relay) in the panel "Zusammenarbeiten" (collaborate), relay address, texts for it (German/English).
- `relay/cloudflare/`: Worker and Durable Object `RelayRoom` (one room per session) on the existing hub.
- Hub: `acceptTopic`; Node relay: room addresses `/v1/<topic>`; relay client: keep-alive of the waiting host.

## Concerns

| ID | Error case | Impact | Handling / alternative |
| --- | --- | --- | --- |
| CR-01 | The target picture says "without … relay server"; the app now offers one. | Statement in `CLAUDE.md`, `AGENTS.md` and promotional texts is no longer unreservedly correct. | Direct remains the default; the relay is an explicit choice per session and is explained in the panel. Adjust the target picture (owner/Codex). |
| CR-02 | A session link names an arbitrary relay (`r`). Whoever follows the link opens a connection there. | The named server learns the guest's IP address and time as soon as the guest clicks "Mit PIN beitreten" (join with PIN) – no content and no PIN. Pasting the link alone opens nothing. | The panel names the relay below the link before joining. Alternative: allow only known relays without asking (allowlist) – rejected, because self-operated relays would then not work. |
| CR-03 | Open relay: anyone with a key pair can open a room and relay data. | The operator's quota is consumed by strangers; on the free tier the service ends for the day. | Limits of the hub per connection; Cloudflare rules (rate limiting) before the Worker. Alternative: access key in the link – would put a secret into every invitation and would not prevent misuse by guests. |
| CR-04 | Quota exhausted or worker redeployed. | Running sessions lose the path. Host and guests try again (guest for five minutes); afterward "Verbindung … ließ sich nicht wiederherstellen" (connection could not be restored). The local drawing remains. | Message names the relay. No automatic switch to P2P (ADR 0010, point 2). |
| CR-05 | Workers do not report how much is pending to send on a connection (`bufferedAmount` is 0 there). | The hub's backlog limits ("slow consumer") do not apply in the Worker; a very slow guest lets data grow in the room's memory. | Limited by the rates per sender (4 MiB/s, burst 10 MiB) and the clients' deadlines (heartbeat 30 s). According to Cloudflare an object has 128 MB memory; what exactly happens when exceeded is not checked. Alternative: own acknowledgments in the room – not built. |
| CR-06 | The Workers runtime (compatibility date 2026-11-01) does not deliver binary messages as `ArrayBuffer` as long as `binaryType = 'arraybuffer'` is not set. | Without the setting the room forwarded empty records; the handshake hung. Found in the runtime test. | Fixed: the room sets the type and closes a connection that nevertheless delivers something else (1003). Test in both specifications. |
| CR-07 | A host waits without guests. | The hub disconnects after 60 s idle; in the runtime attempt without keep-alive after 85 s: `RELAY_CLOSED:idle`, re-registration. In the gap a guest would get "host not there". | Fixed: `ping` every 20 s. In the same attempt the host stayed registered and a guest joined after 85 s. |
| CR-08 | Company proxies with TLS inspection or blocked WebSockets. | Then even the relay route does not come about. | Message names WebSocket connections as the cause. Not checked; an HTTP fallback (long polling) would be a separate project. |
| CR-10 | The form before start became longer through the selection; in the default window (1280×800) "Mit PIN beitreten" slipped below the visible area. | Guests would have had to scroll; in the test the pointer afterward rested on the message "Session beigetreten" (session joined), which therefore stayed. | Fixed: link and PIN are in one row, the relay note below the button. A test checks that "join" is reachable without scrolling. |
| CR-09 | `wrangler` is a new development dependency (only in `relay/cloudflare/`, not in the app). | Larger tool stock, own lock file. | Separate package; the app and its installer contain nothing of it. |

## Checked

- Real Workers runtime (workerd 4.166.0 via `wrangler`, local): proof of possession with Ed25519 via `node:crypto`, wrong topic, guest without host, one session with host and four guests with comparison in both directions, two separate sessions, session end reaches all guests.
- Built desktop app (Electron, locally under Linux) as host via the self-operated relay: link without direct key, two guests receive the drawing, the relay helper of the device does not run, no CSP violations (`tests/electron/session-route.spec.ts`).
- Interface in the browser against the self-operated relay: selection, address check, three guests draw with the host, relay not reachable, ended session, English, dark theme.

## Not checked

- Deployment and operation in the Cloudflare network (no account in this session), `workers.dev` address, exhausted quota, several regions.
- The installed desktop app on macOS and Windows via the relay route (the Electron test ran locally under Linux; CI checks the other platforms).
- Two desktop apps against each other via the relay – in the Electron test the guests are library clients.
- Load tests (24 guests, large images) via the Worker.

## Addendum 23.11.2026: default, field height, TURN trial

| ID | Error case | Impact | Handling / alternative |
| --- | --- | --- | --- |
| CR-11 | The default relay address points to the Worker of the publisher. | All users share its quota; if it is exhausted, the relay route fails for everyone. | Field remains changeable; own relay possible. Observe before the release is distributed widely. |
| CR-12 | Text fields of the panel were brought to the height of the selection fields (42 px, owner's wish). | The form becomes 16 px taller. | The test that "Mit PIN beitreten" remains reachable without scrolling continues to run. |
| CR-13 | The most recently deployed Worker stems from the TURN trial and, with secrets set, issues TURN credentials to every room connection. | Strangers can route traffic onto the operator's account (chargeable above 1,000 GB/month). | Owner: delete the TURN key, remove the secrets, redeploy the Worker from the current state. |

Cloudflare TURN as a third route was trialled and dismantled again ([ADR 0011](../decisions/0011-poc-cloudflare-turn.md), #303). Checked in the Cloudflare network: the Worker relay with three guests (#302).
