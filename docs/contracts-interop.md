# Interoperability Contract: draw.io, SVG and Mermaid Flowcharts

Status: 17.10.2026. **Approved by Codex for the pure interop adapter task; still no implementation or compatibility proof.** Architecture [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6), implementation [#12](https://github.com/J-ARTS/de.sketchdraw.io/issues/12), acceptance [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15). Antigravity implements `src/interop/`, Claude Code the operation, and Codex is responsible for the contract reconciliation and independent checks.

Addendum of 11.11.2026 to [#153](https://github.com/J-ARTS/de.sketchdraw.io/issues/153): the API and the Mermaid section describe the current implementation in `src/interop/mermaid.ts`, including file/text input and the limited flowchart export. The approval above and section 9 document the historical S3 task; current test evidence is in the respective issue. This addendum is not proof of complete Mermaid compatibility or identical rendering in foreign renderers. The draw.io corrections [#154](https://github.com/J-ARTS/de.sketchdraw.io/issues/154), [#155](https://github.com/J-ARTS/de.sketchdraw.io/issues/155), [#156](https://github.com/J-ARTS/de.sketchdraw.io/issues/156) and [#157](https://github.com/J-ARTS/de.sketchdraw.io/issues/157) are taken into account below.

Foundations are [S1](contracts.md), [S2](contracts-s2.md), [Schema 1](../src/domain/types.ts), [Architecture](architecture.md) and concerns C-004/DR-C07 as well as AG-01/02/06/10. This draft extends public adapter functions, **but does not change any persistent Schema 1 types**. "Lossless" below expressly denotes an own, unchanged round trip or the supported subset of the foreign format. It means neither full draw.io compatibility nor identical text rendering on every machine.

## 1. Adapter API and Result Semantics

All functions work exclusively with the strings/documents passed in. No file, network, shell, Electron, browser DOM or canvas access; no controller commit and no mutation of the inputs. A synchronous call is part of the existing contract. XML, path and DEFLATE processing must support both browsers and Node for this; libraries are agreed upon and pinned by Codex/DevOps before installation. DOM-free parsing does not mean regex sanitizing.

```ts
// src/interop/index.ts — new adapter types, no change to domain/types.ts
export type InteropFormat = 'drawio' | 'svg' | 'mermaid';
export interface InteropDiagnostic extends ConversionWarning {
  code: string;
  severity: 'info' | 'warning' | 'error';
  effect: 'normalized' | 'approximated' | 'preserved-as-data' | 'omitted' | 'rejected';
  pageIndex?: number;
  elementId?: string;
  sourcePath?: string; // parser path, never an OS path
}
export class InteropError extends Error {
  readonly code: string;
  readonly diagnostics: readonly InteropDiagnostic[];
}
export interface DrawioPageInfo {
  index: number;       // zero-based and unambiguous, even if foreign page IDs repeat
  id?: string;
  name: string;
  encoding: 'xml' | 'deflate-base64';
}
export interface ImportOptions {
  documentId?: string; // explicit new identity; otherwise keep valid own metadata,
                       // or generate a fresh ID with the existing domain factory
  title?: string;      // explicit override; otherwise own title / page name / SVG title
}
export interface DrawioImportOptions extends ImportOptions {
  pageIndex?: number | 'all';
}
export interface InteropImportResult extends ImportResult {
  diagnostics: InteropDiagnostic[];
  fidelity: 'own-roundtrip' | 'supported-subset' | 'approximate';
  requiresConfirmation: boolean;
  source: { format: InteropFormat; page?: DrawioPageInfo; pageId?: string }; // verified visible document page, when restored
}
export interface InteropExportOptions {
  pageId?: string;         // visible SVG/Mermaid page; default first; draw.io exports all
  embedDocument?: boolean; // default true; explicit false creates a portable projection
  fonts?: readonly InteropEmbeddedFont[]; // SVG only: font files of the canvas to embed (#316)
}
export interface InteropEmbeddedFont {
  family: 'sans' | 'mono' | 'roboto' | 'scribbled';
  data: string;            // WOFF2 as base64
  weight: string;          // CSS: one weight or a range such as `100 900`
  style: 'normal' | 'italic';
  unicodeRange?: string;   // CSS unicode-range of the file
}
export interface InteropFontNeed { family: InteropEmbeddedFont['family']; text: string }
export interface InteropExportResult {
  format: InteropFormat;
  contents: string;
  mimeType: 'application/xml' | 'image/svg+xml' | 'text/plain';
  suggestedExtension: '.drawio' | '.svg' | '.mmd';
  diagnostics: InteropDiagnostic[];
  requiresConfirmation: boolean;
  embedsDocument: boolean;
  embedsFonts?: boolean;   // SVG only
}

export function svgFontNeeds(doc: SketchDocument, options?: { pageId?: string }): InteropFontNeed[];
export function inspectDrawio(xml: string): DrawioPageInfo[];
export function importDrawio(xml: string, options?: DrawioImportOptions): InteropImportResult;
export function importSvg(svg: string, options?: ImportOptions): InteropImportResult;
export function importMermaid(source: string, options?: ImportOptions): InteropImportResult;
export function prepareDrawioExport(doc: SketchDocument, options?: InteropExportOptions): InteropExportResult;
export function prepareSvgExport(doc: SketchDocument, options?: InteropExportOptions): InteropExportResult;
export function prepareMermaidExport(doc: SketchDocument, options?: InteropExportOptions): InteropExportResult;

// Existing signatures retained for callers that require an unambiguous string.
export function exportDrawio(doc: SketchDocument): string;
export function exportSvg(doc: SketchDocument): string;
export function exportMermaid(doc: SketchDocument, options?: InteropExportOptions): string;
export const INTEROP_LIMITS: Readonly<Record<string, number>>;
```

- `ImportResult.document` remains a complete, detached, domain-validated document. `warnings` is the compatible projection of all `warning` diagnostics onto `sourceId/property/message`; `diagnostics` is the authoritative structured list. For fatal errors `InteropError` is thrown; never return a half-finished document. Invalid documents at the SVG/draw.io export input yield `DomainValidationError`; the Mermaid adapter wraps such validation errors as an `InteropError` with `INVALID_DOCUMENT`.
- `requiresConfirmation` is true exactly when at least one `warning` exists. The conversion itself is a local preview. The renderer shows the count, affected objects and consequences before taking over / writing the file. Do not require a confirmation per individual diagnostic. `info` describes, for example, an ID mapping or semantics that is only available in additional metadata.
- The string wrappers call the corresponding `prepare…Export` function; `exportMermaid` additionally passes its options through. When `requiresConfirmation` is set, they throw `InteropError` with `LOSS_CONFIRMATION_REQUIRED` together with the diagnostics; they do not hide any loss. UI and MCP use the preparing functions and their report for exports. An error never delivers an export that has already been written.
- `fidelity: 'own-roundtrip'` presupposes the metadata path confirmed in section 6. Without this path, `supported-subset` is only permissible if there is no approximated or omitted content. All other successful imports are called `approximate`. Explicit `documentId`/`title` overrides are applied after restoration and documented as `IDENTITY_OVERRIDDEN`/`TITLE_OVERRIDDEN`; the equality guarantee applies without overrides.
- Diagnostics are deterministic by source order/attribute path, then sorted by code. The same problem is not reported multiple times per descendant, provided a clearly referenced subtree finding fully describes the effect. Name at least the format, source object or path, property and an understandable consequence. Source strings are data and are output as text in the UI.

## 2. Resource and Security Boundaries

The proposed boundaries apply to these adapters and do not replace the domain boundary. An exportable document can become larger than its native JSON file because of the additional XML/metadata representation. On exceedance, abort clearly; no claim that every domain-valid document necessarily fits into every export limit.

| Limit | Value / application |
| --- | --- |
| `MAX_INPUT_BYTES`, `MAX_EXPORT_BYTES` | 96 MiB UTF-8 each; check before parsing or before returning. |
| `MAX_XML_NODES` | 200,000 across the actually parsed document; attributes are counted separately. |
| `MAX_XML_DEPTH` | 64; check early in the parser, before recursive conversion. |
| `MAX_ATTRIBUTES_PER_NODE` | 128; do not silently overwrite duplicate attributes/IDs. |
| `MAX_PAGES` | 100; page selection alone must not trigger arbitrary expansion. |
| `MAX_COMPRESSED_PAGE_BYTES` | 32 MiB after Base64 decoding. |
| `MAX_INFLATED_URI_BYTES` | 96 MiB ASCII intermediate representation of a selected draw.io page. |
| `MAX_DECODED_PAGE_BYTES` | 32 MiB UTF-8 after URI decoding, before the second XML parsing. |
| `MAX_EMBEDDED_DOCUMENT_BYTES` | 32 MiB decoded canonical JSON; domain and asset limits additionally apply. |
| `MAX_PATH_COMMANDS` | 10,000 per SVG path; numbers finite and bounded. |
| `MAX_GENERATED_POINTS` | 10,000 per target element, 100,000 per import in total; never generate without bounds first. |
| `MAX_DIAGNOSTICS` | 200 plus exactly one final `DIAGNOSTICS_TRUNCATED` warning for further findings. |
| `MAX_PRESERVED_SOURCE_BYTES` | 32 KiB UTF-8 per source object, 1 MiB per imported document; additionally at most 50,000 characters per metadata value. |

All paths, including embedded metadata, compressed pages, `<defs>`/`use` expansion and the import of own exports, pass through the same limits. A domain candidate must also respect the canonical JSON size; large drawing data must not first fail on later saving. Output lengths are counted during generation, not only after an enormous string allocation. A streaming inflater must abort when the output limit is reached; a subsequent check of a completely and unboundedly decompressed string is not sufficient. The implementation reports in advance if its library does not allow this.

The recommended portable dependency is **`fflate` with a synchronous `Inflate` stream** and an own bounding wrapper. The library offers pure JavaScript and browser/Node support; the concrete version is checked and installed by Codex after contract approval. No `node:zlib`, no `Buffer` in the browser adapter and no assumption that `DecompressionStream('deflate-raw')` is available under Node 22.16 or in all target browsers. [fflate primary documentation](https://github.com/101arrowz/fflate).

The wrapper feeds bounded input chunks (initially at most 1,024 bytes), counts every output **before** it is taken into the result collection, and aborts on exceeding the limit; no further `push` calls after an abort. `inflateSync`/`decompressSync` on the complete unknown payload plus a subsequent size check is no substitute. Antigravity must justify, using the pinned implementation and bomb fixtures, the maximum temporary working volume per push: a callback alone does not guarantee a hard-bounded internal allocator. If this proof cannot be furnished, the task requires a different bounded inflater or an expressly coordinated API change, not a silent return to unbounded decompression.

XML processing:

1. Use a genuine XML parser with namespace awareness and position-related errors. Abort before DTD resolution: `DOCTYPE`, user-defined entities, external entities and processing instructions are rejected; the normal XML declaration is permitted. The five built-in XML entities and valid numeric character references are decoded exactly once according to XML rules. Entity expansion, XInclude, stylesheet PIs and network reloading are not allowed.
2. Check well-formedness, the permitted root, duplicates, node count and depth before interpretation. No recovery that silently re-nests broken XML structure. Namespace prefixes are not identity; the expanded names must match. Foreign namespaces are treated as unknown data, never as parser or plugin code.
3. Do not take foreign XML/SVG/HTML into `innerHTML`, `v-html`, `object`, `iframe` or a live DOM. Even a browser `DOMParser` instance is not a complete sanitization boundary. The app renders exclusively the converted Schema 1 document via its own components.
4. Colors, numbers, URLs, references and geometric data are positively validated after entity decoding. `url(...)`, `@import`, CSS expressions, foreign document URLs and event handlers must not reach a network or execution path. Private IPs or local file paths are no exception. HTTP(S) documentation links are only stored inertly as domain-validated data; opening them remains an explicit user action.
5. Embedded images accept only complete Base64 data for PNG/JPEG/WebP, with domain checks of MIME type, byte signature and limits. Do not load `file:`, `blob:`, remote images, SVG-in-`image`, HTML data or foreign fonts. Unknown images receive, where possible, a visible placeholder and a diagnostic. Raw SVG as an image asset would bypass Schema 1 and is not allowed.

The SVG specification distinguishes resource/execution modes; that is no approval of arbitrary inline markup in our interface. The data parser described above is its own, narrower product boundary. [SVG 2 conformance](https://www.w3.org/TR/SVG2/conform.html), [embedded content](https://www.w3.org/TR/SVG2/embedded.html).

## 3. draw.io: Containers, Pages and Reading In

Since Schema v2 (ADR 0006): `DrawioImportOptions.pageIndex` additionally accepts `'all'`; then every `<diagram>` page becomes a document page (name from `name`). Without specification, with several pages the explicit selection remains mandatory (`PAGE_SELECTION_REQUIRED`). The export writes one `<diagram>` per page; the embedded model sits on the first. `InteropExportOptions.pageId` selects the page of the SVG export (default: first page; note `PAGE_EXPORTED_SINGLE`, no loss warning).

Accepted inputs are `<mxfile>` with `<diagram>` pages as well as a single `<mxGraphModel>`. A page contains either directly an `<mxGraphModel>` or compressed text. The compressed path is **Base64 → raw DEFLATE → URI decoding → XML**, not ZIP or unchecked zlib autodetection. Other wrappings yield a format error. These variants and the relationship between `mxfile`, pages and models are described in the [primary file format](https://github.com/jgraph/drawio/wiki/File-Format).

- `inspectDrawio` reads only the bounded outer XML tree and reports pages in file order. Compressed pages are not decompressed during this and are not yet confirmed as a valid model. Name without content: `Page N`. A bare `<mxGraphModel>` receives a synthetic page with index 0.
- With more than one page, `pageIndex` is required; otherwise `PAGE_SELECTION_REQUIRED` instead of silently selecting the first page. A wrong index yields `PAGE_NOT_FOUND`. The selection imports exactly this page. Unselected pages remain untouched and are not merged unnoticed. The report names the selection and the total number; a missing evaluation of other pages is not a successful whole-file test.
- For unchanged own exports, the envelope of the first page can also be used for the selection of a later page. First, the **entire visible file with all pages** is still checked against the embedded model; only then is the selected page extracted with its own IDs and metadata. A foreign change on an unselected page likewise prevents the restoration of the old model (`EMBEDDED_MODEL_STALE`, #154).
- Page ID and cell ID are different namespaces. Duplicate page IDs do not prevent index-based selection and produce a warning. Duplicate cell IDs in the selected page are an error. Parent cycles, invalid terminal references and contradictory wrapper/cell IDs likewise, unless a visible decoupling described below is possible.
- XML attributes such as `modified`, `agent`, `host` or a claimed version are data, not a trust decision. Unselected pages and foreign documents are never overwritten by an export of the current Sketchdraw document.

### Native cell mapping

`mxCell` and permissible user-object wrappers are read into a bounded, neutral cell list. Wrapper ID/label, parent and edge references are explicitly resolved; no arbitrary mxGraph codecs are instantiated. Free user-object attributes remain bounded, inert source data. The basis is the [mxCellCodec](https://jgraph.github.io/mxgraph/docs/js-api/files/io/mxCellCodec-js.html) and the [official diagram generation](https://www.drawio.com/docs/reference/diagram-generation/).

| Source content | Schema 1 mapping and diagnosed limit |
| --- | --- |
| Plain rectangle, ellipse, rhombus, text | `rectangle`, `ellipse`, `diamond`, `text`; positive bounds and supported styles. Rounded corners, shadows, gradients and other designs not representable remain an explicit approximation. |
| Group / container with children | `container` with rotation 0, children with `parentId` and absolute world coordinates. Pure root/layer cells are not visible elements. Layer information as bounded metadata; order preserved insofar as the flat Z list can express it. |
| Absolute vertex geometry | Add the parent origin to the local position. Reparenting must not change the visible position. Keep the original parent reference in the source mapping. |
| Relative vertex/port geometry | Compute the position from parent width/height and explicit offset; take over as an editable element. Percentage binding is not persistently expressible in Schema 1: `RELATIVE_LAYOUT_FLATTENED`. |
| Edge with source/target | `connector`; evaluate known bound endpoints and waypoints in world coordinates, then convert into local `points`. Take terminal anchors exactly only from explicit valid anchor values: `exitX/exitY` or `entryX/entryY` apply with and without `…Perimeter=0`; `…Dx/…Dy` shift the point by document units (#314). The anchor counts from the cell as draw.io sees it; if its element is different (vector shape, placed text), the anchor is converted to the element. |
| Free edge endpoints | Use explicit `sourcePoint`/`targetPoint`. If a referenced cell is missing but a valid replacement endpoint exists: detach and warn. If both are missing: no invented origin; a visible placeholder with `EDGE_ENDPOINT_UNRESOLVED`. |
| Automatic router / perimeter | Keep stored waypoints. If an end names no anchor, the line ends on the outline of the cell (rectangle, ellipse, rhombus), on the path from its center toward the next point of the line; a right-angled line without a stored route leaves the center of the facing side. If the next point lies inside the cell, it stays at the anchor `(0.5, 0.5)`. In every case `ROUTING_APPROXIMATED` (#314; until then always the terminal center, which hid the line and arrow under the shape). This is no rebuild of the mxGraph router. A curved line (`curved=1`) with one or two stored points becomes the app's curve with two control points: with one point the same line, with two a line through the same center. |
| Edge label / additional edge-label vertex | The main text stays on the connector. Its position along the line (`x` from -1 to 1) becomes the metadata key `connector:label-position`; an offset of at least 6 units upward becomes `connector:label-placement=above`, otherwise one of at least 10 units to the right gives `right` (#314). Additional labels (vertex on the edge) sit at their share of the line length plus offset: with their own size as an ordinary cell at this position; without size as text centered there with `TEXT_BOUNDS_APPROXIMATED`. |
| Images | Embedded PNG/JPEG/WebP into `assets`, deduplication only for identical verified content/MIME. Unknown or external images as labeled rectangle placeholders with the same known bounds. |
| Tables with `sketchdrawKind=table` | Line breaks and tabs of the plain-text label form rows and columns. Before cell creation at most 50,000 text characters and `rows × maximum column count ≤ 500` apply; otherwise `LIMIT_EXCEEDED`. Missing cells are filled as empty; an empty label creates one cell (#155). `fontColor` determines the cell font color independently of `strokeColor` (#156). Without a resolvable own font color, the independent default `#000000` applies, with the theme note described below (#157). This is not a general import of arbitrary nested draw.io tables. |
| Foreign cloud / stencil / custom shape | No invented assignment to a Sketchdraw provider. Keep known bounds, rotation, text and safe styles as a labeled rectangle; source type in the report/metadata. The silhouette is reported as a loss. Exceptions are shapes whose outline the file itself carries (next row). |
| Outline carried in the file (`shape=stencil(…)`), triangle (`triangle`) | The outline is drawn instead of replaced (#314). `stencil(…)` is Base64 of a raw-DEFLATE stream with URI-encoded XML of the draw.io stencil language; read are `path` (`move`, `line`, `quad`, `curve`, `arc`, `close`), `rect`, `roundrect`, `ellipse` and the painting commands `fill`, `stroke`, `fillstroke`, with `w`/`h`, `aspect` and `strokewidth` of the shape as well as `flipH`, `flipV` and `rotation` of the cell. This is geometry as data: nothing is executed; each stencil is limited to 1 MiB of decompressed data and counts against the node and point budget of the import. Each outline becomes a `path` (curves flattened to 0.25 units), filled with the cell's fill color where draw.io fills; several outlines of one fill are joined into one `path` (the forward and return path between outlines enclose nothing, holes are retained); their lines are drawn separately. A whole circle or whole ellipse becomes an `ellipse` element. A triangle pointing up or down becomes the shape variant `triangle`/`triangle-down`, one pointing right or left a `path`. Text, images, embedded stencils and a stencil's own colors are not drawn (`STYLE_APPROXIMATED`); an unreadable stencil remains a rectangle with `UNSUPPORTED_SHAPE`; an outline above the point budget is omitted with the same message. |
| Rounded and sharp rectangles | `rounded=1` becomes the shape variant `rounded` with `cornerRadius`: with `absoluteArcSize=1` half of `arcSize`, otherwise `arcSize` percent of the shorter side (default 15), at most half of the shorter side. `rounded=0` becomes the same variant with radius 0, because the app's rectangle has slightly soft corners and draw.io's is sharp. A rectangle with children remains a `container` and carries the radius in its style. Cells of own exports (with `sketchdrawShapeVariant`) keep their previous reading (#314). |
| Text in draw.io style `text` with own fill or line | A rectangle that carries the text (brands, chips). Without fill and line it remains free text (#314). |
| AWS groups (`shape=mxgraph.aws4.group`/`groupCenter` with a known `grIcon`, or own marker `sketchdrawGroup`) | `container` with metadata key `sketchdraw.group` (see `docs/contracts.md`, AWS group frame). Group-specific styles (`grIcon`, `grStroke`, `grIconSize`, `spacingLeft/Top`, `pointerEvents`, `collapsible`, `recursiveResize`, `points`) are covered and produce no `STYLE_APPROXIMATED` message; `grStroke=0` becomes stroke width 0, a missing stroke width becomes 1 and a missing font size becomes 12 (draw.io defaults). Private and public subnets share the icon `group_security_group` in draw.io; the frame color decides. An unknown `grIcon` remains a labeled rectangle with `UNSUPPORTED_SHAPE`. |
| Hidden layers/cells | Effective invisibility via `opacity: 0` and clear element list names/metadata retained; `VISIBILITY_FLATTENED`, because the original visibility toggle is missing. No covert deletion. |
| Collapsed / rotated containers | Keep children according to a traceable world geometry and map containers expanded/unrotated; `CONTAINER_LAYOUT_APPROXIMATED`. If the world geometry cannot be determined, visible placeholders instead of an invented precise arrangement. |

The assignment of vertex, port, edge and label coordinates follows [mxGeometry](https://jgraph.github.io/mxgraph/docs/js-api/files/model/mxGeometry-js.html). The fallbacks above are Sketchdraw decisions, not a claim of identical foreign-format semantics.

Styles are read as data with a bounded parser. Supported: color/fill, stroke width, opacity, font size, left/center/right, rotation and the three own stroke patterns. `fillOpacity`, `strokeOpacity` and `textOpacity` enter the respective color as an alpha component (`#rrggbbaa`), because the model knows one opacity per element and draw.io one per color (#314). A shape without `align` centers its text as in draw.io; free text starts at the left.

**Text position (#314).** If the author of a cell has set its text with `spacing`, `spacingTop`, `spacingBottom`, `spacingLeft` or `spacingRight`, the text stands where draw.io draws it. draw.io measures from the baseline: top-aligned text starts `spacing + spacingTop + 5` below the edge (the 5 is draw.io's own base spacing); the first baseline lies `fontSize - 1` lower; vertically centered text is centered at `fontSize` plus 1.2 × `fontSize` for each additional line. The drawing surface sets the top edge of a line, one ascent above the baseline. Free text is placed at this position and made so wide that no line wraps or is cut off. The text of a shape stays in the shape if the drawing surface shows it there without wrapping and at most 3 units off in height or 6 in width, with the matching vertical alignment; otherwise it stands as free text on the shape. A rectangle becomes a `container` that holds the text as a child, so both move together; for ellipse, rhombus and vector shape the text follows only in stacking order. Cells without these spacings, including all of our own exports, keep the previous reading.

Unsupported styles are not executable expressions; named/unresolved styles are not evaluated. Unknown style keys and arrowhead variants receive diagnostics; they are only stored as bounded source data. `html=1` labels are converted with an inert HTML tokenizer to plain text, including traceable block/line breaks; tags, embedded images, mixed fonts and links appear as losses. HTML is never rendered. A `<` in a pure text label remains text. Attributes and style meanings are described in [mxConstants](https://jgraph.github.io/mxgraph/docs/js-api/files/util/mxConstants-js.html); the supported subset is fixed with fixtures.

The font color is independent of the border color even without an explicit `fontColor`. As theme foreground, draw.io uses black in light mode and white in dark mode; this is not derived from `strokeColor`. [draw.io: Styles, Colours and dark mode](https://github.com/jgraph/drawio/wiki/Styles#colours-and-dark-mode). The limited import uses `#000000` as the light default for shapes, texts, edge labels and tables. For labeled cells without their own font color, `STYLE_APPROXIMATED` reports for `fontColor` that the foreign theme is not reconstructed; unresolved theme expressions such as `fontColor=default` are also mapped to this default with a warning. Explicit supported colors and unchanged own metadata round trips remain intact (#157); adaptive dark-mode color fidelity is not promised.

`<defs>`/`def(n)` for compressed styles may be resolved exclusively to a bounded, local definition entry. Several cells may reuse the same definition entry. Images are again subject to the asset check; stencils are not executed: named stencils of foreign libraries are treated like unknown shapes, an outline carried in the file is read as geometry (see table). Cyclic references or references outside the definition table are errors. Dynamic placeholders, tags, page links, custom actions, animation and foreign layout rules remain inert source information with a loss note.

### Native draw.io output

Output is always standalone, **uncompressed** XML with `<mxfile compressed="false">`, one `<diagram>` per document page, `<mxGraphModel>` and genuine `<mxCell>`/`<mxGeometry>` data. No proprietary JSON file with a `.drawio` extension. No embedded scripts and no dependency on Sketchdraw to open the visible projection.

- Root/layer cells and the cell ID mapping are explicit and collision-free. Internal IDs `0`/`1` or unsuitable source IDs are mapped deterministically; native references use the mapping. The complete own document is provided separately when metadata embedding is selected.
- Rectangle/ellipse/rhombus/text/image receive native editable cells. Container parent references are converted into native parent geometry. If the flat Schema 1 Z order cannot be represented as an mxGraph hierarchy, the hierarchy is retained and `STACKING_ORDER_APPROXIMATED` names the changed visible overlay. Do not report a silent reordering as "lossless".
- Connectors have genuine `source`/`target` references, explicit anchors without automatic perimeter correction, transformed free endpoints and waypoints. Disable automatic rerouting; the rendered point geometry remains the basis. For cases not geometrically exactly representable, issue a warning. Schema 1 has no separate arrowhead semantics; do not invent additional arrows.
- Freehand paths are output as native polylines / a suitable editable projection. Closed fills or shape identity lost in the process require `PATH_PROJECTION_APPROXIMATED`. A single native cell must not be described as equivalent if it is actually split into several cells.
- AWS group frames are output as genuine draw.io groups: `container=1;pointerEvents=0;collapsible=0;recursiveResize=0`, for icon groups `shape=mxgraph.aws4.group` (Auto Scaling group: `groupCenter`) with `grIcon`, `grIconSize` (25 × font size/12) and `spacingLeft`/`spacingTop`, for a missing frame `grStroke=0` (rectangle groups `strokeColor=none`) as well as `sketchdrawGroup=<id>` for lossless re-reading. Dashed groups use `dashPattern=3 3` as draw.io does. SVG shows header tile and label as a vector projection.
- Components receive at least editable bounds and names. A permissible S2 icon can be retained as a safe vector projection; bitmap rasterization or external icon loading does not belong to this synchronous adapter. Component sets, widgets and API semantics remain additional metadata; membership in a foreign library is not claimed.
- Texts are XML-escaped with `html=0`. For characters that cannot be represented in XML 1.0 in the visible text, report a replacement with `TEXT_CHARACTERS_APPROXIMATED`; the JSON of the own additional metadata retains the original code units. No silent change to the input document.

## 4. SVG: Safe Editable Projection

### SVG output

`prepareSvgExport` produces a standalone `<svg xmlns="http://www.w3.org/2000/svg">` with a finite positive `viewBox`, explicit visible content, title/description and optional own metadata. It contains native vectors and texts, no screenshot surface and no `foreignObject`. Empty document: `viewBox="0 0 1 1"`. Otherwise the visible transformed bounds including stroke width and a deterministic margin of 16 document units. The export does not change model coordinates; the `viewBox` may have negative origins.

| Domain | SVG projection |
| --- | --- |
| Rectangle / container | `rect`; container semantics additionally in own metadata. |
| Ellipse / diamond | `ellipse` or closed `polygon`. |
| Path | One `path`/`polyline` from existing local points; do not close automatically. An existing explicit return to the start is retained. No invented curves. |
| Connector | Polyline with fully resolved, transformed endpoints and waypoints. Reference semantics remain own metadata; the visible line works without them. |
| Text and shape text | Native `text`/`tspan` nodes with escaped content, explicit lines and permitted alignment. Fixed layout, no browser-dependent intervention in the model geometry. |
| Image | `image` with a checked PNG/JPEG/WebP data URI, explicit bounds and retained rotation. |
| Component | Editable bounds/name and an icon tree positively checked per S2; otherwise a visible generic symbol with `COMPONENT_ICON_FALLBACK`. |

An element receives its own `g` transformation corresponding to its world position and rotation about its center. All top-level element groups remain in the flat document order; containers do not subsequently nest the SVG drawing order. `label/description` produce `title/desc` and accessible names; element IDs are converted into safe, collision-free SVG IDs. No event handlers, scripts, CSS stylesheets or external resources; the only exception since `svg-v5` is the stylesheet with the embedded font files of the drawing surface (see addendum to #316). Presentation attributes are generated exclusively from positively checked values. A color/style string that is domain-permissible but not representable by the safe export profile leads to an explicit approximation, not to execution and not to a mutation of the domain.

The supported vector and painting primitives follow [SVG basic shapes](https://www.w3.org/TR/SVG2/shapes.html) and [SVG painting](https://www.w3.org/TR/SVG2/painting.html). The concrete projection in this table is our export policy.

Fonts: map `sans`/`mono` to the actually bundled UI families plus a generic fallback. No remote font URLs and no silently embedded font files; font files enter the file only if the caller passes them via `fonts` (in the interface a visible, deselectable option). SVG outside the app may use other metrics; for text output `FONT_RENDERING_DEPENDENT` as a warning. Font outlines are no equivalent replacement for editable text. The native JSON retains font token and text unchanged. Text baselines and tspan spacing are to be fixed together with Claude against canvas fixtures; [SVG text](https://www.w3.org/TR/SVG2/text.html) does not replace this comparison.

### Importing foreign SVG

The root must be SVG in the standard namespace; a namespace-free historical SVG root is permitted with `SVG_NAMESPACE_ASSUMED`. The parser produces its own tree representation. Limited supported elements: `svg`, `g`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`, `path`, `text`, `tspan`, `image`, `title`, `desc`, `metadata`, as well as local `defs`/`use` under the following rules. Animated states are not evaluated. Styles are never delegated to a browser.

- `rect`/`circle`/`ellipse`, simple texts, polylines and embedded raster images are converted into own editable elements. A `g` is initially only transform/style inheritance, not an automatically newly invented visible container. Own confirmed metadata can restore genuine containers.
- Transformations `matrix/translate/scale/rotate/skewX/skewY` with finite, bounded numbers are composed as an affine matrix in correct order. Positions in root `viewBox` user coordinates become document coordinates; the outer print/viewport size is not a hidden scaling of the document. Nested SVG viewports must consider `viewBox`/`preserveAspectRatio` or treat the entire affected subtree expressly as approximated. [SVG coordinates and transformations](https://www.w3.org/TR/SVG2/coords.html).
- For translation/rotation/scaling that are exactly representable geometrically, retain the child and geometry. Skew, mirroring, non-representable text/image transformation or a zero scale are not masked with wrong rotation/width values: convert vector shapes into editable points or create a labeled bounds placeholder and warn. Container rotation remains 0.
- Numeric values and `px` are directly supported. Percentage values are only resolved where the responsible viewport is unambiguously known. Other units need an explicit 96-dpi conversion or `UNSUPPORTED_UNIT`; with an unknown reference dimension no arbitrary value. Geometry results and radii are always subject to the domain limits.
- Paths support `M/L/H/V/C/S/Q/T/A/Z` including relative forms and implicit repetitions with an SVG-conformant argument count. `C/S/Q/T/A` are deterministically approximated into points: at most 0.25 document units deviation after transformation, subdivision depth at most 16, hard point budgets. If the tolerance is unreachable: `PATH_COMPLEXITY_LIMIT`, no silently coarser result. A path command not yet implemented is reported as a missing capability before release. [SVG paths](https://www.w3.org/TR/SVG2/paths.html).
- Several subpaths become separate elements. For compound fills, holes or overlapping fill rules Schema 1 cannot express the semantics exactly: `COMPOUND_FILL_APPROXIMATED`, safe visible outlines or a clear placeholder. Curve approximation produces `CURVE_FLATTENED`, even when the tolerance is respected.
- `fill`, `stroke`, stroke width, overall opacity, font size/family, alignment and bounded stroke patterns are supported. Attribute inheritance plus a simple, positively checked `style` declaration parser are permissible. CSS selectors/stylesheets, `!important`, variables and `url(...)` are no silent fallbacks. Permitted CSS colors: hex, `none`, `transparent`, finite validated `rgb()/rgba()` and a fixed, documented table of named colors. `currentColor` only with an explicitly resolved `color`, otherwise a warning and the documented default.
- Separate fill/stroke opacity, blend modes, masks, filters, clipping, patterns, gradients and markers are not generally expressible in Schema 1. The effect is expressly diagnosed; safe basic geometry or a placeholder is retained. No invisible loss of arrowheads under the label "exact".
- Text is retained as plain text. Support native `text/tspan` lines without complex positioning; warn-simplify mixed styles, `textPath`, bidi/writing-direction deviations and demanding `x/y/dx/dy` lists. Without reliable explicit text bounds, a fixed, documented estimate with `TEXT_BOUNDS_APPROXIMATED`; no simulated font-metrics proof.
- `use` may reference exclusively a unique local `#id`. Reference cycles, depth > 16 or exceeding the expansion budget are errors. Only the safely supported target tree is copied and transformed; external references are never resolved. Unsupported symbol/viewport semantics produce a warning. Definitions are not automatically visible drawing objects.
- `display:none` and `visibility:hidden` are, where unambiguous within the supported inheritance, retained as `opacity: 0` with a provenance note. No implicit deletion of hidden content. Unsupported foreign objects retain known bounds and accessible placeholder names; without computable bounds, 160×80 placeholders appear on a vertical list explicitly diagnosed as a substitute arrangement. Never claim that the unknown original geometry was reconstructed.
- `script`, event handlers, executable animation, active `foreignObject` content and external resources are diagnosed as not taken over. They are neither executed nor automatically written back into an executable export markup later. If `foreignObject` contains usable text, only inertly extracted plain text may appear in a placeholder. A forbidden DTD/entity mechanism or uncontrollable structure remains a fatal error, not a warning fallback.

The SVG rendering rules for entire diagrams are expressly broader than the decorative icon profile in S2. Neither profile may silently extend the other. An already stored `iconSvg` remains data; its safe rendering still follows exclusively the agreed S2 profile.

## 4a. Mermaid: Limited Flowchart Subset

`importMermaid` is a synchronous data parser for `flowchart` and `graph`, not an embedded Mermaid runtime. The interface accepts pasted source text as well as UTF-8 files with `.mmd` or `.mermaid`. File contents above 200 KiB are not mirrored into the text field; the complete data remains available for preview and import. A single complete Mermaid code block without surrounding prose is also permissible. Export is readable text with `format: 'mermaid'`, `mimeType: 'text/plain'` and the proposed extension `.mmd`; desktop and browser carry the output path under this format.

### Supported import

- The header requires a direction: `LR`, `RL`, `TB`, `TD` or `BT`. Statements are separated by line breaks or semicolons outside labels; normal `%%` comments are permitted.
- Nodes can appear alone, within a chain, or initially as an edge endpoint. IDs consist of letters, digits, `_`, `.` and `-`, begin with a letter, digit or `_`, and are mapped to domain IDs where necessary. `end` is reserved. A later explicit node definition updates text and shape.
- Plain-text labels are possible unquoted or fully in double quotes, including Unicode and supported character references (`#34;`, `#quot;`, `&amp;`, `&#x1f600;`). HTML and Markdown are not rendered. On export, control and special characters are output as character references so that they remain text.

| Node shape | Syntax example | Sketchdraw shape |
| --- | --- | --- |
| Rectangle | `A[Text]` | `square` |
| Rounded rectangle | `A(Text)` | `rounded` |
| Circle | `A((Text))` | `circle` |
| Decision | `A{Text}` | `diamond` |
| Cylinder | `A[(Text)]` | `cylinder` |
| Subprocess | `A[[Text]]` | `process` |
| Hexagon | `A{{Text}}` | `hexagon` |

Supported connections are `-->`, `---`, `-.->`, `-.-`, `==>`, `===` as well as `<-->`, `<-.->`, `<==>`. Arrows become bound connectors; dotted and thick lines retain corresponding basic styles. Edge labels work as `A -->|"Text"| B` as well as `A -- Text --> B`, `A -. Text .-> B` and `A == Text ==> B`. Chains, cycles and self-connections are permissible. `subgraph ID["Title"] … end` and simple subgraph titles become nested containers; multi-part titles without an explicit ID receive a synthetic identity, so that their first word is not taken as a node ID. This does not take over any Mermaid layout engine of its own.

The import produces a deterministic initial arrangement based on order, groups and the global direction (`MERMAID_LAYOUT_GENERATED`). Neither Mermaid renderer coordinates nor a semantically optimal graph layout is promised. Nodes, text, groups and connectors remain editable on the canvas.

### Clear rejection and limits

Other diagram types, for example `sequenceDiagram`, class/ER diagrams, Gantt or pie, as well as YAML frontmatter yield `MERMAID_DIAGRAM_UNSUPPORTED`. Unsupported flowchart syntax yields `MERMAID_SYNTAX_UNSUPPORTED`, faulty syntax `MERMAID_SYNTAX_INVALID`; no incomplete import is accepted. The expressly unsupported set includes configuration directives (`%%{…}%%`), `click`, `style`, `classDef`, `class`, `linkStyle`, local `direction`, `accTitle`/`accDescr`, HTML/Markdown labels, `:::` classes, `&` branches, circle/cross edge ends and further shape declarations such as stadium or the extended `@{…}` syntax. Extended or decorated edges and ambiguous unquoted edge labels are expressly rejected instead of being imported as a different topology. Inline labels between separated edge markers require full quotation marks if they contain controlling tokens such as `--` or `==`, or `-`, `=` or `.` at the edge. No callbacks are executed and no external resources are loaded.

The following limits apply: 96 MiB UTF-8 for the entire input/output, additionally at most 8 MiB of visible Mermaid source text without the own envelope. The parser limits nodes including groups plus edges to 10,000, statements to 30,000, label nesting to 16 and container nesting to 32. Before decoding and further label processing a raw-length limit of 500,000 characters applies; after decoding at most 50,000 characters per label. Fence and HTML checks must not process pathological inputs through quadratic regex backtracking. Domain, coordinate, asset and 32 MiB document/envelope limits apply additionally; the numbers are no guarantee that every combination lies within another limit.

### Export page, losses and optional complete additional data

The visible projection is always a `flowchart LR` of the page selected with `pageId`, by default the first. Containers become subgraphs, supported shapes become nodes and connections become edges. Images, notes, tables, annotations and other rich content are, in the portable flowchart, only labeled nodes (`MERMAID_ELEMENT_APPROXIMATED`). Unknown shapes become rectangles; free connector ends receive explicit substitute nodes. Without additional data the source file contains neither image bytes nor native note/table functions.

For a non-empty page `MERMAID_LAYOUT_LOSS` and `MERMAID_STYLE_LOSS` report that positions, dimensions, routes, colors, fonts, stroke widths, opacity and other design are not retained. Markers are simplified to ordinary arrowheads where necessary. Further pages, comments and tasks are not part of the visible projection and are diagnosed accordingly. These loss notes remain visible even with additional data switched on: foreign Mermaid tools display the flowchart projection.

Empty node/group labels are output as a single space, so that a foreign Mermaid parser receives a valid non-empty string; this visible empty case is normalized to empty text during portable import. Syntax-relevant colons and slashes are output as character references, also in ordinary label text. Line breaks remain as text characters; their display and the wrapping in foreign renderers is explicitly reported as a possible deviation with `MERMAID_MULTILINE_LABEL_APPROXIMATED`.

`embedDocument` defaults to `true`. Then an own comment line `%% sketchdraw-mermaid-v1 <page index> <Base64 envelope>` contains the **complete** validated document, including other pages, assets, comments and tasks; `MERMAID_EMBEDDED_DOCUMENT` points this out expressly. `embedDocument: false` removes this additional data and produces the portable projection of the selected page only. Base64 is neither encryption nor signature.

On our own import, envelope, projection version and domain document are validated. The regenerated projection of the specified page must match the visible source text exactly after the outer `trim()` and normalization of CRLF to LF. CR/LF in own labels are encoded as character references and thereby not rewritten. There is no general semantic equality check for arbitrary Mermaid reformatting. Only then is the entire own document restored as `own-roundtrip`. The info diagnostic `EMBEDDED_MODEL_RESTORED` names the page count and the verified page; `source.pageId` denotes this page for the preview. The further pages, assets, comments and tasks come from the validated native envelope, not from a check against visible Mermaid content. Invalid additional data or changed visible source text lead to `EMBEDDED_MODEL_INVALID` or `EMBEDDED_MODEL_STALE` respectively, and to the import exclusively of the current visible flowchart. Multiple own envelopes are a syntax error. The complete restoration is a Sketchdraw additional capability and not a promise that other Mermaid tools preserve these comments.

If the entire export text **including the envelope exceeds 50,000 characters**, the adapter issues `MERMAID_RENDERER_SIZE_LIMIT`: receiving Mermaid renderers may decline to render with their standard limit. This is a warning and not a 50,000-character file limit of this adapter. Possible measures are export without additional data, a smaller visible page or an expressly adapted configuration of the receiving renderer. The app does not change any foreign renderer configuration. Loss and size warnings must be checked before output; `exportMermaid` otherwise throws `LOSS_CONFIRMATION_REQUIRED`.

## 5. Provenance, IDs and Loss Report

Supported own IDs are retained if they are unique and domain-conformant. Foreign IDs are, where necessary, deterministically mapped to valid element IDs by source order; all references use the same table. The original ID, source format, page index and original type are kept in the report and, where needed, in a **single JSON string** under `metadata['sketchdraw.interop.source.v1']`. This contains only bounded inert information, no real file paths. If a metadata field of the same name already exists, nothing is overwritten; an additional free key with a numeric suffix and a diagnostic is used.

Unknown attributes or styles may likewise be retained within the source budget. Exceeding it yields `SOURCE_DATA_NOT_PRESERVED` with its scope. Metadata is no promise to execute foreign functions further. Exporters do not restore HTML, SVG, native actions or arbitrary style attributes from it. The report distinguishes "retained as data" from "visibly/editably retained" and "omitted".

Stable minimum codes: `XML_SYNTAX`, `XML_FORBIDDEN_CONSTRUCT`, `UNSUPPORTED_FORMAT`, `LIMIT_EXCEEDED`, `INVALID_COMPRESSION`, `PAGE_SELECTION_REQUIRED`, `PAGE_NOT_FOUND`, `DUPLICATE_SOURCE_ID`, `INVALID_REFERENCE`, `ID_REMAPPED`, `UNSUPPORTED_SHAPE`, `STYLE_APPROXIMATED`, `ROUTING_APPROXIMATED`, `EDGE_ENDPOINT_UNRESOLVED`, `CONTAINER_LAYOUT_APPROXIMATED`, `TEXT_FORMATTING_LOST`, `EXTERNAL_RESOURCE_BLOCKED`, `ACTIVE_CONTENT_OMITTED`, `EMBEDDED_MODEL_INVALID`, `EMBEDDED_MODEL_STALE`, `SEMANTICS_IN_METADATA`, `LOSS_CONFIRMATION_REQUIRED`, together with the specific codes of the mapping tables. Diagnostic codes are machine-readable; raw error messages of a library are not sufficient.

## 6. Own Additional Metadata and Genuine Round Trips

Standard exports contain, in addition to the visible projection, an envelope `format: 'sketchdraw-interop'`, `version: 1`, `projection: 'drawio-v1' | 'svg-v1' | 'mermaid-v1'`, `encoding: 'base64-json'` and the canonical document. SVG contains the selected document page; draw.io and Mermaid the complete document. JSON is encoded as UTF-8/Base64 so that XML character restrictions do not alter the persistent strings. The Base64 content is neither compression nor a signature. The following XML comparison rules apply to SVG/draw.io; Mermaid uses the source-text comparison described in section 4a.

- SVG: exactly one own namespace element inside a `<metadata>` near the root, namespace `https://sketchdraw.io/ns/interop/1`.
- draw.io: envelope as an expressly named, bounded data attribute `sketchdrawInterop` on the user-object wrapper of the root cell. Whether this concrete attribute location is loaded without side effects in the checked draw.io version is part of the real acceptance; do not assume that every editor retains unknown attributes when saving.
- Metadata is decoded exactly once. Duplicate envelope fields, unknown version, faulty JSON, forbidden keys, invalid references or exceeded limits render the envelope unusable. Import the native projection safely if possible, with `EMBEDDED_MODEL_INVALID`; otherwise a structured error. No privilege arises from the manufacturer name, a domain URL or the mere presence of an envelope.
- **Additionally check the projection before use:** From the validated embedded document, regenerate the native drawing projection with the same projection version. Compare the source tree without envelope with this projection: expanded namespace/attribute names and values, child order and text contents; ignore attribute order, comments and purely structural formatting whitespace. The comparison expressly covers root `viewBox`/bounds, all transform/style values, complete points, text and image bytes as well as all native objects. Check native bounds and envelope geometry separately for finiteness/size limits; existing metadata does not skip the check of the outer tree. Inside `text/tspan`, labels and values, do not normalize away whitespace. The comparison itself is bounded and DOM-free. Do not accept embedded hash values as a proof of trust.
- **Projection versions:** Every change to the visible image of a format receives a new number; older numbers remain reproducible so that files of earlier versions continue to be recognized as their own files (#272, #290). Status: `svg-v5`, `drawio-v6`, `mermaid-v3` (`svg-v5`: image of the drawing surface, see addendum to #316; the images in draw.io files remain at `svg-v4`). With these numbers ticket cards are exported as a card of the drawing surface (SVG drawn, draw.io as an image with "key: title" as hidden text, Mermaid as a node "key: title", #283); `svg-v4` additionally draws rounded rectangles over their whole area with their corner radius like the drawing surface. Words of the card that do not stem from the ticket, and the time of retrieval (UTC), are fixed in the export so that the image does not depend on the device's language or time zone.
- On deviation, unknown projection version or subsequently added native objects, `EMBEDDED_MODEL_STALE` applies: the current visible foreign projection is imported; the old overall document may not overwrite its changes. No automatic unsafe partial merge. The UI explains that additional semantics may be lost, while native changes are retained.
- On agreement, the fully validated own document may be returned, including IDs, optional fields, order, resources, unused assets, component sets, label/description, links and metadata. It remains untrusted content for renderers, MCP and peer authorization. An attacker can write new, consistent data; this gives no access to foreign documents or local files.

Thus, within the adapter limits and without overrides, the following holds for unchanged own exports:

```ts
serializeDocument(importDrawio(prepareDrawioExport(doc).contents, { pageIndex: 'all' }).document)
  === serializeDocument(doc);
serializeDocument(importDrawio(prepareDrawioExport(doc).contents, { pageIndex: 1 }).document)
  === serializeDocument(extractPage(doc, doc.pages[1].id)); // provided page 2 exists
serializeDocument(importSvg(prepareSvgExport(doc, { pageId }).contents).document)
  === serializeDocument(extractPage(doc, pageId));
serializeDocument(importMermaid(prepareMermaidExport(doc, { pageId }).contents).document)
  === serializeDocument(doc);
```

This guarantee requires native projection tests **in addition** to the metadata round trip: an empty SVG/mxGraph body plus JSON does not satisfy it. For SVG/draw.io, removing the metadata must still yield recognizable, editable native shapes/connections/images; for Mermaid the expressly limited flowchart mapping from section 4a applies. An `embedDocument: false` export retains only the supported native semantics and a matching report; unused assets, widgets or bindings must not be wrongly reported as retained. The UI states for embedded metadata that even non-visible document information, including metadata/unused resources, may be contained.

## 7. Application, Renderer and Authorization

Import first produces a preview with page selection, scope and report. The default action is **open as a new document**, with a new controller only after the existing dirty/save/abort rules. The current file is not overwritten by choosing an import file. Import into an existing document/merge is not an implicit side path for this first API.

An expressly chosen replacement must adapt the candidate ID to the current document ID, validate again, and apply `replace` with the `expectedRevision` stored at the preview task and `source: 'import'`. If the revision has in the meantime changed, keep the preview and the current document and show a conflict. The preview may not be silently switched to a new revision. Only already confirmed changes alter the dirty/history state; a successful conversion is neither a save nor a commit.

File dialogs, file selection and output run exclusively via the existing privileged desktop capabilities or the expressly named browser adapter. The synchronous interop adapter requires no file handles. An extension of the desktop dialog filters or of the browser input is coordinated with Antigravity/Claude; `DesktopBridge` must not be changed silently. `exportFile` distinguishes native output, download start, abort and error as in S1.

Addendum of 22.11.2026 to [#266](https://github.com/J-ARTS/de.sketchdraw.io/issues/266): `exportFile` additionally knows the format `pptx` for the slide export to PowerPoint. It is the only binary format. `contents` remains a string and contains the bytes of the package as Base64 with padding; the IPC contract rejects anything else with `INVALID_REQUEST`. Electron main and the browser adapter decode, check the ZIP signature (`INVALID_EXPORT` for other content), apply the size limit `MAX_EXPORT_BYTES` to the decoded bytes and write them unchanged. The dialog proposes `.pptx`; the browser delivers `application/vnd.openxmlformats-officedocument.presentationml.presentation`. The package is created in the renderer (`src/renderer/lib/pptx.ts`): per frame of the active page one slide with a PNG of the frame content from the SVG export without an embedded document, speaker notes as a notes page. The frames themselves, comments and tasks do not get into the file.

Addendum of 22.11.2026 to [#280](https://github.com/J-ARTS/de.sketchdraw.io/issues/280): a file written by draw.io names the icons of the draw.io libraries only by name (`image=img/lib/<library>/<name>.svg`, `shape=mxgraph.kubernetes.icon2;prIcon=<name>`). `importDrawio` loads nothing: the cell remains a labeled box, the diagnostic `DRAWIO_LIBRARY_ICON` names it, and the name stands as `<library>/<name>` in the element metadatum `sketchdraw.drawio.library-icon` (`DRAWIO_LIBRARY_ICON_KEY`). Images from web addresses remain blocked (`EXTERNAL_RESOURCE_BLOCKED`). The renderer then assigns (`src/renderer/lib/drawio-library-icons.ts`): it loads the official icon library of the app for Azure and Kubernetes, turns every assignable box into a component in the display "symbol with text below" (symbol in place of and in the size of the cell), and places the required component sets in the document. The metadatum is removed in any case. The import preview states how many icons were assigned and how many boxes remain. Callers of `importDrawio` outside the renderer receive the boxes with the metadatum.

Addendum of 05.12.2026 to [#314](https://github.com/J-ARTS/de.sketchdraw.io/issues/314): the drawing surface fills a line (`path`) with its fill color, as the SVG export already did; `transparent` remains unfilled, freehand lines continue to arise without fill. A filled line is also hit within its area (winding number unequal to zero, like the fill). A `container` draws its corners with `style.cornerRadius`, no longer with the value fixed at 3 units. Both serve the import of draw.io files whose shapes are carried as outlines and whose frames are rounded. Comparison against draw.io: the 150 example files of the public skill `drawio-design` (MIT) were opened via the import dialog and the drawing surface was compared with the images drawn by draw.io of the same project; the result and remaining deviations are in the ticket.

Addendum of 06.12.2026 to [#316](https://github.com/J-ARTS/de.sketchdraw.io/issues/316): `svg-v5` draws shapes, containers, lines, line ends and text the way the drawing surface draws them – pixel for pixel, measured at 100 % in the same browser. This includes: round line ends and corners (`stroke-linecap`/`stroke-linejoin`, blunt for AWS group frames), the corner radii of the drawing surface (rectangle 3, container 3 or `style.cornerRadius`, simple component 10), triangles and rounded diamonds from the same outline (`roundedPolygonOutline`), the dash patterns of the drawing surface (dashed `8 6`, dotted `2 5`), the line ends of the drawing surface, connectors without fill, opacity on the element group instead of on each part, text with line breaks, position and line height of the drawing surface for all element kinds with simple text (including notes and components), clipped to the element's box (`clipPath`), and the text of a connector on a white field at its place along the line (`connector:label-position`, `connector:label-placement`). The baseline of a text lies below the top edge of the line by the font's ascent rounded to whole pixels (Inter 0.96875, JetBrains Mono 1.02, Roboto 0.927734375, Caveat 0.96 of the font size); this is what Chromium draws for `dominant-baseline="text-before-edge"` of the drawing surface, and it stays readable for programs that do not know `dominant-baseline`. Texts name the fonts in the names and order of the drawing surface (`Inter Variable, Inter, system-ui, sans-serif` etc.), so that a character the font lacks (such as `→`) comes from the same fallback font. The root element names `width`/`height` (the size of the `viewBox`) and `style="-webkit-font-smoothing:antialiased"` like the app. The shared computation paths lie in the domain (`domain/connector-label.ts`, `domain/shapes.ts`, `domain/text-layout.ts`); the drawing surface and the export read the same ones.

Fonts: If the caller passes `fonts`, the export writes exactly one `<style>` directly after `<title>`/`<metadata>`, which contains exclusively `@font-face` rules with `data:font/woff2;base64,…` — for the fonts in which the image writes. Every passed file is checked (family, style, weight, Base64, `unicode-range`); anything else is rejected with `INVALID_FONT`. `svgFontNeeds` names for each font the characters written; the renderer (`src/renderer/lib/svg-fonts.ts`) then reads only the partial files of the bundled fonts (OFL-1.1) that contain one of these characters. The interface offers for this the option "Embed drawing surface fonts" in the export dialog (preselected); without it the file only names its fonts. With embedded fonts, the separately opened file is also pixel-identical to the drawing surface, as long as the same substitute font for missing characters is present. The font files do not belong to the compared image: on re-reading, a stylesheet containing only such rules is removed before comparison with the embedded document; any other stylesheet makes the file a modified one, as before. The import loads no fonts and does not read the font stylesheet even without an embedded document. It no longer reports round line ends, the dot pattern `2 5`, `rx="3"` on rectangles and the smoothing attribute as an approximation, because the drawing surface draws exactly that.

Evidence: the 150 example files of the skill `drawio-design` were opened via the import dialog, downloaded as SVG via the export dialog, and the file compared as an image with the elements of the drawing surface (Chromium, 100%, white paper): 0 differing pixels in all 150 files (13,138 elements). Before the change, 13,628 and 28,136 pixels differed in the two sample files. Still not pixel-identical are element types that do not occur in these files: resource and cloud cards as well as symbols of simple components (colors from the app theme), frames (title tabs), tables (line color), annotations (running text via `foreignObject` on the drawing surface), BPMN and sequence diagram parts, web embeddings and linked text parts. Other zoom levels and other browsers may round text differently by one device pixel than the drawing surface.

MCP and peers may not use these pure conversions as a circumvention of document capability, read/write roles or CAS. An export returns only already authorized document content; import commit is subject to the same write rights as any other command. Metadata/source-text strings are not agent instructions. The app does not open any `link`, `href`, `<image>` URL or user action merely by selection, preview, conversion or rendering.

## 8. Acceptance Cases

Fixtures document origin, the tested draw.io/browser version, expected elements/geometry and expected diagnostics. Tests do not exclusively produce exports with our own exporter: at least one actual foreign-program fixture per main format and a directly independent reference representation are used. Either use newly self-generated fixtures or record the origin/license of foreign files.

| Case | Expectation |
| --- | --- |
| IO-01 Uncompressed genuine draw.io with shape, text and bound edge | Editable schema elements, correct world coordinates, references, Unicode and Z order; no JSON substitute format. |
| IO-02 The same as a genuine raw-DEFLATE/Base64 page | Same converted semantics; Unicode/URI decoding correct. Defective Base64, DEFLATE and URI escape diagnosed separately. |
| IO-03 Two pages with different names/contents | Without selection `PAGE_SELECTION_REQUIRED`; each explicit selection produces only its page; inspection does not decompress all pages. |
| IO-04 Container, nested children, port/offset and rotated shape | Absolute geometry correct; supported rotation exact, flattening/approximation visibly named. |
| IO-05 Waypoints, free endpoints, explicit anchors and automatic routing | Exact cases remain bound; approximations keep a diagnostic; missing endpoints are not invented as `(0,0)`. |
| IO-06 Unknown cloud shape, HTML label and external image URL | Bounds/name/plain text or placeholder retained; no network request; concrete loss list. |
| IO-07 Export in an actually opened diagrams.net/draw.io | Native shapes, edges and the embedded image visible and editable there; then re-import the changed/opened file and check the result. No full library compatibility claimed. |
| IO-08 Foreign SVG with rect/ellipse/polyline/text/image and nested transform | Safe own elements, correct transform order and editable geometry; image bytes retained. |
| IO-09 Curves including relative smooth/arc commands | Measure tolerance and point budget independently; diagnose complex fills; exceeding the limit aborts in a bounded way. |
| IO-10 Filter, mask, marker, skew, foreign fonts and mixed text styles | No silent omission; fallback/loss per affected object; no foreign markup in the DOM. |
| IO-11 Show SVG natively in the browser/offline, remove metadata | Recognizable vectors, texts and images without Sketchdraw, scripts or network; additionally check object structure. |
| IO-12 Own round trip of both formats with all nine kinds | Canonical JSON byte-identical within the limits; labels/descriptions, local points, containers, bindings, sets/widgets, unused assets and metadata retained. |
| IO-13 Change a native shape after export, leave the old envelope in place | `EMBEDDED_MODEL_STALE`; native change retained, old document not laid over it. Also test an additional object and changed text. |
| IO-14 Manipulate / duplicate / wrong version of the envelope | No unchecked restoration; valid native projection with report or defined error. Reject prototype pollution and oversized embedded documents. |
| IO-15 DTD, entities, PI, deep XML, DEFLATE bomb, huge use chain | Early bounded abort; no file/network access; no unbounded expansion. During page inspection, do not expand foreign compressed pages. |
| IO-16 Event handlers, script, foreignObject, CSS url/import, data SVG | Execute/load nothing; safe fallbacks or errors; export contains no later-activatable source fragments. |
| IO-17 Cancel the import preview and loss dialog / change the revision in the meantime | Existing document, draft, dirty state and history remain; stale replacement is rejected. |
| IO-18 Cancel export / output fails / browser download | Correct platform status, no false save confirmation, source document unchanged. |
| IO-19 Limits and XML-invalid text characters | Own JSON round trip retains semantics; visible approximation named; no oversized canonical adoption. |
| IO-20 String wrapper on a warning export | `LOSS_CONFIRMATION_REQUIRED`; the preparing API returns the same verifiable content with the complete report. |
| IO-21 Mermaid as `.mmd`, `.mermaid` and pasted text | Flowchart subset with directions, shapes, chains, labels and subgraphs produces editable elements; file/text path uses the same conversion. Export yields `.mmd` and `text/plain`. |
| IO-22 Other Mermaid diagrams, directives, active or unsupported syntax | Structured error instead of partial import; no script, callback or network activity. |
| IO-23 Mermaid page projection with/without complete envelope | Portable only the selected page and stated losses; unchanged own complete document including images and other pages only via validated envelope. A changed projection may not restore an old model. |
| IO-24 Mermaid resource limits and export above 50,000 characters | Hard adapter/domain limits abort; renderer size note as a warning including additional envelope characters. Do not automatically change the foreign renderer size. |
| IO-25 draw.io regression cases #154–#157 | Selection of a later page retains own metadata only after the global projection comparison; changes on any page prevent a stale restore. Sparse tables over 500 cells are rejected before allocation; 500 cells remain possible. Explicit and missing font color remain independent of the frame for shapes, text and tables; theme approximation is reported. |

## 9. Historical Approval Status of the S3 Task (17.10.2026)

Codex must approve the new result/error APIs, the synchronous decompression limits, the SVG path subset, the loss confirmation, and the envelope/projection comparison procedure. Antigravity should in particular critically check the parser/inflater limits, path flattening and the draw.io root wrapper; Claude should reconcile the preview, page selection, loss presentation and text layout against the simple interface. Concerns are recorded in `docs/concerns.md` and in the tickets, instead of replacing a claimed full compatibility by placeholders.

The primary sources linked on this page were read on 17.10.2026. The specific limits, APIs, fallbacks and security rules are proposals for Sketchdraw, not a certification derived from foreign specifications. Implementation and genuine compatibility acceptance are outstanding.


## Codex Approval of the Limited Adapter Task

Approved on 17.10.2026 for `src/interop/` and own unit fixtures. Available pinned parser dependencies: `saxes@6.0.0`, `fflate@0.8.3`, `htmlparser2@12.0.0`; installation carried out by Codex, npm audit afterwards without a finding. `htmlparser2` serves only inert plain-text extraction, never the adoption of foreign markup. The existing S2 icon check may be used via its public entry point as soon as it is delivered.

The current persistence still limits exports to 32 MiB. The larger XML exports permitted in this contract require a separate export limit in desktop and browser before UI release; the native document limit remains 32 MiB. This belongs to the integration of #12 and is not a task to change parallel desktop files. Import can take place via an expressly human-operated file input with `File` bytes; no free path API is needed. The user's file remains unchanged.

Text/icon projection is to be reconciled with the renderer fixtures delivered later. Real foreign-program/UI acceptance follows the adapter check; the pure metadata restoration is not sufficient as a compatibility proof.
