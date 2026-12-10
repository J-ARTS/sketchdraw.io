# Electron backend: confirmed runtime evidence

Issues: [#8](https://github.com/J-ARTS/de.sketchdraw.io/issues/8), [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15). Status: 17.10.2026. Execution: internal Codex subagent `dependency_review`, no Claude Code/Antigravity contribution.

## Result and checked state

The final run of `tests/electron/backend-shell.spec.ts` passed with **3 passed tests in 7.7 seconds**, exit code 0:

```text
npx playwright test --project=electron tests/electron/backend-shell.spec.ts
```

Environment: macOS (`darwin`), ARM64, host Node.js 22.16.0, Electron 44.9.0, Playwright 1.64.1. The Node version designates the calling test process, not a separately determined Node version inside Electron. The Electron bundles had been built beforehand by Root; the subagent ran no further product build.

| Checked artifact | SHA256 |
| --- | --- |
| `tests/electron/backend-shell.spec.ts` | `867f36d56e246d898869d6f05dea4736f42d4aed846de94d8d3951fa6de549bf` |
| `dist-electron/main.cjs` | `48cdde8a86727f831ea79d1ca008cca5b67b3db94572f3c5c9fd30af2823568f` |
| `dist-electron/preload.cjs` | `6e968c20920b30d63909e0451619f3369b3e619c9c1b05af879948259700b3e6` |

These results refer to the named local artifacts. They confirm neither an integration into the target branch nor the completion of the whole issues.

## Structure of the evidence

Each test starts its own real Electron process with a private temporary app directory. A short fixture main sets exclusively private user/session data paths and loads the real built main bundle. Because its renderer path is resolved relative to `__dirname`, main and preload are copied unchanged into `temp/dist-electron/`. The test compares both copies byte by byte with the original build artifacts.

`temp/dist/index.html` and `fixture.js` form explicitly a minimal test page. It registers listeners for menu and close events, but contains no product surface or whiteboard implementation. Protocol handler, bridge, IPC validation, persistence handlers, navigation protection and the close coordinator come from the real product build. `app.getAppPath()` demonstrably points to the fixture.

No sandbox/web security flags were switched off. Disturbing Node/Electron start variables are cleaned up for the child process. Cleanup concerns only the started test app and its temporary directory; process termination and file removal are limited. After the final run **0 fixture directories** remained.

## The three passed cases

1. **App protocol, isolation and bridge:** Start via `app://sketchdraw/index.html`; fixture and private data paths match. Electron reports an active OS sandbox for the renderer on macOS. A main-world marker is not visible in the isolated preload context. The frozen DesktopBridge is present; `require`, `process`, `Buffer` and raw `ipcRenderer` are not available in the page context. The real app protocol retrieval returns HTTP status 200 and the expected CSP rules. A validly formed unknown handle reaches main and is rejected with `UNKNOWN_HANDLE`; a raw file path is rejected with `INVALID_HANDLE`. Invalid URL scheme and external link without active user action are rejected.
2. **Navigation, popup and foreign sender:** `window.open` creates no window. An actually triggered external navigation is prevented by the product listener. A second real, likewise sandboxed BrowserWindow with the same `app://` origin and the same preload build receives `UNAUTHORIZED_SENDER` on the save attempt.
3. **Menu and close handshake:** The real menu entry sends `save` through the bridge. An unanswered close leaves the window open. A renewed close creates a new request ID; the previous ID is rejected. Cancel keeps the window open. A new, valid confirmation actually closes the window.

## Test harness corrections and further checks

Preliminary runs failed on corrected test assumptions: macOS normalizes temporary paths; `getLastWebPreferences` is not a suitable public diagnostic query; the sandbox `process` object is not available as a freely readable global for subsequently injected code. The final test uses canonical paths, the public OS process metric and a comparison of the JavaScript contexts.

In addition, Playwright's `page.evaluate` can set Chromium user activation. An early preliminary run therefore opened the test link `https://example.invalid/` instead of triggering the expected negative case. That was not a confirmed product defect. The final test waits observably for inactive user activation, uses `webContents.executeJavaScript(..., false)` and checks the precondition again immediately before the call; with a wrong precondition no external link is opened.

- **Passed:** isolated strict TypeScript check of the new test file, exit code 0:

  ```text
  npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution bundler --lib ES2023,DOM --types node --strict --skipLibCheck --noUnusedLocals --noUnusedParameters --noUncheckedIndexedAccess tests/electron/backend-shell.spec.ts
  ```

- **Failed:** `npx tsc -p tsconfig.node.json --noEmit`, exit code 2. The last run reported errors in `src/catalog/builtin.ts`, `src/catalog/icon.ts`, `src/catalog/index.ts` and `tests/unit/catalog/catalog.test.ts`; no errors in the new Electron test file. These foreign files were not changed.
- **Passed:** final content/whitespace check of the test file; no remaining fixture directories.

## Limits and continuation

The evidence applies to the built Electron shell with a **fixture instead of the product surface**. It confirms no whiteboard function, no finished UI, no complete file open/save dialog flow and no collaboration with MCP or P2P. It checks the rejection of a foreign WebContents; therefore not all subframe/origin attack cases are automatically covered.

An unpacked app with real build artifacts was started, not a shipped installation package. **No packaging, signing, Windows, Linux or three-platform evidence.** The OS sandbox metric used is available on macOS and Windows; under Linux this specific OS evidence remains open through the test.

Next step: Root integrates the test, keeps the evidence in #8/#15 current and subsequently coordinates the product renderer, packaging and target platform checks. The subagent has changed neither GitHub nor Graphify and has not closed any issue.
