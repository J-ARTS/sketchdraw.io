# S2 contract proposal: Diagram as Code and component catalog

Status: 17.10.2026. Architecture work for [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6), implementation for [#11](https://github.com/J-ARTS/de.sketchdraw.io/issues/11). **Approved by Codex for the limited codec / catalog task; not yet an implemented or tested capability.** Antigravity implements codec and catalog, Claude Code the operation; Codex confirms shared contracts and checks the results.

The binding requirements come from [Vision and roles](../AGENTS.md), [S1 v2](contracts.md), [domain types](../src/domain/types.ts), [architecture](architecture.md) and [UI research](design-research.md). In particular, IDs, geometry, order, accessible labels, resources and metadata must be preserved. An invalid or outdated code draft must not overwrite the valid document. The following syntax, catalog and limit decisions are agreed for the limited task; existing S1 TypeScript types are not changed by this document. Antigravity reports concrete implementation concerns before deviating behavior.

## 1. Format and public API

The native format is called **Sketchdraw Script v1**, file extension `.sketchdraw.txt`. It uses readable declarations with strict JSON properties. It is inspired by the readability of simple diagram languages, but is **not Mermaid syntax and not a Mermaid import**. There is neither automatic rearrangement nor implicit new IDs. Every valid scene remains editable in the canvas.

The already agreed exports remain in place:

```ts
// src/codec/index.ts
export function parseDiagram(source: string, contextDocument?: SketchDocument): ParseResult;
export function formatDiagram(document: SketchDocument): string;
```

- `parseDiagram` is pure: no file access, no network access, no registration of sets, no controller changes and no mutation of the context. Faulty inputs return `ok: false`; expected input errors do not throw. A success contains a fully domain-validated document, detached from the context.
- `formatDiagram` validates its document and throws `DomainValidationError` for invalid JS inputs. It always writes a **complete, self-contained readable document** including embedded assets and complete sets. Context references are an explicitly chosen notation when editing, not a hidden default export.
- Lossless means equality of the persistent document semantics after canonical domain serialization. Comments, indentation, the original notation of numbers and optional abbreviations are not preserved when formatting. Arrays, optional fields and all valid persistent values are preserved.
- `serializeDocument(parseDiagram(formatDiagram(doc)).document) === serializeDocument(doc)` holds for every currently domain-valid schema-1 document. In addition, reformatting is byte-identical. The codec must not introduce additional provider, widget, Unicode or icon rules as a silent schema change. Stricter rules for newly imported catalog data apply only at this explicitly chosen entry point; a general tightening of the document model requires its own version / migration decision.

## 2. Line grammar

One declaration stands on exactly one physical line. Line breaks in texts or SVG are written as the JSON escape `\n`. Empty lines and complete comment lines with `#` are allowed. Inline comments, multi-line JSON blocks, JSON5, commas between declarations and semicolons are not allowed.

```text
script        = header, document, { declaration | blank | comment } ;
header        = "sketchdraw 1" ;
document      = "document", WS, json-object ;
declaration   = element | asset | component-set | asset-ref | set-ref | drop ;
element       = kind, WS, json-string-id, WS, json-object ;
kind          = "rectangle" | "ellipse" | "diamond" | "text" | "path"
              | "image" | "connector" | "container" | "component" ;
asset         = "asset", WS, json-string-id, WS, json-object ;
component-set = "set", WS, json-string-id, WS, json-object ;
asset-ref     = "asset-ref", WS, json-string-id ;
set-ref       = "set-ref", WS, json-string-id, WS, json-object ;
drop          = "drop", WS, ("asset" | "set"), WS, json-string-id ;
```

This representation is a grammar sketch; `WS` is one or more spaces or tabs, IDs are normal JSON strings. Leading and trailing horizontal whitespace is allowed. Header and document declaration are the first two **non-empty and non-commented** lines and each appears exactly once. Further declarations may name resources before or after their use; the reference check takes place after complete reading. CRLF is accepted, output is LF. A single UTF-8 BOM at the start is accepted and not output.

### Mapping to the document

| Declaration | Mapping and restriction |
| --- | --- |
| `sketchdraw 1` | Format version 1 and `schemaVersion: 1`; other versions are errors, no automatic migration. |
| `document {...}` | Fields `id`, `title`, `metadata`. `title` is required; missing `metadata` means `{}`. `id` is required without context; if the ID is omitted, the context ID is explicitly used. A specified ID must match when a context exists. `schemaVersion`, `elements`, `assets` and `componentSets` are not allowed here. |
| `<kind> "id" {...}` | One element. The outer values supply `kind` and `id`; these keys are forbidden in the JSON object. All other `SketchElement` fields can be represented. The order of the element declarations is the complete z-order from back to front. |
| `asset "id" {...}` | One `SketchAsset` under the same record key; the JSON contains `mimeType`, `dataUrl`, `name`, but no second `id`. |
| `set "id" {...}` | One `ComponentSet`; JSON contains `name`, `version`, `components`, but no second `id`. The order of `set` / `set-ref` is the complete set order. The order of components, aliases, widgets and options is preserved. |
| `asset-ref "id"` | Copies exactly this asset from the context. Without context or with a missing ID an error. Nothing is loaded. |
| `set-ref "id" {"version":"1.0.0"}` | Copies exactly the context set with this ID and version. The only permitted JSON key is `version`; a missing or deviating version is an error. |
| `drop asset "id"` / `drop set "id"` | Confirms the removal of an existing context resource. Without a matching context resource an error. The marker is not persisted. Remaining references make the overall document invalid. |

IDs are unique within the respective domain namespaces. Two element declarations with the same ID, or several declarations of the same resource — including `asset` together with `asset-ref` or `drop` — are errors. Element, asset and set IDs may be identical to one another, insofar as the existing domain contract allows these separate namespaces. The codec does not invent an additional global ID prohibition.

### Compact, versioned abbreviations

`x`, `y`, `width` and `height` are required for every element. There is no silent layout. A missing `rotation` means `0`. A missing or partial `style` is supplemented only by missing **mandatory fields**:

```json
{"stroke":"#1f2937","fill":"transparent","strokeWidth":2,"opacity":1,"fontSize":16,"textAlign":"left","strokeDash":"solid"}
```

This is the proposed fixed default of Script v1, independent of UI presets or a later changed element factory. A missing optional `fontFamily` is not inserted as a new field; the domain interprets it as agreed as `sans`. All other optional fields remain absent when omitted. `null` is **not a patch operation** in complete document declarations and is only permitted if the persistent field type explicitly allows it; the current optional element fields do not allow it. The formatter writes complete mandatory fields and therefore no abbreviations dependent on UI settings.

Supplement #176 (13.11.2026): a `connector` line may omit position and routing if `from` and `to` name elements on the same page: `connector "request" {"from":{"elementId":"web"},"to":{"elementId":"api"}}`. The parser then computes `x`, `y`, `width`, `height`, two `points` and missing `anchor` from the mutually facing side midpoints and sets `connectorRouting: "elbowed"`, unless something else is specified. Lines with `points` are taken over unchanged; the canonical output always contains the complete geometry.

### Resources and explicit deletion

When a context exists, **every** asset and set ID contained there must in the script be either fully declared, explicitly referenced or explicitly removed with `drop`. Mere omission yields `RESOURCE_OMITTED`, even for currently unused assets. New resources may be added. As a result, a shortened draft causes no unnoticed resource loss, and a normal element deletion causes no automatic asset cleanup.

An identical ID reference with changed asset content is an explicit resource change via a complete `asset` declaration. Complete set declarations are likewise explicit changes; the codec keeps the current domain rules, while the catalog import described below additionally protects against unwanted overwriting. The parser produces a complete candidate; its application as `replace` is a normal validated controller transaction with undo. There is no deletion of external files and no cleanup of other history states.

Without context the script is a complete new snapshot: only declared resources exist. `asset-ref`, `set-ref` and `drop` require context and are therefore errors here. A context is not a registry fallback: a resource used in the script but not declared is not automatically taken over. Built-in components too must be explicitly available through a `set` or `set-ref`.

## 3. Determinism, diagnostics and limits

The formatter writes header, document, assets sorted by ID, sets in persisted array order and finally elements in z-order. Exactly one blank line stands between these groups; after the last content follows exactly one LF. JSON tails are compact on one line, their object keys recursively sorted; array order and string values are preserved. The domain serialization with two spaces remains unchanged — Script is a different format. Numbers follow the same lossless JavaScript JSON representation; `-0` becomes `0`, no geometric rounding. Comments are not generated.

The parser receives, while reading, an assignment of JSON paths to source ranges. `ParseDiagnostic.line/column` are one-based; columns and optional end columns count UTF-16 code units, end positions are exclusive. This matches JavaScript editor offsets and must be tested with emoji before an error position. Semantic errors point, where possible, to the affected JSON field, otherwise to the associated declaration; missing global mandatory information points to the end of the header / document. Context errors are displayed at the reference or, for omitted resources, at the document declaration. `issuePath` uses the domain path, `elementId` only for element references.

Proposed stable codes: `FORMAT_VERSION`, `EXPECTED_HEADER`, `EXPECTED_DOCUMENT`, `UNKNOWN_DECLARATION`, `JSON_SYNTAX`, `DUPLICATE_JSON_KEY`, `DUPLICATE_DECLARATION`, `UNKNOWN_FIELD`, `CONTEXT_REQUIRED`, `CONTEXT_ID_MISMATCH`, `RESOURCE_MISSING`, `RESOURCE_OMITTED`, `RESOURCE_VERSION_CONFLICT`, `LIMIT_EXCEEDED` and the specific domain validation codes. No machine-dependent raw messages of a JSON parser as the only error format. A failed parse never returns a partially valid document.

Required protective measures:

- Before decomposition check a maximum of **32 MiB UTF-8** for the complete script; the generated canonical document is also subject to the existing 32 MiB limit. No circumvention by references to large context resources. `formatDiagram` explicitly rejects an oversized script output.
- Additionally proposed: JSON nesting depth 64 and 100 emitted diagnostics; the fixed schema-1 structure lies below this. No additional line-count limit may exclude the round trip of a valid document with many resources. After the error ceiling a closing note appears that further errors may exist. The S1 limits for elements, text, points, assets and containers apply unchanged. The limits are safety limits, not a performance guarantee.
- The JSON detection must recognize duplicate object keys **before** an overwriting `JSON.parse` and capture source ranges. A limited JSON tokenizer followed by a parser is sufficient; `eval`, `Function`, dynamic imports and executable expressions are forbidden. A simple regex split of complete JSON tails is not sufficient.
- Forbidden keys `__proto__`, `constructor`, `prototype` on every object level, unknown schema fields, non-finite numbers and invalid references are rejected according to the existing domain. Build records with safe own keys; no uncontrolled object merging. Existing permitted strings are preserved completely, including individually occurring UTF-16 surrogates that the formatter writes as a JSON escape; no new Unicode normalization or rejection.
- Assets remain embedded and checked PNG / JPEG / WebP data; no implicit URL retrieval. Links follow the existing domain validation. Texts and metadata remain text, not HTML content. Embedded set icons are stored losslessly and, before display, receive a separate check into a safe tree representation; the display limit is not a silent data filter of the codec.
- No DOM / canvas / Node dependency in the codec. A worker execution in the renderer is optional; it does not change any API or error semantics. Before passing to the controller, the complete candidate is domain-validated.

`CodeDraft.baseRevision` is **not** checked by the parser: the renderer keeps the draft, the parse result and the base revision, and on application passes `expectedRevision: baseRevision` and `source: 'code'`. A revision conflict keeps the draft and the current canvas. Even a successful parse permits no silent rebase. In context mode the renderer must use for parsing the same document snapshot on which the draft is based, not unnoticed the newest state.

## 4. Catalog API as a proposed supplement

The following types / exports are **newly proposed** and will only be implemented after coordination. Existing `ComponentSet`, `ComponentDefinition`, `SketchElement` and `DocumentCommand` remain the persistent basis.

```ts
// src/catalog/index.ts
export const builtInComponentSets: ComponentSet[];
export function validateComponentSet(input: unknown): ComponentSet;
export function parseComponentSet(source: string): ComponentSet;

export interface InstantiateComponentRequest {
  set: ComponentSet;
  type: string;
  id: string;
  at: Point; // absolute top-left document coordinates
  parentId?: string;
  label?: string;
  metadata?: Record<string, string>;
}

export interface ComponentInstantiation {
  element: SketchElement;
  command: DocumentCommand;
}

export function instantiateComponent(
  document: SketchDocument,
  request: InstantiateComponentRequest,
): ComponentInstantiation;

export function prepareComponentSetImport(
  document: SketchDocument,
  set: ComponentSet,
): DocumentCommand | null;
```

All functions are pure. Errors are `DomainValidationError` with path and stable code. Results are detached values; mutating a result changes neither the input nor the built-in catalog. `builtInComponentSets` is deeply frozen at runtime, even if the agreed array type is initially exported for compatibility reasons. No consumer may mutate it.

### Instantiation and import

1. `instantiateComponent` validates document, set, selected type, free element ID, position and optional container. `type` must match exactly one definition of the specified set; names and aliases are search aids, not IDs. The IDs are generated by the caller so that tests and agent calls remain deterministic.
2. The new element has `kind: 'component'`, `componentType: request.type`, `x/y: at`, the default size of the definition and rotation 0. `text` is the component name; `label` is the explicit requirement or likewise the name. It takes over the permitted documentation URL and definition metadata, then permissible request metadata. The complete style arises from the v1 mandatory defaults explicitly fixed above and the partial definition style. An optional `parentId` is set without geometric conversion; it must point to a container. No automatically created children, external resources or network requests.
3. If the set is missing in the document, `command` is a batch of `set-component-sets` with the previous sets plus the new set, followed by `add` with exactly this element. This batch is one undo unit. If an identical set is present, `add` suffices. The result is validated against the input document by the domain before being returned; the caller dispatches it with its expected revision. The separately returned `element` corresponds exactly to the command content.
4. `prepareComponentSetImport` produces `set-component-sets` with a validated set appended at the end; if the set is already identical, `null`. It does not change the controller. `parseComponentSet` accepts exclusively a JSON object for a complete `ComponentSet`, at most 2 MiB UTF-8, with the same protection against duplicate / forbidden keys and unknown fields.
5. Identity during **catalog import / instantiation** is set ID plus exact version and content. The same ID / version with different content is `SET_CONTENT_CONFLICT`; the same ID with a different version is `SET_VERSION_CONFLICT` on import / instantiation, even if the name is the same. No automatic update of used definitions. A later explicit migration requires a separately described, atomically validated procedure. For S2 the user can import a different set under a new ID and new type names. A complete set declaration in the code editor, however, is treated as an explicit document change under the existing domain rules; the codec does not enforce a subsequent version requirement for already valid documents.
6. Component types are unique throughout the document, regardless of set ID. A collision between two sets is `COMPONENT_TYPE_COLLISION`, not "the last set wins". A set may exist in the document without instances. Removing a used set is a validation error.

### Identity, scope and widgets

The following rules concern **new catalog imports and instantiations**, not the general validity of an existing document or its code round trip. Set ID and type use the existing ASCII ID characters and a maximum of 128 characters. A type begins with the provider plus a dot: `aws.`, `azure.`, `gcp.`, `generic.` or `custom.`; custom types additionally use a stable organization / set namespace, e.g. `custom.acme.queue`. Version is a non-empty, at most 64 characters long, opaque identifier without control characters; there is no semver comparison and no "latest". Starter sets use `1.0.0` for clarity.

Proposed additional limits: at most 128 sets per document, 2,000 definitions in total, 200 aliases per definition, 32 widgets per definition, 100 options per select widget. Strings are subject to the existing text limits and the overall document limit. Widgets have unique keys within their definition matching `[A-Za-z][A-Za-z0-9_-]{0,63}`, a non-empty label and exactly one known `kind`. `select` requires a non-empty list of unique options; other widget types forbid `options`.

Widget values are stored in `SketchElement.metadata`, without a new persistent schema:

```text
widget:<componentType>:<widgetKey>
widget:aws.compute.instance:region
widget:custom.acme.queue:capacity
```

A widget value is always a string. `text` allows normal text, `number` a canonical finite JSON number as a string (`String(Number(value)) === value`, so `-0` is not canonical), `select` exactly one declared option. Missing values are permissible; there are no implicit mandatory fields or hidden widget defaults. The UI writes numbers only after successful validation and keeps invalid input as a local draft.

The new catalog / widget editor uses the prefix `widget:` for its own values. When instantiating new and when editing a known widget, its namespace and value are checked. **Existing arbitrary metadata keys / strings, however, remain valid and lossless**, even if they happen to use this prefix or no longer match a definition. The UI shows such values as free metadata or reports a widget assignment without deleting them. A definition change may not silently discard or reinterpret existing widget values. The codec does not normalize metadata strings to numbers and does not enforce a subsequent namespace reservation in the general schema 1.

### Secure icon contract

`iconSvg` is an optional decorative symbol; the accessible name and description come from the normal text fields. For S2 a deliberately small, fully checkable SVG subset is proposed: `svg`, `g`, `path`, `rect`, `circle`, `ellipse`, `line`, `polyline`, `polygon`. At most 64 KiB UTF-8, 256 elements, depth 16 and 10,000 numeric path / point values per symbol. The root node has a `viewBox` of four finite numbers with positive width / height; coordinate magnitudes and dimensions each remain at most 1,000,000. Nested `svg` elements are not allowed.

Permitted attributes are enumerated positively per tag: necessary geometry, `viewBox`, `fill`, `stroke`, `stroke-width`, `opacity`, `fill-rule`, `stroke-linecap`, `stroke-linejoin` and on the root element `xmlns` with the standard SVG namespace. Colors are `none`, `currentColor` or hex colors; `url(...)` is excluded. Geometry and path values are checked with a limited parser. For v1 no transforms, CSS, IDs or references. Further SVG functions are only permitted with an extended positive policy.

Concretely, geometry attributes are `path: d`, `rect: x/y/width/height/rx/ry`, `circle: cx/cy/r`, `ellipse: cx/cy/rx/ry`, `line: x1/y1/x2/y2`, `polyline/polygon: points`; `g` has no geometry attributes. `svg` receives exclusively `viewBox`, optional `xmlns` and the permitted presentation attributes. Dimensions / radii are not negative, `opacity` lies in 0–1, `stroke-width` in 0–1,000. `fill-rule` is `nonzero|evenodd`, `stroke-linecap` is `butt|round|square`, `stroke-linejoin` is `miter|round|bevel`. Hex colors have 3, 4, 6 or 8 hex digits. Paths support initially only `M/L/H/V/C/Q/Z` and their relative lowercase variants, with SVG-conformant argument counts; unknown commands are errors. Normal numeric SVG values including exponents are permitted, units and percentage values not. The rule is deliberately narrower than general SVG.

DOCTYPE / entities, processing instructions, unknown namespace prefixes, script, `foreignObject`, event handlers, `style`, `href` / `xlink:href`, images, animation, filters, external references and fonts are errors. An XML parser may not resolve any DTD or external entities. No regex sanitization as a security boundary. The only permitted XML character references are the five built-in entities and valid numeric character references; they may not inject forbidden attribute values. SVG text and geometry are not evaluated by any executable expressions.

The icon check produces either a separately validated, limited tree representation or a declared error; it does not change the stored string. The renderer creates its own SVG nodes only from this tree representation; no unchecked `v-html` or document markup. A missing icon, or an existing icon not supported by this representation set, receives its own generic symbol. Its original `iconSvg` string remains in the document and in the codec, insofar as it is valid according to the existing domain. On the explicitly new catalog import an unsuitable icon may reject the import with a concrete message; it is not removed silently. A DOM-free check must likewise be available in Node / agent adapters. A general tightening of the persistent schema is thereby not decided.

### Small, honestly labeled starter catalog

Proposed sets: `sketchdraw.generic`, `sketchdraw.aws`, `sketchdraw.azure`, `sketchdraw.gcp`, each `1.0.0`. All symbols are own simple representations with documented project provenance; no claim of official manufacturer icons or complete service coverage.

| Provider | Limited example types | Search aliases as examples |
| --- | --- | --- |
| generic | `generic.service`, `generic.database`, `generic.queue`, `generic.user`, `generic.network` | API, database, queue, user, network |
| aws | `aws.compute.instance`, `aws.storage.object`, `aws.database.relational` | Compute, EC2, S3, RDS |
| azure | `azure.compute.vm`, `azure.storage.blob`, `azure.database.sql` | Virtual Machine, Blob, SQL |
| gcp | `gcp.compute.instance`, `gcp.storage.object`, `gcp.database.sql` | Compute Engine, Cloud Storage, Cloud SQL |

Manufacturer references name example roles in the diagram; the catalog display names the provider and the limited scope. Documentation links are added only after source verification. Search hits must consider name, provider, category and aliases; an empty search shows all available components, a zero-hit result offers an explanatory display and a reset. Search does not change the document. The concrete search / filter UI is decided by Claude Code within this semantics.

## 5. Example scripts

These examples are target fixtures, **not yet passed parser tests**. They use the defaults fixed above. After formatting, the supplemented mandatory fields are explicitly visible.

### Two elements and one bound connection

```text
sketchdraw 1
document {"id":"demo.architecture","title":"Web und API","metadata":{"owner":"Team"}}

rectangle "web" {"x":40,"y":80,"width":140,"height":70,"text":"Web","label":"Web-Anwendung"}
rectangle "api" {"x":320,"y":80,"width":140,"height":70,"text":"API","description":"Bearbeitet Anfragen"}
connector "request" {"x":180,"y":115,"width":140,"height":0,"points":[{"x":0,"y":0},{"x":140,"y":0}],"from":{"elementId":"web","anchor":{"x":1,"y":0.5}},"to":{"elementId":"api","anchor":{"x":0,"y":0.5}},"text":"HTTPS"}
```

### Own set, widget and persistent style change

```text
sketchdraw 1
document {"id":"demo.queue","title":"Arbeitswarteschlange"}

set "acme.core" {"name":"Acme-Komponenten","version":"1.0.0","components":[{"type":"custom.acme.queue","name":"Queue","provider":"custom","category":"Messaging","aliases":["Warteschlange"],"defaultWidth":160,"defaultHeight":80,"style":{"fill":"#e0f2fe"},"widgets":[{"key":"capacity","label":"Kapazität","kind":"number"}]}]}

component "jobs" {"x":80,"y":80,"width":160,"height":80,"componentType":"custom.acme.queue","text":"Jobs","label":"Job-Warteschlange","style":{"fill":"#e0f2fe","strokeDash":"dashed"},"metadata":{"widget:custom.acme.queue:capacity":"100","team":"Platform"}}
```

### Short draft with explicitly adopted resources

This draft requires a snapshot of `demo.assets` that contains the valid asset `logo` and the set `sketchdraw.generic` in version `1.0.0`. Further context resources would likewise have to be declared.

```text
sketchdraw 1
document {"title":"Lokale Ressourcen"}
asset-ref "logo"
set-ref "sketchdraw.generic" {"version":"1.0.0"}

image "brand" {"x":40,"y":40,"width":120,"height":80,"assetId":"logo","label":"Projektlogo"}
component "service" {"x":240,"y":40,"width":160,"height":80,"componentType":"generic.service","text":"Dienst"}
```

### Explicit removal of resources

With the same context this draft removes the resources and replaces the existing element list with a text element. No remaining image or component element may reference the removed resources.

```text
sketchdraw 1
document {"id":"demo.assets","title":"Bereinigte Skizze","metadata":{}}
drop asset "logo"
drop set "sketchdraw.generic"
text "note" {"x":40,"y":40,"width":260,"height":60,"text":"Ressourcen ausdrücklich entfernt."}
```

## 6. Acceptance and open coordination

The following cases are to be checked independently by Codex; they are not tests already executed.

| ID | Case | Expectation |
| --- | --- | --- |
| S2-C01 | All nine element kinds, complete and optional styles, label / description, container, rotated targets, connector anchors, asset bytes, free metadata, sets / widgets / aliases / icons | Standalone format / parse preserves the canonical domain serialization exactly; element, set and widget order remains. |
| S2-C02 | Decimal numbers with high precision, `-0`, Unicode, quotes, backslashes and text with line breaks | No geometry rounding; strings unchanged; repeated formatting byte-identical. |
| S2-C03 | Comments, CRLF, BOM, default style and downstream resource declarations | Valid according to the defined grammar; canonical output is LF and without comments / BOM. |
| S2-C04 | Unknown version / fields, duplicate IDs / JSON keys, invalid references and cycles | Structured errors at a verifiable line / UTF-16 column; no partial model and no context mutation. |
| S2-C05 | Asset / set reference without context, wrong set version, wrong document ID | Explicit context / version error, no download and no fallback to built-ins. |
| S2-C06 | Omit a context asset / set, remove it explicitly, keep referencing it on removal | Omission fails; valid `drop` works; remaining reference fails. Formatted new snapshot then needs no tombstones. |
| S2-C07 | Size / depth limits, extremely many errors, forbidden keys and malicious SVG | Limited processing, unambiguous input errors according to the applicable domain, no execution or network request. Unsupported existing icons remain as data and are displayed via a generic symbol. Check limits also for documents enlarged by context. |
| S2-C08 | Instantiate a component from a missing set, then again from the same set | First command contains the set adoption plus the element; second has no set duplicates; in each case one undo unit. Inputs / catalog remain unchanged. |
| S2-C09 | Same set ID / version with different content, different version, duplicate types, unknown type / container, duplicate element ID | Unambiguous conflicts, no partial catalog or document change. |
| S2-C10 | Text / number / select widgets, foreign namespace, invalid numbers and unknown options | Widget editor / new creation check new values. Existing arbitrary metadata strings remain preserved in the codec; no silent conversion, rejection of the whole document or removal. |
| S2-C11 | Change canvas → open / change / apply code → edit canvas again | No re-layout; IDs, accessible properties, resources and style changes remain editable. |
| S2-C12 | Create code draft → agent / peer changes the current revision → apply old draft | Revision conflict; both states accessible, canvas unchanged, draft preserved. Context references still based on the old snapshot. |
| S2-C13 | Close / open panel, correct errors, native undo in the text field, keyboard / pointer catalog insertion, zero hits | No draft loss, accessible error navigation, no accidental document undo while typing, insertion possible without drag. |
| S2-C14 | Currently valid existing documents with non-namespaced component types, arbitrary `widget:` metadata, individual UTF-16 surrogates and icons outside the new representation set | Standalone format / parse remains semantically lossless. No new domain restriction; insecurely displayable icons are replaced only visually. |

Before the start of implementation, confirm: (1) the exact Script v1 defaults, (2) the stricter policy solely for new catalog imports / instantiations as well as the separate safe icon tree representation with fallback, (3) the explicit `drop` rules for context resources. Open architecture question for later: should a new schema version generally receive stricter provider / widget / icon rules, and how would existing documents be migrated? **For S2 no such schema change is presupposed.** These are routine architecture decisions by Codex with feedback to the implementers; no new user approval results from them. A broader Mermaid syntax, automatically migrated catalog versions and larger official cloud icon libraries are not promised S2 properties.

## Review of this draft

Created from the local contracts and research results linked above. Graphify was queried before the targeted source review; its index still contained contract headings of the older v1 state, therefore the actual S1 v2 text was read as authoritative. Actually passed: five local document references present, four example scripts with a total of 13 syntactically valid JSON tails, no trailing spaces. This was a static Python check of the document, not evidence of an implemented codec. Product, codec, catalog and UI tests have not been executed until implementation. Root maintains GitHub, ledger and graph projection after adoption of this draft.

## Approval for codec / catalog by Codex

The versioned script defaults, explicit resource references / deletions and instantiation contracts are accepted. No subsequent tightening of the valid schema-1 existing data by the codec. New catalog imports may receive stricter rules; the UI must replace unprocessable decorative icons with a generic symbol. For this, a DOM-free, positively validated tree representation is used. `jsonc-parser@3.3.1` can provide strict JSON including source positions; disable comments / trailing commas and additionally check duplicate keys in the tree. `saxes@6.0.0` can read XML structure; explicitly reject DOCTYPE / PI / disallowed entities / namespaces, no external resolution. Library parsing alone is not an SVG approval. Primary sources: [Microsoft JSON parser](https://github.com/microsoft/node-jsonc-parser), [Saxes](https://github.com/lddubeau/saxes).


## Supplementary public icon contract

The actual delivered entry point `src/catalog/index.ts` additionally exports the following safe display functions; Codex confirms this API for renderer / interop without extending the icon profile above:

- `parseSafeIconSvg(svg: string): { ok: true; tree: SafeSvgRootNode } | { ok: false; code: string; message: string }`.
- `validateSafeIconSvg(svg: unknown, path?: string): SafeSvgRootNode`, errors as DomainValidationError.
- `resolveCatalogIcon(iconSvg?: string): { tree: SafeSvgRootNode; isFallback: boolean; warning?: { code: string; message: string } }`.
- `SafeSvgRootNode` contains `tag:'svg'`, `viewBox:string`, `parsedViewBox:{minX,minY,width,height}`, `xmlns` with the fixed SVG namespace, safe readonly `attributes` and readonly `children`. Child nodes have `tag`, `attributes`, `children`, no free HTML payload.
- `validateWidgetValue(widget, value, path?)` returns the checked string or throws DomainValidationError; no boolean success. `formatWidgetMetadataKey(type,key)` constructs the agreed metadata key.
- `searchCatalogComponents(sets = builtInComponentSets, query = '', providerFilter = 'all')` returns separate `{set,component}` values.

The implementer's own additional tests must check these actual signatures and the released policy. Deviating fixtures with root width/height, stroke-dasharray, clip-rule or set ID colon prefix are no reason to extend the icon / type profile silently.
