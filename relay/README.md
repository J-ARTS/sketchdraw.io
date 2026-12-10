# Sketchdraw: decentralized helpers and relay

## Without its own server: voluntary desktop helpers

The desktop app finds participants via HyperDHT. A session first tries the direct route; if needed, the guest finds helpers via a session-specific DHT topic, for which the host has already proven its session key. The host registers with two helpers if possible. If one fails, it reconnects and Yjs reconciles the document state.

As long as a session of this device is running, the desktop app offers forwarding automatically; there is no switch (ADR 0007, #162). The helper uses its own ephemeral key, ends with its own session or when the app window is closed. There are no stored foreign documents. The offered application forwarding is limited to 48 connections, 8 sessions, 24 guests per session and in total 12 MiB/s (24 MiB burst). Limits of the underlying HyperDHT handshakes are separate from these.

This is an implemented protocol, not an existing public relay fleet. It requires helpers that are actually reachable and switched on. With unfavorable NAT or completely blocked UDP, even a helper may remain unreachable. The local DHT test environment does not prove Internet NAT/proxy coverage; see issue #72 and `docs/reviews/149-decentralized-relay-decision.md`.

## Relay as the chosen connection route

**Since #300 the host chooses the connection route:** „Direkt (P2P)“ (direct, P2P) as above, or „Cloudflare-Relay“ (Cloudflare relay) ([ADR 0010](../docs/decisions/0010-session-route-cloudflare-relay.md)). On the relay route all devices connect via WebSocket to a relay; the session link carries the address of the room (`<Relay>/v1/<topic>`), guests set nothing up. Then neither a DHT node nor the helper of this device runs.

Two relays speak this protocol:

- **Cloudflare Worker** with one Durable Object per session: [`cloudflare/`](cloudflare/README.md) – the intended operation, without an own server.
- **Self-operated service** (`server.mjs`, below): the same hub as a Node process behind a TLS proxy. It accepts the same room addresses and can be entered in the app as a relay address in the same way.

The development key `localStorage['sketchdraw.hdht-relay-url.v1']` remains for the browser UI tests of the direct route; it is not a product setting.

## Self-operated relay (WSS)

Forwards **only end-to-end encrypted records** between a host and its guests if a direct HyperDHT connection (UDP) does not come about or a browser takes part. The relay

- stores nothing (memory only, no document, no private session keys, no PIN),
- cannot impersonate the host (guests check the key pinned in the link) and cannot read anything,
- logs neither URLs nor topics nor contents (only start/end and counters via `/healthz`),
- allows registration of a host only with proof of possession: the topic is `SHA-256(label ‖ host key)`, and the host signs a fresh, per-connection challenge with its Ed25519 key. Link holders without the private key can neither displace a running host nor occupy a topic in advance,
- sees metadata: IP addresses, connection times, a topic hash derived from the public session key, and data volumes.

**There is no bundled or public production endpoint.** Whoever wants to use the relay route operates a relay and enters its address in the app. The relay does not guarantee that every firewall or proxy is permeable; a network that blocks outbound WebSockets remains without a connection.

## Starting

```sh
cd relay
npm ci --omit=dev
RELAY_HOST=127.0.0.1 RELAY_PORT=8787 node server.mjs
curl http://127.0.0.1:8787/healthz   # {"status":"ok",...}
```

Docker:

```sh
docker build -t sketchdraw-relay relay
docker run -d --restart=unless-stopped -p 127.0.0.1:8787:8787 sketchdraw-relay
```

## TLS (required outside loopback)

The app accepts only `wss://` (without credentials, query or fragment); `ws://` is allowed only for loopback. IPv6 literals `[::1]` are normalized to `localhost`, because Chromium does not support IPv6 literals in CSP host sources; no general `ws:` allowance is needed. A reverse proxy on port 443 terminates TLS. Example nginx:

```nginx
server {
  listen 443 ssl http2;
  server_name relay.example.org;
  ssl_certificate     /etc/letsencrypt/live/relay.example.org/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/relay.example.org/privkey.pem;
  access_log off;                       # do not log URLs/IPs unless needed
  location /healthz { proxy_pass http://127.0.0.1:8787; }
  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 120s;
  }
}
```

Behind a proxy, set `RELAY_TRUST_PROXY=1` so that the per-IP connection limit uses the real client address (only if the proxy sets `X-Forwarded-For` itself and does not pass it through).

## Configuration (environment variables)

| Variable | Default | Meaning |
| --- | --- | --- |
| `RELAY_HOST` / `RELAY_PORT` | `127.0.0.1` / `8787` | Bind address |
| `RELAY_MAX_CONNECTIONS` | 2000 | simultaneous connections in total |
| `RELAY_MAX_CONNECTIONS_PER_IP` | 40 | per client IP |
| `RELAY_MAX_TOPICS` | 1000 | simultaneous sessions |
| `RELAY_MAX_GUESTS_PER_TOPIC` | 24 | guests per session (host + 24 = 25) |
| `RELAY_TRUST_PROXY` | `0` | `1`: use the last `X-Forwarded-For` address |
| `RELAY_ALLOWED_ORIGINS` | empty (all) | comma-separated origin allowlist for browsers |

Fixed limits in the code (`DEFAULT_LIMITS`): record max. 66 KiB, join within 5 s, 60 s idle (ping/pong; a waiting host additionally reports itself every 20 s), 13 h maximum connection duration, 250 messages/s and 4 MiB/s per connection (burst 10 MiB, covers an 8 MiB message; clients pace below that), 12 MiB send buffer per connected target (including control messages), 64 KiB before joining and 64 MiB shared outbound buffer budget. The shared budget covers the buffers reported by the adapters including framing reserve, not the entire process/kernel/UDX memory. Slow receivers are limited separately. Connections that violate a limit are closed with the codes 4408/4429/4503.

## Operation

- `GET /healthz` returns status and counters (no session data) for monitoring/health checks.
- On restart, sessions lose their relay route; host and guests reconnect automatically (limited backoff) and negotiate fresh keys.
- If the host link fails, check in this order: relay reachable (`/healthz`), TLS certificate valid, proxy passes through `Upgrade`, host app is running.

## Images and complete documents

Images are stored with their data in the shared Yjs document, as are drawing elements, pages, notes, annotations, comments and tasks. A normal delta record stays limited to 4 MiB. Larger complete states or image changes are transmitted as versioned, ordered 48 KiB packages, fully reassembled with length/offset checks and SHA-256, and then accepted through the same role and document schema checks. Yjs identities are preserved so that later changes and reconnections converge.

Per binding, at most 64 MiB of reserved receive data at the same time, eight transfers, an idle timeout of 30 seconds and an overall timeout of two minutes apply; joining has its own timeout in addition. The sender also limits waiting data to 64 MiB and 32 jobs. The existing document and image limits of the file format remain unchanged. An oversized or failed reconciliation ends visibly. No unlimited document size and no immediate transmission over arbitrarily slow networks is promised.

Evidence for real large PNGs, multiple pages, notes and follow-up changes is in `tests/unit/collaboration/hdht/session-rich-document.spec.ts`. The relay also forwards this content exclusively encrypted.
