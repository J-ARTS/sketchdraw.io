# Independent review #210 / #217 / #218 – integration worktree

**Result:** No blockers found, but two medium defects in `electron/plugin-service.ts` that I would fix before merging, and an open architecture question on #217. No blanket approval: several test files and the original checkout are only partly checked (table below).

**Review basis:** Purely static, read-only: search and `git diff`/`git status` in the integration worktree. No tests, no build, no app, no network. `graphify query` was refused by the harness. Every Bash access to the original checkout was likewise refused; there I only used manifest hashes and targeted searches.

**Identity:** Model according to the system context `claude-fable-5-2` (Claude Agent SDK). CLI version and effort level are not visible to me.

## Findings

### B1 (medium) – Saving settings can reset the attachment state of a link
- **Location:** `electron/plugin-service.ts:543-546` (`saveConfig`), callers `:729-731`, `:737-739`, `:774-775`, `:789-792`; counterpart `:710-724` (`updateLiveLinks`).
- **Cause:** `saveConfig` writes `next.atlassian` including `confluenceLinks` from a snapshot of `this.config`. `updateLiveLinks`, however, only updates `this.config` after its store mutation has completed. The protection therefore only works in one direction.
- **Trigger:** Saving Git or Atlassian settings, or (un)installing a plugin, while the `remember()` of a publication (`:1220`, `:1316`) is still writing to the file. The window is a few milliseconds wide; for `configureGit` it is enough that a Git command (`:766-771`) returns exactly then.
- **Impact:** `published`, `pending` and `lastSyncedAt` fall back to the old state. At the next publication with changed content `:1264-1267` applies: the own, newer version counts as "changed elsewhere". The link stays blocked until the user deletes the attachment in Confluence.
- **Correction:** In the `saveConfig` mutation take `confluenceLinks` from the saved profile, not from `next`. Then derive `this.config` from the saved profile. Uninstalling continues to delete the links explicitly.
- **Test gap:** `confluence-live-service.spec.ts:181` checks only the sequential case.

### B2 (medium, latent) – Write path can produce a profile file that the read path discards completely
- **Read:** `electron/plugin-service.ts:219-228`, `:234-235`; **write:** `:1056`, `:1071`, `:1215-1224`, `:1229`; consequence `:504-510`.
- **Trigger a:** `published` grows with every diagram page ever published. Entries are only deleted when `remote === null` for a current page (`:1257`). From 401 file names onward, `records()` throws at the next start.
- **Trigger b:** `documentPath` is stored unchecked. A path with control characters, permitted on macOS/Linux, is rejected on loading.
- **Impact:** `PROFILE_STORE_INVALID` for the whole file. All profiles appear as default, and all plugin changes are locked – not just the affected link.
- **Correction:** Before `remember()`, restrict `published` and `pending` to the file names of the current `images`. In addition, pass every new or changed link through the same validation as `parseConfluenceLinks` before persisting it, and reject it with a user message on violation.

### B3 (medium, architecture) – The new cache writer has no reader in the product
- **Location:** `src/crdt/persistence.ts:53-177`, `:187-217`; `src/renderer/state/whiteboard.ts:131-141`.
- **Finding:** `createPersistedCrdtController` has no call site in `src/` apart from definition and export. Only tests read the cache.
- **Impact:** Around 170 lines of write logic (writer marker, sequence, compaction, reconnect) plus one IndexedDB transaction per change without product benefit. With two alternating holders, the full state is written for every change.
- **Contract change:** The previous implicit restoration of unsaved changes is dropped. This is intended and tested (`tests/unit/renderer/document-cache.spec.ts:213-235`), but nowhere named as a product decision.
- **Pre-existing, not new:** Room documents of P2P guests also end up in this cache (`whiteboard.ts:917`), without a cleanup path.
- **Decision needed:** Either connect an explicit recovery with a user decision, or document the cache as deliberately unused and switch it off for room documents.

### B4 (low) – Attachments are uploaded before it is clear that the page is readable
- **Location:** `electron/plugin-service.ts:1273-1290`.
- **Trigger:** The page body is `unsafe` for the scanner.
- **Impact:** New attachments or versions sit on a page that Sketchdraw then does not touch; status "failed".
- **Correction:** Move `planManagedImages(before.body, …)` and the `unsafe` check before step 2; `before` is already available there.

### B5 (low) – Error hold time is circumvented by changes during a run
- **Location:** `src/renderer/state/confluence-live-sync.ts:134`, `:170-172`, `:183-186`.
- **Trigger:** A permanently failing link (e.g. 403) and an edit that falls into a running attempt. `finally` then reschedules with `debounceMs`, without `holdUntil`.
- **Impact:** Rendering, IPC and HTTP about every three seconds instead of every 60.
- **Correction:** `schedule(Math.max(debounceMs, holdUntil - now()))`.

### B6 (low, pre-existing) – Window with a crashed renderer cannot be closed or quit
- **Location:** `electron/main.ts:512-518`, `:538`; `electron/close-handshake.ts:61-66`.
- **Trigger:** Renderer crash, then closing or Cmd+Q. `isCrashed()` leads to "rejected", and `quitRequested` is cleared.
- **Impact:** Only force-quit helps. This was effectively the same before #218, but is now explicitly coded that way.
- **Correction:** When `webContents` has crashed or been destroyed, allow closing; reject only "still loading".
- **Residual risk:** A question that is never answered blocks all later attempts, because no new request is sent any more. I did not find a reachable renderer path for this in `whiteboard.ts:937-990` and `:2304-2316`.

### B7 (low) – Oversized image yields only a generic message
- **Location:** `electron/plugin-service.ts:1117-1119`; `src/renderer/lib/confluence-live-image.ts:77-97`.
- **Trigger:** A page with large embedded photos produces a PNG over 10 MB.
- **Impact:** "Ungültige Confluence-Veröffentlichung." (Invalid Confluence publication.) for the whole diagram, without naming the page or the limit.
- **Correction:** Its own message with page name and limit, or re-rasterise in the renderer at a smaller scale.

## Expected contract changes (not a defect)
- **Close ID:** A repeated close request keeps its ID; after cancel there is a new ID, and the old answer is rejected. The root change in `tests/electron/backend-shell.spec.ts:373-387` reflects this correctly.
- **Cleanup on quit:** Plugins and P2P connections end only in `will-quit`. An aborted quit now lets them keep running.
- **Manual sending:** `updateConfluencePage` requires `expectedBodyHash` and refuses lossy sending. Old embeddings must be reloaded once.
- **Foreign attachment version:** For a known attachment, a foreign follow-up version with different content is a hard conflict (tested in `confluence-live-service.spec.ts:351`, `:398`).
- **Limit from this:** Two devices with diverging state of the same diagram block each other. The deletion hint in the message does not solve this permanently.

## Coverage: integration worktree

| File | Status | Note |
|---|---|---|
| `electron/close-handshake.ts` | checked | complete |
| `electron/main.ts` | checked | diff complete, lines 380–674 read; unchanged remainder not |
| `electron/plugin-service.ts` | checked | complete (1419 lines) |
| `electron/preload.ts` | checked | diff |
| `src/crdt/persistence.ts` | checked | diff complete |
| `src/crdt/types.ts` | checked | diff |
| `src/domain/atlassian.ts` | checked | diff; #209 codec not examined in depth |
| `src/domain/confluence-live.ts` | checked | complete |
| `src/domain/index.ts` | checked | diff |
| `src/domain/plugins.ts` | checked | diff |
| `organisms/PluginSettings.vue` | partly | diff read; `runOperation` and existing content not; no visual check |
| `organisms/panels.stories.ts` | checked | diff |
| `pages/WorkspacePage.vue` | checked | diff |
| `storybook/plugin-bridge.ts` | checked | complete |
| `storybook/with-whiteboard.ts` | checked | diff |
| `src/renderer/i18n/en.ts` | checked | diff; keys not matched automatically |
| `src/renderer/lib/confluence-live-image.ts` | checked | complete |
| `src/renderer/state/confluence-live-sync.ts` | checked | complete |
| `src/renderer/state/contract.ts` | checked | diff |
| `src/renderer/state/whiteboard.ts` | checked | diff complete plus close/plugin/install paths; rest of file not |
| `tests/electron/backend-shell.spec.ts` | checked | diff and lines 335–399 |
| `tests/electron/confluence-fixture.ts` | checked | complete |
| `tests/electron/confluence-live.spec.ts` | partly | lines 556–735 (#218) and all titles; 1–555 not |
| `tests/ui/confluence-live.spec.ts` | checked | complete |
| `tests/unit/confluence-live-service.spec.ts` | partly | lines 1–260, 334–412 and all titles; about 60 % not checked line by line |
| `tests/unit/crdt.spec.ts` | checked | diff |
| `tests/unit/domain/confluence-live.spec.ts` | checked | complete |
| `tests/unit/platform/security-and-ipc.spec.ts` | checked | diff |
| `tests/unit/renderer/confluence-live-image.spec.ts` | not checked | test titles only |
| `tests/unit/renderer/confluence-live-scheduler.spec.ts` | checked | complete |
| `tests/unit/renderer/confluence-live-store.spec.ts` | not checked | test titles only |
| `tests/unit/renderer/design-system.spec.ts` | checked | diff (baseline 15 → 13) |
| `tests/unit/renderer/document-cache.spec.ts` | checked | complete |

## Coverage: original checkout

No diff possible. "Duplicate" means: manifest hash identical to the checked integration file.

| File | Status | Note |
|---|---|---|
| `electron/main.ts` | partly, outdated | contains #210, but not #218: cleanup still in `before-quit` (`:635`), no `coordinator.reset`, no `quitRequested` |
| `electron/plugin-service.ts` | duplicate | B1, B2, B4, B7 apply identically |
| `electron/preload.ts` | duplicate | |
| `src/domain/atlassian.ts` | duplicate | |
| `src/domain/confluence-live.ts` | duplicate | |
| `src/domain/index.ts` | duplicate | |
| `src/domain/plugins.ts` | duplicate | |
| `src/renderer/App.vue` | partly, old layout | only `behindModal` (`:127-132`) confirmed as counterpart to `WorkspacePage.vue` |
| `src/renderer/components/PluginSettings.vue` | partly, old layout | live section and focus logic present via search; not compared line by line |
| `src/renderer/i18n/en.ts` | partly | 5 of 5 sample keys present; hash differs |
| `src/renderer/lib/confluence-live-image.ts` | duplicate | |
| `src/renderer/state/confluence-live-sync.ts` | duplicate | B5 applies identically |
| `src/renderer/state/contract.ts` | duplicate | |
| `src/renderer/state/whiteboard.ts` | partly | #210 parts present via search; other deviations not listed |
| `tests/electron/confluence-fixture.ts` | duplicate | |
| `tests/electron/confluence-live.spec.ts` | partly, outdated | only the two #210 tests; #217 and #218 tests missing |
| `tests/ui/confluence-live.spec.ts` | duplicate | |
| `tests/unit/confluence-live-service.spec.ts` | duplicate | partly checked as above |
| `tests/unit/domain/confluence-live.spec.ts` | duplicate | |
| `tests/unit/renderer/confluence-live-image.spec.ts` | duplicate | not checked myself |
| `tests/unit/renderer/confluence-live-scheduler.spec.ts` | duplicate | |
| `tests/unit/renderer/confluence-live-store.spec.ts` | duplicate | not checked myself |

The original checkout contains neither the #217 persistence nor the #218 handshake; `src/crdt/persistence.ts:37` there still binds `y-indexeddb` directly to the controller. It therefore still carries CF-217-01 and CF-218-01. That is an outdated state, not an integration defect, but it is not suitable as a product basis.

## Accepted aspects
- **Foreign content:** The scanner never re-serialises, returns `unsafe` on any uncertainty and recognises foreign containers, multiple sources and character references. The domain tests cover this.
- **Authority:** Irrevocable epoch plus abort of running requests plus value comparison in `assertLiveJob`. Every change of document, profile, site, account, link or window revokes.
- **Locality of the link:** It lies only in the profile on the device, is not carried over with profile copies or the old folder configuration, and guests or unsaved documents never publish.
- **Secrets:** Neither token nor link token reaches the renderer; redirects are blocked.
- **Quit sequence:** `before-quit` → handshake → `window-all-closed` → `will-quit` is consistent, including cancel, reload and macOS without a window.
- **Cache direction:** The cache never writes into the controller. The two-holder case is solved transactionally cleanly.
- **UI:** The new section uses `AppButton`, `AppTextField` and tokens; the old content shrinks.

## Open gaps
- The restart with a persisted link against the real tenant is not proven.
- The body write path has a residual window between the last read and the PUT, and attachments have no "only if still version N" (documented in the code).
- Appending at the end of the page for pages with `ac:layout` has only been checked against fakes that do not normalise.
- The #218 paths for Windows and Linux are covered only as unit tests; two native tests are skipped outside macOS.
- A link depends on the path. Orphaned entries of moved files cannot be removed and count against the limit of 200 (`plugin-service.ts:1072-1076`).
- #209, #215, #183/#211, the #217 registration observation and ledger/graph I have not assessed.

## Recommended next checks
1. **B1:** Unit test with a `gate` on the profile write: `configureGit` and `installPlugin` during the final `remember()`. Afterwards `published` must keep the new state, and a publication with changed content must deliver `synced`.
2. **B2:** Unit test with more than 400 consecutively published page IDs and a document path with a line break, each with a restart of the service. Expectation: no `configurationIssue`.
3. **B3:** Document the decision in ticket #217 (connect recovery or reduce the cache).
4. **B4, B5:** One targeted unit test each: `unsafe` page without POST; change during a failed run without a second attempt before the hold time expires.
5. **Tenant:** First link on a page with layout sections; restart with an existing link; two-device conflict.
6. **B6:** Natively crash the renderer via `forcefullyCrashRenderer`, then check closing and quit.
