# Codex MCP integration: checked partial state

17.10.2026, macOS arm64, Node 22.16.0, Electron 44.9.0, Playwright 1.64.1, MCP SDK 2.3.1. Local working tree without an integrated commit. Issue #13, overall check #15.

Regular owner Antigravity. Genuine Gemini and later Opus 5.5 High runs reached quota limits; partial deliveries of types/errors/fingerprint were preserved. Root Codex implemented, with explicit temporary user consent, the host/SDK/authority integration, main/preload and the session manager. The Codex frontend agent added the panel; internal work is not presented as a Claude or Antigravity run.

## Confirmed checks

- `npx vitest run tests/unit/mcp`: 14/14 cases passed (16:20 Europe/Berlin). Real local socket connections, SDK stdio, authentication, write rights, same authority, revision check, deduplication, timeout retry, revocation, same document ID/new session, size limit, wrong server, completed authority cleanup, detached payload and revoke-before-install.
- `npx tsc -p tsconfig.mcp.json --noEmit` and Electron typecheck: passed before the last UI test addition; overall check runs separately.
- `npx playwright test --project=electron tests/electron/backend-shell.spec.ts`: 3/3 passed after main/preload connection, 23 s. Real Electron with minimal fixture, not a complete product proof.
- `npm run build`: renderer, main/preload and SDK adapter built successfully.
- `npx playwright test --project=electron tests/electron/agent-product.spec.ts --output=/tmp/sketchdraw-agent-product-results`: 1/1 passed, 3.9 s. Unchanged product bundles from their own temporary directory with spaces, real UI grant, real SDK client starts Electron as Node, visible element mutation, subsequent human title change, agent change during an invalid code draft, read-only rejection, revocation and document switch. No test replacement for host/preload/renderer. Temporary capabilities are not written to traces/screenshots/attachments.

The first product run ended at the 60 s test / 30 s teardown limit, without a clear phase. The diagnostic follow-up run confirmed all product phases; limited cleanup calls prevent the termination of the test process from holding the test endlessly. Afterwards it passed. Debug output has been removed again.

## Still open

Independent code review, positive Windows loopback and Linux platform acceptance, actually packaged ASAR/installer start, final overall app integration with interop/P2P. Current agent approvals refer to the local owner authority; GuestMCP is locked according to the contract. No claim of finished platform releases.

## File fingerprints of this handover state

- `electron/agent-access/auth.ts`: `b1ae37c65a3efc0bf69f756da4d0d0a708d308df899b0143e91e0d32079cb00f`
- `electron/agent-access/electron-bridge.ts`: `d53e32e403761c230fdd196e065f6ced7b1ec9c1d6fce33cf16f5a3e401cc8dd`
- `electron/agent-access/frames.ts`: `1810020afae84759f3e215ebc046e7d9e6ca250fe049b4de5c1c6265f8b82863`
- `electron/agent-access/host.ts`: `7be1d35e5f27f261a2f6ab45ca9c5c33600bb65d26373effef706f92b3c5f343`
- `electron/agent-access/ipc.ts`: `407ce9fef0252a5937ce71c2abf389aad758fd4e5d848425dfe9acf8e79bb875`
- `electron/agent-access/preload.ts`: `502686bfc633f6788984f125a145151bca44ca957d80fe25fb6c090adff481dd`
- `electron/main.ts`: `1c906fdfb6fe97661234c9ce68e2b754ba48f01cfb02365ee73016501a6ff951`
- `electron/preload.ts`: `e2cf4b1226512b26dc5f5edde1e983b619ab47f4a886ad48d279e541454ddd5e`
- `src/agent-access/errors.ts`: `abfdef78857fecf10a6248bce37f4c76a584439f20483c7b67e9305aceeb5161`
- `src/agent-access/fingerprint.ts`: `52824260c12bf67b11f8af12e68516d8cfad9de033c5b326d51af23f792faded`
- `src/agent-access/renderer-handler.ts`: `9528a24cdab3ef5ffd1cc9d358f892bba2fa072dec485c82c19fa52e46c3f836`
- `src/agent-access/renderer-session.ts`: `1192ee432c64eedaeb4b516552542d054f24b97ad3d4d61fd5f66e1d33678882`
- `src/agent-access/schema.ts`: `dad1a1faa738cf227749d811511c42f1ef14e01da89b190d96d5e8996ff17df2`
- `src/agent-access/types.ts`: `f43fcb5c9fc6f5e6baf606c1be3d5d0fb850d74a636d4e1ac9f2566dae9e8410`
- `src/mcp/client.ts`: `cf73f49324329253e7203e4772f7186a9a7f3bb85fe2456414373b3891ba4422`
- `src/mcp/server.ts`: `d2af97ac3b8a95e854d3819df4b9830e33e55046fb1fdb161dc9fd7da5a08d00`
- `tests/electron/agent-product.spec.ts`: `44df18278951a0db369a46ccd3ee960696b7b5a553d44cdb2d3e02c1f335c7da`
- `tests/unit/mcp/backend.spec.ts`: `46f898e6ca5c6088ea15a1e7d7ea2a712a03dbed1d00be740833771e04b3b443`
- `tests/unit/mcp/renderer-session.spec.ts`: `d28eb85577a0389d89a6034c166a45fb662c646468547fd0619058b9eb1f682a`
