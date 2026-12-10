# Build, development and test setup (`de.sketchdraw.io`)

As of: 17.10.2026. The origin is the build/test foundation of **Google Antigravity with Gemini 4 Argon (High)** for [#8](https://github.com/J-ARTS/de.sketchdraw.io/issues/8). **OpenAI Codex** has reconciled this document in the integration ticket [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15) against the current local configurations, entry points and package metadata. The original delivery contained configurations and scripts; the earlier statements about missing product files no longer describe the current state. Genuine external contributions and later Codex corrections remain assigned separately.

Renderer, domain, desktop bridge, code/catalog, interop, MCP and P2P are now present in the repository. This guide describes the executable structure and the intended test paths. The confirmed status of a concrete revision is maintained by the issues [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15) and [#24](https://github.com/J-ARTS/de.sketchdraw.io/issues/24) as well as the associated Actions runs; existing scripts alone are no test or release evidence.

## 1. Prerequisites and package versions

[package.json](../package.json) requires Node.js `^22.12.0 || ^24.0.0 || >=26.0.0` and npm `>=10.0.0`. CI uses Node.js **22.16.0**; the local reference environment was set up with Node.js 22.16.0 and npm 10.9.2. Python is required for Graphify checks; CI uses Python **3.12**. The dependencies are versioned in [package-lock.json](../package-lock.json) and installed with `npm ci`.

The following selection comes from the current manifest and lockfile, not from a new registry query:

| Package | Pinned version | Purpose |
| --- | --- | --- |
| `vue` | `3.5.44` | Vue renderer |
| `vite` | `8.3.4` | Local development server and renderer build |
| `@vitejs/plugin-vue` | `6.0.10` | Vue SFC compilation |
| `typescript` | `6.0.3` | Static type checking |
| `vue-tsc` | `3.3.13` | Type checking of the Vue components |
| `@types/node` | `22.20.5` | Node 22 type definitions |
| `electron` | `44.9.0` | Desktop runtime |
| `electron-builder` | `26.15.3` | Desktop packages and installers |
| `esbuild` | `0.28.2` | Main, preload and MCP bundles |
| `vitest` | `5.0.5` | TypeScript unit/integration tests |
| `@playwright/test` | `1.64.1` | Browser, desktop and P2P checks |
| `@axe-core/playwright` | `4.14.0` | Automated accessibility checks |
| `@modelcontextprotocol/server`, `@modelcontextprotocol/client` | `2.3.1` | MCP server and real SDK test client |
| `fflate` / `saxes` / `htmlparser2` | `0.8.3` / `6.0.0` / `12.0.0` | Limited compression, XML and HTML processing |
| `jsonc-parser` / `zod` | `3.3.1` / `4.6.7` | Syntax processing and validation |
| `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono` | `5.3.0` | Locally bundled UI and code fonts |

The earlier TypeScript 7.0.2 choice was replaced by 6.0.3 after a real `vue-tsc` incompatibility. The Node types are aligned with the Node 22 line. For [#16](https://github.com/J-ARTS/de.sketchdraw.io/issues/16) the targeted override `app-builder-lib@26.15.3` → `@electron/get@3.1.0` → `global-agent@4.1.3` still applies. The earlier integration report records an installation without known audit findings as well as proxy/checksum/TLS checks; this documentation reconciliation did not run a new audit. The previously examined Builder 26.5.0 line is not used.

## 2. Entry points, bundles and security runtime

| Source | Output / use |
| --- | --- |
| [index.html](../index.html) → [src/renderer/main.ts](../src/renderer/main.ts) | Vite produces `dist/index.html` and renderer assets under `dist/` |
| [electron/main.ts](../electron/main.ts) | `dist-electron/main.cjs`; `main` entry in `package.json` |
| [electron/preload.ts](../electron/preload.ts) | `dist-electron/preload.cjs`; named, limited renderer bridges |
| [src/mcp/server.ts](../src/mcp/server.ts) | `dist-mcp/server.cjs`; MCP stdio adapter |

The named sources and the four build entry artefacts are present in the reconciliation. Build outputs are regenerated from the sources and do not replace a revision check. [build-electron.mjs](../scripts/build-electron.mjs) and [build-mcp.mjs](../scripts/build-mcp.mjs) bundle with esbuild for `node22` in CommonJS format including source maps. The Electron bundle leaves `electron` as an external runtime module. The `.cjs` files were chosen deliberately despite `"type": "module"` in the project; in particular the sandbox preload remains bundled.

In bundled operation Electron loads the address **`app://sketchdraw/index.html`** with `loadURL()`. [electron/security.ts](../electron/security.ts) defines the privileged local protocol, limited file resolution and the Content Security Policy. `bypassCSP` is disabled. The main window uses `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` and `webSecurity: true`; workers/subframes also receive no Node integration. IPC checks the sender, main frame and allowed URL. Impermissible navigation and pop-ups are intercepted; external HTTP(S) links require a human user action.

Development uses exclusively the validated local origin `http://127.0.0.1:5173`; `SKETCHDRAW_DEV_SERVER_URL` is only considered in unpackaged execution. The CSP permits the local Vite/WebSocket access in development mode; in bundled operation `connect-src` only allows `'self'`. [vite.config.ts](../vite.config.ts) binds development and preview servers to loopback with `strictPort: true` and uses relative asset paths (`base: './'`).

[dev-electron.mjs](../scripts/dev-electron.mjs) checks the entry points, builds Main/Preload, starts Vite via its API in its own process and then starts the installed native Electron file directly. An occupied port leads to an error; the launcher does not take over an unknown existing server. Startup and shutdown errors are passed on. The launcher does not build the MCP adapter itself; for agent access from a fresh checkout, run `npm run build:mcp` beforehand.

The MCP adapter automatically processes the current local desktop document. Start and public tool metadata require no running desktop app; actual document calls remain blocked without an active local document authority. The app publishes the current connection in a private runtime file and rotates it on document change or restart. There is no agent approval surface. Details: [agent integration](agent-integration.md) and [MCP contract](contracts-mcp.md).

## 3. Installation and commands

For a fresh checkout:

```sh
npm ci
npm run build:mcp
npm run dev:electron
```

For browser development, `npm run dev:browser` is sufficient after installation. Browser UI tests additionally require the Playwright browser and, on Linux, its system dependencies:

```sh
npx playwright install --with-deps chromium
```

| Command | Actual function |
| --- | --- |
| `npm run dev:browser` | Entry check and Vite on `127.0.0.1:5173` |
| `npm run dev:electron` | Main/preload build, own Vite server and native Electron app |
| `npm run typecheck:config` | TypeScript check of the Node/test and app configuration; no replacement for the complete Vue/Electron/MCP check |
| `npm run typecheck` | Entry check, `vue-tsc` for the app and `tsc` for Electron, Node/tests and MCP |
| `npm run test:unit` | Entry check, MCP build and Vitest for `tests/unit/**/*.test.ts` / `*.spec.ts` |
| `npm run test:ui` | Playwright project `ui` against the local Vite server |
| `npm run test:electron` | Rebuild Main/preload, MCP and renderer; run Playwright project `electron` |
| `npm run build:renderer` | Build renderer into `dist/` |
| `npm run build:electron` | Build Main and preload into `dist-electron/` |
| `npm run build:mcp` | Build MCP adapter into `dist-mcp/` |
| `npm run build` | Build renderer, Main/preload and MCP in succession |
| `npm run mcp` | Start the already built `dist-mcp/server.cjs` via Node |
| `npm run package` | Complete build and unpacked desktop package (`--dir`) under `release/` |
| `npm run package:dist` | Complete build and the installers configured for the platform under `release/` |

Further checks run separately from `test:unit`:

```sh
node --test tests/unit/*.test.mjs
python3 -m unittest discover -s tools/tests -v
python3 tools/graphify-links.py --check
npx playwright test --config tests/p2p/playwright.config.ts
```

The Node tests check, among other things, the development lifecycle, release scripts and process teardown. The Python tests check the Graphify adapter. The last command runs the standalone real P2P tests with its own Vite server on `127.0.0.1:5184`. It is not part of the normal UI project.

[verify-entrypoints.mjs](../scripts/verify-entrypoints.mjs) as well as the respective build scripts still abort with an error when required sources or tests are missing. The aborts previously expected because of an unimplemented renderer or a missing domain are no longer current setup requirements. Vitest uses `passWithNoTests: false`.

## 4. Configuration and platform checks

[tsconfig.json](../tsconfig.json) references four sub-configurations:

- [tsconfig.app.json](../tsconfig.app.json): `src/**/*.ts`, declarations and Vue files, excluding `src/mcp/**`; strict checking, `noUncheckedIndexedAccess`, no automatically loaded Node types (`types: []`).
- [tsconfig.electron.json](../tsconfig.electron.json): Electron and domain with Node types.
- [tsconfig.node.json](../tsconfig.node.json): Vite/Vitest/Playwright configurations and TypeScript tests with Node types.
- [tsconfig.mcp.json](../tsconfig.mcp.json): MCP as well as agent access modules in renderer/Electron areas.

[playwright.config.ts](../playwright.config.ts) separates `ui` (`tests/ui/`, Chromium, 1280×800) and `electron` (`tests/electron/`). When the Electron project is run explicitly, no Vite server is started automatically. UI checks may reuse an existing server locally; in CI this is disabled. The [P2P configuration](../tests/p2p/playwright.config.ts) uses its own port and no server reuse.

[CI](../.github/workflows/ci.yml) runs on `ubuntu-24.04`, `macos-15` and `windows-2025`. After the governance/Graphify job, each platform runs `npm ci`, both typecheck commands, Node tests, Vitest, the complete build, browser UI tests, real Electron tests and an unpacked desktop package. A separate Ubuntu job checks direct P2P connections in Chromium and Electron, including the product interaction. Error diagnostics are kept as Actions artefacts.

Linux Electron tests run under Xvfb with Chromium sandboxing enabled. For Ubuntu 24.04, [linux-sandbox.mjs](../scripts/linux-sandbox.mjs) binds a temporary AppArmor profile to the concrete executable path only in GitHub Actions and removes it again; developer machines are thereby not reconfigured. The tests use neither `--no-sandbox` nor global sysctl relaxations. On local Linux systems a display or Xvfb and the matching sandbox prerequisites must be available.

Shared test process teardown: [stop-electron.mjs](../scripts/stop-electron.mjs) terminates only the app it started itself. Under Windows the limited process-tree termination is done with `taskkill /PID … /T /F` before the test profile is deleted. Actual process termination and cleanup errors are checked; this is test infrastructure and no replacement for the product close dialog. Background and evidence are in the [Windows cleanup report](reviews/codex-windows-cleanup.md).

## 5. Packaging, release and limits of the evidence

[electron-builder.json](../electron-builder.json) packs **`dist/`, `dist-electron/` and `dist-mcp/`** as well as `package.json` into the application with ASAR. The configured installers are Windows x64 **NSIS `.exe`**, macOS arm64 **`.dmg`** and Linux x64/amd64 **`.deb`**. `publish: null` disables automatic publishing by the builder configuration; the release path additionally uses `--publish never` when building the package.

The [release workflow](../.github/workflows/release.yml) checks tag, version and commit, runs the complete CI on exactly this revision and builds the three installers on the matching native runners. Each installer is actually extracted; the extracted app and its shipped MCP adapter are started and checked. Only then are exactly three associated assets accepted for publication. A directory package from `npm run package` does not replace this installer acceptance. Process, resumption, signing and the exact limits are described in [docs/release.md](release.md).

The original Antigravity setup run was limited to file tools and performed no installation or product tests. Later installation, build and product evidence comes from the respective integration runs. For **this Codex documentation reconciliation** only manifest/lockfile versions, existing entry points and bundles, configurations, scripts, local links and format were checked. No new product, platform, audit or release tests were started; ongoing release checks are not anticipated here as passed.
