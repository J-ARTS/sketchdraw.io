# Sketchdraw — UI/UX research and implementation brief

Status: 17.10.2026. Issue: [#5](https://github.com/J-ARTS/de.sketchdraw.io/issues/5), overall goal [#4](https://github.com/J-ARTS/de.sketchdraw.io/issues/4). Research: internal Codex support, run `codex-research-001`. Claude Code remains responsible for frontend design and implementation; this document is not evidence of already completed Claude work or a finished product UI.

**Recommendation:** A free drawing surface with a compact toolbar following the observed Excalidraw principle. Cloud catalog, code and detailed properties are deliberately expandable tools. The explicit user requirement "very simple like Excalidraw" determines the basic layout. It does not define a brand, color, typeface or hand-drawn line look.

## Research brief

- Goal: a locally working visual editor for drawing, architecture, diagram code, agent editing and direct collaboration.
- Reference episodes from the user's task: [Excalidraw](https://excalidraw.com/), [Azure Diagrams](https://azurediagrams.com/) and [diagrams.net](https://app.diagrams.net/); the desired simplicity was explicitly handed over by the coordinator.
- Binding limits: Electron, Vue 3, TypeScript; humans can continue working on agent results; text and canvas form the same document; no central document, signaling or relay service. See [Architecture](architecture.md) and [Sprint acceptance](sprints.md).
- Research facets: immediate start of drawing, tool selection, properties, catalog search, empty states, code errors, focus and collaboration.
- Method: own public browser tabs, visible UI and accessibility tree, supplementary official documentation. No sign-in, no export / upload, no session started and no user diagrams edited. On Azure a new empty workspace was opened; with draw.io only not inserted preview drafts were checked.
- Environment: Codex in-app browser on macOS, screenshots 1280 × 720. Excalidraw and draw.io appeared in German, Azure Diagrams in English. No exact product build numbers collected. Observations apply to this session; the layout may depend on stored settings and product updates.
- Limits: no complete accessibility audit, no screen reader test, no performance, offline, mobile, persistence or multi-user check of the third-party products. No statements about their internal transport architecture derived from the UI.

## References and evidence

All external sources were accessed on **17.10.2026**. `L` means live observed, `D` official documentation, `R` a recommendation derived from it. High confidence applies to the concretely visible states, not to a general product evaluation. [Evidence index with file names, interaction sequence and SHA-256](research/2026-10-17/README.md).

| Source | Observed pattern | Transferable benefit | Limit / do not adopt unchecked |
| --- | --- | --- | --- |
| [Excalidraw](https://excalidraw.com/) — L, high | Floating toolbar centered at the top; much free area; zoom and undo bottom left. Properties appear on the left when a tool is selected. Library optional on the right. | Small permanent operating surface; separate tools and document actions spatially; options as needed. | Handwriting, violet accent, advertising and library content are not Sketchdraw requirements. |
| [Azure Diagrams](https://azurediagrams.com/) — L, high | Left catalog with search, categories and service entries; canvas on the right; examples at the bottom edge. | Service names plus icon help to find technical components. | A permanently wide catalog restricts the free area. An Azure-centric taxonomy does not fit unchanged to several cloud providers. |
| [diagrams.net](https://app.diagrams.net/) — L, high | In the observed default view menu and tool row, shapes on the left, format area on the right, pages at the bottom. Libraries selectable separately. | Broad format selection, explicit library management and context-related properties. | The information density of the initial state contradicts the desired simplicity as the default. Other draw.io themes exist. |
| [draw.io Editor themes](https://www.drawio.com/docs/manual/editor/appearance/) — D, high | Documented alternative Simple, Minimal and Sketch surfaces with changed visibility of panels. | Extensive capabilities need not all be visible at the same time. | These alternative themes were not switched live or tested in this research. |
| [draw.io Mermaid](https://www.drawio.com/docs/manual/mermaid/) — D, medium for the actual runtime round trip | Documents editable shape groups, stored source text and regeneration with loss of manual geometry changes. | Round-trip limits belong visibly to the product contract. | The behavior after insertion / regeneration was not checked live; another official page contradicts parts of this description, see below. |

### Excalidraw: concrete observations

1. The start state shows a note on limited browser storage and file storage without blocking the start. The toolbar contains selection, hand, basic shapes, arrow / line, freehand, text and additional tools. Keyboard shortcuts are present on the tools in the accessibility tree. Evidence: `excalidraw-start.jpg`.
2. Clicking on rectangle shows on the left colors, stroke width, outline style, line character, edges, opacity and layer order. No element had to be created for this. Escape afterwards reset the selection tool. Evidence: `excalidraw-rectangle-tool.jpg`.
3. The library can be opened and closed separately; the empty state explains two next steps. The right area has a function to keep it open. The exact behavior of a pinned library was not checked. Evidence: `excalidraw-library.jpg`.
4. The collaboration dialog offers session start and link export as separate actions. Escape closed it, the focus returned to the triggering button. None of these release actions was executed. Evidence: `excalidraw-collaboration.jpg`.

Visually: white surface, small neutral labels, mostly icons with a slight accent for active states, narrow spacing within compact groups and generous distance to the work surface. The tool area and the properties have rounded, subtly separated surfaces. This is an observed hierarchy, not a measurement of design tokens or contrast.

### Azure Diagrams: concrete observations

1. The entry offered examples or an empty workspace. After choosing the empty surface, the left catalog remained visible; in the screenshot it occupies roughly 300 of 1280 pixels. The surface uses a fine dot grid. Evidence: `azure-start.jpg`, `azure-canvas.jpg`.
2. Entering `storage` replaced the categories with a hit labeled "Azure Storage" and subtitle "DATA LAKE STORAGE". A click on its text produced no visible state change; an insertion via click or drag was therefore not demonstrated. Evidence: `azure-search.jpg`.
3. Entering `sketchdraw-nomatch-001` produced an empty result area without a visible explanation. For Sketchdraw a zero-hit state should show the search term, a reset and a helpful follow-up action. Evidence: `azure-search-empty.jpg`.

Visually: neutral sans-serif UI typeface, icons next to labeled categories, blue cloud brand colors in the service icons, light gray catalog and white drawing surface. Categories are separated vertically more generously than the tool groups in Excalidraw. Several icon buttons in the supplied accessibility tree had no name; this is a review note, not a final WCAG finding.

### diagrams.net: concrete observations and documentation limit

1. The simultaneously visible page areas significantly reduce the available canvas width. The dialog "More shapes" groups libraries and contains, among others, AWS, Azure and Google Cloud. No library selection was adopted. Evidence: `diagrams-start.jpg`, `diagrams-libraries.jpg`.
2. Arrange → Insert → Mermaid opens a text dialog with the options diagram / image, preview and insert. This is a separate import / generation path; a permanently synchronous code split is not demonstrated with it. Evidence: `diagrams-mermaid.jpg`.
3. The preview of the draft `graph TD\n A -->` showed a single shape A, without an error. This attempt is not evidence of strict syntax validation. `not-a-diagram` then led to an error dialog. After confirming it, the draft remained. Evidence: `diagrams-mermaid-error.jpg`.
4. Closing the changed draft showed an additional generic confirmation prompt. It was cancelled, nothing was inserted. For Sketchdraw a concrete wording such as "Discard code draft?" is clearer. Evidence: `diagrams-mermaid-close-confirm.jpg`.

Visually: dense icon toolbar, neutral surfaces, smaller labels in the page areas, blue action highlighting and grid on the page. The high density supports experienced users but increases the initial selection burden; this is a design assessment, not a measured usability figure.

**Source conflict:** The [Mermaid main page](https://www.drawio.com/docs/manual/mermaid/) describes an editable shape group again; the [page "Insert Mermaid code"](https://www.drawio.com/docs/manual/insert/insert-mermaid/) still states that after conversion into shapes no code editing is possible. Therefore no unchecked blanket statement is made about the currently delivered round trip. Both texts distinguish the image variant from the editing of individual shapes. Independently of this, a separate proof of the complete text / canvas synchronization is required for Sketchdraw.

## Design directions

| Direction | Structure and benefit | Trade-off | Assessment |
| --- | --- | --- | --- |
| **A — Free drawing surface with optional panels** | Few central drawing tools; properties on selection; catalog, code and collaboration opened explicitly. | Rarely used functions need good names, search and keyboard shortcuts. | **Recommended.** Derived directly from the user requirement and the Excalidraw observation. |
| B — Architecture workbench | Catalog from the start on the left; properties on the right; quick access to many cloud components. | Permanently less area and higher visual density. | Optional later working state through pinned panels; not a proposed default. |
| C — Canvas and code permanently side by side | Changes and structure visible at the same time; good for text-oriented architecture work. | Requires more window width and makes the syntax constantly present for pure drawing tasks. | Optional via a code switch; too heavy as the base state. |

No separate theme system with three independent surfaces is required. B and C can be states of the same surface. This keeps the tool locations and learning effort stable.

## Recommendation and concrete component requirements

| ID | Requirement | Basis / status |
| --- | --- | --- |
| UI-R01 | A new document immediately opens a usable canvas. The empty state offers a short hint, open file and keyboard help. | Explicit simplicity + Excalidraw L; recommended |
| UI-R02 | Compact toolbar: selection, pan, shape, connection, freehand and text directly reachable; images / containers and further tools sensibly accessible. The active tool is visible and programmatically marked. | Excalidraw L + product vision; the exact grouping is decided by Claude Code |
| UI-R03 | Properties context-related; extended geometry, metadata and links not permanently in the base state. Multiple selection shows shared or mixed values correctly. | Excalidraw / diagrams.net L; recommended |
| UI-R04 | A catalog switch opens search and filters for generic / AWS / Azure / GCP / own sets. Hits carry name and origin. Insertion works also without dragging. | Azure / diagrams.net L; recommended |
| UI-R05 | Code is always findable, initially closed. Opening / closing changes neither document nor selection. Errors show line / column and preserve the draft and the last valid model. | Architecture + diagrams.net L; required |
| UI-R06 | Document title and save state remain unobtrusively visible: changed, saving in progress, saved, error. An error message names a next step; success only after confirmed persistence. | Excalidraw save note L + local architecture; required |
| UI-R07 | "Collaborate" opens a concrete direct pairing flow: create / copy invitation, adopt answer, compare identity, check role, confirm connection. | Own architecture concept, **no observed reference behavior** |
| UI-R08 | Peer states distinguish waiting, connected, disconnected and failed. At network limits local work remains possible; no untenable promise of universal internet connectivity. | Strict P2P requirement; required |
| UI-R09 | Agent changes are visible as normal editable elements and traceable via the same history. Conflicts name the affected change and leave human work intact. | Product vision / architecture; required |
| UI-R10 | In smaller windows optional panels switch to an active area; contents and errors remain reachable. Shrinking the window does not silently close a code draft. | Space requirement of the references L; concrete adjustment still to be checked |
| UI-R11 | Import / export shows format, supported editability and concrete information losses. Warnings distinguish preview / image from semantically editable elements. | Product vision + draw.io D; required |
| UI-R12 | Tables can be inserted via the toolbar or Shift+T. Cell text is directly editable; Tab / Shift+Tab navigates. Rows and columns can be inserted, duplicated, moved and deleted via named edge handles and a structure menu. | [Official FigJam table help](https://help.figma.com/hc/en-us/articles/12583849250199-Tables-in-FigJam) + user requirement; partly implemented in #58 (limited) |
| UI-R13 | Comments appear as fixed screen pins at the element or table cell. Hover and focus show a preview; click opens the thread and the right overview. Resolve, unread, link, reply, own editing and a linked task remain reachable. | [Official Figma comment help](https://help.figma.com/hc/en-us/articles/360041547593-View-and-manage-comments) + user requirement; implemented in #59 and to be checked |

### Typography, tokens and motion

These are implementation proposals for Claude Code, not confirmed brand preferences: a readable UI typeface and a separate monospace typeface in code; a small, consistent icon family; neutral surfaces with one functional action accent; visible focus, selection and errors also without color perception. The free canvas may be visually calm, but labels and states must not be too faint. No new brand color and no handwriting are fixed as the default.

Token contracts should express roles, for example `surface.canvas`, `surface.panel`, `text.primary`, `text.muted`, `border.default`, `focus.ring`, `selection`, `status.error`, `control.size`, `space.*` and `panel.width`. Starting values for spacing or panel widths are to be checked at real 1280 × 800 and smaller windows; the reference screenshots do not supply a finished token specification.

Panel and selection changes need at most short functional transitions. Respect reduced motion; no auto-pan because of ordinary peer or agent changes. No decorative image assets or generated mood board images needed. Take over cloud icons only with documented origin and usage check.

## Human preference check

- Confirmed: simple, Excalidraw-like operation; three concretely named reference products; all six product capabilities remain.
- Not confirmed: violet color, handwritten UI, sketchy lines as the default, dark default theme, permanently pinned catalog, permanently open code.
- Derived hypothesis with high plausibility: little permanent surface supports the desired simplicity. Given the explicit requirement this is sufficiently established for direction A; no additional approval is introduced on the basis of this research alone.
- Not chosen as the default: B and C because of permanently higher density. This is the reasoned recommendation, not an invented rejection by the user.
- Follow-up work: Claude Code concretizes the visual details in #10 and later #11, documents decisions and actual UI checks; shared contracts are reconciled with Codex / Antigravity beforehand.

## Accessibility and UI test matrix

The matrix describes **Sketchdraw tests still to be executed**. It is not a test pass and not a conformance proof. The basis is [WCAG: Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html), [Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [Target Size Minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).

Drag alternatives and keyboard operation are to be checked separately: a keyboard shortcut alone does not replace simple pointer operation without dragging. As a baseline for operating elements, at least 24 × 24 CSS pixels or a correctly checked exception applies; larger important targets are preferable. This is a minimum requirement, not a recommendation to make all tools as small as possible.

| Test ID | Task / state | Expectation | Evidence and lead |
| --- | --- | --- | --- |
| UI-T01 | Open empty document at 1280 × 800 and 960 × 640 | Drawing starts without dialog; tools reachable; no competing open panels | Screenshots + browser test, Claude Code / Codex |
| UI-T02 | Create and edit shape, text, image, path, connector and container | Every element type remains selectable and editable; one completed intervention = one sensible undo unit | UI flows + model comparison, Claude Code / Antigravity |
| UI-T03 | Selection / drag / resize at 25 %, 100 % and 200 % canvas zoom | Pointer position and geometry match; opening a panel does not shift document coordinates | Interaction test + stored geometry, Codex |
| UI-T04 | Use toolbar, catalog, properties and code by keyboard only | Visible focus; understandable names; Escape acts contextually; return to the trigger; no trap | Manual keyboard sequence + automated focus check, Claude Code / Codex |
| UI-T05 | Insert, move, resize and connect a component without drag | Equivalent clickable actions or coordinate fields present | Pointer-only test, Claude Code / Codex |
| UI-T06 | Catalog: hits, zero hits, unknown set and damaged icon | Helpful states, name / origin preserved; no empty puzzling surface | Fixtures + screenshots, Claude Code / Antigravity |
| UI-T07 | Enter invalid code, switch panel, close and reopen | Draft preserved; error location accessible; last valid canvas unchanged | Parser revision + UI trace, Claude Code / Antigravity |
| UI-T08 | Move / style canvas → change code → back | IDs, positions, styles and connections preserved; no silent re-layout | Round-trip diff + visible editing, Codex |
| UI-T09 | Receive a peer / agent update while a code draft exists | Conflict explainable; no silent overwriting; both states safely accessible | Two-revision fixture + UI trace, Antigravity / Codex |
| UI-T10 | Save fails / file was changed externally | No false "saved"; draft remains; retry or copy possible | Desktop error cases, Antigravity / Codex |
| UI-T11 | Abort pairing, invalid package, wrong fingerprint, network unreachable | Matching concrete message; no data sent before approval; local work remains possible | Two real peers + error cases, Antigravity / Codex |
| UI-T12 | Viewer attempts editing; peer disconnects and reconnects | UI shows the role; domain / transport enforce rights; traceable state | Negative integration tests and UI, Antigravity / Codex |
| UI-T13 | Import with losses; SVG image vs. editable elements | Report readable before adoption; affected elements named; editability correct | Real format fixtures + UI, Antigravity / Codex |
| UI-T14 | Light / dark, 200 % UI zoom, long German labels, reduced motion | Focus and errors not obscured; text / controls not cut off; sufficient measured contrasts | Screenshots + contrast / focus check, Claude Code / Codex |
| UI-T15 | Screen reader: tool, selection, element list, errors, status | Sensible names / roles; not every drag preview announced; functional element navigation | VoiceOver and platform-appropriate further check, Claude Code / Codex |

## Architecture concerns for the central register

These IDs are **research IDs**, not yet confirmed register decisions. Codex adopts them into `docs/concerns.md` after checking; this research assignment changes no shared register.

| ID | Concern and impact | Recommendation / acceptance evidence | Affected responsibility |
| --- | --- | --- | --- |
| DR-C01 | Generated SVG output or regeneration is not a complete bidirectional editor; layout could be lost. | Stable element IDs, geometry and styles in the syntax; UI-T08 with real semantic round trips. | Codex architecture; Antigravity codec; Claude Code |
| DR-C02 | Code draft and valid model compete with canvas / peer changes; automatic application can delete work. | Separate draft / revision states, structured errors and visible conflict handling; UI-T07 / UI-T09. | Shared contract before UI implementation |
| DR-C03 | Link / session rhetoric adopted from Excalidraw could misrepresent Strict P2P and reachable networks. | Own pairing state model, fingerprint / role and understandable error path; UI-T11 / UI-T12. | Antigravity transport / IAM; Claude Code; Codex |
| DR-C04 | A graphical renderer alone does not provide accessible object editing. | Semantic element navigation, named tools, keyboard and pointer alternatives; UI-T04 / UI-T05 / UI-T15. | Claude Code; contract with domain |
| DR-C05 | Catalog, properties and code open simultaneously crowd out the work surface. | Progressive panels and a consistent focus / draft contract; UI-T01 / UI-T14. | Claude Code |
| DR-C06 | Local working can be confused with "saved automatically"; save errors or conflicts would otherwise be invisible. | Persistence status from confirmed results, draft preservation and recovery path; UI-T10. | Antigravity desktop; Claude Code |
| DR-C07 | Icons and SVG imports can let display, license origin and editable semantics diverge. | Provenance and safe asset check; loss report instead of silent rasterization; UI-T06 / UI-T13. | Antigravity catalog / interop; Codex |

## Handover and checks actually executed

- Created: this briefing, [evidence index](research/2026-10-17/README.md), 13 real browser screenshots. No product code changed.
- Confirmed: three live UIs reachable; the state changes listed above actually observed; stored key images visually cross-checked. The web text retrieval alone was not meaningful for the three JavaScript apps and was not used as UI evidence.
- Content / format: passed — all 20 local Markdown references reachable, 13 valid JPEGs with 1280 × 720 pixels, no trailing spaces in the two Markdown files. Screenshot hashes are in the evidence index; checked file hashes and scope in the [validation log](research/2026-10-17/validation.txt). No unconfirmed test passes in the matrix.
- Not executed: Sketchdraw UI tests and platform checks, because this assignment comprises research and no product implementation. Likewise no round-trip, offline or collaboration tests of the third-party products.
- Next step: Codex checks the research concerns against architecture and contracts; Claude Code receives this evidence as the starting point, concretizes direction A and presents the actual UI acceptance for #10 / #11.
