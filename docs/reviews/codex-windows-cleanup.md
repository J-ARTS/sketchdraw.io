# Windows CI: backend gesture test and process teardown (#15)

Tool: OpenAI Codex; local correction and tests on 17.10.2026. No contribution from Antigravity or Claude Code. The Windows native proof remains reserved for the next CI run.

## Confirmed initial finding

The artifacts under `/tmp/sketchdraw-windows-first/test-results/` and `/tmp/sketchdraw-ci-windows-first.log` show backend teardown timeouts. In the first backend trace, the previous `expect.poll` repeatedly observed active user activation, but then reached the negative opener and further bridge checks. The confirmed test abort of this run occurs only during cleanup; the trace shows no permanent error of the activation check. In the separate MCP product case, an `EBUSY` when removing the profile journal overwrites the previous cause.

## Changes

- `tests/electron/backend-shell.spec.ts`: A renderer job, once started, waits exclusively with its own timers for inactive user activation. No repeated automation evaluations during this waiting phase. Immediately before each opener call, the inactive precondition is checked; the assertions check both the invalid URL protocol and the specific rejection of the valid HTTPS link without human interaction.
- `scripts/stop-electron.mjs` with `stop-electron.d.mts`: shared helper for our own Electron process. On Windows, before a parent quit, exclusively `taskkill.exe /PID <own PID> /T /F` is used, without a shell and with a time limit. The actual process end must be confirmed before the automation close. Only exit code 128 with additionally confirmed natural parent end is accepted as a narrow lookup race; other errors remain errors. POSIX requests `app.exit` and, if needed, uses limited SIGTERM/SIGKILL steps with an exit wait. Already terminated processes are not signaled again.
- `tests/electron/helpers/stop-electron.ts` re-exports only the shared helper. Backend teardown deletes the profile only after a successful stop; in case of stop errors it keeps the directory and a diagnostic attachment and preserves an already existing test error. The fixture has its own limited teardown time budget.
- A real controlled test process refuses normal SIGTERM; locally the forced termination is checked. Under Windows, the same case additionally starts a real own child process and checks its end after `taskkill /T` too. A second cleanup checks idempotency.

The [Microsoft documentation on taskkill](https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/taskkill) describes the PID and child process limitation. The [Electron documentation](https://www.electronjs.org/docs/latest/api/web-contents#contentsexecutejavascriptcode-usergesture) documents the `userGesture` parameter; the new check is additionally independent of repeated entry by the automation.

## Executed checks

Environment: macOS arm64, Node 22.16.0, Electron 44.9.0, Playwright 1.64.1. Local changes in the integration checkout were checked; no Windows success and no release is claimed.

| Check | Result |
| --- | --- |
| `playwright test --project=electron tests/electron/backend-shell.spec.ts --workers=1 --reporter=line --output=/tmp/sketchdraw-backend-shared-cleanup-final` | **4/4 passed**, 25.4 s; real Electron backend test with unchanged main/preload build bytes, supplemented by the controlled cleanup process |
| `node --test tests/unit/stop-electron.test.mjs` | **8/8 passed**, 8.11 s, no skips; explicitly simulated Windows process boundaries, including lookup race, living parent despite command success, other errors despite exit, invalid PID, idempotency and hanging automation close |
| Strict targeted TypeScript check for backend spec and helper including `.d.mts` | **Passed** |
| `node --check scripts/stop-electron.mjs` and `git diff --check` | **Passed** |

The TypeScript call used `--ignoreConfig --noEmit --strict --noUnusedLocals --noUnusedParameters --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2023,DOM --types node`.

Verified build hashes: main `861c6933fefe30787dfa3c4d3401a70d6c533886f1fe6a315286f33b55a41cfd`; preload `3cb35ae7042fee9116e8d87bcd739edf6fc662343f3b3d57f708f79a2e1a4608`. The backend test verifies the unchanged build bytes when copying.

## Handover and limits

Root binds the same helper into the MCP product, desktop and installer checks and runs the overall check. These integrations were not changed by this subtask nor declared passed. The native Windows process-tree/profile proof and the Windows gesture check are still open. The simulated unit checks do not replace this acceptance. GitHub, ledger and graphify updates are coordinated by Root.

The independent reviewer additionally reported possible masking of original installer smoke errors by DMG detach, MCP close and report writing. These three findings were passed to Root for separate integration; the affected release file was not changed in parallel here.
