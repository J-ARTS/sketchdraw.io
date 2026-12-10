# S1 Setup integration: actual verification evidence

Issues #8/#15, independent Codex review after the Antigravity delivery. Timestamp: 2026-10-17T12:54:06.889689+00:00. Environment: macOS arm64, Node 22.16.0 / npm 10.9.2. Local working tree without commit; the hashes limit the verified state.

- `npm install`: passed, lockfile generated. TypeScript 6.0.3, Vue 3.5.44, vue-tsc 3.3.13, Electron 44.9.0, Builder 26.15.3.
- `node --test tests/unit/dev-electron.test.mjs`: 9/9 passed, run by the implementer and root. Real Vite listeners and Node child processes; port conflict, missing executable, build error, abort, delayed shutdown, hanging Vite close, child process error.
- `node --check scripts/dev-electron.mjs`: passed according to the subagent, content checked by root.
- `vue-tsc -p tsconfig.app.json --noEmit`: passed for the type contract state that existed at the time; no evidence for application modules created later.
- `npm run typecheck:config`: first failed due to a removed baseUrl option (corrected), then due to the still missing domain entry point. Must run again after delivery.
- TypeScript 7.0.2 + vue-tsc: reproducible error `ERR_PACKAGE_PATH_NOT_EXPORTED`; pinning to 6.0.3 fixes it.
- `npx playwright install chromium`: successful, Chromium 156.0.8078.4 / build 1248 and Headless Shell installed. No product-related UI tests yet.
- `npm audit`: eight moderate transitive build findings open, ticket #16. A test of the Builder 26.5.0 line brought more severe findings and was discarded.
- Native Electron GUI, full build, persistence, Windows/Linux: not yet run, product files are still being created.

## Verified hashes

- `scripts/dev-electron.mjs`: `ba010e8110671654fd007e81c5a942dd82b18e816b3f8002727420b96bc29d4f`
- `tests/unit/dev-electron.test.mjs`: `7717a9ddc0ad186c7fd153f1a8e6b3892da28a2e20491259ea7de851090977f3`
- `package.json`: `81faaa97da2494815782feda5665ea568ffc008eadd321ae1570970a365b588a`
- `package-lock.json`: `463d287d10d7371f66d5a2ed56ccb7885dfd022ffb5cd5c2dc7ef9a1de203256`
- `.github/workflows/ci.yml`: `d6a4276a2f183194457cfa44baaf5bc81539f6ec3a7837fce82641a7a8264113`
