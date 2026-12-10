# #210: token correction UI-210-INTEGRATION-01 (P2)

- Ticket: J-ARTS/de.sketchdraw.io#210
- Worktree: `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`
- Tool / model: Claude Code, Claude Fable 5.2 (`claude-fable-5-2`), actual implementation
- Time: 16.11.2026, approx. 00:10–00:20 local time of the machine
- Time, tokens, cost: not measured, unknown
- No commit, push, GitHub, ledger, graph or memory write, no `test:electron`, no app or tenant access, desktop checkout not touched

## Result

The new live/focus CSS block in `PluginSettings.vue` now uses exclusively existing tokens for spacing, sizes, radius and font sizes. `tokens.css` remained unchanged: no new token was necessary.

## Changed files

| File | Change |
| --- | --- |
| `src/renderer/design-system/organisms/PluginSettings.vue` | Only the #210 CSS block (now lines 361–362: one comment line, one rule line). Script, template, atoms, legacy styles unchanged. |
| `src/renderer/styles/tokens.css` | unchanged (`git diff --stat` shows no diff) |

All other sources remained untouched. Outside the repo, in my own `/tmp/sketchdraw-210-fable-pw/playwright.config.mts` I changed `outputDir` from `<Worktree>/test-results` to `/tmp/sketchdraw-210-fable-pw/results-ui`, so that my run no longer touches the folder in the worktree.

## Changes in detail

| Rule | before | now |
| --- | --- | --- |
| `.plugin-shell:focus` | `outline:0` | `outline:none` |
| `.integration-section h3:focus-visible` | `outline:2px solid var(--accent); outline-offset:4px` | only `outline-offset:var(--space-1)`; the ring itself is the shared one from `base.css` (`2px solid var(--focus-ring)`) |
| `.live-copy` | `margin:0 0 12px; font-size:12px; line-height:1.5` | `margin:0 0 var(--space-3); font-size:var(--font-size-s)` |
| `.live-card` | `gap:8px; padding:14px; border-radius:12px` | `gap:var(--space-2); padding:var(--space-3); border-radius:var(--radius-2)` |
| `.live-target` | `gap:2px` | no `gap` |
| `.live-target strong` | `font-size:14px` | `font-size:var(--font-size-l)` |
| `.live-target span, .live-synced` | `font-size:11px` | `font-size:var(--font-size-s)` |
| `.live-label` | `font-weight:750; letter-spacing:.06em; text-transform:uppercase` | only `text-transform:uppercase` |
| `.live-status` | `gap:8px; font-size:12px; line-height:1.45` | `gap:var(--space-2); font-size:var(--font-size-s)` |
| `.live-dot` | `width:8px; height:8px; margin-top:5px` | `width/height:var(--space-2); margin-top:calc((1lh - var(--space-2)) / 2)` |
| `.live-actions` | `margin-top:4px` | `margin-top:var(--space-1)` |
| `.live-note` | `gap:8px; margin:12px 0 0; font-size:11px; line-height:1.5` | `gap:var(--space-2); margin:var(--space-3) 0 0; font-size:var(--font-size-s)` |
| `.live-note svg` | `width:16px; height:16px; margin-top:1px` | `width:1lh; height:1lh` |

Tokens used: `--space-1`, `--space-2`, `--space-3`, `--radius-2`, `--font-size-s`, `--font-size-l`; colors as before from `--accent`, `--border-subtle`, `--surface-raised`, `--text-muted`, `--status-ok`, `--status-error`. Line height inherits the shared value from `base.css` (1.4).

Visible consequences, kept deliberately small:

- Card: inner padding 12 instead of 14 px, radius 14 instead of 12 px.
- Title of the target page 15 instead of 14 px; secondary texts 12 instead of 11 px.
- "Verknüpft mit" (linked with) remains in capitals, without letter spacing and special font weight.
- Status dot and info icon align with the first text line (`1lh`) instead of fixed pixel values.

## Static check of the new block

Line 362 read. Remaining literals:

- `border:1px solid …` on `.live-card`: hairline as in the shared classes of `base.css` (`.sd-panel`, `.sd-btn`); there is no token for border widths.
- `28%` and `5%` in `color-mix(...)`: mixing ratios of two color tokens; per the review the colors may stay as they are.
- `border-radius:50%` on the status dot: circle shape, not a radius from the scale.
- `0`, `auto`, `1lh`: zero, keyword, relative unit.

No fixed px values remain for spacing, sizes, radii or font; no `font-weight`, `letter-spacing` or `line-height` literals. The automated count via `grep -oE` was rejected by the permission mode; the check took place by reading the line.

## Checks (state after the correction)

| Check | Command | Result |
| --- | --- | --- |
| Design-system specification | `npx vitest run --config vitest.config.ts tests/unit/renderer/design-system.spec.ts` | passed: 14 of 14 |
| Storybook | `npm run build:storybook` | passed |
| Four stories light and dark incl. axe, plus focus | `npm run test:ui -- --config /tmp/sketchdraw-210-fable-pw/stories.config.mts` | passed: 9 of 9 |
| Confluence UI in the real renderer, own server on port 5183 | `npm run test:ui -- --config /tmp/sketchdraw-210-fable-pw/playwright.config.mts tests/ui/confluence-live.spec.ts` | passed: 1 of 1 |

I looked at the screenshots `linked-light.png` and `error-dark.png` under `/tmp/sketchdraw-210-fable-pw/shots/` after the run: card, status dot, info icon and buttons sit correctly in both themes.

Not run, as agreed: the full unit suite (1255), the earlier 85 UI tests, `npm run typecheck` (only CSS changed), `test:electron`, `graphify-update`.

## Earlier results (unchanged and valid for the then state)

See `/tmp/sketchdraw-210-fable-integration.md`: typecheck, 1255 unit tests, 29 + 56 UI tests on port 5183 and 9 story checks passed before this CSS correction. The first UI run, invalid at the time, against the foreign server on port 5173 (27 passed, 2 failed) remains documented there.

## Limits

- **`lh` unit:** status dot and info icon use `1lh`. Chromium from 109 (thus also Electron 44), Firefox from 120 and Safari from 16.4 know it. An older browser discards the declaration; then the dot sits at the top edge of the line and the icon has its own size.
- **No pixel comparison:** the look was reviewed by screenshot of two of the eight story states, not compared automatically.
- **Earlier access to `test-results`:** my UI runs before this assignment wrote to `<Worktree>/test-results`, and Playwright empties this folder at start. If foreign artifacts lay there, they were overwritten by those earlier runs. In this assignment the folder was no longer touched.
- **No tenant acceptance:** there was no Confluence access. The real LiveDoc read/write test and the native tests remain with Root.
- **Graphify:** not run (instruction; the CLI is in any case blocked in this session).
