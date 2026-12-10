# UI Code Review of the Renderer

Status: 18.10.2026. Reviewer and executing tool: Claude Code (UI role). Reference: audit [#75](https://github.com/J-ARTS/de.sketchdraw.io/issues/75), tickets #76–#88.

## Result

Code review of all Vue components and stylesheets under `src/renderer`, followed by verification in the local browser build. The seven audit findings #76–#82 are confirmed. In addition, six new findings were found: five are fixed (#83–#87), one is recorded as an open ticket (#88).

| Ticket | Finding | Cause | Correction |
| --- | --- | --- | --- |
| #76 | Header overlaid at 320 px | Document card and workspace bar positioned absolutely and independently | Shared grid `.top-chrome`; up to 640 px, objects, help and design move into the workspace menu |
| #77 | Properties bar covers shape bar | z-index 20 above 12 | Side panels to level 22, above properties bar and comment pins |
| #78 | Overflow without a hint | `overflow-x: auto` without affordance, scrollbar hidden | `useHorizontalOverflow`: arrow buttons with their own space, mouse wheel horizontal, focus and active tool are fully brought into view |
| #79 | Plugin dialog lets focus escape | Own `role="dialog"` without focus model | Native `<dialog>` with `showModal()`, Tab loop, focus return |
| #80 | Task dialog without focus/Escape | As #79 | As #79, initial focus in the title, return to the card |
| #81 | Task dialog cut off | No height limit, backdrop under the header | Top layer, `max-height` with internal scroll area, wrapping action row |
| #82 | Comment menu without keyboard pattern | ARIA roles only | Menu-button pattern as in the file menu (arrows, Home/End, Escape, Tab, click outside) |
| #83 | Undefined tokens, contrast errors | `--surface-hover`, `--shadow-1/2/3`, `--text-secondary`, `--canvas-bg`, `--font-ui` do not exist; white on light dark-mode accent (≈ 2.2:1); comment menu permanently dark | Existing tokens, `--accent-contrast`, menu tokens; unit test checks all `var(--…)` |
| #84 | Header bars cover main bar and panels | Fixed insets (330/230 px) and fixed panel top edges | Grid (see #76) and token `--panel-top` for all side panels and comment popovers |
| #85 | "Slides" on the minimap, zoom bar protrudes above 320 px | `bottom: 76px` ignores minimap height | `bottom: 150px`; compact spacing up to 360 px |
| #86 | Popover outside the viewport | `maxHeight 0` was treated as "unlimited" | Fallback placement on the side of the bar with more space |
| #87 | Search fields without focus indicator | `outline: 0` without replacement | `:focus-within` border with `--focus-ring` |
| #88 | Comment editor under messages | Lower boundary ignores the message stack | Open (not part of this correction) |

## Design decisions

- **Header as grid:** Three columns `minmax(max-content, 1fr) minmax(0, auto) minmax(max-content, 1fr)`. The tool bar stays centered as long as there is space, and otherwise shrinks — independent of title or page name length. Up to 1040 px it sits in row 2 as before (84–140 px).
- **Compact header up to 640 px:** Instead of a third header row, rarely used actions move into the existing workspace menu; the bar height `--chrome-height` remains 56 px everywhere.
- **Overflow instead of wrapping:** Wrapping would have produced four bar rows at 320 px. The arrow buttons take their own space so that they never cover a tool; they are pure pointer affordance (`aria-hidden`, `tabindex="-1"`), keyboard users navigate with the existing arrow keys.
- **Native dialogs:** Consistent with the help, save and web-embed dialogs. Escape in the task dialog discards the unsaved draft like "Close"; saved data remains untouched.

## Concerns and follow-up work

- **Tool bar too wide:** 22 entries need 1165 px; at 1440 px, 861 px are available. The bar is now fully reachable, but some entries lie behind the arrow. Recommendation: a Priority+ menu "More tools" for rarely used tools (web embed, laser pointer, frame, container), based on usage data.
- **Messages without time limit:** Even notice messages remain until closed and can cover controls (#88).
- **Graphify:** `graphify update .` refused the overwrite (Claude run: 3919 instead of 4059 nodes; final Codex run after the combined changes: 3947 instead of 4059 nodes). The protection against missing chunk files was not circumvented; `tools/graphify-links.py --check` is valid.

## Checks

Verified state: local, not yet committed changes on `main` (base `f079849`), macOS, Chromium (Playwright) and Electron 44.

| Check | Result |
| --- | --- |
| `npm run typecheck` | passed |
| `npm run test:unit` | passed, 48 files / 378 tests (new: `tests/unit/renderer/design-tokens.spec.ts`) |
| `npm run test:ui` | passed, 74/74 (new: `tests/ui/layout-review.spec.ts`, 13 tests, stable three times) |
| `npm run test:electron` | passed, 6/6 (including renderer, Electron and MCP build) |
| `node --test tests/unit/*.test.mjs` | passed, 59/59 |
| Counter-check #86 without fix | Test fails as expected (popover at y = −648) |
| Manual browser check | 320×568, 480×320, 480×720, 1024×768, 1280×800, 1440×900, 1600×900; light and dark |

Not checked: real VoiceOver/NVDA/JAWS sessions, visual checks on Windows and Linux, user studies.
