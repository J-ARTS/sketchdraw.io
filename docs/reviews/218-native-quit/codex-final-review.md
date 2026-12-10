# #218 – Independent final Codex review

Status: 2026-11-16T09:54:08.807582+00:00. Working tree: `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`. Scope registered in #218, comment 6913042843. Reviewer: Codex subagent `live_correction_review`; no implementation or test run by this reviewer.

## Result

**No open material product finding in the limited lifecycle review.** A P2 conflict in the existing backend test was reported to Root, fixed by Root's subsequent pure test change and confirmed by the complete native backend suite: **4/4 passed, exit 0**, duration 13.279 s. `backend-report.json` was read afterward; 0 failed, 0 flaky.

Root's separate complete native run is now terminal: **6/6 passed, exit 0**, end 09:52:16.145800Z. It covers #210, #217 and #218, including the real process restart in the isolated fixture. This is not a statement about the real Confluence tenant or the restart of the user app.

## Finding and correction: CF-218-01 / P2

In the frozen `tests/electron/backend-shell.spec.ts:363–387`, `requestClose(2)` expected after two `BrowserWindow.close()` calls without answer a second message/new ID. The new contract in `electron/close-handshake.ts:55–56` holds exactly one open request and ID instead. The existing test would therefore have waited for message 2; its subsequent rejection of the first ID also no longer matched the contract. Static finding, no additional own test run.

Root changed exclusively this test: a renewed `requestClose(1)` must deliver the same ID; then this request is answered with `cancel`. Only the next request produces message 2 and a new ID. The answer to the consumed first ID remains rejected; the valid second answer must really close the window. Thus repetition, abort, ID rotation after completion, protection against stale answers and confirmed closing remain covered. The change corresponds to the required contract without removing the security test. Final test hash: `656783942cbe98d13b1407b530ed6109a2b32d13ed3ae47eca969796679b0f29`. Root's complete backend suite confirms the correction with 4/4 passed tests; `backend-report.json` was read. The finding is thus corrected and verified.

## Confirmed code properties

- **Repetition and confirmation:** An open request remains on renewed close/quit. Only the current ID can abort once or release the re-entry close. Invalid and already consumed answers are still rejected (`close-handshake.ts:47–92`). All `sendCloseRequested` implementations found fulfill the new boolean contract.
- **Undeliverable request:** `main.ts:512–517` returns `false` for a destroyed window/WebContents, a crashed renderer or a main frame still loading. The coordinator then removes the unanswerable ID and reports `closeRefused`; the window is not closed silently. After loading ends a new attempt is possible. `true` means sent, not an additional receipt confirmation. The renderer transitions including save/discard/cancel and authority checks remain unchanged.
- **Navigation and crash:** Main frame navigation without in-place switch as well as `render-process-gone` reset the coordinator (`main.ts:534–538`). An open question becomes invalid; its late answer may not close. A reset without an open question reports no additional refusal. The existing release of the renderer plugin context remains.
- **Abort:** The valid cancel answer as well as undeliverable or page-loss-invalidated questions clear `quitRequested` (`main.ts:525`). An actual user abort does not call `plugins.dispose()`; services remain available.
- **Actual quit:** `before-quit` remembers the intent; after confirmed window closing `window-all-closed` continues it with `app.quit()`. `will-quit` disposes of the application-wide services once (`main.ts:645–672`). An ordinary macOS window close without quit intent keeps the application; `activate` can re-create the window. The existing contract with a managed main window is not extended.

## Source binding

`root-source-before.json` is the freeze **before Root's complete native run**, not the product state before #218. Time: `2026-11-16T09:50:15.123235+00:00`. At the first review comparison all **512 files** matched. Root's `root-source-after.json` likewise confirms 512 checked files unchanged after the complete native run. At the final review comparison only the backend test correction announced by Root deviates; the other 511 entries remain identical.

| File | Final SHA-256 |
| --- | --- |
| `electron/main.ts` | `ab588c3f73215c971a90a96475b97f26d1c1769bf79a22084e29e82c3139b71c` |
| `electron/close-handshake.ts` | `43533a2aef335649132a8fd603c84c426bf813a751fd9f002715a3b841cdd35e` |
| `src/crdt/persistence.ts` | `581dd836497f1cd31b8454932cdbf901bffeb990742fad32585f4b4c708c23dd` |
| `tests/unit/platform/security-and-ipc.spec.ts` | `71261ea8391a1a7093cde3d08e4e1012ed167b900b78a448eef10b12eb8f71c5` |
| `tests/electron/confluence-live.spec.ts` | `8f9f349e70b28388fd75ef4e06100f9be1dc38745233337178a19ac3ff2c159b` |
| `tests/electron/backend-shell.spec.ts` | `656783942cbe98d13b1407b530ed6109a2b32d13ed3ae47eca969796679b0f29` |

The actual pre-fix evidence `source-before.json` lists main `dcce42fad5ec3764edc15ce1f95f22460d02cde32385d8b692ae2a464fc1ba0b` and handshake `2f3506fba62c1423fed915797ee72759e87476e3f15f3ab98b6163256c8ae65b`. The separately accepted persistence fix **581dd836…** remains unchanged. Fable's temporary historical reset for the controlled counter run is no regression; the product files again match the final freeze.

## Evidence and limits

- `fable-implementation.md` and `fable-result.json` read: actual Claude Code run, session `64f445c3-ea0d-4cab-9925-03e9d2364df9`, model `claude-fable-5-2`, terminal `success`, `is_error=false`. Fable reports 43/43 focused units, typecheck and build; no own repetition.
- Existing Fable JSON reports on completion, runs 3/4 and mutations A/B read: completion: 6 expected, 0 failed, 0 flaky; start 09:47:28.784Z, duration 41.297 s. The two mutation reports each contain the intended failed test. The restored product hashes match.
- `root-native-run.json`, `root-native-summary.json`, `root-native-report.json` and `root-source-after.json` read: terminal Root run with 6 passed tests, 0 failed, 0 flaky; no source changes during the run. The #217 test now reaches the normal exit, restart and the subsequent re-editing in the isolated fixture.
- The #218 tests check exit code 0 without signal, real fixture publication after cancel, one close question on repetition, saved changes and macOS reactivation. Cleanup serves as no success proof. The third test uses a second page as unsaved change; the quit assertions remain.
- Native evidence applies to macOS. Load/navigation/crash edge cases were checked statically and against the existing coordinator unit contracts, not additionally run natively. An already crashed renderer continues to prevent a regular close; this is the documented existing protection contract. Asynchronous direct-service disposal is not awaited until process end, as before.
- No own test, build, UI, tenant, profile or credential action. Only this review file was written; product, tests, ledger, graph and GitHub were not changed by this reviewer. No statement about a real tenant restart, target-branch integration, release or ticket closure. The subsequently provided backend execution evidence is checked; no open finding from this review.
