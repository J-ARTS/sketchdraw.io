# Correction run and residual coverage – review #210 / #217 / #218

B1, B2, B4, B5 and B7 are corrected in the integration worktree and proven with targeted tests; the source coverage is closed. Targeted unit tests, typecheck and build are green. Native tests, UI control, tenant, target-branch integration and live acceptance I did not run and do not claim.

**Identity:** Model according to the system context `claude-fable-5-2` (Claude Agent SDK), same session as the initial review. CLI version and effort level are not visible to me. No Codex review was involved here.

## Corrections

### B1 – Saving settings overwrites the link state
- **Change:** `saveConfig` (`electron/plugin-service.ts:563-574`) takes the live links in the queued mutation from the saved profile, no longer from the `next` cloned in advance. Afterwards `this.config` is read from the actually saved profile.
- **Jira uninstall:** still explicitly removes the links (`:773`, `liveLinks: 'drop'`); Git uninstall leaves them in place.
- **Tests (`tests/unit/confluence-live-service.spec.ts:927`):**
  - The profile write of the final `remember()` is paused via `vi.spyOn(fsPromises, 'rename')`, without a test abstraction in the product.
  - Meanwhile four real settings operations run: `installPlugin('git')`, `configureAtlassian`, `configureGit`, `uninstallPlugin('git')`.
  - Checked: `published` (version 2), no `pending`, `lastSyncedAt` on disk and in the settings; the following changed publication is `synced`, also after a restart.
  - Additionally a pending-phase variant and the uninstall semantics.
- **Counter-check:** With links temporarily read again from `next`, the new test fails at "plugin installed" with the outdated `pending`, together with six existing ones. The mutation has been removed again.

### B2 – Unreadable profile file through its own write path
Not shortened, as specified: historical proof of ownership remains intact.
- **Same check on write and read:** `updateLiveLinks` (`:749`) sends every link state to be saved through `parseConfluenceLinks`. On a violation nothing is written, and the saved state remains.
- **Path:** `setConfluenceLiveLink` (`:1099`) rejects control characters or excessive length in the document path before Confluence is asked or the file is touched.
- **Capacity:** `MAX_LINK_RECORDS = 400` (`:48`) now applies to both paths. Before every request `runLivePublish` (`:1280`) reserves space for `published` and `pending`: existing keys merged with the current file names. Every intermediate state of a started run is a subset of this. If the space is not sufficient, the run ends with a capacity message, without request and without write access.
- **Tests (`:1030`):**
  - 399 entries plus one new page yield 400 and work; the 401st is rejected in three variants, without a single request and with a byte-identical profile file. After a restart the store is valid with 400 entries.
  - Read/write symmetry: load 400 entries, not 401.
  - Returning page: after removal and return with a foreign follow-up version the conflict remains, without overwriting, also after a restart.
  - Paths with line break, tab or excessive length are rejected; the store remains unchanged and readable after a restart.
- **Not specifically tested:** the fallback check in `updateLiveLinks`. After the preceding checks there is no natural trigger for it.

### B4 – Uploads before the readability check
- **Change:** The page plan is computed directly after the first read (`:1286-1288`). `unsafe` and budget overrun abort before attachment queries and uploads. Fresh reading, quiet window, comparison and version PUT in step 4 (`:1339`) are unchanged.
- **Tests (`:1144`):** With unsafe markup there is exactly one GET per attempt, no POST/PUT and no records; after the repair the publication runs normally. With a result that is too large there is no upload.

### B5 – Hold time on change during a failed run
- **Change:** The `finally` in `src/renderer/state/confluence-live-sync.ts:186-191` schedules with `Math.max(debounceMs, holdUntil - now())`.
- **`syncNow`:** An explicit "Synchronize now" during the run is not held back via the new flag `asked` (`:76`, `:203`). The server pause still applies via `schedule()`.
- **Tests (`tests/unit/renderer/confluence-live-scheduler.spec.ts:103-170`, fake clock):**
  - Change during a blocked run, result `failed`: no attempt until the hold time has expired, then exactly one with the latest state.
  - `syncNow` is not held.
  - The success case runs with normal pause.
  - Retry-After takes priority.
- **Counter-check:** With `hold = 0` the first of these tests fails. The mutation has been removed.

### B7 – PNG that is too large
- **Change:** Own message with page name and 10 MiB (`:1158`). Control characters in the name are cleaned up; an empty name is replaced by the position. No new image pipeline.
- **Translations:** Three new entries in `src/renderer/i18n/en.ts` (image too large, capacity, file path). The existing `i18n-coverage` test requires them.
- **Tests (`:1181`):** 10 MiB + 1 byte is rejected with page name and limit, without a request, also for the matching pages. Exactly 10 MiB is published.

## Changed files
- `electron/plugin-service.ts`
- `src/renderer/state/confluence-live-sync.ts`
- `src/renderer/i18n/en.ts`
- `tests/unit/confluence-live-service.spec.ts`
- `tests/unit/renderer/confluence-live-scheduler.spec.ts`

Unchanged: `confluence-live-image.ts`, CRDT, `main.ts`, handshake, all original files, ledger, graph, concerns. `npm run build` regenerated the unversioned outputs `dist/`, `dist-electron/` and `dist-mcp/`.

## Check runs

| Command | Result |
|---|---|
| `npx vitest run --config vitest.config.ts tests/unit/renderer/confluence-live-scheduler.spec.ts tests/unit/confluence-live-service.spec.ts` | 2 files, 57/57 passed |
| the same command with the two temporary mutations | 8 failed, 49 passed (expected) |
| `npx vitest run --config vitest.config.ts` with service, `plugin-service`, scheduler, image, store, domain and `i18n-coverage` specs | 7 files, 137/137 passed |
| `npm run typecheck` | ended without error output |
| `npm run build` | renderer, Electron and MCP built; only the known chunk size warning |

Not run: native Electron tests, UI/Storybook tests, CRDT, security and design system suites, full unit run.

## Coverage

**Integration, 33 entries:** Every change of every file has been read.
- **Read completely as a file:** `close-handshake.ts`, `plugin-service.ts`, `persistence.ts`, `confluence-live.ts`, `confluence-live-image.ts`, `confluence-live-sync.ts`, `plugin-bridge.ts`, `PluginSettings.vue`, `confluence-fixture.ts`, `tests/electron/confluence-live.spec.ts`, `tests/ui/confluence-live.spec.ts`, `confluence-live-service.spec.ts`, all four renderer Confluence specs, `document-cache.spec.ts`, `tests/unit/domain/confluence-live.spec.ts`.
- **All change hunks read, unchanged remainder not:** `main.ts` (lines 1–379 outside the hunks), `whiteboard.ts` (additionally the close, plugin and install paths), `preload.ts`, `types.ts`, `atlassian.ts`, `index.ts`, `plugins.ts`, `panels.stories.ts`, `WorkspacePage.vue`, `with-whiteboard.ts`, `en.ts`, `contract.ts`, `backend-shell.spec.ts`, `crdt.spec.ts`, `security-and-ipc.spec.ts`, `design-system.spec.ts`.
- **Exceptions:** no unread change. I did not read `integration-source-diff.txt` separately, because I read the files themselves.

**Original, 22 entries:** Basis is exclusively Root's `original-source-diff.txt`; direct access was blocked.
- **16 hash-identical entries** inherit the now complete check. The five files changed above are not byte-identical in the original: there B1, B2, B4, B5 and B7 continue to exist unchanged.
- **Six deviating entries, compared completely:**

| File | Finding |
|---|---|
| `electron/main.ts` | All #210 lines are contained in the candidate. The cleanup in `before-quit` is deliberately replaced by `will-quit` (#218). |
| `src/renderer/App.vue` | `behindModal` exists functionally identically in `WorkspacePage.vue`. |
| `src/renderer/components/PluginSettings.vue` | Script identical except for imports and comments. Template replaced by `AppButton`/`AppTextField`, CSS by tokens. All test IDs and actions present. |
| `src/renderer/i18n/en.ts` | All 64 entries present in the candidate; the long lines confirmed by search. |
| `src/renderer/state/whiteboard.ts` | All hunks identical; the candidate only adds the #217 comment. |
| `tests/electron/confluence-live.spec.ts` | Per `diff` an exact prefix of the candidate. This only adds two imports and lines 376–735. |

Lost functionality: none found.

**New observations from the residual reading, without change:**
- The Jira uninstall removes all live links of the profile without any notice in the interface (`PluginSettings.vue:295`). That is the defined contract, but a UX gap.
- The button "Externe Version laden" (load external version, `:310`) is disabled when there are unsaved changes. Thus it cannot discard an open close dialog unanswered; this supports the earlier assessment of B6.
- `confluence-live-store.spec.ts` and `tests/ui/confluence-live.spec.ts:150` work with real waiting times and can fluctuate under load.
- `confluence-live-image.spec.ts:62` claims a `<title>` in the comment, but does not check it.

## Limits
- **B3 / #219:** Unchanged. File and Git take precedence over the cache; the explicit recovery is still not connected to the interface. Not claimed as resolved.
- **B6 / #220:** Unchanged and not reproduced natively. Not claimed as resolved.
- **The #217 registration observation** remains open.

## Remaining gaps
- The native acceptance must be repeated with a fresh build, because the main bundle and renderer have changed. The step "save Jira" while publication is running would be a suitable native case for B1.
- The way out when capacity is reached is re-linking. That deliberately resets the proofs of ownership; a finer cleanup does not exist.
- B7 is rejected only in the main process. The renderer still rasterizes and transfers the too-large image beforehand.
- Two settings operations at the same time can still overwrite each other, because they use the same snapshot of `this.config`. This is pre-existing and no longer affects the live links.
- The tenant points from the initial review remain open: layout pages, two-device conflict, restart with existing link.
