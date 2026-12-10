# #149 – Decentralized discovery and peer relays

Status: 11.11.2026, architecture decision after the user correction at 19:46. Implemented locally in the working branch, final integration still pending; local transport checks are not evidence of an existing public relay network.

## User goal

No own fixed relay server and no domain as a prerequisite. HyperDHT for decentralized discovery; suitable voluntary participants should relay encrypted payload data for others. URL + separate PIN remains the visible way to join. No router configuration on normal participant devices.

## Verified limits and sources

- HyperDHT `lookup`/`announce` discovers public keys decentrally via UDP. DHT handshake relays do not automatically provide a payload relay fleet: https://github.com/holepunchto/hyperdht#additional-peer-discovery
- Native `relayThrough`/`blind-relay` can relay actual encrypted UDX payload data via a third reachable peer. Both ends must reach it via HyperDHT/UDX: https://github.com/holepunchto/blind-relay and https://docs.pears.com/p2p/how-to/connect-to-peers/relay-connections-through-a-blind-relay/
- The official description names other participants as possible relays, for example in Keet: https://docs.pears.com/p2p/how-to/connect-to-peers/connect-two-peers-by-key-with-hyperdht/
- A participant that is fully UDP-blocked does not reach the native DHT either. A TCP/WSS entry point must therefore first be reachable via invitation, cache or known independent entry points. This follows from the transport; it is not an external proxy field test.
- `@hyperswarm/dht-relay` has been archived since 15.10.2026; the README warns against production use: https://github.com/holepunchto/hyperswarm-dht-relay
- libp2p Circuit Relay v2 supports WSS/browser, but actually requires reachable operators and capacity. Default limits of 2 minutes/128 KiB are not a sufficient lasting whiteboard/asset budget: https://github.com/libp2p/js-libp2p/blob/main/packages/transport-circuit-relay-v2/src/constants.ts
- Nostr offers independent public WSS relays. Ephemeral events can be discarded, limited or rejected; relay OK is not a receipt confirmation. For our ordered record channel, additional ACK/retry/reorder/dedupe/fragmentation mechanisms would be needed. Therefore no unchecked transparent byte-channel replacement: https://github.com/nostr-protocol/nips/blob/master/01.md and https://github.com/nostr-protocol/nips/blob/master/11.md
- Trystero-Nostr is discovery/signaling; application data remain WebRTC, no automatic payload fallback: https://trystero.dev/docs/signaling-strategies/

## Decision for the ongoing implementation

1. Keep HyperDHT + Yjs + the existing PIN/host/role checks.
2. Native desktop peers can explicitly enable relay support. Default off; no secret use of foreign bandwidth.
3. Discover relay offers automatically via a versioned DHT service topic, check them with time/candidate/capacity limits. No central registry and no hard-coded product server.
4. Hosts register redundantly with suitable relay peers; guests find the path reachable for the session via DHT or limited invitation hints. Failures lead to limited reselection/reconnection and a renewed Yjs reconciliation.
5. The native relay peer forwards exclusively the already host-authenticated, end-to-end encrypted data channel. No plaintext/PIN/document state at the helper. For forwarding, the existing limited relay logic is preferably reused in a transport-neutral way; do not introduce an unlimited foreign proxy function.
6. The existing WSS adapter remains optional for independently operated gateways and browser/UDP blocks. It is not a prerequisite for native discovery or native peer relays. No invented public endpoint, no silent replacement by MQTT/Nostr data traffic.
7. No relay peers and no direct connection yield an honest, limited error message. Two mutually unreachable devices do not create a third transport path by themselves.

## Required evidence

- Isolated real DHT network: relay offer appears/disappears, lookup finds actual helpers without manual endpoint input.
- Host and guest connect via a third peer; PIN, host binding, roles and bidirectional Yjs work when the direct path is deliberately blocked.
- Two independent relay peers: failure of the first and reconnection via the second with document reconciliation.
- No relay available, false offers, limits, abort and complete cleanup; relay only after explicit activation.
- Correct and re-check existing R1–R18; UI/Electron/build/package acceptance still required.

External NAT/proxy networks and an actually existing public community relay capacity remain separate, unconfirmed operating properties.

## Review of the additional user review

On 11.11.2026 the user supplied an expressly read-only comparison of the branch with `relayThrough`/`blind-relay`. This is review input, not an executed test result and not a Claude result. Codex checks the statements against HyperDHT 6.36.0 and blind-relay 1.6.1:

- No switch to `blind-relay`: the shared limited hub protocol over normal HyperDHT streams remains. No `mutablePut` coordination directory; the session topic is derived from the public host key, not from the PIN or a freely asserted host list.
- DHT discovery and host proof of possession do not mean that a helper is trustworthy, capable or globally reachable. There is no signed capacity guarantee, no hard-coded relay start list and no promised number of helpers online. Public bootstrap nodes of the HyperDHT library are still required to enter its DHT; "decentralized" does not mean without any foreign network participants.
- Native UDX relay paths do not fix a UDP block. The optional WSS gateway requires a reachable, actually operated endpoint. A gateway list shipped in the future would be a new operating decision.
- Omitting own `relayThrough` options alone does **not** protect the host from a foreign handshake with this option. In 6.36.0, `lib/server.js` calls the documented `createServer.firewall(remotePublicKey, remoteHandshakePayload)` before the relay dial determined by the other side. An additional rejection of this field via the public API is implemented in #149 and checked by a real encrypted test handshake with zero outgoing dials. It is not a complete fix of all probe/handshake paths from upstream #296; its PR #300 remains open.
- Additional ACKs for document changes are not required for our ordered streams: Yjs synchronizes after reconnection via state vector. The existing monotonic AES-GCM counters, by contrast, are cryptographic replay/reorder protection and must be preserved. Also volatile messages and transport authentication are not replaced by Yjs.
- Global discovery remains vulnerable to false offers/Sybil occupation. Limited candidates, two host registrations and temporary blocks limit failed attempts but do not guarantee availability. Helpers see the IP addresses of their connections, times, topics and data volumes despite inner end-to-end encryption.

Sources: [public firewall hook](https://docs.pears.com/p2p/reference/building-blocks/hyperdht/#createserveroptions), [upstream #296](https://github.com/holepunchto/hyperdht/issues/296), [open patch #300](https://github.com/holepunchto/hyperdht/pull/300). Local source text and concrete checks are documented in the validation report, separately from external operating statements.

## Reconciliation after Fable sparring and image request

After the actual Fable 5.2/high review, Codex holds to the choice of the limited application hub; the five material implementation findings were corrected by Codex and checked locally. Images, pages, notes and the remaining document contents are now transferred in a limited way including large exact Yjs states (#151); relay helpers still see only encrypted content. They are not document servers. Normal deltas remain limited to 4 MiB; up to 64 MiB of complete Yjs state via 48 KiB payload packets with hash/time/resource checks. Document format limits unchanged.

Evidence: `149-local-validation.json`, `codex-149-validation.md`, `claude-149-fable-sparring.md`. The remaining improvement of backoff and actual helper eligibility/forwarding is #152; external networks and scaling remain #72. The local acceptance is not a promise of existing public capacity or universal connectivity. All current product changes still await integration into the target branch.
