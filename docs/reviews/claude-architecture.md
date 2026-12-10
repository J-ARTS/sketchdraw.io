# Independent Frontend/Architecture Review (Claude Code) of #5 and #6 (Epic #4)

Status: 17.10.2026. Owner: Claude Code (frontend, label `ui`). Reviewed: `docs/design-research.md` (#5), `docs/architecture.md`, `docs/contracts.md`, `docs/sprints.md`, `docs/concerns.md` and `src/domain/types.ts` (#6). This is a concerns report before implementation. No product code was written and no test was run against a product. A missing objection elsewhere is not an approval.

## 1. Summary of the result

- I support direction A from #5 (free canvas, optional panels). The UI details in section 5 are my decisions within this direction.
- **Two gaps block the parallel implementation of #9 and #10:** the missing session/transaction contract (CL-01) and the open geometry authority (CL-02). Both must be decided before slice A of #10.
- Another 12 concerns (CL-03 to CL-14) are prioritized in section 3. Section 4 lists the contract decisions that Codex must make.
- **#10 is cut into four slices (section 6).** Slice 0 (renderer foundation) can be started independently of the open contracts. The tooling scaffold from #8 is now in place, but `node_modules` is missing and I have not run any of it. Exports are missing (`src/domain/index.ts`, session/undo API). I do not invent them and do not re-implement them in the renderer.
- Antigravity independently found the same core gaps (see section 3, column "Reference"). My reviewers did not know its report; at the time `docs/reviews/` did not yet exist. I only skimmed the Antigravity report by its headings, I did not review its content.

## 2. Tool, model, mode and run evidence

Only verified details; anything unconfirmed is marked as such.

| Item | Status | Evidence |
| --- | --- | --- |
| Tool | Claude Code CLI 2.1.185 | `claude --version` run in this session |
| Main model | `claude-sonnet-5-5` | Stated in the session's runtime context; not independently verified |
| Ultracode / workflow | Workflow tool was available and was used | Runtime message on the user input; workflow `wf_74e45947-629` executed |
| `--settings {"ultracode":true}` and `--effort xhigh` from the invocation script | **Application not confirmed** | Not verifiable from the session. The only visible effort indication in the context is a system note `reasoning_effort: 30`. I can neither derive `xhigh` from it nor refute it (scale unknown). |
| First workflow `wf_689cd36e-e9a` (task `wqwqrxhwg`) | **Aborted, no result** | Both agents started; the transcript ends with "[Request interrupted by user]" (2026-10-17T12:24:54Z); journal contains only two `started` entries; `TaskGet` reports "Task not found" |
| Replacement run `wf_74e45947-629` (task `wtxzqjt9w`), exactly one | **Completed, 2 agents with results** | Journal contains two `result` entries |
| Models in the replacement run | Both agents exclusively `claude-sonnet-5-5` | All `model` fields of the two agent transcripts (16 hits each); the `agent()` calls set no model override |
| Measurements of the replacement run | 21 tool calls, 183,160 subagent tokens, 496,952 ms | Completion message of the workflow. Costs unknown; main-session tokens not recorded. |

On C-007: the workflow tool was usable in this session. Whether `--effort ultracode` is supported by CLI 2.1.185 was not tested here. The effect of the explicitly set option remains unconfirmed.

Method: two parallel, read-only reviewers (a: operation/accessibility; b: canvas/code contract, geometry, undo, conflicts, testability). I checked the findings against the source files, deduplicated them, and separated them from `docs/concerns.md` (C-001 to C-007) and DR-C01 to DR-C07. From 16 reviewer entries (8 + 8) 14 concerns resulted: UI-C01 and CB-01 were merged into CL-01, UI-C02 and CB-07 into CL-06, CB-02 is part of CL-02, UI-C04 is split between CL-02 and CL-09.

## 3. Prioritized concerns

IDs `CL-xx` are research IDs of this report, not yet register decisions; Codex assigns the final IDs. "Reviewer" refers to the intermediate results (a: `UI-C..`, b: `CB-..`). References such as `contracts.md:19` refer to the state of the files in this session. Names in "Alternative" (e.g. `transact`, `CommitResult`, `autoAnchor`) are **proposals and do not exist**.

| ID | Prio | Concern | Affected types | Blocks | Reviewer / reference |
| --- | --- | --- | --- | --- | --- |
| CL-01 | P0 | No session/transaction contract | `DocumentCommand`, `CommandContext`, `DocumentSession`, `applyCommand` | #9 and #10 in parallel | a: C01; b: CB-01. Cf. AG-05; extends C-003 |
| CL-02 | P0 | Geometry authority unclear (connector, rotation, container coordinates, flip) | `SketchElement`, `Endpoint`, `DocumentCommand` | #10 slice A/B | a: C04; b: CB-02. Cf. AG-02 |
| CL-03 | P1 | Undo scope and inverse under agent/peer changes | `CommandContext`, `DocumentSession`, `DocumentCommand` | Completion of #9 | b: CB-04; a: C01. Cf. AG-05, UI-R09 |
| CL-04 | P1 | `update` patch: flat `Partial`, fields cannot be deleted | `DocumentCommand`, `ElementStyle`, `SketchElement` | Completion of #9 | b: CB-03. Cf. AG-01 |
| CL-05 | P1 | `delete` cascade ("or") and `reorder` as full permutation | `DocumentCommand`, `Endpoint`, `SketchDocument` | Completion of #9 | b: CB-05 |
| CL-06 | P1 | `DesktopBridge` does not report the save status truthfully | `DesktopBridge`, `DocumentSession` | #8 persistence, #10 status display | a: C02; b: CB-07. Cf. AG-03, DR-C06 |
| CL-07 | P1 | Code application only via `replace`; diagnostics without element reference | `ParseResult`, `ParseDiagnostic`, `ValidationIssue` | #11 | b: CB-06. Cf. AG-06, C-003, DR-C02 |
| CL-08 | P1 | No accessible names and no reading order in the model | `SketchElement`, `SketchAsset`, `ElementKind` | #9 schema freeze | a: C03. Concretizes DR-C04 |
| CL-09 | P1 | Text/font/path metrics missing | `ElementStyle`, `SketchElement` | #10 slice A/B | a: C04 (part) |
| CL-10 | P1 | Keyboard, menu, IME, text editor session | `DesktopBridge`, `CommandContext` | #10 slice 0/A | a: C05 |
| CL-11 | P1 | Testability: IDs, time, number canon, limits | `createDocument`, `createElement`, `serializeDocument` | #10 tests, #9 | b: CB-08. Cf. AG-10 |
| CL-12 | P2 | Pointer without drag, hit zones, zoom/coordinate limits | `Endpoint`, `SketchElement`, `validateDocument` | #10 slice B | a: C06 |
| CL-13 | P2 | Catalog insertion without drag undefined | `ComponentDefinition`, `ComponentSet`, `DocumentCommand` | #11 | a: C07. Extends DR-C07 |
| CL-14 | P2 | Panel/viewport/focus behavior, scope of #10 | `DocumentSession`, `CommandContext` | #10 planning | a: C08. Extends DR-C05 |

### CL-01 (P0) No session, transaction and conflict contract

- **Affected types/functions:** `DocumentCommand`, `CommandContext`, `DocumentSession`, `applyCommand`.
- **Failure case:** `contracts.md:14` exports only `applyCommand(document, command)` without `CommandContext`. `CommandContext` and `DocumentSession` (`types.ts:106-115`) are not used by any documented function. Named as a **gap** (not present): session creation, dispatch with context, result type on revision conflict, change subscription, undo/redo functions, draft state.
  1. "Group selection" (`„Auswahl gruppieren“`) consists of `add` (container) plus `update` (`parentId` per child): two commands, two revisions. Ctrl+Z reverts only the second one and leaves an empty container. An agent or peer sees the intermediate state.
  2. If the drag preview is written via `applyCommand`, the revision increases per pointer move. An agent with `expectedRevision=41` fails permanently. Conversely, if an agent commits in the middle of a gesture, the gesture commit fails and the user's gesture is lost.
  3. `expectedRevision` is mandatory also for `source: 'peer' | 'import' | 'code'`; a peer does not know the local revision.
  4. Ten arrow-key nudges (keyboard alternative to drag, UI-T05) produce ten undo steps; creating and filling in text produces two.
- **Impact:** #9 (engine) and #10 (gestures, undo connection) build incompatible controllers. The compare-and-set from `architecture.md:46` is bypassed. UI-T02 and the first integration case (`contracts.md`, point 3) cannot be tested reliably. A later introduction changes the signature of `applyCommand` and all callers.
- **Alternative:** An atomic multi-commit unit (batch command or multi-function) with exactly one revision and one history unit. Result union with at least `stale-revision` (with current revision) and `validation` (with `ValidationIssue[]`). Preview is pure renderer overlay state without revision and history. `expectedRevision` is mandatory for `agent`/`code`/`import`; for `human` gestures a rebase rule applies (conflict only if the affected element IDs were changed since the gesture began). Peer semantics separated (C-002). A controller interface (dispatch, undo, redo, canUndo, canRedo, subscribe, optional `coalesceKey`) belongs in `contracts.md`; Antigravity supplies an in-memory reference implementation as test fixture for #10.
- **Test:** (Unit) Grouping yields exactly 1 undo step, 1 revision jump, 0 intermediate notifications. A batch of a valid and an invalid command leaves document and revision unchanged. 1000 preview updates produce 0 revisions and 0 history entries. Ten nudges with the same `coalesceKey` yield 1 step. A gesture commit with a parallel agent commit on another element succeeds; on the same element it returns a structured conflict. (UI) The same gestures by mouse and keyboard yield identical documents and undo depths.

### CL-02 (P0) Geometry authority unclear

- **Affected types:** `SketchElement` (`x`, `y`, `width`, `height`, `rotation`, `points`, `parentId`), `Endpoint`, `DocumentCommand` (`update`, `delete`).
- **Failure case:**
  1. *Connector:* `x/y/width/height` are mandatory, `points/from/to` are optional. `contracts.md:19` requires that connectors, after deletion of their target, "keep their visible endpoints"; this presupposes stored geometry. It is unclear whether bound endpoints are stored or derived. Rectangle R is moved via `update` from (0,0) to (100,0), connector C has `from=R`: either every move must also patch C, or C.`points` becomes a stale second source of truth, which the codec and the draw.io export read differently.
  2. *anchor:* "on the bounding rectangle". For `diamond`/`ellipse`, (1,0) lies outside the outline; with `rotation ≠ 0` it is open whether this refers to the rotated or the axis-aligned frame.
  3. *rotation:* unit, pivot and normalization missing. SVG and draw.io compute in degrees, math code in radians: an imported value of 90 is read as 90 rad in one module.
  4. *parentId:* are child coordinates absolute or relative? Absolute: a container move needs N patches; if peer A moves the container +10 while peer B moves a child +5, the result diverges or the child jumps out of the container. Relative: reparenting needs a conversion (including container rotation) that the patch specification does not describe.
  5. *Flip:* `width/height ≥ 0` without flip; resizing across the opposite edge cannot be represented for `path`/`image`.
- **Impact:** Basic decision of the data model. A later change breaks serialization, codec positions and draw.io interop. UI-T03 ("pointer position and geometry match") cannot be verified without a definition; drag, resize and snapping cannot be implemented correctly.
- **Alternative:** Rotation in degrees clockwise, normalized to [0,360), pivot = center of the unrotated box, (x,y) = top left of the unrotated box; `anchor` in the local unrotated frame. Children relative to the parent (to my knowledge as in draw.io/mxGraph; **not checked against the draw.io documentation in this session**). Bound connector endpoints are derived; `points` apply to free endpoints and waypoints; when the target is deleted they are materialized in the same cascade. A single pure function for connector geometry as the source for renderer, SVG and draw.io export. Flip is normalized to positive `width/height` in the command layer.
- **Test:** (Property) A container move by delta shifts the world coordinates of all descendants exactly by delta. (Golden) Fixtures for rotation × anchor for `rectangle`, `ellipse`, `diamond`. Deleting the target preserves the world position of the connector endpoint. Resize with flip yields `width ≥ 0` with the same world box. Reparenting preserves world position. draw.io roundtrip with container child (rotations 0/90/270). (UI) Hit test on a rotated element at 25/100/200 % (UI-T03).

### CL-03 (P1) Undo scope and inverse under agent and peer changes

- **Affected types:** `CommandContext` (`actorId`, `source`), `DocumentSession`, `DocumentCommand`.
- **Failure case:** `contracts.md:21` only states that undo works on completed transactions. (1) User moves rect (r10), agent deletes rect (r11), Ctrl+Z: the inverse is an `update` on an unknown ID, which per `contracts.md:19` is an error; undo throws or the key is dead. (2) User changes `fill` (r10), peer changes `fill` (r11), undo restores the old value and silently overwrites the peer change, which `architecture.md:54` forbids. (3) A global stack reverts an agent change the user never saw. UI-R09 ("same history") and `architecture.md:68` ("local undo semantics") contradict each other. Snapshot undo via `replace` overwrites foreign changes and duplicates assets.
- **Impact:** Data loss or dead undo button from the first use of an agent or peer; state and label of the undo button cannot be derived; the S4 acceptance cannot be verified. Not blocking for S1 (purely local), but the interface must be fixed before the freeze.
- **Alternative:** Undo per actor (only the local `actorId`, `source: human|code`). Inverse as a journal of previous values of only the affected fields. On conflict (element missing, or field changed by another actor since) undo skips the affected part and returns a structured partial result. Agent blocks are separate, deliberately triggerable "undo agent step" entries. Redo is partially invalidated on foreign commits affecting the touched elements.
- **Test:** Session test with two `actorId`s: deleted element, overwritten field, agent block. Undo never overwrites a newer foreign value; the partial result reports remaining conflicts. UI: undo state after a foreign commit; redo after a foreign commit on the same element is defined.

### CL-04 (P1) `update` patch: style/metadata, deletion of optional fields

- **Affected types:** `DocumentCommand` (`update`), `ElementStyle`, `SketchElement.metadata`.
- **Failure case:** `patch: Partial<Omit<SketchElement,'id'|'kind'>>` (`types.ts:93`) is flat. `{ style: { stroke: '#f00' } }` does not compile because `style` has seven mandatory fields. If `style` is replaced completely, peer A (`fill`) overwrites the change of peer B (`stroke`): lost update. Optional fields cannot be deleted: `{ parentId: undefined }` disappears during JSON serialization via MCP, peer or undo journal, so "detach from container", "disconnect connector" and "remove link" do not work over the wire. `metadata` changes only as a whole record. Open: duplicate `id` in `changes`, empty patch, kind-foreign fields (e.g. `assetId` on `rectangle`). `tsconfig.app.json` now sets `exactOptionalPropertyTypes: false`; therefore `{ parentId: undefined }` compiles although the value disappears via JSON. The type thus permits exactly the failure case.
- **Impact:** Data loss during peer/agent editing; the properties panel would have to send the entire `style`; undoing a field that was set for the first time cannot be expressed.
- **Alternative:** `style?: Partial<ElementStyle>`, `metadata?: Record<string, string | null>`, deletion marker `null` for optional fields (JSON merge patch semantics, RFC 7396). Kind field matrix in `validateDocument`. Duplicate `id` in `changes` is an error; an empty patch is a no-op without revision jump.
- **Test:** Concurrent patches `fill` (A) and `stroke` (B) keep both values. JSON roundtrip of a patch with `parentId: null` removes the field. `assetId` on `rectangle` yields a `ValidationIssue`. Undo of a `text` set for the first time removes `text` again.

### CL-05 (P1) `delete` cascade and `reorder`

- **Affected types:** `DocumentCommand` (`delete`, `reorder`), `Endpoint`, `SketchDocument.assets`.
- **Failure case:** `contracts.md:19` leaves open whether connectors "keep their visible endpoints or are removed"; that is not a decision. With an identical command sequence, peer A removes the connector while peer B keeps it (divergence). Further open points: a connector that is a child of a deleted container but has endpoints outside; unknown or duplicate IDs in `delete` ("both peers delete the same thing"); orphaned assets (`dataUrl` grows, limits from `contracts.md:29`). `reorder` requires a complete permutation: user computes "move forward" from state r10, an agent adds X (r11), the permutation is incomplete and the command invalid. The payload is O(N); with two parallel `reorder` commands, the last writer wins the entire z-state. Whether container children must lie behind their parent in the flat list is unregulated.
- **Impact:** Replica divergence from S3/S4; lost z-order work on every parallel `add`; bloated documents. `applyCommand(delete)` cannot be implemented completely without this decision.
- **Alternative:** A single `delete` rule (clear the reference and materialize the endpoint, dependent on CL-02), idempotent for unknown IDs (reported in the result), explicit asset cleanup. `reorder` relative (IDs plus `front`/`back`/`forward`/`backward` or `before: id`) or fractional index per element (to my recollection Excalidraw uses fractional indexing; **not verified**). Define an invariant for children in the z-list.
- **Test:** The same command sequence on two replicas yields byte-identical `serializeDocument`. Container delete with connector inside, outside and mixed. Duplicate and unknown IDs. Asset inventory after delete and after undo. `reorder` with parallel `add`; payload size at 10,000 elements.

### CL-06 (P1) `DesktopBridge` does not report the save status truthfully

- **Affected types:** `DesktopBridge`, `DocumentSession` (no `savedRevision`).
- **Failure case:** `saveDocument` returns `{name} | null`, `exportFile` a `boolean`: cancellation, error and conflict are indistinguishable. There is no file handle and no version token, hence no distinction between "save" and "save as", and "overwriting newer file versions is a conflict" (`architecture.md:76`) cannot be implemented. Save starts at r10, the user keeps typing (r11), the promise resolves: the UI shows "saved" for r11, although only r10 was persisted. In browser test mode a download is not confirmed persistence. There is no event for window close with unsaved changes or an open code draft, no menu channel, and no "open file via OS". The size limit applies only in `deserializeDocument`, too late for main/IPC. Rejection of disallowed `openExternal` protocols is possible only as an untyped exception.
- **Impact:** False "saved" status, silent overwriting of foreign file changes (e.g. by a Git checkout or agent), loss of unsaved work on close. #8 (persistence) and #10 (status display) would otherwise design incompatible things. #8 names AG-03 as the basis for the refinement by #6; I did not review AG-03 in content, the results still need to be reconciled.
- **Alternative:** Result union `saved | cancelled | conflict | error` with handle (no path in the sandboxed renderer) and version token. Dirty computation runs in the controller via `savedRevision`, captured at call time; "saved" only with `durability: 'persisted'` and `savedRevision === revision`. The browser adapter returns at most `handed-off`. Main→renderer events `onCloseRequested`/`confirmClose`, `onMenuCommand`, `onOpenFile`, optionally `onExternalChange`. Read size limit in main.
- **Test:** Fake bridge with all four statuses: the UI shows the correct state in each case. An edit during delayed saving remains "changed". External write between opening and saving yields `conflict`, the draft remains. Closing with a dirty state or code draft shows a confirmation prompt. Browser adapter and Electron bridge fulfill the same union (type test). Electron: atomic writing with simulated abort leaves no partial file.

### CL-07 (P1) Code application only via `replace`

- **Affected types:** `ParseResult`, `ParseDiagnostic`, `ValidationIssue`, `DocumentCommand` (`replace`), `DocumentSession`.
- **Failure case:** `parseDiagram(source)` (`contracts.md:35`) has no base parameter and returns a complete `SketchDocument`; the transfer works only via `replace`. Code opened at r10, 30 s of typing, agent adds an element at r12, "Apply": `replace` deletes the agent element or is rejected, with no merge path. A `replace` from text loses `assets` (the bytes are not in the text), `componentSets`, `metadata` and the document ID. `ParseDiagnostic` has only line, column, text and severity. Semantic errors from `validateDocument` (`ValidationIssue.path`) cannot be mapped to lines; UI-R05/UI-T07 ("error location") is therefore not achievable. The error style is inconsistent (result versus `throw`).
- **Impact:** Silent loss of agent/peer elements or images; errors not localizable and not accessible. "Diagram as code" cannot be safely delivered without a merge path. Deepens C-003/DR-C01/DR-C02 with concrete API gaps; blocks #11, not #10.
- **Alternative:** `parseDiagram(source, base?)` returns a diff as commands against the base (stable IDs), executed as one transaction under `expectedRevision = baseRevision`. Parts not expressible in the syntax are taken over from the base and listed in a loss list. `ParseDiagnostic` gets code, end position and optionally `elementId`/`issuePath`. Draft state (text, `baseRevision`, last valid parse).
- **Test:** Draft at r10, agent `add` at r12, apply: agent element remains, or a structured conflict with an unchanged draft. Document with image: format → parse → apply keeps `assets` byte-identical. Dangling connector in the text yields a diagnostic with line and `elementId`. `format(parse(format(doc))) == format(doc)`. Edge cases: empty text, duplicate ID, cycle.

### CL-08 (P1) No accessible names, no reading order

- **Affected types:** `SketchElement`, `SketchAsset`, `ElementKind`, `ParseResult`.
- **Failure case:** DR-C04/UI-T15 require functional element navigation, but `SketchElement` has no label or description field (only `text?`, `metadata`, `documentationUrl`); `SketchAsset.name` is a file name. An image, freehand path, rectangle without text and a container without title are announced by VoiceOver as "Element 17". `elements` is z-order, not reading order, and `reorder` changes it. With 500 elements, "every SVG element is a tab stop" would be a keyboard trap. An alt text held only in the renderer is lost during the canvas → code → canvas roundtrip (UI-T08).
- **Impact:** Agent-generated and imported diagrams are not operable for screen readers; no text alternative path for images. A later retrofit affects codec, draw.io mapping and MCP.
- **Alternative:** Additive optional fields `label?` (accessible name, not rendered) and `description?` (`schemaVersion` stays 1), including mapping in codec, draw.io metadata and MCP. Pure function `describeElement(el, doc, locale)` with default rules (text → text; component → name plus provider; connector → "connection from X to Y"; image → `label` or asset name). Navigation model see E-08.
- **Test:** `describeElement` for all `ElementKind` in German without empty names. Number of tab stops equal at 5 and 500 elements. Codec roundtrip preserves `label`/`description`. axe-core on canvas and object list. Manual VoiceOver script (UI-T15).

### CL-09 (P1) Text, font and path metrics

- **Affected types:** `ElementStyle`, `SketchElement` (`text`, `points`, `width`, `height`).
- **Failure case:** Texts store `width/height`, which can only be determined by DOM measurement. `ElementStyle` has no `fontFamily`: on each operating system a different fallback font and a different line break apply, for peers and in the SVG export. An agent creates a text via `add` with `width: 0` (non-negative is allowed): empty hit box, connector anchor on a point, not clickable. `path.points` are element-local with no scaling rule: if resize changes only `width/height`, the points remain unscaled or are distorted.
- **Impact:** Visually divergent documents between renderer, export and peers; agent texts that cannot be selected. A later intervention is a migration (data must not be silently discarded, `architecture.md:48`).
- **Alternative:** `fontFamily` from a fixed token set with bundled fonts. Text size with explicit policy (`auto`: computed deterministically from bundled metrics, without DOM; `fixed`: the box is authoritative with clipping or wrapping). Path points normalized to [0,width]×[0,height]; resize scales points as a domain function. Minimum size of the hit box.
- **Test:** Text with `auto` yields the same box on all platforms (report as verified only on platforms actually run). Resizing a path scales the points. `add` of a text without size yields a non-empty hit box.

### CL-10 (P1) Keyboard, menu, IME and text editor session

- **Affected types:** `DesktopBridge` (no menu channel), `CommandContext`, `SketchElement.text`.
- **Failure case:** Single-key tool shortcuts violate WCAG 2.1.4 (Character Key Shortcuts, Level A) if they cannot be turned off or are not restricted to canvas focus: speech input triggers a tool change. For QWERTZ, the policy for `event.key` versus `event.code` is missing. An Electron menu with `role: 'undo'` or accelerator CmdOrCtrl+Z triggers the native text field undo instead of document undo, or doubles with the renderer `keydown`. In the text editor overlay, dead keys and IME produce composition events: Enter/Esc during `isComposing` must not commit. A Vue re-render (peer update, panel change) destroys the editor and the typed text is gone. An empty commit would create a ghost element. The Esc semantics in UI-T04 are only "context-dependent".
- **Impact:** Random tool changes, double or wrong undo, lost text input on German keyboards and IME, Level A accessibility violation.
- **Alternative:** See E-06. Text edit session as local draft (no command during input; commit as **one** command on blur, Ctrl+Enter or Esc according to policy; empty text creates no element). If a remote update changes the same element during editing, a conflict hint appears instead of a re-render (related to C-003).
- **Test:** (UI, Playwright/Electron with German layout) simulate composition (e.g. CDP `Input.imeSetComposition`); verify platform behavior per OS. Shortcuts do not fire inside the text field. Registry unit test: no duplicate binding per scope. Menu undo and keyboard undo yield exactly one document undo. Peer update during editing preserves the draft. Empty commit creates 0 elements.

### CL-11 (P1) Testability: IDs, time, number canon, limits

- **Affected types/functions:** `createDocument`, `createElement`, `serializeDocument`, `deserializeDocument`, `CommandContext`.
- **Failure case:** ID generation is unspecified and not injectable; `createDocument(title?)` has no `id` parameter. Golden fixtures (codec, draw.io, SVG) and two-revision fixtures (UI-T09) become flaky. In production, IDs must be collision-free across peers and agents (two peers with counter IDs `rect-1`), in tests deterministic. There is no clock; `CommandContext` has no timestamp (coalescing window, "last saved"). "Deterministic JSON" (`contracts.md:15`) is undefined: key order, number format (`-0`, `1e21`), record order, indentation, line ending. Snapping produces `x = 100.00000000000001`; if the codec rounds in text, UI-T08 ("no silent re-layout") fails. Limits (`contracts.md:29`) "are documented", but have no numbers; boundary tests cannot be written.
- **Impact:** Unstable fixtures, noisy Git diffs, collision risk, blocked test strategy (Codex) for S2/S3.
- **Alternative:** Factories with an optional injection point or session factory with `{ ids, now }`. Test: sequence IDs; production: collision-safe (actor-namespaced or random). Number canon (`-0` becomes `0`, fixed rounding at commit, normalized rotation). Fully defined `serializeDocument` format. Limits as exported constants with numbers (cf. AG-10).
- **Test:** serialize → deserialize → serialize is byte-identical (property). The same input sequence with sequence IDs yields byte-identical documents. Ten drags of 0.1 yield a stable coordinate. Boundary tests (n and n+1) for each limit. Two-peer ID fuzz.

### CL-12 (P2) Pointer without drag, hit zones, zoom

- **Affected types:** `Endpoint.anchor`, `SketchElement`, `validateDocument`.
- **Failure case:** Without drag, the rule is missing for which anchor results from "connect" (two elements selected); UI and agent produce different anchors. A 1 px line at 25 % zoom is 0.25 screen px and not selectable without a hit zone. Handles in document coordinates fall below the 24×24 CSS px baseline (WCAG 2.5.8) at 25 % and are huge at 400 %. Zoom limits, zoom anchor (pointer versus keyboard) and coordinate limits (`contracts.md`: "are documented") are open; float32 precision in the renderer for very large coordinates is unchecked. Freehand inherently has no non-drag alternative (WCAG 2.5.7).
- **Impact:** Unselectable lines at small zoom, non-reproducible connections, violations of the target size baseline.
- **Alternative:** Click-click gesture as an equivalent path; coordinate fields via `update`; nudge with arrow keys (1; Shift: 10) with coalescing; `autoAnchor(from, to)` (nearest edge midpoint) as a domain function; handles and hit zone as screen-space overlay (≥ 24 CSS px handle, tolerance e.g. 8 px divided by zoom); zoom clamped (define the value); freehand to be examined as a justified exception, polyline via point clicks as alternative.
- **Test:** UI-T05 (pointer-only). `autoAnchor` deterministic. Hit test of a 1 px line at 25/100/200 %. Measured handle size ≥ 24 px per zoom level. `validateDocument` rejects coordinates outside the limit in a structured way.

### CL-13 (P2) Catalog insertion without drag (before #11)

- **Affected types:** `ComponentDefinition`, `ComponentSet`, `DocumentCommand` (`set-component-sets`), `createElement`.
- **Failure case:** UI-R04 requires insertion without dragging, but there is no function from `ComponentDefinition` to `SketchElement` (`defaultWidth/Height`, `style`, `componentType`, widget defaults) and no placement rule. Open is whether `builtInComponentSets` are embedded in the document. If embedded, `set-component-sets` replaces the **entire** list (a simultaneous import by a peer or agent is lost), plus `add`: two undo steps, and the document grows by `iconSvg`. Widget values only live in `metadata` without key convention and validation. `ComponentDefinition` has only a single-language `name`/`category`: a German search ("Datenbank", "Lastverteiler") does not find English cloud names. The definition does not know its set (UI-T06 "unknown set"); duplicate `type` values across sets are not excluded.
- **Impact:** Non-atomic insertion, lost updates on sets, document bloat, practically ineffective search in the German version.
- **Alternative:** `instantiateComponent(def, at)` in the catalog module; store only referenced definitions or set ID plus version; merge command instead of full replacement in a batch with `add` (CL-01); widget values under namespace `widget.<key>` with validation; `aliases?`/`description?` for search; validate uniqueness of `type`.
- **Test:** Insertion via keyboard (Enter in the result list) yields 1 undo step. Two simultaneous set imports lose nothing. Search "Datenbank" matches via `aliases`. A document with a built-in component validates without manual set management. UI-T06 with zero results.

### CL-14 (P2) Panel, viewport and focus behavior; scope of #10

- **Affected types:** `DocumentSession`, `CommandContext`. Viewport and selection deliberately do not belong to the document.
- **Failure case:** UI-R10 defines neither a minimum window size (Electron `minWidth/minHeight` is at #8 without contract) nor overlay versus push behavior. A push panel changes the canvas width; without anchoring the pan offset to a stable center, the content shifts, and UI-T03 ("opening a panel does not shift document coordinates") fails. If an agent adds an element at x = 40,000, it lies outside the visible area; UI-R09 forbids auto-pan, the user sees no change. If an agent or peer deletes the focused or selected element, focus is lost (`document.body`); screen reader users lose their position. #10 (8 SP planned) is supposed, according to the matrix, to deliver drawing, pan/zoom, selection, resize, undo/redo, properties, save/open, keyboard and element navigation.
- **Impact:** Apparently empty drawing surface despite content, agent changes that cannot be found, focus loss, unplannable scope, and the risk of postponing keyboard and screen reader parity to "later".
- **Alternative:** Decisions E-03, E-13 and the scope cut in section 6.
- **Test:** UI-T01/T03 at 1280×800 and 960×640: opening and closing the panel changes the document-to-screen mapping of a selected element by at most 0.5 px (tolerance is my proposal). Agent `add` outside the visible area yields a hint; the viewport remains unchanged, "Show" centers. Deletion of the focused element by a peer yields a deterministic `document.activeElement` plus an announcement.

## 4. Contract decisions for Codex

Ordered by urgency. "Gate" means: without the decision I do not start the named work.

| ID | Decision | Concerns | Gate |
| --- | --- | --- | --- |
| D-01 | Transaction unit (batch command or multi-function), exactly one revision jump, result union (`stale-revision`/`validation`), preview without revision, `expectedRevision` per `source` (mandatory field in `CommandContext`, optional if applicable) | CL-01 | Before parallel start of #9/#10 |
| D-02 | Controller/session interface (dispatch, undo, redo, canUndo, canRedo, subscribe) in `contracts.md`; responsibility (#9 names undo/redo); in-memory reference implementation from Antigravity as test fixture | CL-01 | Slice A |
| D-03 | Coordinate model (children relative or absolute), rotation (unit, pivot), `anchor` reference frame, flip normalization, connector geometry derived or stored | CL-02 | Slice A (move/resize), slice B |
| D-04 | Undo scope (per actor or global), resolution of the contradiction between UI-R09 and `architecture.md:68`, inverse mechanism | CL-03 | Before completion of #9, at the latest before S3 |
| D-05 | Patch semantics (`Partial<ElementStyle>`, `null` deletion marker, kind field matrix, duplicates, empty patch); `delete` cascade (one rule, idempotency, assets); `reorder` relative or fractional index | CL-04, CL-05 | Before completion of #9; slice B |
| D-06 | `DesktopBridge`: result union, handle plus version token, main→renderer events, `savedRevision` dirty rule, semantics of the browser adapter (`handed-off`); reconciliation with AG-03 | CL-06 | Before #8 persistence and #10 status display |
| D-07 | `label?`/`description?` additive in the model (`schemaVersion` stays 1), mapping in codec/draw.io/MCP; reading order independent of z-order | CL-08 | Before #9 schema freeze |
| D-08 | `fontFamily` tokens, `textFit` policy (domain or renderer writes the size), path scaling on resize, minimum hit box | CL-09 | Slice A (text), slice B (path) |
| D-09 | ID/clock injection, number canon, complete `serializeDocument` format, numeric values of all limits, zoom and coordinate limits | CL-11, CL-12 | Tests of slice A |
| D-10 | Is there a native menu, and who executes accelerators (proposal: main sends event, renderer executes)? | CL-10 | Slice 0 (shortcut registry) |
| D-11 | Code application via diff against base revision, draft type, extension of `ParseDiagnostic`, uniform error style | CL-07 | Before #11 |
| D-12 | Catalog: embedded or referenced, merge command, widget namespace, `aliases` | CL-13 | Before #11 |
| D-13 | Dependency contradiction: ledger and #10 list `dependencies [5, 8, 9]`, `sprints.md` runs S1 in parallel with "contracts from S0". Proposal: slice 0 starts independently, slice A only after D-01/D-02/D-03 and `src/domain/index.ts` | CL-14 | Planning of #10 |
| D-14 | Cut of #10 into linked subtasks (slices 0/A/B/C) and re-estimation of story points (8 SP is a planning estimate per the ledger; in my assessment, not measured, it covers slice 0 and A rather than everything) | CL-14 | Planning of #10 |
| D-15 | Test environment: component/focus/A11y tests in the browser (`tests/ui`) instead of jsdom, and inclusion of an accessibility dependency (e.g. `@axe-core/playwright`) in `package.json` by #8/Codex. `vitest.config.ts` stays `node`. | CL-08, CL-10, CL-14 | Slice 0 (UI tests) |

## 5. UI decisions (Claude Code, frontend responsibility)

Direction A remains the only basic structure; B (catalog on the left) and C (code alongside) are states of the same surface, not a second theme. The decisions are my design decisions within the architecture. For shared contracts to be changed, I refer to section 4. According to #5, Excalidraw, Azure Diagrams and diagrams.net are only observed references and supply no brand, color or handwriting.

| ID | Decision | Rationale |
| --- | --- | --- |
| E-01 | One free canvas fills the window. Everything else floats above it or opens on request. | User requirement "very simple like Excalidraw", UI-R01; small permanent surface |
| E-02 | Toolbar top center (floating). Zoom and undo/redo bottom left. Title and save status top left. File menu (open, save) top left next to the title. Properties as a floating panel on the left when a selection or an active drawing tool exists. A single drawer on the right ("Objects"; in #11 additionally catalog and code). | Spatially separate tools and document actions (#5, Excalidraw L); stable locations lower the learning effort |
| E-03 | **Panels and drawers are always overlays, never push.** At most one drawer at a time. Panel changes never change the canvas transformation. | Fulfills UI-T03 and structurally resolves CL-14(a); prevents DR-C05 (competing panels). Cost: overlap, therefore Esc closes the drawer, focus returns to the trigger, panel width is a token with an upper bound below full window width. |
| E-04 | Tested window sizes 1280×800 and 960×640 (UI-T01). **Proposal to Codex/#8:** do not set `minWidth/minHeight` below 800×560. The value is not substantiated and must be checked in slice C. | CL-14; UI-R10 requires a defined lower bound |
| E-05 | Visible tools in #10: selection, hand, rectangle, ellipse, diamond, connection, freehand, text, image, container. All directly in the bar, no overflow menu. German label as accessible name; tooltip with shortcut; active tool visible and programmatically marked (`aria-pressed`). The bar is **one** tab stop (roving tabindex, arrow keys). `component` comes with #11. | UI-R02; ten targets should arithmetically fit at 960 px (width not measured, to be checked in slice 0); fewer tab stops |
| E-06 | Central shortcut registry (id, `key` or `code`, scope `global`/`canvas`/`text`, German label). With modifier (undo, redo, save, open, zoom): global. Single-key tool shortcuts only with canvas focus and can be turned off in settings. `event.key` for mnemonic, `event.code` for positional shortcuts. Proposed assignment (not compared with Excalidraw, whose assignment is not documented): V selection, H hand, R rectangle, E ellipse, D diamond, L connection, P freehand, T text, B image, C container. | WCAG 2.1.4; CL-10; German keyboard |
| E-07 | Pointer alternatives to drag: click-click for connection and line, numeric fields (x, y, width, height, rotation) in the properties panel, arrow-key nudge, "Connect" action when two elements are selected. Freehand remains drag; to be examined as a justified exception. | UI-T05; CL-12 |
| E-08 | Screen reader/keyboard model: canvas = **one** tab stop, arrow keys move spatially or from container to child. The primary screen reader path is the "Objects" list in the drawer (`role=tree`, container hierarchy). Status messages via `aria-live=polite`, never per pointer move. | DR-C04, CL-08. This is a design hypothesis; VoiceOver behavior is not tested (UI-T15). |
| E-09 | Save status as text next to the title: "Nicht gespeichert" (not saved), "Speichert …" (saving), "Gespeichert" (saved), "Speichern fehlgeschlagen" (save failed); in browser mode at most "Als Download übergeben" (handed over as download). Display exclusively from the save result (CL-06), never color alone. | UI-R06, DR-C06 |
| E-10 | Tokens as roles (`surface.canvas`, `surface.panel`, `text.primary`, `text.muted`, `border.default`, `focus.ring`, `selection`, `status.error`, `control.size`, `space.*`, `panel.width`). Light is the default, dark is supported (a dark default is not confirmed per #5). One functional accent, not a brand color. Focus ring visible with spacing; selection = frame plus handles, not color alone; error = icon plus text. I will fix concrete color values in #10 and report contrasts there **measured**; the target is the WCAG standard thresholds of 4.5:1 for text and 3:1 for controls (not checked in this session). | #5 "Typography, tokens and motion"; UI-T14 |
| E-11 | All UI texts in one typed German message module (no i18n library in S1). Components use only keys. | Long German labels testable (UI-T14); no later text rework |
| E-12 | Empty state: short hint, "Datei öffnen" (open file), "Tastaturhilfe" (keyboard help). No entry for non-functional areas ("Zusammenarbeiten" (collaboration), catalog, code become visible only with #14/#11). | UI-R01; acceptance criterion of #10 "no mere static mockup implementation" |
| E-13 | Agent/peer changes outside the visible area: non-focus-stealing hint "N Änderungen von Agent/Peer" (N changes from agent/peer) with "Anzeigen" (show) and "Alles anzeigen"/"Zur Auswahl" (show all / to selection); **no** auto-pan. If a foreign change deletes the focused element, focus moves deterministically to the canvas container, with an announcement. Viewport and selection are local UI state, not in the document. | UI-R09; CL-14 |
| E-14 | Motion only as short functional transitions; `prefers-reduced-motion` is respected. | #5 |

## 6. Limited implementation plan for #10

**Frame (status of this session):** #10 "S1: Minimalist infinite whiteboard" (labels `ui`, `testing`), owner Claude Code, 8 SP as planning estimate, dependencies #5, #8, #9. The repository state changed during this run. At my first check there was no build or test configuration. At completion #8 (run `antigravity-setup-001`) had created root configuration: `package.json`, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `index.html`, `scripts/`, `.github/` and `docs/setup.md`. Still missing are `node_modules` (the lockfile is generated per `docs/setup.md` by Codex via `npm install`), `src/renderer/`, `tests/`, `electron/` and `src/domain/index.ts`; `src/` contains only `src/domain/types.ts`. #8 is in progress, #9 is planned. I have not executed any command from the scaffold.

**Findings from the scaffold that determine the plan (read only):**

- `index.html` loads `/src/renderer/main.ts`, and `scripts/verify-entrypoints.mjs` aborts `dev:browser`, `build:renderer` and `typecheck` if this file is missing. The path is therefore already a contract; slice 0 delivers exactly this file.
- `tsconfig.app.json` sets `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax` and `types: []`. Type imports need `import type`; Node globals are not allowed in the renderer.
- `vitest.config.ts` runs with `environment: 'node'`, only searches `tests/unit/**` and has `passWithNoTests: false`. Neither `@vue/test-utils` nor jsdom/happy-dom nor an accessibility check is in the dependencies.
- `playwright.config.ts` has the project `ui` (`tests/ui`, viewport 1280×800, `baseURL` `127.0.0.1:5173`). I set 960×640 in the test itself.
- The CSP in `index.html` allows `style-src 'self' 'unsafe-inline'`; for Vue styles this is uncritical.

**Rules (against silent inventions):**

1. Only what `contracts.md` explicitly names is imported. `src/domain/index.ts` does **not** exist; until #9 delivers it, I use exclusively `import type` from `src/domain/types.ts`.
2. Every missing function (session, batch, undo, `autoAnchor`, `instantiateComponent` …) remains listed as an open dependency. I do not re-implement it in the renderer. Test doubles live only under `tests/`, are named as doubles and are not reported as domain behavior.
3. The renderer uses no Node or Electron APIs; access goes only via `DesktopBridge`/`window.sketchdraw` or the browser adapter.
4. Only the scripts from `package.json` apply (present according to the file, **not executed**, require `npm install`): `npm run test:unit`, `npm run test:ui`, `npm run typecheck`, `npm run dev:browser`. Test distribution: **unit (`vitest`, environment `node`)** only for pure TypeScript logic (viewport mathematics, registry, gesture→command mapping, message module). **Component, focus, keyboard and accessibility behavior as Playwright UI tests in a real browser (`tests/ui`)**, because jsdom does not faithfully represent layout, hit testing or focus behavior. Therefore I need neither jsdom nor Vue Test Utils. For automated accessibility checks a dependency is missing (e.g. `@axe-core/playwright`); its inclusion in `package.json` lies with #8/Codex (D-15).

| Slice | Content | Gate | Unit acceptance | UI acceptance |
| --- | --- | --- | --- | --- |
| **0 Foundation** | `src/renderer/` structure; token CSS and light/dark; German message module; pure viewport mathematics (`screen↔doc`, zoom around an anchor point, pan, clamping); shortcut registry; app shell; toolbar (roving tabindex); zoom bar; title/status area; overlay drawer host; empty state; focus helpers | Scaffold from #8 with `npm install` (Codex); no domain export needed; D-10 for the menu question; D-15 for the A11y dependency | **Unit:** round trip `doc→screen→doc` at 25/100/200 %. Zoom keeps the document point under the pointer fixed. Drawer state does not change the transformation. Registry without duplicate binding per scope. Message module without missing keys. | **UI (Playwright):** toolbar with names, `aria-pressed`, arrow keys, focus and exactly one tab stop. UI-T01 (1280×800 and 960×640: start drawing without dialog, tools reachable). UI-T04 (toolbar/drawer keyboard-only, partial). UI-T14 (light/dark, 200 % UI zoom, long labels, partial). Opening/closing the panel does not shift the transformation. |
| **A Core** | `rectangle`, `ellipse`, `diamond`, `text`; selection (click, frame), move, resize, delete; undo/redo operation exclusively via the session API; save/open via `DesktopBridge`/browser adapter with status display; minimal properties panel; text edit session | D-01, D-02, D-03, D-06, D-08 (text), D-09; `src/domain/index.ts` from #9; preload/bridge from #8 | Gestures → commands (controller side). Drag = 1 transaction, preview = 0 revisions. Resize without negative width. Hit test (also rotated). Text edit: empty = no element; peer update preserves the draft. Status display from all four save results. | UI-T02 (four element kinds); UI-T03 (25/100/200 %); first integration case from `contracts.md` point 5: the same actions via UI, actual document content is checked |
| **B Remaining element kinds** | `path` (freehand), `image` (asset validation via the domain), `connector` (click-click, auto anchor), `container` (grouping as batch); numeric properties; nudge; z-order | D-03, D-05, D-07, D-08 (path), `autoAnchor` if decided | Grouping = 1 undo step. Connector follows the moved target; `delete` according to the decided rule. Path resize scales points. Nudge coalescing. Hit tolerance at 25/100/200 %. | UI-T02 complete (eight element kinds); UI-T05 (pointer-only: insert, move, size, connect); save → open → same semantics |
| **C Accessibility and window** | "Objects" list (`role=tree`), spatial arrow navigation, focus rule after foreign deletion, "N changes" hint, small windows, dark, 200 % zoom, contrast measurement | D-04 (foreign changes), D-07 | `describeElement` for all kinds delivered in #10 (if decided). Focus rule (with test double for foreign commit). Number of tab stops equal at 5 and 500 elements. | UI-T04 complete; UI-T14 complete (measured contrasts); UI-T15 (VoiceOver on macOS; other platforms only reported as verified if actually run) |

Assignment of the "Unit" column: it describes pure logic. Everything involving focus, keyboard, layout or hit testing (text edit session, tab stops, focus rule, handle sizes) runs as a Playwright UI test in the browser (D-15), even where it is listed there.

**Non-goals for #10:** catalog and element kind `component` (#11), code panel and parser (#11), import/export (#12), agent UI (#13), pairing and presence (#14). No placeholder controls are created for these.

**Mapping to the acceptance matrix (`sprints.md`):** "Free drawing, text, images, shapes, connector, container" (UI part, slices A and B); "Pan/zoom, selection, resize, undo/redo" (A); "Simple accessible design" (0 and C). Acceptance of #10 is done per slice with its own evidence. A green smoke test does not replace a capability check (`sprints.md`, definition of done).

**Reporting duty per slice:** command, result (passed/failed/not run with reason), environment and platform, revision and artifacts as an issue comment according to `AGENTS.md`. Codex remains responsible for overall status, ledger and graph. This plan starts nothing and changes no tickets.

## 7. Files read, checks run and not run

**Read in full:** `AGENTS.md`, `CLAUDE.md`, `docs/design-research.md`, `docs/architecture.md`, `docs/contracts.md`, `docs/sprints.md`, `docs/concerns.md`, `src/domain/types.ts`.
**Partially or specifically read:** `agent-state/work-ledger.json` (only the entry for #10, via script); GitHub issues #8, #9 and #10 (read-only via `gh issue view`; titles, labels, description); headings of `docs/reviews/antigravity-architecture.md` (for matching the AG IDs, content not reviewed); after creation by #8, read-only: `package.json` (scripts, dependency names), `tsconfig.app.json`, `index.html`, `vitest.config.ts`, `playwright.config.ts`, head of `scripts/verify-entrypoints.mjs` and the first 60 lines of `docs/setup.md`. Intermediate results of the two reviewers (`UI-C01` to `UI-C08`, `CB-01` to `CB-08`), who themselves read the same mandatory files and queried Graphify (according to their notes; the graph contains only documentation and ticket nodes, no type nodes).
**Not read:** `docs/graphify-traceability.md`, `docs/research/2026-10-17/*` (screenshots and evidence index), `docs/reviews/graphify-validation.md`, the content of the Antigravity report, tickets #7 and #11 to #15.

**Executed:**

- `graphify query "Canvas Code Vertrag Undo Geometrie Peer Agent Konflikte"` (returned document nodes such as "Canvas und Text" and "Abnahmematrix") and `graphify explain "#10"` (returned no #10 node, but the UI research evidence index; the ticket data therefore come from the ledger and GitHub). Both without write access.
- `claude --version` (2.1.185); inspection of journal and transcripts of both workflow runs (model fields, abort marker, result entries).
- Two reviewers in workflow `wf_74e45947-629`, both `claude-sonnet-5-5` (section 2).
- Content check of this document after writing: see the "Format/content check" line below.

**Not executed:**

- No product tests: there is no renderer, domain or Electron code and no test file. Neither `npm install`, `npm run typecheck`, `test:unit`, `test:ui` nor any other script from the scaffold of #8 was run (`node_modules` is missing; the scripts are not part of my assignment). No UI, keyboard, focus, contrast, zoom or screen reader checks, no platform checks (Windows/Linux/macOS), no IME or German keyboard tests, no peer, MCP or persistence tests.
- All tests named in section 3 are **proposed** and not executed.
- From knowledge, not verified in this session: relative child coordinates in draw.io/mxGraph (CL-02); fractional indexing in Excalidraw (CL-05); WCAG 2.1.4 (CL-10) as well as the thresholds 4.5:1 and 3:1 (E-10). `design-research.md` links WCAG 2.5.7 and 2.5.8 (Dragging Movements, Target Size Minimum), but not 2.1.4; I did not fetch the pages there.
- Not verified: VoiceOver behavior for the draft in E-08; float32 precision of the SVG renderer (CL-12).
- The effort values from section 2 come from the workflow message; costs and main-session tokens are unknown.

**Format/content check of this document (by script, passed):** 282 lines, no trailing spaces, no tabs, file ends with a line break; all table rows have the same number of columns per table; 14 concern sections (2× P0, 9× P1, 3× P2) match the overview table and contain all mandatory fields (types, failure case, impact, alternative, test); D-01 to D-15 and E-01 to E-14 complete. All named repository paths exist, except `src/domain/index.ts` and `src/renderer/`, which are explicitly named in section 6 as not present. This is a form and reference check, not a content approval of the findings; I compared the line references (`contracts.md:19` etc.) against the file state read while writing, but did not re-check them mechanically.

## 8. Feedback to Codex

- **Result:** 14 prioritized concerns (2× P0, 9× P1, 3× P2); takeover into `docs/concerns.md` with own ID assignment requested. The comparison with AG-01, AG-02, AG-03, AG-05, AG-06 and AG-10 is open, because I did not review Antigravity's content; please record disagreement or overlap there.
- **To decide:** D-01 to D-15 (section 4). Urgent are D-01, D-02, D-03 and D-06, because they block slice A of #10 and the persistence in #8.
- **Startable after release by Codex:** slice 0 of #10, once `npm install` has run (Codex per `docs/setup.md`) and D-15 is decided. I do not start it without an assignment.
- **Observation outside my scope (not checked, only read):** the static CSP in `index.html` permanently contains `connect-src ws://127.0.0.1:5173 http://127.0.0.1:5173` and `style-src 'unsafe-inline'`. I did not investigate whether the production build deviates from this; responsibility #8/Antigravity, assessment Codex.
- **On C-007:** see section 2; effect of `--settings` and `--effort xhigh` is unconfirmed.
- **No changes** to ledger, graph, tickets, branches or other files by this run.
