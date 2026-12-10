# ADR 0003 — Trystero as an optional P2P transport adapter

Status: accepted; transport adapter, CRDT bridge and mode surface are implemented. Real proxy, TURN and load evidence remains open in [#72](https://github.com/J-ARTS/de.sketchdraw.io/issues/72). The Yjs data layer follows [ADR 0004](./0004-yjs-crdt-data-layer.md) and [#71](https://github.com/J-ARTS/de.sketchdraw.io/issues/71).

## Context

The existing collaboration uses a direct, encrypted WebRTC DataChannel between each guest and the owner. Offer and answer are exchanged manually; `RTCPeerConnection` receives no ICE servers. The implementation thereby fulfils the binding vision without central document, signaling, STUN, TURN or relay services, but cannot reach every NAT, firewall or corporate proxy situation.

Trystero 0.26.0 offers a uniform room, action and media API across several discovery strategies. The standard package uses public Nostr relays; other strategies use MQTT, BitTorrent trackers, IPFS, Supabase, Firebase or a self-operated WebSocket relay. These services exchange connection information. Application data then continues to run via WebRTC. An unreachable WebRTC data channel therefore does not become a WSS data channel merely because another Trystero strategy is chosen. TURN or a dedicated data relay adapter is required for that.

OpenPencil 0.16 is a robust reference for the combination of Vue 3, `@trystero-p2p/mqtt` 0.26, Yjs and `y-indexeddb`. The check refers to commit [`1c1986b20d15f2556c563d6c59d14a006269a40a`](https://github.com/open-pencil/open-pencil/commit/1c1986b20d15f2556c563d6c59d14a006269a40a). OpenPencil separates the transport from Yjs synchronisation and uses its own actions for updates, state-vector sync and awareness. This structure is used as a reference, not adopted unchanged.

Sources: [Trystero Signaling Strategies](https://trystero.dev/docs/signaling-strategies/), [Trystero Connections and Access](https://trystero.dev/docs/connections/), [Trystero Repository](https://github.com/dmotz/trystero), [OpenPencil Tech Stack](https://openpencil.dev/development/tech-stack), [OpenPencil Collaboration](https://openpencil.dev/programmable/collaboration), [WebRTC TURN](https://webrtc.org/getting-started/turn-server), [Electron Session Proxy](https://www.electronjs.org/docs/latest/api/session).

## Verified properties of Trystero 0.26

- `joinRoom()` manages signaling, `RTCPeerConnection` and an ordered DataChannel. Trystero is therefore a transport adapter and not a mere discovery helper.
- Actions support targeted messages, request/response, transfer progress, abort and receiver-side release. TypeScript types do not replace runtime validation.
- `onPeerHandshake` runs after the WebRTC transport has been set up and before the peer is activated. That is the right place for the Sketchdraw identity and grant handshake.
- The shared password protects the signaling key, but does not identify a person. The Trystero peer ID is a transient routing identifier.
- The default ICE configuration contains public STUN services. `rtcConfig.iceServers` replaces this list; `turnConfig` supplements it.
- Trystero 0.26 limits incoming actions by default to 256 MiB per room. Sketchdraw sets tighter, domain-specific limits.
- All participants of a room form a WebRTC mesh in principle. Trystero therefore recommends small rooms and provides no general participant limit.
- The action wire version changed in 0.26. Communicating clients must be updated together or separated via an explicit protocol version.

## Assessment of the signaling strategies

| Strategy | Suitability for Sketchdraw | Limit |
| --- | --- | --- |
| MQTT over WSS | First prototype: proxy-friendly, practically tested by OpenPencil, endpoints explicitly configurable | Public brokers are external infrastructure; the MQTT package noticeably increases the browser bundle size |
| Nostr over WSS | Good alternative multi-relay strategy with redundancy | By default several public relays and therefore a larger metadata surface |
| BitTorrent trackers | Direct, decentralised discovery in open networks | WSS trackers and ICE are frequently unreliable in corporate networks |
| IPFS | Decentralised discovery approach | Additional complexity and no solution for blocked WebRTC |
| Supabase/Firebase | Controllable, managed signaling infrastructure | Central provider and project configuration contradict the Strict Direct mode |
| Self-operated WSS relay | Clear operational and privacy control | Requires its own service; still transports no app data |

MQTT is used for the first Automatic P2P prototype, because WSS can be routed through Chromium's proxy stack and OpenPencil uses the same combination close to the product. The productive strategy remains exchangeable; public default brokers are not treated as a permanent availability guarantee.

## Decision

Sketchdraw receives two clearly separated connection modes:

1. **Strict Direct:** existing manual pairing without external signaling, STUN, TURN or relay services. This mode continues to fulfil the binding Strict P2P vision.
2. **Automatic P2P:** Trystero takes over signaling and WebRTC transport. The mode is explicitly activatable and displays strategy, endpoints, metadata effect and a possible TURN data path. Document data remains end-to-end transport-encrypted via WebRTC; TURN is configured only as a visible, optional fallback.

The existing `src/collaboration` contract remains authoritative during the migration for identity, roles, grants, permission epoch, session binding, size limits and error behaviour. Trystero actions carry signed Sketchdraw envelopes. A peer receives document access only after successful `onPeerHandshake` and after the Sketchdraw fingerprint/grant check.

The Yjs data layer is connected via a transport-independent contract. At least four logical action namespaces are treated separately:

- CRDT updates;
- state-vector and initial sync;
- transient awareness data;
- large assets with their own budget and backpressure.

A Trystero `send()` completion only confirms the local handover to the transport. Substantive commit or persistence confirmations continue to be expressed through Sketchdraw messages.

## OpenPencil as reference and delimitation

Adopted are the transport abstraction, the separate sync channels, Yjs state vectors, awareness as transient state, local IndexedDB recovery, bundled transactions and own rules for tree and order.

Not adopted:

- a room that anyone can join with the link without an individual role;
- random names or Yjs/Trystero IDs as identity;
- direct application of remote Yjs updates without Sketchdraw schema and grant checks;
- hard-wired public STUN/TURN endpoints or shared public TURN credentials;
- an unlimited full mesh or an unchecked 100-participant commitment.

OpenPencil's documentation describes the data path as direct, while the checked source state additionally contains public TURN configuration. Sketchdraw therefore shows a relay path technically and explicitly in the interface.

## Electron proxy and corporate networks

The Chromium switch `WebRtcHideLocalIpsWithMdns` protects local ICE addresses through mDNS names. It configures neither the system proxy nor routes WebRTC through an HTTP proxy.

MQTT/Nostr/WSS signaling in the renderer uses Chromium's network stack. PAC/WPAD and integrated proxy authentication can therefore work, but depend on the operating system, security zones and policies. No promise "behind every proxy" is made. `app.on('login')` may only answer confirmed proxy challenges with `authInfo.isProxy`; credentials are stored neither in the document nor in issues or logs.

TURN over TCP/TLS 443 can bridge blocked direct WebRTC connections, but is a real data relay. Credentials must be short-lived and must not be hard-wired in the renderer. A WSS data fallback would be a separate adapter and not a Trystero property.

## Topology and scaling

For small rooms, Automatic P2P mode can use a shared Trystero mesh. The initial participant limit remains conservative and is set only after measurements. A full mesh with 100 participants creates up to 4,950 peer pairs and is not an accepted target state.

For larger rooms, bounded topologies are compared before a product commitment: the existing owner star as CRDT bridge, a few selected replication peers or hierarchical groups. Yjs prevents duplicate application of updates, but does not solve peer selection, authorisation, load distribution or bridge failures automatically.

## Package and prototype finding

A temporary browser bundle outside the repository with `yjs@13.6.32`, `y-indexeddb@9.0.12`, `y-protocols@1.0.7` and `@trystero-p2p/mqtt@0.26.0` was successful. The fully exporting, minified test bundle came to roughly 158 KiB gzip: about 30 KiB for Yjs/persistence/awareness and about 127 KiB for Trystero/MQTT. `npm audit --omit=dev` reported no known vulnerability for this temporary state. This is a compatibility and size note, not a runtime or security proof.

## Implemented state as of 18.10.2026

`src/collaboration/transport.ts` defines the transport-neutral contract. `automatic.ts` implements `@trystero-p2p/mqtt@0.26.0`; `crdt.ts` connects its separate sync, update and awareness actions with the Yjs controller. The previous `PeerLink` and the manual owner/guest protocol remain unchanged as Strict Direct.

Automatic P2P has the following enforced limits:

- Room ID and password each contain 256 bits of randomness; the signed invitation, valid for five minutes, binds room, role, document, controller, session and permission epoch as well as the explicitly configured endpoints.
- `onPeerHandshake` verifies the Sketchdraw P-256 identity, session, invitation and grant before a peer may use actions. Trystero peer IDs serve only for routing.
- Every action is signed separately and binds channel, role, grant generation, sequence, byte count, SHA-256 and session. Sequences are retained per identity across a transport reconnection. Viewers may send exclusively sync and awareness.
- Incoming limits are 256 KiB for state vectors, 4 MiB for Yjs updates, 64 KiB for awareness and 8 MiB for assets. In addition, the adapter limits pending outgoing data to 16 MiB.
- MQTT relays must be specified as visible, credential-free `wss://` addresses. `rtcConfig` must likewise be explicitly specified; there are no built-in public STUN/TURN addresses or TURN credentials.
- The Vue interface separates "Strict Direct" and "Automatic P2P", shows signaling and ICE/TURN addresses and explains the external signaling limit. Automatic P2P does not start without a specified WSS endpoint.
- The Trystero WebSocket runs in the renderer and thereby uses the system network path of Chromium/Electron. Electron activates `WebRtcHideLocalIpsWithMdns` before app start. No PAC/NTLM/Kerberos guarantee is derived from this without a real platform measurement.

`@trystero-p2p/mqtt@0.26.0` and `@trystero-p2p/core@0.26.0` are MIT-licensed. The direct production audit reported no known vulnerability. The automatic mode is loaded dynamically: the normal renderer chunk measures 1,064.93 kB minified or 326.05 kB gzip; the Automatic P2P chunk 403.13 kB or 123.47 kB gzip. As a result, Trystero burdens the usual start path only when the automatic mode is opened.

Deterministic in-memory transport tests check two-peer handshake, grant binding, viewer rejection, replay, unknown peers, explicit endpoints and a complete Yjs update path. The browser interface checks the mode separation and refuses missing endpoints. These tests replace no real MQTT broker, corporate proxy, TURN, failure or 25/50/100-participant evidence. A guest in the current UI prototype can join only if the same document ID is already open; the secure automatic bootstrap of a foreign document remains to be solved before a general release.

## Required evidence

- Strict Direct remains functional without external connections.
- Automatic P2P connects two authenticated peers via explicitly configured MQTT/WSS endpoints.
- PAC/HTTP proxy, permitted integrated Windows authentication and manual proxy login are checked for real.
- Direct ICE path and optional TURN/TLS-443 path are diagnosable and distinguishable in the interface.
- Broker/relay failure, reconnection, version mismatch and rejected peers are tested.
- Signaling logs contain no document contents or secrets.
- Load tests with 25, 50 and 100 participants determine a demonstrable topology and product limit.
- The existing role, session, file, sandbox and P2P tests as well as the CRDT convergence tests from #71 remain green.
