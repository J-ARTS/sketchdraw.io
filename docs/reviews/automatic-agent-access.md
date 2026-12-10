# Automatic local agent access – acceptance evidence

Ticket: [#30](https://github.com/J-ARTS/de.sketchdraw.io/issues/30)

Date: 17.10.2026

Coordination, implementation and test responsibility: OpenAI Codex as the temporary takeover permitted by the user. The regular responsibilities of Claude Code for UI and Antigravity for interface/IAM remain documented.

## Confirmed product behavior

- The visible agent/approval area and its manual read/write/revocation functions have been removed.
- A local Electron `DocumentAuthority` automatically registers an internal write grant. Main publishes the current capability and the exact bundled MCP client configuration in a private runtime file.
- The public MCP tools accept an optional `documentId`. Without an ID they use the current local document; a foreign ID is rejected.
- The stdio adapter reconnects once against the current runtime file after `ACCESS_DENIED`, `ACCESS_REVOKED` or `SESSION_CHANGED`. `OUTCOME_UNKNOWN` is not automatically retried.
- Document change and app restart rotate grant, app epoch and capability without an approval dialog. The browser view exposes no host; the P2P guest mode has no local authority and therefore removes the automatic access.
- Mutual HMAC, private Unix sockets or Windows loopback, revision check, command ID deduplication, size/concurrency limits and the absence of shell/file-path access remain intact.

## Checks

| Check | Environment | Result |
| --- | --- | --- |
| `npm run typecheck` | macOS arm64, Node/npm from the project environment | passed |
| `npm run test:unit` | Vitest, including runtime file, host, renderer session and MCP | 27 files, 285 tests passed |
| `node --test tests/unit/*.test.mjs` | release/process checks | 58/58 passed |
| `npm run build` | renderer, Electron main/preload and MCP | passed; existing size notice for renderer/MCP bundle |
| Playwright UI with separate output folder | Chromium | 19/19 passed |
| Playwright Electron with separate output folder | real built desktop app | 6/6 passed |
| Automatic MCP product test | real SDK stdio client against Electron | six tools, reading, writing, visible human follow-up edit, document-change reconnect and app restart passed |
| P2P suite | two Chromium contexts and sandboxed Electron | 3/3 passed; browser/guest boundaries preserved |

An earlier shared Playwright run reported only missing trace artifacts, because a parallel UI run used the same default output folder. The complete repetitions with separate output folders passed. This finding is not a product error.

## Evidence limits

The local checks confirm the behavior on macOS arm64. Cross-platform behavior of the stable runtime paths is unit-tested; the new integrated commit then needs the normal GitHub CI for native Windows, macOS and Linux confirmation. The report contains no capability, document data, estimated token count, cost statement or official benchmark claim.
