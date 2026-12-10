# Independent Codex MCP review — #13/#15

17.10.2026, local uncommitted implementation. Reviewer: OpenAI Codex (`setup_integration`), separate from the implementing root agent. Graphify queried first; afterwards actual files in `src/agent-access/`, `src/mcp/`, `electron/agent-access/`, main/preload, session authority and UI connection read. No product changes in this review.

No confirmed blocker and no reproduced authorization bypass found. Four additional independent tests in `tests/unit/mcp-review-boundaries.spec.ts` check manipulated actor/permission/grant/session/revision data, local revocation during asynchronous fingerprinting, close barrier with cancel and reserved failed command ID as well as the same command ID for different operations. The real shared controller remains authoritative in the process.

Test bench: Darwin arm64, Node v22.16.0, Vitest v5.0.5.

- `./node_modules/.bin/vitest run tests/unit/mcp-review-boundaries.spec.ts tests/unit/mcp/backend.spec.ts tests/unit/mcp/renderer-session.spec.ts`: 18/18 passed, three files, 16:39:38, 447 ms. Including real local socket and SDK stdio client of the existing backend tests; no skipped tests.
- `./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --noUnusedLocals --noUnusedParameters --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2023,DOM --types node tests/unit/mcp-review-boundaries.spec.ts`: passed, exit 0.

Not checked by myself: native Windows TCP execution, installed app on all three systems, actual manufacturer host configuration of Claude/Codex/Antigravity. Root reports its separate real Electron canvas test; this report does not claim its execution.

Small remaining contract deviation: `VALIDATION_FAILED` after a domain command rejected by the shared gateway currently contains no detailed path/issue information. This makes correcting invalid agent commands harder, but after this review it represents no write-permission or atomicity error. No blanket security proof outside the examined scope.
