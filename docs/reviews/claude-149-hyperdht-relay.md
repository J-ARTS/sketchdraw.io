> Codex note on the actual status (11.11.2026): This report, begun by Claude, describes the early draft. Sonnet5.5/high was later continued with native community helpers but ended with API 429 before full acceptance. Statements about UI, guest authority and evidence here are not a final actual status. Authoritative for the final checked state are `codex-149-validation.md` and `149-decentralized-relay-decision.md`; there later Codex fixes and the additional Fable 5.2 sparring are documented separately.

# Issue #149 – HyperDHT + Relay (Claude Code implementation)

Tool: Claude Code, model `claude-sonnet-5-5`, effort `high`. GitHub, ledger, Graphify, commits and PR are handled by Codex. This report begins with the architecture draft (before implementation) and ends with the actual check evidence (section "Evidence").

## 1. Goal and scope

Flow "paste link, enter PIN, connected" without router configuration. For this mode the user explicitly allowed relay infrastructure; this replaces the "strict no relay" wording in AGENTS/CLAUDE only for the new mode. The previous Trystero mode and the manual strict mode remain available unchanged.

**No** productive relay endpoint is delivered or claimed. Delivered are a runnable, self-operated relay (`relay/`), a configurable endpoint in the interface and an operating guide. It is not promised that every firewall/proxy works.

## 2. Transports

| Route | Who | Where | Purpose |
| --- | --- | --- | --- |
| Direct (HyperDHT, Noise secret stream) | Electron only | Main process (`electron/direct-service.ts`) | Hole punching, no relay data path |
| Relay (WebSocket, own E2E channel) | Electron renderer and browser | Renderer (Chromium network stack, uses proxy/PAC) | Fallback if UDP/hole punching fails |

- Topology: **star**. The host (document authority) holds one channel per guest; guests see only the host. Updates from one guest are distributed by the host to the others via the existing `excludePeerId` logic of `bindCrdtTransport`. Participant limit as before 25 (incl. host).
- The guest **starts direct first**; after 1.5 s (or immediately on failure) the relay route starts in parallel. The first completed, authenticated channel wins, the other is closed. The direct attempt ends after 4 s. No waiting for unreachable DHT bootstrap nodes.
- The host listens on both routes simultaneously (DHT server in main, relay registration in renderer). Only direct, only relay or both is possible; browser hosts use only relay.
- Native modules (`hyperdht`, `sodium-native`, `udx-native`) run exclusively in main. The renderer receives only opaque, already end-to-end secured frames via a narrowly scoped, validated IPC interface (`direct:invoke` / `direct:event`).
- The relay (`relay/server.mjs`, `ws`) forwards only encrypted records, keeps state exclusively in memory and knows neither document nor PIN.

## 3. Link and authentication

Link: `https://<web-app>/#sketchdraw-hdht=<base64url(JSON)>` with `{ v, s: session ID (32 bytes hex), h: Ed25519 host key (relay channel), d: HyperDHT public key (direct channel), r: relay URL?, i: document ID, e: expiry }`. The fragment never leaves the browser toward a server. **The PIN is not in the link**, not in logs, errors or in the relay.

- **Host authenticity:**
  - Direct: HyperDHT connects via Noise against the pinned public key (`dk`); additionally `remotePublicKey` is checked.
  - Relay: ephemeral X25519 ECDH; the host signs the transcript (label, session ID, both ephemeral keys, both nonces) with the pinned Ed25519 key `hk`. Keys via HKDF-SHA-256 (salt = transcript hash), separate AES-256-GCM keys per direction, counter nonces, strict order (loss/replay/reorder aborts the channel). A relay cannot impersonate the host nor read anything.
- **PIN:** 6 digits (CSPRNG), sent only after establishing the authenticated, encrypted channel — as `HMAC-SHA-256(PIN, label ‖ channel binding ‖ session ID)`. There are no PIN-derived keys and thus no offline dictionary oracle. The host limits failed attempts **per PIN generation and independently of guest identity**: from 5 failed attempts a lockout time with doubling applies; after 20 failed attempts the PIN is permanently used up ("renew PIN"). Attempts are reserved before the check (no parallel guessing).
- **Role:** The host assigns the role (`viewer`/`editor`) from its own configuration and shares it in `AUTH_OK`; no self-claim by the guest. Viewer `update`/`asset` messages are discarded at the host (channel is closed) and not sent by the guest transport; additionally the adopted document is read-only locally.
- **Fresh channel per connection:** Every (re)connection performs a new key exchange with new ephemeral keys; the PIN response is bound to the channel and therefore not reusable.

## 4. Lifecycle

- **Connected** only after: channel → host authentication → PIN accepted (`AUTH_OK`) → document bootstrap (`bootstrapRoomDocument` + `adoptRoom`). The transport reports `ready` after `AUTH_OK`; the interface shows "Connected" only after the document takeover.
- Heartbeat: PING every 10 s, abort after 30 s without incoming data. Authentication/handshake timeouts 10 s.
- Reconnect (guest): exponential backoff 0.5–8 s with jitter; 3 attempts before the first connection, 8 afterward; then state `error`. Final errors (wrong/locked PIN, key mismatch, session ended) are not retried. Host relay registration is renewed with capped backoff (max. 30 s) while the session runs. After reconnection `bindCrdtTransport` reconciles via state vector.
- Cleanup: ending the session, document switch (authority change in the panel), panel unmount and window destruction/navigation (main) close all timers, WebSockets, streams and the DHT node.
- Limits: messages (sync 256 KiB, update 4 MiB, awareness 64 KiB, asset 8 MiB), WS record 64 KiB, outbound queue 16 MiB, relay: frame, rate, connections per topic/IP/total, timeouts, backpressure.

## 5. Integration

- `CollaborationTransport` remains the interface to `bindCrdtTransport`/`bootstrapRoomDocument`; `mode` is extended with `hyperdht-relay` (additive: `route`, state `reconnecting`).
- `CollaborationPanel.vue`: mode "Direct + relay" (default when direct bridge or relay URL is present), legacy mode still selectable via "Network"; guest: link + PIN, progress, cancel, retry. Relay endpoint in "Network" (stored locally). An authority change ends the session (existing generation/adoption protection logic remains).
- `whiteboard.ts`: `adoptRoomDocument(controller, { readOnly })` sets a write lock (`canWrite`) for viewers.

## 6. Risks / remaining gaps (in advance)

- HyperDHT issue #296 (relayThrough/probe fan-out): no generic DHT proxy; `relayThrough` is not used. Residual risk of the dependency remains.
- `@hyperswarm/dht-relay` is labeled by the project "DO NOT USE IN PRODUCTION" and is not used; the relay is its own, limited forwarder.
- WebCrypto Ed25519/X25519 requires current browsers (Chromium ≥ 137, Firefox ≥ 130, Safari ≥ 17); otherwise a clear error message instead of silent degradation.
- The host is a single point of truth (star); if it fails, the session ends. Metadata (IP, time, topic hash, data volume) is visible to the relay operator.
- Link holders (without PIN) can trigger PIN lockouts (availability, not confidentiality); remedy: "renew PIN".
- Loopback test proves no multi-network/NAT/proxy/platform capability; #72 remains open.
