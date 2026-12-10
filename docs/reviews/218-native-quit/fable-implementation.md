# #218 – Quit after the close handshake: implementation report

- Ticket #218, continuation of session `64f445c3-ea0d-4cab-9925-03e9d2364df9` (Claude Code, `claude-fable-5-2`, requested: high). Time, tokens, cost: unknown.
- Not done: commit/push, GitHub, ledger/Graphify, real app, real profile, tenant, long #210 tests, #217 test.
- `src/crdt/persistence.ts` unchanged (`581dd836…`).

## Summary

The application now quits by itself after a confirmed close. An aborted quit leaves the application and plugins working unchanged. Proven by three native #218 tests in an isolated fixture (macOS), each without signal and without `app.exit`, plus unit tests, typecheck and build. No statement about a real tenant or release.

## Cause (confirmed)

1. `app.quit()` triggers `before-quit`; there the plugins and direct services were stopped immediately.
2. The window prevents its `close` and asks the page. Electron thereby abandons the quit.
3. If the page answers `close`, only the window closes. On macOS `window-all-closed` does not end the application, and nobody remembered the quit. Result: no window, process still alive (Root's red evidence).
4. If the person aborted, the plugins still remained stopped.
5. Each further quit created a new request ID and a new request to the page. The answer to the first one was thereby invalidated; during a running save the page answers the new request with `cancel`.

## Lifecycle now

- **Remember quit intent:** `before-quit` sets `quitRequested`. It stays while the page decides.
- **Continue:** After a confirmed close Electron reports `window-all-closed`; if the intent is set, `main.ts` calls `app.quit()` there. Now there is no window any more, and Electron runs through `will-quit` and `quit`.
- **Abort clears the intent:** If the page answers `cancel` (Cancel, authority error), the window stays open and the intent is gone. A later pure window close does not end the application on macOS.
- **One open question:** While the page decides, a further close or quit holds the same request ID. No second request goes to the page.
- **Page gone or not ready:** On navigation or crash the open question becomes moot (`reset`), likewise if the page is still loading and cannot be asked. Both count as a refusal and do not block a later attempt. A window still never closes without the page's confirmation.
- **Clean up once at `will-quit`:** Plugins and direct services end only when the quit really takes place.

Save/discard/cancel, the page's authority checks and the ID check of the handshake are unchanged. No `app.exit`, no timeout, no retry.

## Changed files

| File | Change |
| --- | --- |
| `electron/close-handshake.ts` | open question remains on repetition; `closeRefused` callback; `sendCloseRequested` reports whether anyone was asked; `reset` discards the open question |
| `electron/main.ts` | `quitRequested`; `before-quit` remembers, `window-all-closed` continues; cleanup at `will-quit`; `reset` on navigation/crash |
| `tests/unit/platform/security-and-ipc.spec.ts` | existing test adapted (return value), 4 new handshake tests |
| `tests/electron/confluence-live.spec.ts` | 2 new native #218 tests behind Root's regression; Root's tests and `quitNormally` unchanged |

No separate lifecycle helper: the intent is a boolean in `main.ts`; the testable logic lies in the coordinator.

## Tests

Unit (`npx vitest run --config vitest.config.ts tests/unit/platform tests/unit/desktop-review.spec.ts tests/unit/desktop-security.spec.ts`): 7 files, 43/43.
New: repeated close holds one question and the first answer applies; abort reports exactly one refusal, then a new ID; undeliverable question does not block; `reset` discards the question and a late answer closes nothing.

`npm run typecheck`: passed. `npm run build`: passed.

Native, only `--grep "#218"` (own profile, own session, own MCP runtime file, only fixture HTTP):

1. Root's regression "a saved empty application exits normally".
2. New: unsaved change, quit, quit again twice → exactly one request to the page; cancel; afterward the real plugin service continues to publish (upload 3, status `synced`), process lives with one window; quit again, quit again, "Save", once more quit → exit code 0 without signal, file contains all three rectangles.
3. New (macOS only): aborted quit, then only close the window and discard → process lives 3 s without a window; `activate` opens a window, plugin dialog answers; quit → exit code 0 without signal.

| Run | State | Result |
| --- | --- | --- |
| 1 | Fix | 3/3 |
| Control | Pre-fix, hashes equal `source-before.json` | 0/3: test 1 no exit after 20 s; test 2 three requests instead of one; test 3 no statement (drawing disturbed) |
| 2 | Fix | 1/3: tests 2 and 3 failed at the first drawing, before each quit |
| individually | Fix, test 3 | 1/1 |
| 3 | Fix | 3/3 |
| 4 | Fix, `--repeat-each=3` | 9/9 |
| Mutation A | Cleanup again at `before-quit` | test 2 red: uploads remain 2 (one run earlier failed at drawing) |
| Mutation B | Refusal does not clear the intent | test 3 red: exit code 0 after pure window close |
| Final | Fix, `--repeat-each=2`, after full build | 6/6 |

After control and mutations, `main.ts` and `close-handshake.ts` were restored with identical hashes.

On the disturbance while drawing: the diagnosis of the `draw` helper shows a `lostpointercapture` with `buttons: 0` in the middle of a drag, after which the draft is gone. This looks like a real mouse event on this desktop, not like the lifecycle; only the event is proven, not its source. Test 3 therefore no longer drags, but places the unsaved change via "Add page". Test 2 and the existing #210/#217 tests still drag and may be affected by this.

Run reports: `/tmp/sketchdraw-218-fable-final.json`, `…-run3.json`, `…-run4.json`, `…-mutation-a.json`, `…-mutation-b.json`. Run 1, the control and run 2 ran with the list reporter without a file.

## Hashes (SHA-256)

```
ab588c3f73215c971a90a96475b97f26d1c1769bf79a22084e29e82c3139b71c  electron/main.ts                 (before dcce42fa…)
43533a2aef335649132a8fd603c84c426bf813a751fd9f002715a3b841cdd35e  electron/close-handshake.ts      (before 2f3506fb…)
71261ea8391a1a7093cde3d08e4e1012ed167b900b78a448eef10b12eb8f71c5  tests/unit/platform/security-and-ipc.spec.ts
8f9f349e70b28388fd75ef4e06100f9be1dc38745233337178a19ac3ff2c159b  tests/electron/confluence-live.spec.ts (before 4fc3ed10…)
581dd836497f1cd31b8454932cdbf901bffeb990742fad32585f4b4c708c23dd  src/crdt/persistence.ts          (unchanged)
30ed806755c5de5443beb20e5e24bd0ee570ed1f55a4c775c37f03566f94a33a  dist-electron/main.cjs           (build of the final run)
a4f86f229a0683fa7716766328873807032f704ac637167c1ad4b1d178332169  dist-mcp/server.cjs
```

## Open points

- **Only macOS checked.** Windows and Linux quit as before after closing the last window; the path there is unchanged but has not been run.
- **#217 test and #210 tests not run by me.** The #217 test failed most recently exactly at the normal quit; whether it now passes shows only in Root's full run.
- **No red evidence from the control for two statements:** "plugins after abort" and "pure window close" are proven via the two one-line mutations, not via the control itself.
- **Quitting during loading** is refused and must be repeated. Previously the request was lost at that moment; the behavior is not natively checked.
- **Crashed page:** A window with a dead renderer still cannot be closed regularly, because nobody confirms. Unchanged and outside this ticket.
- **Asynchronous cleanup:** `disposeDirectService()` does not wait for its end at `will-quit`, as before at `before-quit`. In the normal case the service is already stopped when the window closes.
- The observability of refused MCP registrations (#217) is not part of this change.
