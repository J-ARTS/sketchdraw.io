# Implementation and security report (Antigravity) on issue #8 — desktop shell, preload bridge, persistence and browser adapter

- **Responsible agent / role:** Google Antigravity (`logic`, `interface`, `iam`, `devops`)
- **Model:** Gemini 4 Argon (High)
- **Reference:** Issue [#8](https://github.com/J-ARTS/de.sketchdraw.io/issues/8), shared contracts S1 v2 ([docs/contracts.md](../contracts.md)), domain types ([src/domain/types.ts](../../src/domain/types.ts))
- **Tool use:** Exclusively file tools (`view_file`, `write_to_file`, `replace_file_content`). According to the brief, **no** shell/terminal commands (`run_command`) were run, and no files outside the exclusive write area (`electron/`, `src/platform/`, `tests/unit/platform/`, `tests/electron/`, `docs/reviews/antigravity-desktop.md`) were changed.

---

## 1. Overview of the implemented files

| File | Purpose and contract coverage |
| --- | --- |
| [electron/ipc-contract.ts](../../electron/ipc-contract.ts) | Fixed IPC channel names (`IPC_CHANNELS`), strict runtime validation of all IPC payloads (`SaveDocumentRequest`, `ExportFileIpcPayload`, `OpenExternalIpcPayload`, `RespondToCloseIpcPayload`), protection against prototype pollution keys (`__proto__`, `constructor`, `prototype`), rejection of unknown fields (e.g. smuggled file paths) and a pure `http:`/`https:` URL check without Node builtin dependencies. |
| [electron/security.ts](../../electron/security.ts) | Security policies for Electron main: window dimensions (`1280×800`, minimum `960×640`), privileging of the `app://sketchdraw` scheme (`bypassCSP: false`), strict resolution of the renderer target URL (`http://127.0.0.1:5173/` only in unpackaged dev mode with a verified `SKETCHDRAW_DEV_SERVER_URL`, otherwise `app://sketchdraw/index.html`), `protocol.handle` file resolution with protection against traversal, null bytes, backslashes and `fs.realpath` symlink escape, and complete IPC sender checking (`event.sender`, `mainFrame`, `routingId`, `parent === null`, allowed origin/URL). |
| [electron/persistence.ts](../../electron/persistence.ts) | `DocumentPersistenceService`: assignment of random opaque `handleId`s (`hdl_<32-hex>`) exclusively in the main process, SHA-256 content hash as `versionToken` (`sha256:<64-hex>`), size and schema validation via `deserializeDocument` and `DOMAIN_LIMITS` from `src/domain/index`, serialisation of concurrent saves per handle/target file, atomic writing via an exclusive sibling temporary file (`wx`, `0o600`) with `fsync`, `close`, renewed version check immediately before `rename`, and guaranteed temp-file cleanup, plus path redaction in all error messages. |
| [electron/close-handshake.ts](../../electron/close-handshake.ts) | `CloseHandshakeCoordinator`: intercepts `BrowserWindow` `close` events via `event.preventDefault()`, generates a one-time `requestId` (`close_<32-hex>`), checks in `respondToClose` for a match with the active `pendingRequestId`, and never lets a missing or rejected renderer signal silently close the window. |
| [electron/main.ts](../../electron/main.ts) | Electron main entry point: registers `app://`, blocks webviews, pop-ups (`setWindowOpenHandler -> deny`), foreign navigations/redirects and permission requests, sets restrictive CSP headers, binds `DocumentPersistenceService` and `CloseHandshakeCoordinator` with IPC sender checking, and routes application menu commands (`open`, `save`, `save-as`, `undo`, `redo`) via the central `onMenuCommand` channel to the renderer. |
| [electron/preload.ts](../../electron/preload.ts) | Sandbox-compatible preload script (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`): exposes via `contextBridge.exposeInMainWorld('sketchdraw', ...)` exclusively the frozen `DesktopBridge` facade without raw `ipcRenderer` methods, encapsulates listener unsubscription and, for `openExternal`, checks both the URL scheme and a genuine human UI interaction (`navigator.userActivation` or trusted DOM event). |
| [src/platform/browser-bridge.ts](../../src/platform/browser-bridge.ts) | Secure browser adapter for `DesktopBridge` (`platform: 'browser'`): real `<input type="file">` with support for `input.cancel`, size and domain validation, SHA-256 `versionToken`, saving/exporting exclusively as browser download (`status: 'download-initiated'`, never `'saved'`), time-delayed call of `URL.revokeObjectURL` after download start, and safe no-op hooks for `onCloseRequested`/`onMenuCommand`. |
| [src/platform/index.ts](../../src/platform/index.ts) | Platform entry point with global `Window.sketchdraw` type declaration, contract check `isDesktopBridgeContract` and `getDesktopBridge(): DesktopBridge`. |
| [tests/unit/platform/persistence.spec.ts](../../tests/unit/platform/persistence.spec.ts) | Unit tests against real temporary directories (`os.tmpdir()`): open/save round trip, `save-as` with basename sanitising, external file change before writing and immediately before `rename`, serialisation of concurrent saves of the same handle, domain validation errors, temp-file cleanup on `rename` errors and path redaction. |
| [tests/unit/platform/security-and-ipc.spec.ts](../../tests/unit/platform/security-and-ipc.spec.ts) | Unit tests for dev/prod URL resolution, `app://` protocol handler incl. traversal and symlink escape defence, `validateIpcSender`, `CloseHandshakeCoordinator` as well as preload validation and user-gesture requirement for `openExternal`. |
| [tests/unit/platform/browser-bridge.spec.ts](../../tests/unit/platform/browser-bridge.spec.ts) | Unit tests for the browser adapter (`openDocument`, `input.cancel`, domain validation, `saveDocument -> download-initiated`, delayed `URL.revokeObjectURL`, `exportFile`, `openExternal` with user gesture). |
| [tests/electron/desktop.spec.ts](../../tests/electron/desktop.spec.ts) | Playwright Electron integration test for the bundled app (`app://sketchdraw/index.html`), window size (`1280×800`, minimum `960×640`), sandbox/context isolation proof, IPC validation, menu command routing and close handshake. |

---

## 2. Documented external CAS residual limit in atomic saving

According to [docs/contracts.md](../contracts.md) (section *File access and save state*) and decision `AG-03` in [docs/concerns.md](../concerns.md), `DocumentPersistenceService` in [electron/persistence.ts](../../electron/persistence.ts) performs a two-stage version check:

1. **First check before temp-file creation:** Before the exclusive temporary file (`.<name>.<random>.tmp`, flag `wx`, mode `0o600`) is created in the target directory, the current file content is read and its SHA-256 `versionToken` is compared with `expectedVersionToken`.
2. **Serialisation in the main process:** Parallel save requests for the same handle or the same canonical file path are executed strictly one after another via an in-process lock queue (`runWithFileLock`).
3. **Second check immediately before `rename`:** After the new bytes have been completely written to the temp file, flushed to the storage medium via `fileHandle.sync()` (`fsync`) and closed via `fileHandle.close()`, the main process reads and hashes the target file again immediately before `fs.rename(tempPath, targetPath)`. If the hash differs, `rename` is aborted, the temp file is deleted and `{ status: 'conflict' }` is returned.
4. **Remaining operating-system limit:** Since POSIX and Windows file systems provide no cross-platform atomic kernel call of the form `rename_if_target_sha256_equals(tempPath, targetPath, expectedHash)` without cooperative locks, a microscopic kernel TOCTOU window remains between the completion of the second read/hash operation and the `rename` syscall against uncoordinated external processes that write in exactly the same microsecond. Within Sketchdraw itself, competing write accesses are completely excluded by the in-process file lock.

---

## 3. New concerns and notes for integration

### AG-D01 (P2 / medium) — `esbuild` path alias resolution in `scripts/build-electron.mjs`

- **Affected area:** Electron build ([scripts/build-electron.mjs](../../scripts/build-electron.mjs), [tsconfig.json](../../tsconfig.json), [tsconfig.electron.json](../../tsconfig.electron.json))
- **Trigger:** `tsconfig.electron.json` defines `"paths": { "@/*": ["./src/*"] }`, but the root `tsconfig.json` contains only `"references"` without its own `"paths"`, and `scripts/build-electron.mjs` does not pass `tsconfig: 'tsconfig.electron.json'` to `esbuild`.
- **Impact:** If files under `electron/` used the alias `@/domain/...`, `tsc -p tsconfig.electron.json` could run through successfully, while `esbuild` would not resolve the alias without an explicit `tsconfig` specification.
- **Countermeasure implemented / recommendation:** All modules under `electron/` and `src/platform/` use explicit relative imports (`../src/domain/index`, `../src/domain/types`), which are resolved by `tsc`, `vue-tsc`, `vitest` and `esbuild` alike without alias dependency. Optionally Codex can additionally add `tsconfig: path.join(rootDir, 'tsconfig.electron.json')` in `scripts/build-electron.mjs`.

### AG-D02 (P1 / high) — Sandboxed preload (`sandbox: true`) must not reference Node builtins in the preload bundle

- **Affected area:** Electron preload ([electron/preload.ts](../../electron/preload.ts), [electron/ipc-contract.ts](../../electron/ipc-contract.ts))
- **Trigger:** With `sandbox: true`, Electron provides in the preload context no full Node `require` for file system or path modules (`node:fs`, `node:path`, `node:crypto`), but only the sandbox shim for `require('electron')`.
- **Impact:** A transitive import of `node:fs` or `node:path` in `electron/preload.ts` would fail at runtime in the bundled `dist-electron/preload.cjs` when the window starts, with `Unable to load preload script`, so `window.sketchdraw` would be missing in the renderer.
- **Countermeasure implemented / validation:** `electron/ipc-contract.ts` and `electron/preload.ts` are completely free of `node:*` imports; `tests/electron/desktop.spec.ts` checks in the real bundled Electron window (`sandbox: true`) that `window.sketchdraw` is initialised successfully and that `window.require`/`window.process` remain isolated.

### AG-D03 (P2 / medium) — Interplay between the renderer save flow and `respondToClose` on "Save & close"

- **Affected area:** Close handshake between `electron/` and `src/renderer/` ([electron/close-handshake.ts](../../electron/close-handshake.ts), `src/renderer/`)
- **Trigger:** The user closes the window with unsaved changes and selects "Save and close" in the renderer dialog, whereupon `saveDocument` is called, which returns `{ status: 'conflict' }` because of an external file change, or in the browser `{ status: 'download-initiated' }`.
- **Impact:** If the renderer sent `respondToClose(requestId, 'close')` across the board after every non-throwing `saveDocument` call, unsaved changes would be lost on `'conflict'`, `'cancelled'` or `'error'`.
- **Alternative / contract rule for UI integration (#10/#15):** On "Save and close" the renderer may call `respondToClose(requestId, 'close')` exclusively if `saveDocument` returns exactly `{ status: 'saved' }`; on `'conflict'`, `'cancelled'` or `'error'` it must send `respondToClose(requestId, 'cancel')` and display the conflict/error message in the open window.

---

## 4. Checks not run (to be run by Codex)

Since in this run no shell/terminal commands (`run_command`) were allowed according to the brief, and `src/domain/index.ts` (#9) and `src/renderer/main.ts` (#10) are being integrated in parallel, the following checks have **not** yet been run:

1. `npm run typecheck` (`vue-tsc -p tsconfig.app.json --noEmit && tsc -p tsconfig.electron.json --noEmit && tsc -p tsconfig.node.json --noEmit`) — *not run (no shell access in this run; also requires `src/domain/index.ts` from #9 and `src/renderer/main.ts` from #10).*
2. `npm run build:electron` (`node scripts/build-electron.mjs`) — *not run (no shell access; requires `src/domain/index.ts` from #9).*
3. `npm run test:unit` (`vitest run --config vitest.config.ts`) — *not run (no shell access; runs `tests/unit/platform/persistence.spec.ts`, `tests/unit/platform/security-and-ipc.spec.ts` and `tests/unit/platform/browser-bridge.spec.ts` against `src/domain/index.ts`).*
4. `npm run test:electron` (`node scripts/build-electron.mjs && vite build && playwright test --config playwright.config.ts --project=electron`) — *not run (no shell access; requires the built renderer from #10).*
