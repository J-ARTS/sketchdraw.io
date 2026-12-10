# Shared contracts: S1 v2

Issue [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6). Definitions: `src/domain/types.ts`. After Antigravity review AG-01–AG-10, this file fixes the shared language for S1. A runtime is not yet proven by this. Claude concerns CL-01–CL-14 have been decided against v2 in the concern register.

## Exports

Antigravity implements a stable entry point `src/domain/index.ts`:

```ts
export * from './types';
export function createDocument(title?: string): SketchDocument;
export function createElement(kind: ElementKind, overrides?: Partial<SketchElement>): SketchElement;
export function validateDocument(input: unknown): SketchDocument; // throws structured validation error
export function applyCommand(document: SketchDocument, command: DocumentCommand): SketchDocument;
export function serializeDocument(document: SketchDocument): string; // deterministic JSON
export function deserializeDocument(text: string): SketchDocument; // size/schema validation
export function createController(document: SketchDocument, initialRevision?: number): DocumentController;
export class DomainValidationError extends Error { readonly issues: ValidationIssue[] }
export class DomainConflictError extends Error { readonly code: string; readonly currentRevision?: number }
export const DOMAIN_LIMITS: Readonly<Record<string, number>>;
```

`applyCommand` does not mutate its input document. IDs remain stable. Updates of an unknown ID are errors. `delete` removes selected elements and their container descendants; affected connectors lose deleted references and keep their last visible endpoints in `points`. Connectors are not deleted automatically. Before detaching, the transformed anchor points are calculated. No dangling references. `reorder` expects a complete permutation of existing IDs. `replace` is fully validated, including asset and component references. Protection against `__proto__`/prototype-pollution keys belongs to input validation.

Frontend: `src/renderer/` imports only this entry point and the separate adapters. The revision is kept in the session/controller layer and is not changed in every persistent document. Undo/redo works on completed command transactions; pointer-move previews do not create a history entry per pixel.

## Geometry and validation

- Coordinates and rotations are finite. Width/height are not negative; permitted upper bounds are documented and tested.
- `points` are relative to the element; `anchor` is normalized in the range 0–1.
- Container references are acyclic; connectors reference existing elements.
- IDs are not empty, unique, stable and within documented length limits.
- Element count, text length, JSON size, assets and XML decompression have explicit limits and understandable errors.
- Imports, peer and MCP data are untrusted, even when TypeScript types match.
- HTML in text is displayed as text. Documentation links support only explicitly permitted protocols, not `javascript:`/`file:`.

### Binding S1 decisions from the review

- `x/y` are absolute document coordinates, also with `parentId`. `points` are element-local. Rotation is clockwise around the element center; connector anchors are resolved with the same transformation. Containers have rotation 0. A container move shifts all descendants exactly once by the same delta; a size change alters only the container boundary. Reparenting alone changes no geometry. Joint moving of container and descendants must not apply their movement twice; the caller therefore passes only the topmost selected elements.
- `ElementPatch`: `null` removes optional fields, `style` is merged field by field, `metadata` key by key (`null` removes the key; `metadata: null` removes the entire field). Unknown fields and non-JSON-capable values are errors. `id/kind` remain immutable.
- Each connector has at least two `points`. Bound endpoints are calculated from target geometry and anchor; the stored endpoints serve as lossless fallback when detaching. The domain also updates affected endpoints on target movement, target rotation and cascading deletion. `points` of a connector must therefore not be set to `null`.
- `batch` executes a limited number of commands sequentially and adopts the result only on complete success. Partial commands must produce valid intermediate states. Several related new elements can be referenced in one `add`. A batch is one revision and one undo unit; at most 1,000 partial commands, at most 4 batch levels.
- `replace` requires the same document ID and rejects a deviating ID as a validation error; opening another document creates a new controller. Orphaned assets initially remain and are subject to the overall limit; automatic asset cleanup is not mixed with a normal delete. A later explicit compaction must respect history/export references. Document metadata is changed key by key via `set-metadata`.

### Controller, revisions and history

`createController(document, initialRevision = 0)` is the shared entry point for the UI and later adapters. The controller validates its initial state and returns a detached or deeply frozen snapshot via `getSnapshot`. `dispatch` requires `actorId` and the current `expectedRevision` for every source; deviations throw `DomainConflictError` with `code: 'REVISION_CONFLICT'` and `currentRevision`. Errors change neither state, revision nor history. A successful command/batch with a semantic change increases the revision exactly once and notifies subscribers only after the commit; subscriber errors do not roll back the commit.

Undo/redo is maintained per `actorId` and applies a new validated transaction to the current state. It must not place an old overall snapshot over foreign changes. The implementer stores the affected fields/objects with their before/after values and checks before inversion whether these values still fit. Uninvolved elements and fields remain intact. If an affected field, a dependency or a not safely reconstructible order has changed in the meantime, undo is rejected with `HISTORY_CONFLICT` and changes nothing. This conservative rejection is permissible; a silent overwrite or partial undo is not. `getHistoryState(actorId)` returns availability and the conflict reason for this. The UI calls undo with its local actor ID; agent/peer changes are separate actors.

Mandatory cases: local position change → foreign element added → local undo keeps the foreign element; local position change → foreign change of the same position → undo conflict without data loss; batch error without partial change; one drag produces only one history entry. Snapshots may structurally share asset strings; UI pointer previews do not belong in the history.

### Shared limits and errors

`DOMAIN_LIMITS` exports these initial safety limits (no performance promise): `MAX_DOCUMENT_JSON_BYTES = 32 * 1024 * 1024`, `MAX_ELEMENTS = 10_000`, `MAX_CONTAINER_DEPTH = 32`, `MAX_ID_LENGTH = 128`, `MAX_TEXT_LENGTH = 50_000`, `MAX_POINTS_PER_ELEMENT = 10_000`, `MAX_ASSET_BYTES = 8 * 1024 * 1024`, `MAX_TOTAL_ASSET_BYTES = 20 * 1024 * 1024`, `MAX_COORDINATE_ABS = 1_000_000`, `MAX_DIMENSION = 1_000_000`, `MAX_BATCH_COMMANDS = 1_000`, `MAX_BATCH_DEPTH = 4`. Byte limits refer to UTF-8 or decoded asset bytes, not string characters. IDs are non-empty and use ASCII `A–Z a–z 0–9 . _ : -`.

`DomainValidationError.issues` is stably typed. `__proto__`, `constructor` and `prototype` are rejected in input records; likewise unknown fields, non-finite numbers, cyclic JS inputs and invalid references. Asset prefix, Base64, actual PNG/JPEG/WebP signature and size limit must match. Links are exclusively absolute `https:`/`http:` URLs. Parser errors are kept separate from revision/history conflicts when handed to the UI.

### File access and storage state

The new `DesktopBridge` types use exclusively opaque `handleId`s assigned by the main process. `openDocument` returns content and a `versionToken`; `save` requires a handle and expected token. Before the atomic write, the current file content is compared with this version. Unknown handles, wrong senders or free paths from renderer messages are errors. On external change, `conflict` is returned and nothing is overwritten. `save-as` always uses a native dialog. Cancellation, I/O error and success are separate results.

Concurrent save calls for the same handle are serialized in the main process. Atomic rename protects against half files, but alone offers no atomic compare-and-swap against foreign processes; this residual limit is documented and checked again immediately before the rename. Browser downloads yield `download-initiated`, never a claimed native save success. Only `saved` with a new file version may let the UI show a confirmed save. Changes during a running save remain marked as unsaved, even if the earlier revision was saved successfully.

## Schema v2: pages

Since ADR 0006 (`docs/decisions/0006-multi-page-schema-v2.md`), `SketchDocument` has `schemaVersion: 2`, `pages: SketchPage[]` (1–100, `{ id, name }`), and each element carries `pageId`. The flat element list is canonically grouped by page. `parentId` and connector endpoints must not leave the page. Commands: `add` (with optional `pageId`), `add-page`, `rename-page`, `delete-page`, `reorder-pages`; `reorder` permutes the elements of exactly one page. v1 documents are migrated to one page on load; v2 is always saved.

## Adapter

`src/codec/index.ts`: `parseDiagram(source: string, contextDocument?: SketchDocument): ParseResult`, `formatDiagram(doc: SketchDocument): string`. In the editor the context supplies document ID, assets and component sets; the syntax must explicitly name referenced resources. Missing resources without context are structured errors, not silent removal. A code draft carries `baseRevision`; with a deviating session revision it is kept and not applied automatically.

`src/catalog/index.ts`: `builtInComponentSets: ComponentSet[]`, validated import of own sets. Types are provider-namespaced, e.g. `aws.compute.instance`, without pretending a larger official library coverage.

`src/interop/index.ts`: `importDrawio(xml: string): ImportResult`, `exportDrawio(doc): string`, `importSvg(svg: string): ImportResult`, `exportSvg(doc): string`. Supported and unsupported properties are documented in the loss report.

`window.sketchdraw` implements `DesktopBridge` in Electron. In browser test mode there is an explicit adapter for local downloads/file selection; no fabricated native file tests.

Protocol contracts for MCP and P2P are supplemented after the independent Antigravity report. Until then, no unvalidated messages are written directly into the canonical document. This open decision does not block engine/canvas work.

## First executable integration case

1. Create a document and add a rectangle, text and connector.
2. Validate the connector reference and geometry.
3. Move a command transaction, undo, redo.
4. Save, open, check equality of semantics.
5. Carry out the same actions via the UI and check the actual document content.

Implementers should report any contract that prevents their correct implementation as a concrete concern. Codex decides on the change, documents it and informs both sides before parallel work continues.

## Additions after Claude review (CL-01–CL-14)

The two actual Sonnet 5.5 reviewers examined the earlier v1 state. Their concerns are reconciled against v2; source report: `docs/reviews/claude-architecture.md`.

- Semantic no-ops change neither revision nor history and notify no subscribers. Duplicate IDs within `changes` or `delete.ids` are errors; unknown delete IDs are rejected. Network duplicates are handled in the protocol by command ID. `reorder` remains for S1 a complete permutation under CAS; with a stale basis an explainable conflict occurs. Siblings need not lie directly behind the parent in the flat Z list.
- `label` and `description` are optional accessible properties of all elements and part of the persistent semantics. `assetId` is only permitted for image, `componentType` only for component, `from/to` only for connector and `points` only for path/connector. Text and metadata may also label shapes. The renderer offers an element list and a limited focus access to the canvas instead of thousands of tab stops.
- `fontFamily` uses the tokens sans/mono, default sans. The renderer bundles the open fonts actually used, with license evidence. Text boxes are explicit persistent geometry, not automatic platform-dependent DOM reflow of the model. Text, images, containers, components and filled shapes require positive dimensions; path/connector may have 0 on one axis. A text factory default must be directly selectable. When resizing a path, the renderer scales points and box in one atomic change. Dragging across an opposite edge is normalized to positive dimensions; mirroring as a persistent property is initially not planned.
- Pointer previews and text/IME drafts remain local. The UI remembers the base revision and the affected values. After a foreign change, the UI may transfer a gesture to the current revision only if the affected values are unchanged; otherwise it keeps the draft and shows a conflict. Enter/Escape during IME composition trigger no document commit. Empty new texts create no element. Single-key shortcuts apply only with canvas focus; input fields keep native text undo. Key presses of the same held nudge gesture are bundled in the renderer, without a clock requirement in the domain.
- Menu and keyboard actions each use one execution path. `onMenuCommand` forwards native menu actions to the renderer; its focus decides between text input and document action. Before the window closes, main sends a one-time requestId via `onCloseRequested`. The renderer checks document and code/text drafts, offers save/discard/cancel and replies via `respondToClose`. Main accepts only its own pending ID from the admitted sender. A missing response does not close silently. Browser mode uses beforeunload according to its platform limits.
- Initial window 1280×800, checked minimum 960×640; panels below sufficient width as overlay. Zoom 10–400 %, UI targets/hit zones remain usable in screen pixels. "Show all" and "Select" are explicit actions. External changes do not move the viewport automatically; after an external deletion the canvas/list focus receives a defined next position.
- `ParseDiagnostic` has a stable code, optional end range and element/issue reference. The parser implementation assigns semantic errors to the declaration line. The parser delivers results; the domain throws typed errors. These deliberately separate API styles remain, instead of converting all callers at once.
- Deterministic JSON: recursively sorted object keys, preserved array order, two spaces, LF and a trailing line break. JSON numbers remain in their lossless JavaScript representation; -0 becomes 0. No blanket rounding of stored geometry; display may round. `serialize(deserialize(serialize(doc)))` is byte-identical. Tests set element IDs via overrides and a document ID before controller creation; the domain has no time-dependent coalescing logic.
- Catalog instantiation, aliases, widget namespace and deduplicated set adoption belong to #11. Before S2, `instantiateComponent` is fixed jointly; #10 invents no preliminary exports. All nine element kinds are supported by the domain. The eight free whiteboard kinds and accessible basic operation belong to the S1 UI; the component catalog and instantiation follow in #11; the planned 8 story points are a variable estimate, not a scope limit.

## AWS group frames (#143)

The AWS library contains under "Groups" the 20 groups of the draw.io palette "AWS / Groups". There is no new element kind and no schema change: a group is a `container` element whose metadata key `sketchdraw.group` names the group ID (`aws.group.vpc`, `aws.group.region`, `aws.group.private-subnet` etc.; the list is in `src/catalog/aws-groups.ts`). Frame color, fill, line style, text color and font size remain in the normal `style`; an older app without the registry therefore shows the group as a framed container without a header icon. Unknown group IDs behave like an ordinary container.

- **Presentation (draw.io `mxgraph.aws4.group`):** header tile `25 × font size/12` at top left in the frame color with white symbol, label with indent `32 × font size/12`; Auto Scaling group centers tile and label, Availability Zone, Security group and the two Generic groups are simple frames with centered label at the top. Line width 0 omits the frame (Private/Public subnet, Generic group filled); the tile keeps the frame color. Dashed frames use the pattern `3 3` (multiplied by line width). New groups have font size 16 and 360 × 320 units; the header sizes scale with the font size.
- **Clicking:** groups without fill are hittable only on frame, header tile and label (draw.io `pointerEvents=0`); a click inside selects the element beneath or starts multi-selection. Filled groups are hittable everywhere.
- **Container behavior for all containers:** dropping an element from the library or dragging it with the mouse makes it a child of the topmost container under the pointer (`parentId`); dragging onto free space releases it. While dragging, the canvas shows the container as drop target. The new child is raised in Z order above the container. Keyboard movement, connectors and frames do not change their membership; a click without dragging does not either. Moving the container moves the children; resizing does not (see above).
- **Agents:** `add` with `kind: container`, `metadata: { "sketchdraw.group": "<id>" }` and the group style creates the same group; catalog instantiation (`instantiateComponent`) does this for the library entries.
- **Interop:** see `docs/contracts-interop.md` (draw.io `mxgraph.aws4.group`, SVG header tile).
- **Source of the symbols:** The white symbols come from the AWS architecture symbols of the catalog (group icons; Elastic Beanstalk, Step Functions and IoT Greengrass from the service symbols). `node scripts/generate-aws-group-glyphs.mjs` regenerates `src/catalog/aws-group-glyphs.ts`.
