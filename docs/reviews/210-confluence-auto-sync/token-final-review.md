# #210: final narrow token re-check

## Result

**UI-210-INTEGRATION-01 is fixed in the checked state. No material remaining finding in this narrow scope.**

Checked in the integration worktree `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`, after the successful completion of the Fable correction run 73935 reported by Root. The basis is the previous independent UI snapshot and `/tmp/sketchdraw-210-fable-token-correction.md`.

The check was exclusively read-only. No tests, builds, CUA/UI/tenant accesses or repository/Git/issue changes. Report and hash files lie only under `/tmp`. The result concerns the token correction, not a native/LiveDoc acceptance or ticket closure approval.

## Confirmed correction

`src/renderer/design-system/organisms/PluginSettings.vue:361–362` contains exclusively a new comment and the converted live/focus block:

- Spacing, font sizes, card radius and dot size use existing `--space-*`, `--font-size-*` and `--radius-2` tokens.
- The fixed own line height, font weight and letter spacing are removed. The shared line height from base.css applies.
- The heading takes over the shared focus ring; only the spacing is adjusted with `--space-1`.
- The dot and the SVG info icon align with `lh` to the first text line. Colors remain token-based.
- The only px literal in the new block is the 1px border line, consistent with the shared `.sd-panel` convention. The 50 percent rounding describes the circle shape of the status dot; the color-mix percentages describe mixing ratios of existing color tokens. These are not remaining individual spacing/typography/card-radius values from the finding.
- `tokens.css` is byte-identical to the previous snapshot. No additional tokens were necessary.

## Shared focus and line-height rules

An independent second reader has confirmed the same connection:

- `base.css:56–59` applies `:focus-visible { outline:2px solid var(--focus-ring) }` directly to the focused heading. Outline is not inherited; the new specific rule changes only outline-offset. `.plugin-shell:focus { outline:none }` affects only the shell and does not override the h3 ring.
- `base.css:22` supplies unitless line-height 1.4. The live texts have no intermediate new line-height override. With `--font-size-s:12px` one line is 16.8 px.
- The 8 px dot receives `calc((1lh - var(--space-2)) / 2)` spacing at the top and thus sits centered in the first line. The direct AppIcon SVG receives width/height 1lh; the CSS rule overrides its presentation attributes, `flex:0 0 auto` keeps the shape stable.

These statements are source/cascade checks. No browser was opened during Root's native tests and no own visual run was performed.

## Preservation of the previously checked integration

Of the 13 files of the previous review snapshot, only PluginSettings.vue differs. The other 12 files are byte-identical, including tokens.css, WorkspacePage, App.vue, stories/bridge/decorator, i18n, export.ts, manifest/README, design-system test and Confluence UI test.

Additionally the earlier PluginSettings version was reconstructed in memory as proof: replacing only the new comment and live CSS block by the previously read rule line gives exactly the old SHA256 `bce03b523f6f7ae1ad243b5bcf1bb3a7352ab6366c5dcc0dac1a94b4e8a62493`. The old rule line was read from the original local PluginSettings and compared with the previously checked `.live-unlink` selector. Thus script, template, atom contracts (including search type=submit), focus logic and all other legacy styles are proven unchanged; it does not rest only on Fable's self-report.

## Evidence and limits

Fable's report names after the correction 14 design-system checks, a successful Storybook build, 9 story/focus checks and 1 Confluence UI check as passed. These evidences are read here as the implementer's report, not re-run. The report additionally documents the now isolated temporary Playwright output folder; earlier possible artifact overwrites are no additional source finding of this token check.

Native tests and actual tenant/LiveDoc acceptance remain with Root. The renderer was neither started nor operated by this reviewer.

## Hash evidence

Review window: `2026-11-15T23:14:51.418523+00:00` to `2026-11-15T23:16:28.707792+00:00`. Changes during the check: `[]`.

| File | SHA256 |
| --- | --- |
| `src/renderer/App.vue` | `deffd020be8e82b8fe2afcbbdd2a3b40f221bf0aa7b1496c5208e4e0b267aec2` |
| `src/renderer/design-system/organisms/PluginSettings.vue` | `a4256e5c8312179fdd84309024d38b3a73a61e633ecf8302d358e608f0dee4d1` |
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

Machine-readable: `/tmp/sketchdraw-210-token-final-hashes.json`. Exact CSS-only proof: `/tmp/sketchdraw-210-token-final-css-proof.json`.
