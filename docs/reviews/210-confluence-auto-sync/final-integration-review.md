# #210: narrow UI integration re-review

## Mandate and snapshot boundary

Read-only review in the worktree `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`, registered by Root in #210 comment `6902880243`. Comparison baseline `c572671f1ba17adf957fe4eff1e53457a4c20fc6` (origin/main at integration start).

Fable process 96519 was still active during the review. The files named below were unchanged between the starting and ending hash. This report is an acceptance of the precisely designated snapshot; Root must compare the hashes after the process ends. No repository/Git/graph/UI/tenant change. No tests or builds run. Only reports/hash evidence written under `/tmp`. The eleven core files already reconciled by Root were not re-checked in content.

## One required remaining fix

### UI-210-INTEGRATION-01 — P2: new live styles bypass the binding tokens

**File:** `src/renderer/design-system/organisms/PluginSettings.vue`, line 361 in the checked snapshot.

The completely new `.live-*` CSS block still contains fixed spacing, radii, fonts and sizes, among them `.live-copy` margin 12px/font-size 12px, `.live-card` gap 8px/padding 14px/radius 12px, `.live-target` gap 2px/font-size 14px, `.live-synced` font-size 11px, `.live-dot` width/height 8px/margin 5px and `.live-note` gap 8px/margin 12px/font-size 11px as well as SVG width/height 16px. The new focus marker likewise uses fixed spacing. `tokens.css` is unchanged compared to main.

`AGENTS.md:59` explicitly prescribes: "Colors, spacing, radii, typography and heights come from ... tokens.css ... A missing value is added as a token, not hard-coded into the component." This is new #210 code, not unchanged legacy stock. The existing design-system tests do not check this token rule; a green unit run therefore does not resolve this remaining point.

**Small concrete correction:** Switch only the newly introduced live/focus block to existing tokens (`--space-1/2/3/4`, `--radius-*`, `--font-size-*`); add deliberately required missing sizes as shared tokens in tokens.css. Colors are already token-based and may be kept. No blanket redesign of the existing plugin styles or change of the protection tests is needed. For new general tokens, pay attention to sensible reusable names. Afterwards statically check the new block for remaining hard design values and renew the affected visual/focused UI evidence against the final state.

No further material functional finding from this narrow read-only re-review.

## Confirmed integration points

- **Atom contracts:** AppButton and AppTextField are used via their concrete design-system paths. `confluenceQuery` is a string ref; AppTextField has type=search and an aria-label. The search AppButton explicitly has `type="submit"`; form handler `@submit.prevent="searchPages"` remains. New live actions use AppButton with suitable primary/danger intents; aria/data-testid, disabled and actions are preserved. Unchanged atom roots pass native attributes/listeners through.
- **Focus:** The remember-focus path stores native event targets instead of component instances. `:disabled` also considers the parent fieldset. Busy/status/link/search-result changes check focus after DOM update. The existing showModal, dialog cancel, tab focus and opener return paths are preserved; after release the heading is focused. No new functional deviation in the atom transfer detected statically. Actual browser/native operability is not a result of this read-only review.
- **Workspace:** `behindModal()` and the keydown guard are integrated in WorkspacePage.vue. App.vue is identical to main and remains the thin wrapper. The old PluginSettings component path was not reintroduced.
- **Protection test:** The only diff in the design-system test is sd-btn 15→13. All other baselines, assertions and allowlists remain unchanged. Independent static counting under the same template/class rule yields sd-btn 13, sd-icon-btn 34, sd-input 5, sd-textarea 2. No test run and no weakening of the rules.
- **Upstream preservation:** Git diff against c572671 is empty for App.vue, export.ts, `src/catalog`, package/package-lock, .storybook, manifest generator, design-system index, isometric unit/UI tests, CI configuration, tsconfig.node and AGENTS/CLAUDE. All four new isometric translations are present. The i18n changes are limited to the expected #210 texts/search description.
- **Stories:** Four additional live states in the existing panels.stories.ts: unlinked, linked/synced, error and server-requested pause. Shared story files are permissible under the unchanged catalog contract. The new helper injects an independent in-memory desktop bridge per store; Jira is installed alone, refreshPluginSettings reads the same link source. No fetch/file/credential/tenant access in the new helper. The store is disposed at unmount via the existing decorator. The additional CreateStoreOptions factory parameter is limited to Storybook.
- **Manifest:** Public component API and component/story file paths are unchanged, so an unchanged generated manifest is plausible. Generation/conformity was not executed here; no obligation to edit the manifest cosmetically by hand. The design-system README names the actually reduced raw counts. The additional independent story partial report confirms no material story/catalog finding: `/tmp/sketchdraw-210-final-stories-review.md`.

## Evidence limit

Root reported 1255 unit and 29 isolated UI checks as passed; these external evidences were not re-run in this review or adopted as an own test pass. Further modal UI/native checks were still running during the assignment. Synthetic story fixtures, pixel/live-image function, native restart and actual LiveDoc update remain separate runtime evidence from Root. In particular this review gives no tenant or final ticket closure approval.

## SHA256 of the checked snapshot

Start: `2026-11-15T23:05:59.797647+00:00`. End: `2026-11-15T23:07:30.614746+00:00`. Changed files between these measurements: `[]`.

| File | SHA256 |
| --- | --- |
| `src/renderer/App.vue` | `deffd020be8e82b8fe2afcbbdd2a3b40f221bf0aa7b1496c5208e4e0b267aec2` |
| `src/renderer/design-system/organisms/PluginSettings.vue` | `bce03b523f6f7ae1ad243b5bcf1bb3a7352ab6366c5dcc0dac1a94b4e8a62493` |
| `src/renderer/design-system/pages/WorkspacePage.vue` | `cfdfb294fbdec5e8b3b70a22121e39d22d3f30be7e414d71c47609caa3825d60` |
| `src/renderer/design-system/organisms/panels.stories.ts` | `7a6aa0378ad06c452774817a0b3fb7fc12e5951e992fd75ad4b2c6be72fe9576` |
| `src/renderer/design-system/storybook/with-whiteboard.ts` | `e7e5776c00146ff16d0def41537712ee1889cb7980195f84d7af1dd8107368c7` |
| `src/renderer/design-system/storybook/plugin-bridge.ts` | `c0ccd8afe839261bcd2e91496a284c6cf2ea62f53d3c3bfdf39e8469930d7bbe` |
| `src/renderer/i18n/en.ts` | `30886b1cdc03d4b83b404f5002f873564f25b26563df6127cc560066b01e54e4` |
| `src/renderer/styles/tokens.css` | `085ce27d8a88f6b90403f6dd1871ce2f38ec16db4d85b296daafb47643f1914c` |
| `src/interop/export.ts` | `7c217f278c5a09c137ced74978a5740df8b627b43d46148568497cf450c214d0` |
| `tests/unit/renderer/design-system.spec.ts` | `ca8272d1d0a2a34ecf7703230331841c18aeef0477f7365be7d03362c72e269d` |
| `docs/design-system/README.md` | `1d6f8ff57e92ff3f703cf59117cc6625690bd4e935ac0506882c5a0d736a9fa8` |
| `docs/design-system/manifest.md` | `36a4c92ee5441736a7351a3a4003753df63f824a484c11b7817d2cd8840b545d` |
| `tests/ui/confluence-live.spec.ts` | `fe3e7fe70e8bb69dc0f8b375317077d2b6b2c4dd39d2e06dbbce5c0dd5ff42df` |

Machine-readable original evidence: `/tmp/sketchdraw-210-final-integration-before.json`, `/tmp/sketchdraw-210-final-integration-after.json`.
