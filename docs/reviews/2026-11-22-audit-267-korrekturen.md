# Corrections to Audit #267 (status 22.11.2026)

Tool: Claude Code (cloud session), model `claude-fable-5-2`. Starting state `01482d1`. Time, token and cost values are not recorded and remain unknown.

This report records which findings of the audit were reproduced, what was changed and which contract changes lie outside the frontend. The individual evidence is in the tickets.

## Reproduced and fixed

| Ticket | Cause | Change |
| --- | --- | --- |
| #270 | `updateTask` never sent title and description to Jira; the next fetch overwrote them. In addition, `boundedString` rejected every multi-line description (a line break counted as a control character), also when creating. | `UpdateJiraIssueInput` has `title` and `description`; the store sends them only if they have changed. Multi-line descriptions are allowed. For Jira tasks, the form states that the description is transmitted as plain text. |
| #273 | The status field of the form called `updateTask` immediately. | The status is part of the form draft; only fields changed in the form are saved. |
| #268 | `hasDraft` did not know link and auto changes of a text draft, `applyText` did. | Both read `textEditChanges`. |
| #272 | The import compares the visible rendering with that of today's exporter; #259/#254/#258 changed this rendering without raising the version. | Rendering versions per format (`CURRENT_PROJECTION`): SVG 2, draw.io 3, Mermaid 2. The renderings of the release remain renderable for comparison. Release files are present as fixtures. |
| #218 | The services were torn down at `before-quit`, which fires on every attempt; a confirmed quit was not continued after the window was closed. | `QuitLifecycle`: teardown at `will-quit`, continuation after `closed`, cancelling discards the wish. |
| #269 | The page clipboard carried no component definitions; the check rejected the page. | Definitions travel along (`componentSets`, optional, version stays 1); pasting adds missing sets in one step. |
| #274 | `pastePage` did not re-check the target document after reading the clipboard. | Compare the session before and after reading; discard outdated results. |
| #275 | Focus was searched via `aria-label="Folienname"`; the name was editable only by double-click. | Focus via the field reference; the name is a normal button "… umbenennen" (rename …); Enter/Escape return the focus. |
| #260 | Components in draw.io were a rectangle with a name. | Components are stored in the file as an SVG image of their card (same drawing as in the SVG export); the name remains a hidden cell value. |
| #261 | The Mermaid export knew only `flowchart` and turned every element into a node. | Sequence diagrams are written as `sequenceDiagram` (code of the code panel); the flowchart contains only what a flowchart can show. |

## Contract changes outside the frontend (for acceptance by Antigravity/Codex)

1. **Jira** (`src/domain/plugins.ts`, `electron/plugin-service.ts`): `updateJiraIssue` writes `summary` and `description`. The description replaces the Jira text as plain text (ADF paragraphs). Formatting, tables and images of a description maintained in Jira are lost in the process. Therefore it is sent only on an actual change. Alternative, if this is not wanted: make the description read-only for Jira tasks.
2. **Interchange formats** (`src/interop/common.ts`, `export.ts`, `mermaid.ts`): Every change to the visible rendering now requires a new version number and a fixture folder of the release, otherwise existing files are treated as "outdated". An older app reads files with a higher number as before via the visible rendering.
3. **draw.io**: Components are images; their text is not editable in draw.io. The own import rebuilds a component from `sketchdrawComponent` if the type belongs to the built-in library; custom libraries come back as a rectangle without an embedded document.
4. **Main process** (`electron/quit-lifecycle.ts`, `electron/main.ts`): changed order when quitting.

## Open points

- #218: checked natively under Linux (cancel → plugin and update services continue to respond → quit again → process ends). The sequence "cancel → keep working → Cmd+Q" with a real macOS window has not been checked.
- #270: no test against a real Jira tenant; store, service (HTTP stub) and form have been checked.
- #260: tables, sticky notes, annotations and web embeds remain approximations with draw.io's own shapes.
- #261: a BPMN flow is written as a general flowchart, not with the classes of the code panel.
- The notice list and the confirmation checkbox in the import/export dialog have been removed at the owner's request (#276). As a result, the dialog no longer shows `EMBEDDED_MODEL_STALE` as its own line; the summary still states whether there is an own round trip, a supported subset or an approximation.
