# #210 Confluence Live: UI integration into the design system state

- Ticket: J-ARTS/de.sketchdraw.io#210
- Worktree: `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io` (branch `codex/210-confluence-integration`, base `c572671`)
- Tool / model: Claude Code, Claude Fable 5.2 (`claude-fable-5-2`), actual implementation, not a simulated review
- Period: 15.11.2026 evening to shortly after midnight on 16.11.2026 (local time of the machine)
- Time, tokens, costs: not measured, unknown
- No commit, no push, no GitHub, ledger or graph change, no `test:electron`, no real Confluence acceptance test

## Summary of results

Both UI deltas from `/tmp/sketchdraw-210-integration-reference/` have been transferred to the current design system state. Typecheck, unit tests, Storybook build and the targeted UI tests are green.

**Most important finding for Root:** A dev server from another checkout is running on port 5173. `npm run test:ui` uses it silently (`reuseExistingServer`), so it tests foreign code. My first UI run was therefore invalid; the valid runs ran on port 5183 against a server from this worktree. Details under "Concerns".

## Changed files (only these seven originate from me)

| File | Change |
| --- | --- |
| `src/renderer/design-system/pages/WorkspacePage.vue` | `behindModal()` and the condition in `keydown` taken verbatim from `App.vue.patch`. Template, layout, imports unchanged. `src/renderer/App.vue` not touched. |
| `src/renderer/design-system/organisms/PluginSettings.vue` | All #210 parts from `PluginSettings.vue.patch`: `intlLocale`, `liveLink`/`canLinkLive`/status texts, focus retention (`shell`, `rememberFocus`, `keepFocus`, watcher), `linkLive`/`unlinkLive`, `@focusin`, `tabindex="-1"`, marketplace row, section "Diagram live in Confluence", search row and result list, CSS row. Alias imports and existing `AppButton` preserved. |
| `src/renderer/design-system/organisms/panels.stories.ts` | Four stories: not linked, live linked, error, pause. |
| `src/renderer/design-system/storybook/plugin-bridge.ts` (new) | Invented desktop bridge and seed for these stories; only synthetic data (`example.atlassian.net`, invented pages). |
| `src/renderer/design-system/storybook/with-whiteboard.ts` | Optional second parameter `options?: () => CreateStoreOptions`; existing calls unchanged. |
| `tests/unit/renderer/design-system.spec.ts` | `RAW_BASELINE['sd-btn']` lowered from 15 to 13 (tightened, not loosened). |
| `docs/design-system/README.md` | Status line: 57 `AppButton` (recounted), legacy stock 13 text buttons. |

`docs/design-system/manifest.md`: regenerated with `npm run design-system:manifest`, content unchanged (no props, events or slots changed).

Not from me: the backend, domain, store, i18n and test files copied by Root, as well as `tests/electron/confluence-fixture.ts` and `tests/electron/confluence-live.spec.ts`, which appeared in the worktree while I was working. I did not change any of them.

## Deviations from the reference (deliberate, because of the atom rule)

- **New and touched text buttons are `AppButton`:** "Jetzt synchronisieren" (`intent="primary"`), "In Confluence öffnen", "Verknüpfung lösen" (`intent="danger"`), "Live verknüpfen", "Einbinden", "Suchen" (`type="submit"`, because otherwise `AppButton` sets `type="button"` and the form would no longer submit).
- **"Verknüpfung lösen" looks different:** In the reference it was a silent `text-button danger`; now it is an outlined red button. It stays right-aligned (`.live-actions .live-unlink` instead of `.live-actions .text-button`).
- **Search field is `AppTextField`** (`type="search"`, `data-testid`, `placeholder`, `aria-label` pass through to the native `input`). It additionally carries `sd-input`; the dialog rule `.search-row input` wins, so the field looks like the other fields of the dialog.
- **`AppFieldLabel` not used:** The #210 delta contains no new visible field label; the search field keeps its `aria-label`.
- **Focus contract without component refs:** The native element is remembered from the `focusin` event, targets are looked up in the dialog via `data-testid`. `closeButton` remains a ref to a raw button (not touched).
- **Left untouched:** the remaining 10 raw `sd-btn` and the raw form fields in `PluginSettings.vue` (legacy stock outside the delta).

## Checks

Checked state: worktree as above, uncommitted. Environment: macOS (Darwin 23.6.0), Chromium via Playwright 1.64.1.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck before the changes | `npm run typecheck` | passed |
| Typecheck after the changes and again at the end | `npm run typecheck` | passed |
| Manifest | `npm run design-system:manifest` | written, no diff |
| Unit tests incl. design system rules | `npm run test:unit` | passed: 121 files, 1255 tests |
| Storybook | `npm run build:storybook` | passed |
| UI tests, first run | `npm run test:ui -- tests/ui/confluence-live.spec.ts tests/ui/plugins.spec.ts tests/ui/isometric-icons.spec.ts` | **invalid**: 27 passed, 2 failed, but against the foreign server on 5173 |
| Evidence of foreign server | `npm run test:ui -- --config /tmp/sketchdraw-210-fable-pw/probe-5173.config.mts tests/ui/isometric-icons.spec.ts` | `Error: http://127.0.0.1:5173 is already used` |
| UI tests #210, plugins, origin probe | `npm run test:ui -- --config /tmp/sketchdraw-210-fable-pw/playwright.config.mts tests/ui/confluence-live.spec.ts tests/ui/plugins.spec.ts tests/ui/isometric-icons.spec.ts` | passed: 29 of 29 |
| Dialog and keyboard regression | same configuration with `settings`, `web-embed`, `resource-card`, `task-board-cards`, `comments-tasks`, `whiteboard`, `custom-dropdowns`, `element-clipboard`, `i18n`, `frame-presentation` | passed: 56 of 56 |
| Stories in the built Storybook, light and dark | `npm run test:ui -- --config /tmp/sketchdraw-210-fable-pw/stories.config.mts` | passed: 9 of 9 (after correcting my test setup, see below) |
| `test:electron` | not run | Root responsible |

Explanations:

- **Temporary configuration:** `/tmp/sketchdraw-210-fable-pw/playwright.config.mts` imports the real `playwright.config.ts` and changes only the port (5183), absolute paths and `reuseExistingServer: false`. The server was started by Playwright and stopped after the run. The isometry specification from `main` serves as origin probe: it passes only against this checkout.
- **Covered dialogs:** The regression selection covers all seven components with `showModal()` (PluginSettings, SettingsDialog, ProfileDialog, WebEmbedDialog, ResourceCardEditor, TaskBoard, AppDialog) as well as keyboard shortcuts, clipboard and presentation.
- **Story check:** A temporary specification under `/tmp` answers all requests from `storybook-static` (no server) and discards everything else. Checked per story and theme: status text, `role` (`status` or `alert`), atom classes, axe without findings of severity serious/critical in the dialog, no page errors, no outgoing request. Screenshots are in `/tmp/sketchdraw-210-fable-pw/shots/` and were viewed in light and dark.
- **First story run 7 of 9 failed:** The cause was my test setup (`http://storybook.invalid` is not a secure context, `crypto.subtle` is missing), not the code. After switching to a `localhost` address, 9 of 9.

## Evidence of behavior and source contracts

- **Focus after linking:** `confluence-live.spec.ts` requires focus on `confluence-live-sync-now`; the story check additionally confirms that the focused element is the native `BUTTON` inside the `AppButton`.
- **Focus after unlinking:** lies on the heading `confluence-live-heading` (UI test and story check).
- **Focus return with `AppTextField`:** Enter in the search field submits the form; after the disabled phase the focus is back in the search field (story check).
- **Keyboard behind the dialog:** Delete and Backspace with focus on `body` do not change the diagram; Escape closes the dialog (`confluence-live.spec.ts`).
- **Status and accessibility:** `role="alert"` only in the error state, otherwise `status`; "Zuletzt übertragen" (last transferred) and "Nächster Versuch nicht vor" (next attempt not before) appear in the matching stories.
- **i18n:** All #210 texts used in the template are in `en.ts`; `i18n.spec.ts` (7 tests) passes. I did not change `en.ts`.

## Limits

- **No real Confluence acceptance test.** There were no tenant write accesses, no real profile, no credentials. Root must still show that an already open LiveDoc updates without reloading.
- **Stories need a secure context.** The linked states run through the real store path including the hash with `crypto.subtle`. Under `npm run storybook` (localhost) this works; with static hosting over plain `http` on another host they show the render error instead.
- **Jira selection in the stories is indirect.** `PluginSettings` has no prop for the selected plugin; the invented profile has only Jira installed, so the dialog selects it itself. Git is therefore not visible in these stories.
- **"Pause" story is not static.** The invented bridge names "now + 15 minutes" each time; the store then tries again against the bridge.
- **Docs page "Organisms/Panels".** The four new stories run there in their own frames (`inline: false`). The already existing `Plugins` story still opens its modal dialog inline; not changed.
- **WorkspacePage story not changed.** The keyboard protection is behavior without a visible state; the evidence lies in the UI test.
- **`:modal` assumed.** `behindModal()` uses `document.querySelector('dialog:modal')` as in the reference. A browser without this pseudo-class would throw a `SyntaxError` on every keystroke; Electron 44 and current browsers know it.
- **`keyup` unprotected**, as in the reference: `store.handleKeyUp` also runs behind a dialog.
- **Heights:** The search field is 42 px high, "Suchen" has the compact button height; this matches the state before #210. No floating bar was changed, so no `--chrome-height` measurement.

## Concerns

1. **Foreign dev server on port 5173 (material for the overall check).**
   - Failure case: `playwright.config.ts` sets `reuseExistingServer: !process.env.CI`. If the server of another checkout runs on 5173, `npm run test:ui` tests its code.
   - Evidence: The served interface did not know `open-isometric-library` (present in the worktree), `node_modules/.vite/deps` was missing in the worktree, and the probe reported "already used".
   - Impact: Green as well as red UI runs from this worktree are no evidence without their own server. Especially risky here, because the older working copy also contains the #210 interface and `confluence-live.spec.ts` can pass there.
   - Proposal: For Root's runs, stop the foreign server on 5173, start with `CI=1`, or use the temporary configuration. I could not determine which process holds the port (`lsof` was refused); I did not touch it.
2. **Look of "Verknüpfung lösen"** deviates from the reference (see above). If the silent text variant is intended, `AppButton` would need its own variant in `button.variants.ts`; that would be a design system change outside this assignment.
3. **Baseline and README changed.** The reduction to 13 follows the rule "whoever converts lowers the number", but it is a change to a test file and a documentation line that Root must take along with the commit.

## Rejected by the permission mode (no approval possible)

- `graphify query …`: The hook requires it before reading source files; the execution was rejected, and `graphify-out/wiki/index.md` does not exist. I read the files directly. No graph or ledger write.
- Bash accesses to `/tmp` (`ls`, `cat`), `lsof`, `curl`, `unzip`, `git clean -n`, `npm run dev:browser`, `CI=1 npx playwright …`. I read the reference files with the read tool.
- Consequence: I could not delete the temporary files under `/tmp/sketchdraw-210-fable-pw/` (three configurations, one specification, `shots/`, `results/`). Nothing temporary lies in the worktree; `storybook-static/`, `test-results/` and `dist-mcp/` are build outputs and do not appear in `git status`.

## Next steps for Root

1. Clarify the foreign server on 5173 before own UI runs are counted.
2. Run `test:electron` with the native #210 tests.
3. Real acceptance: an open LiveDoc updates without reloading.
4. Then `python3 tools/graphify-update.py`, `python3 tools/graphify-links.py`, `--check`, and a ticket comment with this evidence.
