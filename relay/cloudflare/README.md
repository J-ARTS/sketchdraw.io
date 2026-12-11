# Sketchdraw relay on Cloudflare

A Cloudflare Worker with one Durable Object per session. It forwards **exclusively end-to-end encrypted records** between a host and its guests – the same protocol (`sketchdraw-relay.v1`) and the same hub (`../hub.mjs`) as for the self-operated relay and the desktop helper. Background and decision: [ADR 0010](../../docs/decisions/0010-session-route-cloudflare-relay.md), ticket [#300](https://github.com/J-ARTS/de.sketchdraw.io/issues/300).

In the app the host selects the **connection route "Cloudflare-Relay"** under "Zusammenarbeiten" (collaborate) and enters the address of this Worker. The session link carries the address of the room; guests need no setting.

## What the relay does – and what it does not

- Each session has its own room: `wss://<worker>/v1/<topic>`. The topic is `SHA-256(label ‖ host's public session key)`. A room serves only its topic.
- A host registers only with proof of possession: it signs a fresh challenge with its Ed25519 session key. Whoever knows only the link can neither claim the room nor displace the host.
- Guests check the host key pinned in the link and prove the PIN **inside** the encrypted channel. The relay knows neither PIN nor key nor content and cannot impersonate the host.
- Up to 24 guests per session (host + 24 = 25, as in the app). The guests are connected in a star via the host: what a guest draws goes encrypted to the host and from there to all.
- Nothing is stored. The room keeps its connections in memory and disappears when the last one ends. The Worker contains no secret; the app holds no Cloudflare credentials.
- The Worker writes no logs; `observability` is switched off in `wrangler.jsonc`, so that Cloudflare does not store request logs either (with the topic in the path).

**What Cloudflare as platform operator and you as operator of the Worker can see:** IP addresses of the participants, connection times, the topic (a hash, not a secret) and data volumes. That is the price of this route; the direct route (P2P) shows the IP addresses to the other participants and the DHT node instead.

## Deploying

Prerequisite: a Cloudflare account (the free Workers tier suffices) and Node.js.

```sh
cd relay/cloudflare
npm ci
npx wrangler login      # opens the browser; the login stays on your machine
npx wrangler deploy
```

`wrangler deploy` names the address at the end, for example `https://sketchdraw-relay.<your-subdomain>.workers.dev`. Check:

```sh
curl https://sketchdraw-relay.<your-subdomain>.workers.dev/healthz
# {"status":"ok","service":"sketchdraw-relay","protocol":"sketchdraw-relay.v1"}
```

The app knows an address by itself: `DEFAULT_CLOUD_RELAY_URL` in `src/collaboration/hdht/cloud-relay.ts`, since 23.11.2026 the Worker of the publisher (`sketchdraw-relay.jeremy-teichman74.workers.dev`). The field **Relay-Adresse** (relay address) is thus prefilled; whoever operates their own relay enters its address there (`https://…`, `wss://…` or just the hostname).

Own domain instead of `workers.dev`: add a route or custom domain in `wrangler.jsonc` (`"routes": [{ "pattern": "relay.example.org", "custom_domain": true }]`).

## Quotas and costs

As of the Cloudflare documentation from November 2026 ([Durable Objects – Pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers – Limits](https://developers.cloudflare.com/workers/platform/limits/)); please check there before you rely on it:

| | Workers Free | Workers Paid |
| --- | --- | --- |
| Requests to Durable Objects | 100.000 / day | 1 million / month included, then $0.15 per million |
| Duration of Durable Objects | 13.000 GB-s / day | 400.000 GB-s / month included, then $12.50 per million GB-s |
| Storage class | only SQLite classes (so `RelayRoom` is declared) | any |

- Incoming WebSocket messages count 20:1 as requests; outgoing ones are free. 100.000 requests therefore correspond to around 2 million incoming records per day – across all sessions together.
- A room runs as long as its session runs. The session participants send a heartbeat every 10 seconds, so a room does not sleep during a session. The memory of the object is billed over time; at the full 128 MB, 13.000 GB-s would be around 28 session hours per day, but a room actually occupies less. This is an estimate, not a measurement.
- In the free tier the service ends for the day when a quota is exhausted (error instead of a bill). Running sessions then lose their path.
- The relay is open by default: whoever speaks the protocol can open a room. The limits in the hub (66 KiB per record, 250 messages/s and 4 MiB/s per connection, 60 s idle, 13 h maximum duration, 40 connections per room) limit the damage, but do not replace access control. Operators can optionally restrict browser origins via the `ALLOWED_ORIGINS` environment variable (comma-separated list of origins; set `REQUIRE_ORIGIN=true` to also reject requests without an `Origin` header) and place Cloudflare WAF / rate-limiting rules in front of the Worker.

## Local testing and trying out

```sh
cd relay/cloudflare
npm ci
npx wrangler dev          # starts the Worker locally (workerd), e.g. on http://127.0.0.1:8787
```

In the app enter `ws://127.0.0.1:8787` as relay address (unencrypted is allowed only for your own machine).

Tests (in the root directory of the repo):

```sh
npx vitest run --config vitest.config.ts tests/unit/collaboration/hdht/cloud-relay.spec.ts tests/unit/collaboration/hdht/cloudflare-worker.spec.ts
npx playwright test --config playwright.config.ts --project=ui tests/ui/session-route.spec.ts
```

- `cloud-relay.spec.ts`: addresses, room logic and a session with four guests – without the Workers runtime.
- `cloudflare-worker.spec.ts`: the same Worker in the real Workers runtime (workerd), started from `wrangler.jsonc`: proof of possession, wrong topic, one session with four guests, two separate sessions. Runs only if `npm ci` was executed in this folder; otherwise it is skipped.
- `session-route.spec.ts`: the interface with three guests via the self-operated relay that accepts the same room addresses.
- `tests/electron/session-route.spec.ts`: the built desktop app as host via the relay route (runs with the other Electron tests).

**Checked in the Cloudflare network (23.11.2026, once, one location):** Via the deployed Worker a session with host and three guests ran (client code of the app, through an HTTP proxy): document at the guests after 1.5–1.7 s, changes after 0.15–0.3 s at all, after 25 s idle all connected.

**Not checked:** behavior with exhausted quota, load (24 guests, large images), long sessions and operation from this session with two desktop apps in different networks.

## Discarded: Cloudflare TURN

From 23.11.2026 there was briefly a third connection route via Cloudflare's TURN service (WebRTC data channel, Worker only as meeting point and for credentials). After its own trial the owner had it dismantled again; it remains with the Worker relay ([ADR 0011](../../docs/decisions/0011-poc-cloudflare-turn.md)). The Worker therefore needs **no secrets**. If still present: `npx wrangler secret delete TURN_KEY_ID`, `npx wrangler secret delete TURN_KEY_API_TOKEN`, delete the TURN key in the dashboard and redeploy the Worker.
