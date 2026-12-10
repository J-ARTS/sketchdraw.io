# UI/UX and accessibility audit

Status: 18.10.2026. Reference: [#75](https://github.com/J-ARTS/de.sketchdraw.io/issues/75). Actual reviewer and executing tool: OpenAI Codex. Regular UI responsibility lies with Claude Code; Codex performed the audit within the temporary takeover permitted by the user and its testing responsibility.

## Result

The audit confirms **seven reproducible UI/UX and accessibility bugs**. Four findings have high priority, because operating elements are not reachable or a window marked as modal does not control focus. Three further findings concern overlay, discoverability and the expected keyboard pattern. Each finding is recorded as its own GitHub issue with reproduction and verifiable acceptance criteria.

| Priority | Finding | Evidence | Ticket |
| --- | --- | --- | --- |
| High | At 320 CSS pixels, "Ansicht und Hilfe" (View and Help) covers the document title, the file menu and the page switcher. The visible controls remain in the accessibility tree, but their center hits land on the bar lying above. | Live reproduction 320 × 568; DOM hit check | [#76](https://github.com/J-ARTS/de.sketchdraw.io/issues/76) |
| Medium | With a selected element, the properties bar covers the heading and close button of the shape sidebar in narrow views. | Live reproduction 320 px; selection bar z-index 20, shape bar z-index 12 | [#77](https://github.com/J-ARTS/de.sketchdraw.io/issues/77) |
| Medium | Main and properties bar hide a large part of the actions in invisible horizontal overflow. At 320 px the main bar measures 294 px visible against 1,145 px content; the properties bar hides its scroll bar. | Live reproduction and DOM measurement; focus return moves the main bar permanently | [#78](https://github.com/J-ARTS/de.sketchdraw.io/issues/78) |
| High | The modal plugin dialog lets focus escape into the darkened background and does not restore it on closing. | Shift+Tab from the close button focuses "Elementaktionen"; Escape ends on body | [#79](https://github.com/J-ARTS/de.sketchdraw.io/issues/79) |
| High | "Aufgabe bearbeiten" (edit task) does not take over nor confine focus; Escape does not close the dialog. | Live reproduction; focus remains on the task card behind the dialog | [#80](https://github.com/J-ARTS/de.sketchdraw.io/issues/80) |
| High | The task dialog cuts off its action row at 480 × 320 and lies partly under the global header. The non-scrolling backdrop is 320 px high, its content 452 px; save/delete lie outside the viewport. | Live reproduction and DOM measurement | [#81](https://github.com/J-ARTS/de.sketchdraw.io/issues/81) |
| Medium | The menu "Weitere Kommentaraktionen" (more comment actions) has ARIA menu roles, but neither initial focus nor arrow-key navigation nor Escape to close. | Live reproduction with arrow down and Escape | [#82](https://github.com/J-ARTS/de.sketchdraw.io/issues/82) |

## Test frame

The local browser build on macOS was checked with the following effective viewports:

- 1,440 × 900: desktop main flows and floating bars
- 720 × 450: 200 percent equivalent reflow of a large window
- 480 × 720: compact display and side bars
- 320 × 568: WCAG reflow width, header area and tool overflow
- 480 × 320: low effective height, especially modal dialogs

The manually reproduced tasks comprised: create and select a shape, open properties, open and close the shape library, workspace menu and plugin dialog, create a comment, comment actions, create a task from a comment, open the task board and edit a task. In addition, focus target, center hit areas, visible section, scroll dimensions and layers of the affected surfaces were read from the rendered DOM. The browser console showed no errors or warnings during these flows.

Automated regression on the same working state:

- npm run typecheck: passed
- npm run test:unit: 47 files, 375 tests passed
- npm run test:ui: 61/61 passed, including existing axe checks
- npm run test:electron: 6/6 passed
- node --test tests/unit/*.test.mjs: 59/59 passed
- npm run build: passed
- npm audit --omit=dev: 0 known production vulnerabilities

The existing tests confirm many main flows but do not cover the seven combinations found of modal state, focus and reflow. A green axe run, for example, detects neither missing Escape logic nor focus escaping from a self-implemented aria-modal dialog.

## Positively confirmed patterns

- Pages can be renamed by double click, Enter and F2; Escape discards the draft.
- The shape sidebar focuses the search, supports Escape and returns focus to the trigger.
- Drag-and-drop functions for pages and favorite shapes have keyboard alternatives.
- The drawing tool, the eraser and the laser pointer have labeled operating elements; reduced motion is respected for the laser pointer.
- Native dialogs for help, unsaved changes and web embeds use the browser dialog model.
- The tested standard surfaces produced no serious automated WCAG A/AA findings in the existing axe checks.
- The essential compact operating elements do not fall below the 24-pixel minimum in the checked basic view; many tool targets are 40 to 44 px.

## Evidence limits

The findings are a technical expert review with real browser interactions and automated checks. They are not a user study. VoiceOver, NVDA and JAWS were not checked in a real assistive-technology session. Likewise, manual visual comparisons on Windows and Linux as well as tests with participants with motor, visual or cognitive diversity are missing from this audit. These open checks must not be stated as passed.

The reflow viewports check the UI chrome; the endless diagram canvas itself may remain two-dimensionally navigable as a spatial work surface. The tickets therefore relate to document control, toolbars and dialogs, not to the free canvas area.
