# ADR 0011 — Cloudflare TURN as third connection path: tested and discarded

Status: **discarded and removed** ([#303](https://github.com/J-ARTS/de.sketchdraw.io/issues/303)). The owner tested the path himself on 23.11.2026 and decided the same day: **the worker relay ([ADR 0010](0010-session-route-cloudflare-relay.md)) remains, TURN and the WebRTC data channel are removed.** His feedback on this: "Der Relay-Server als Worker funktioniert, wie er soll." (The relay server as a worker works as it should.) Measurement values of his test are not available for this document.

The rest records what was tested, so that the question is not reopened without this knowledge. The code stood from `6e975a4` on `main` until its removal.

## What was removed during the removal

`src/collaboration/hdht/turn-channel.ts`, the field `c` of the invitation, `turn`/`rtc` in `session.ts`, `acceptGuest`/`requestIce`/`openRelayGuestWire` in `relay-wire.ts`, the route `turn` in `cloud-relay.ts` and in the panel, the control text `ice` in the hub, `generateIceServers` in the worker, the option `iceServers` of the Node relay as well as the associated tests. What remained are the pre-filled relay address and the field height from the same commit.

For the operator to clean up: the worker secrets `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`, the TURN key in the Cloudflare account, then redeploy the worker — otherwise the last deployed state keeps issuing TURN credentials.

## Observations from the test

- Setup was error-prone: Cloudflare requires the token of the TURN key itself (`secret`, 64 characters), not a general API token; wrong values only show up as `404` (unknown key ID) or `401` (wrong token).
- TURN does not replace the worker: credentials and negotiating the data channel still require it. The path therefore brings a second service without saving the first.
- The worker relay ran in the same period in the Cloudflare network with three guests (see #302).

## Reason

The worker relay (ADR 0010) is deployed. Its free quota counts requests and runtime (100,000 requests, 13,000 GB-s per day). Cloudflare's TURN service, by contrast, counts data volume: 1,000 GB per month free, thereafter 0.05 USD per GB. Open is which path is established reliably behind a corporate proxy and which is cheaper to operate. This can only be clarified in the real network.

## What was tested

- **Third connection path "Cloudflare TURN"** in the selection. The invitation carries the carrier (`c: "turn"`); guests set nothing.
- **The worker remains the meeting point.** Host and guest negotiate a WebRTC data channel via the room (offer, answer, ICE candidates). Afterwards the guest leaves the room; the session data run via TURN.
- **TURN only:** `iceTransportPolicy: 'relay'`. This makes clear what is measured, and no device learns the network address of another.
- **Credentials:** The TURN key lies as a secret in the worker. The room issues time-limited credentials (14 h) only via a room connection.
- **Same security:** the same end-to-end handshake runs on the data channel as on every carrier. WebRTC's own encryption is not part of the trust model.

## Risks of the test

- **Costs:** Anyone who speaks the protocol can register as host and obtain TURN credentials. Consumption runs to the operator's account. Accepted for the test; for continuous operation a limit is needed.
- **Proxy:** TURN over TLS on 443 is not HTTP. Whether Chromium/Electron tunnels it through the respective proxy is exactly the open question.
- **Old versions:** Apps before this state reject TURN links as invalid.
- **Two paths at once** mean double maintenance until a decision is made.

## Not proven

No connection in the automated tests ran via `turn.cloudflare.com`. What was checked was the mediation via the room (also in the Workers runtime, with a substitute for Cloudflare's API), the handshake on the data channel and real WebRTC in the browser without a TURN server. The comparison in the real network was carried out by the owner himself.
