# #210: read-only integration comparison with origin/main

## Checked state and limit

- Local baseline: `96c0039431dcee973ff94f80ce1e4a707d07abcb`.
- Target state: `origin/main` = `c572671f1ba17adf957fe4eff1e53457a4c20fc6`.
- Assignment in issue #210, comment `6902675711`, registered by Root. Review exclusively read-only; three-way previews and reports under `/tmp`. No repository, Git, graph, UI or tenant change, no build/test. The backend logic already independently reviewed was not broadly reviewed again.
- `origin/main:AGENTS.md` read. Graphify queried in a targeted way; its results gave no sufficient context for the new design system. Afterwards direct Git/source review.
- This review refers to the original local #210 files and the named target commit. Root has then created a separate integration worktree; its integration still in progress is not accepted here.

## Concrete file and conflict list

| Local change | Target / procedure | Evidence and risk |
| --- | --- | --- |
| `src/renderer/App.vue` | Keep the wrapper from main unchanged; transfer the local `behindModal()` helper and the additional guard in `keydown()` to `src/renderer/design-system/pages/WorkspacePage.vue`. | Three-way preview against the wrapper: one large conflict. The same change against WorkspacePage: conflict-free. Reinserting the old App lifecycle/store implementation in the wrapper would damage the new structure. |
| `src/renderer/components/PluginSettings.vue` | Transfer the changes to `src/renderer/design-system/organisms/PluginSettings.vue`; do not restore the old path. | Three-way preview: one import conflict. Merge `AppButton` from main and `intlLocale` from #210. In addition, a semantic switch to atoms is required. |
| `src/renderer/i18n/en.ts` | Keep the union of the #210 live-sync texts and the main isometry translations. | Three-way preview conflict-free. Do not replace the whole file with the local state. |
| `src/interop/export.ts` | Changed exclusively upstream; fully preserved. | The new `figureLayout`/`isIconFigure` path changes SVG component positions and icon labelling. #210 `renderLivePages()` uses `prepareSvgExport()`: relevant runtime dependency despite the missing text conflict. |
| `electron/{main,plugin-service,preload}.ts`, local domain/store/live-sync files | Carry the local #210 patches and new files along. | No simultaneous change of these paths in the checked main diff; no reason for a renewed full backend review. |
| `package.json`, `package-lock.json`, `.storybook/*`, `scripts/design-system-manifest.mjs`, `docs/design-system/*`, `src/renderer/design-system/*`, `tsconfig.node.json`, `.github/workflows/ci.yml` | Keep the new main structure, dependencies, manifest generator and CI Storybook step. | Storybook and new components require the complete dependency and configuration set; a mere transfer of Vue files is not enough. |
| `AGENTS.md`, `CLAUDE.md`, main catalog files and updated UI/unit tests | Keep the main versions and their new rules/checks. | No back-migration to old component paths and no removal of new upstream tests. |
| Local new #210 tests and helper files | Carry along, then check against the integrated state. | No untracked path collisions with main found. The examined new tests do not directly import the moved old App/component paths. |

Temporary three-way previews: `/tmp/sketchdraw-210-integration-readonly/summary.json` and the associated `*-preview` files. `git merge-file -p --diff3` was used exclusively on copies under `/tmp`; no statement about an already executed repository merge.

## Component, manifest and story list

Detailed independent design system partial report: `/tmp/sketchdraw-210-design-system-integration-review.md`. Local PluginSettings SHA256 checked there: `57ab3b895f9b799378a026fd1ecd7f10e91c39135c37aa55bb0520a206fcb034`.

1. **WorkspacePage:** Keep main imports, WorkspaceLayout, AppButton usage and lifecycle. Only add the #210 modal keyboard protection at the existing `keydown()` location. `App.vue` remains the thin wrapper.
2. **PluginSettings:** Import/keep `AppButton`; add `AppTextField`; import AppIcon and useWhiteboard from the new design system paths; i18n import `{ intlLocale, t, tm }`. No product import via the design system barrel.
3. **Confluence controls:** Synchronize now → AppButton intent=primary; open → AppButton; release link → AppButton intent=danger; search field → AppTextField type=search; search, link live and embed → AppButton. Keep all aria/data-testid, disabled, click/model contracts. **Explicitly give "Suchen" `type="submit"`**, because AppButton uses type=button by default. Otherwise the visible search button will no longer work as before.
4. **Focus:** Keep showModal(), remembered focus, busy watch, focus target after unlinking, native keyboard/Escape contracts. The atoms pass attributes/listeners through to their native roots. Use a layout class for the unlink spacing instead of copied text button styling.
5. **Tokens:** Map new live panel spacings, radii, font and dot sizes to existing tokens or add missing shared tokens. Keep colors that are already token-based. No blanket redesign of unchanged legacy styles is necessary.
6. **Raw primitive test:** main has global baselines sd-btn=15, sd-icon-btn=34, sd-input=5, sd-textarea=2 and checks exact equality. A mechanical transfer raises sd-btn to 18. The minimal migration named above lowers the baseline to 13 (two existing raw buttons are converted along with it). Count the final state and lower the baseline only in line with the real conversion; never raise or disable it.
7. **Stories:** The existing `organisms/panels.stories.ts` shows PluginSettings only in the browser/unavailable state. Add a dedicated `organisms/PluginSettings.stories.ts` for ready/search result, linked pending/syncing, synced with timestamp, Retry-After, paused, conflict/error. Fixtures synthetic and without credentials/tenant; take the open watch/refreshPluginSettings into account so that the seed data are not overwritten. Check narrow/light/dark states. Keep the existing WorkspacePage story.
8. **Manifest/exports:** Document the first-line description and the public props/events. Both components are already exported in the index: no double exports. Generate the manifest with `npm run design-system:manifest`, do not edit it manually. The new dedicated story is thereby referenced; a purely internal WorkspacePage change correctly cannot change the manifest.

The four new main translations are "Isometrische Icons", "Dienste und Daten", "Rechnen und Netz", "Clients und Umgebung" (isometric icons; services and data; compute and network; clients and environment); they must be kept alongside the local Confluence strings.

## Appropriate checks after the actual integration

**Not run in this review.** The list describes required or substantively appropriate checks, not passed results:

- `npm run design-system:manifest`, then `npm run design-system:check`.
- `npx vitest run --config vitest.config.ts tests/unit/renderer/design-system.spec.ts`: structure, layers, exports, stories, manifest, primitive baselines.
- `npm run typecheck` and `npm run build:storybook` according to the new main rules.
- Existing #210 domain/service/renderer checks against the integrated state, in particular `tests/unit/renderer/confluence-live-image.spec.ts`, scheduler/store and service. Do not report historical results that were not unchanged as new results.
- Run `tests/unit/catalog/isometric.spec.ts` together with the live image tests: export.ts/catalog is a concrete shared dependency. Main SVG behavior and the resulting #210 renderings must be preserved.
- `npm run test:ui -- tests/ui/confluence-live.spec.ts tests/ui/plugins.spec.ts`: search button and Enter, focus during/after busy, Tab/Shift-Tab/Escape, unlinking, error/status displays, narrow view, light/dark. If the test file name deviates in the integrated state, use the existing plugin suite.
- Keep the new upstream suite `tests/ui/isometric-icons.spec.ts` and take it into account in the regular UI evidence.
- After a fresh build, check the matching native `tests/electron/confluence-live.spec.ts` against the integrated state. A previous native pass of the old App/component state does not prove the integration of WorkspacePage/atoms. The real browser LiveDoc acceptance remains Root's task.

Regular complete CI checks depend on the final diff and the new main configuration. Graph/ledger/issue follow-up is done by Root after the actual integration, not by this read-only reviewer.

## Material integration risks and result

- **Lost modal keyboard protection** if App.vue is adopted as wrapper without porting the local guard to WorkspacePage.
- **Non-triggering search button** if AppButton without type=submit replaces the old implicit form submission.
- **Design system regression** if old component paths/raw buttons are reintroduced or baselines are raised.
- **Unchecked live image deviation** if upstream export.ts/catalog behavior is lost during the transfer or only old render test results are adopted.
- **Insufficient state evidence** if PluginSettings is checked only in the previous empty browser story.

No additional unchanged backend finding from this limited integration comparison. Integration is manageable on the basis of the concrete file transfers, but a conflict-free text takeover alone does not satisfy the new design system and acceptance contracts.
