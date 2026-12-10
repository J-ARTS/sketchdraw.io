# ADR 0010 — Session connection path selectable: direct (P2P) or Cloudflare relay

Status: accepted and implemented ([#300](https://github.com/J-ARTS/de.sketchdraw.io/issues/300)). User decision of 23.11.2026. Changes point 4 of [ADR 0007](0007-app-link-and-session-relay-helper.md) ("only one connection path left in the interface") and the consequence there "there is no product path for this any more".

## Occasion

The direct path (HyperDHT over UDP, otherwise voluntary helpers) does not work in every network: if UDP is blocked — the normal case in many corporate networks — no connection is established (`docs/concerns.md` C-001, HD-01). The owner therefore wants to be able to choose when starting a session whether the devices connect directly or via a relay at Cloudflare; several people must be able to join the same session.

## Decision

1. **Choice by the host.** Before "Start session", the panel "Zusammenarbeiten" (Collaborate) offers the connection path **"Direkt (P2P)"** (Direct (P2P); default, unchanged) or **"Cloudflare-Relay"**. The choice and the relay address remain stored on the device.
2. **Relay path is exclusive.** With "Cloudflare-Relay", each device opens a WebSocket connection (port 443) to the relay. No DHT node, no direct listener and no relay helper of this device starts. The invitation carries the room of the relay (field `r`) and no direct key (`d` empty); a guest recognizes the path from this and follows it without having to set anything. No silent switching between the paths: whoever selects P2P uses no server; whoever selects the relay knows where the connection goes.
3. **Same channel, same hub.** The relay speaks the existing protocol `sketchdraw-relay.v1` and uses the existing hub (`relay/hub.mjs`). The end-to-end encryption, the pinning of the host key, the PIN proof in the channel and all limits are those of the helper path. The relay sees IP addresses, times, the topic and data volumes — never PIN, keys or content.
4. **One room per session.** The address of a room is `<Relay>/v1/<topic>`. At Cloudflare each room is its own Durable Object that accepts only its topic (`acceptTopic` in the hub). The self-operated relay (`relay/server.mjs`) accepts the same address form; the setting in the app is called "Cloudflare-Relay" after the intended operation, but works with any relay of this protocol.
5. **No credentials in the app.** The worker needs no secret. The app knows only one address: the one entered by the user or `DEFAULT_CLOUD_RELAY_URL`. Addendum 23.11.2026: the owner has deployed the worker; its address is now the default, the field is pre-filled and remains changeable. As a result, sessions of all users who choose the relay path run through the publisher's quota. A second Cloudflare path via TURN was tried and discarded ([ADR 0011](0011-poc-cloudflare-turn.md)).
6. **Visibility.** The introductory text names what the relay sees. Before joining, a guest sees via which relay a link connects; host and guest see the relay during the session. If the relay is unreachable, the app says so and keeps trying.

## Discarded

- **TURN (Cloudflare Realtime) for WebRTC.** Requires short-lived credentials that a service must issue, and the WebRTC path that ADR 0007 removed from the interface. More parts, same metadata at the operator.
- **Relay as silent fallback behind P2P.** Would be more robust, but contradicts the requirement that no server is involved without an explicit choice. A third path "Automatic" remains possible.
- **One shared Durable Object for all sessions.** A single location for all connections in the world; a room per session, by contrast, lives where its host is and ends with them.
- **WebSocket hibernation.** The hub keeps state, timers and rate limiting in memory, and the participants send a heartbeat every 10 seconds — a room would not come to rest during a session anyway. The tested hub was therefore not rewritten for hibernation.

## Consequences and limits

- **Deviation from the target picture.** The vision names "without … signaling or relay server". The direct path remains so and remains the default; the relay path is an explicit choice per session. The target picture in `CLAUDE.md`/`AGENTS.md` should name this choice (decision of the owner, not part of this ticket).
- **Metadata.** On the relay path, Cloudflare and the operator of the worker see IP addresses, times, topic and data volumes. A link can name any relay; a guest who follows it reveals their IP address to that relay. The app therefore names the relay before joining.
- **Quotas.** On the free tier, 100,000 requests and 13,000 GB-s per day limit operation across all sessions; afterwards the service ends for the day. Figures and sources in `relay/cloudflare/README.md`.
- **Open relay.** Anyone who speaks the protocol can open a room. The hub's limits restrict consumption per connection, but do not replace access control.
- **Waiting host.** A worker cannot send WebSocket pings on its own. A host without guests therefore sends a `ping` every 20 seconds via the WebSocket registration, otherwise the hub disconnects it after 60 seconds of idleness.
- **Browser.** The relay path does not need native HyperDHT; the browser version can start and join sessions through it. Session links continue to open the desktop app (`sketchdraw://join`).
- **Not proven:** operation in the real Cloudflare network, corporate proxies with TLS inspection or WebSocket blocking, behavior when the quota is exhausted. The real Workers runtime (workerd) has been checked locally.
