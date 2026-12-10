# Antigravity domain implementation report — issue #9 (S1 v2)

## Run and tool metadata

- **Responsible agent:** Google Antigravity (`logic`, `interface`)
- **Model / mode:** Gemini 4 Argon (High)
- **Assigned ticket:** [Issue #9](https://github.com/J-ARTS/de.sketchdraw.io/issues/9) (contract basis: [Issue #6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6), `docs/contracts.md` S1 v2, `docs/decisions/0001-shared-document-contract.md`, test specification [Issue #15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15))
- **Tool use:** Exclusively file tools (`view_file`, `write_to_file`, `replace_file_content`) within the approved write area (`src/domain/` except `types.ts`, `tests/unit/domain/`, `docs/reviews/antigravity-domain.md`).

---

## 1. Implemented files and module structure

| File | Purpose and contract coverage |
| --- | --- |
| `src/domain/index.ts` | Stable public entry point per `docs/contracts.md`: re-export of `./types` and export of `DOMAIN_LIMITS`, `DomainValidationError`, `DomainConflictError`, `createDocument`, `createElement`, `validateDocument`, `applyCommand`, `serializeDocument`, `deserializeDocument` and `createController`. |
| `src/domain/limits.ts` | Immutable (`Object.freeze`) definition of `DOMAIN_LIMITS` with explicit typing (`DomainLimits` incl. index signature `readonly [key: string]: number` for compatibility with `noUncheckedIndexedAccess: true` and `Readonly<Record<string, number>>`). |
| `src/domain/errors.ts` | Structured error classes `DomainValidationError` (`readonly issues: ValidationIssue[]`) and `DomainConflictError` (`readonly code: string; readonly currentRevision?: number`). |
| `src/domain/geometry.ts` | Browser-compatible geometry, transformation, clone and equality functions: `-0` normalization (`normalizeZero`), calculation of transformed anchor points clockwise around the element center (`resolveAnchorWorldPoint` with exact cardinal angles for 0°/90°/180°/270°), synchronization of bound connector end points (`syncConnectorEndpoints`), recursive container descendants (`collectDescendantIds`) as well as deep clone and comparison functions (`areDocumentsEqual`, `areElementsEqual`, `cloneDocument`). |
| `src/domain/validation.ts` | Complete runtime validation (`validateDocument`, `validateElementIntrinsic`, `validateAsset`, `validateDocumentationUrl`) against untrusted input: defense against prototype pollution (`__proto__`, `constructor`, `prototype`), unknown fields, `undefined` values, cyclic object graphs, invalid IDs, dimension/coordinate limits, container cycles/depth overruns (`MAX_CONTAINER_DEPTH = 32`), invalid URLs (only absolute `http:`/`https:` URLs without embedded credentials), and checking of Base64 assets including decoded byte size (`MAX_ASSET_BYTES`, `MAX_TOTAL_ASSET_BYTES`) and binary magic bytes for PNG (`89 50 4E 47 0D 0A 1A 0A`), JPEG (`FF D8 FF`) and WebP (`RIFF....WEBP`). |
| `src/domain/serialization.ts` | Deterministic JSON serialization (`serializeDocument`: recursively lexicographically sorted object keys, preserved array order, `-0 -> 0`, 2 spaces indentation, `LF` and a closing `\n`) as well as size- and schema-checked deserialization (`deserializeDocument` with UTF-8 byte check against `MAX_DOCUMENT_JSON_BYTES = 32 MiB` via `TextEncoder`). |
| `src/domain/factories.ts` | Browser-compatible factories `createDocument` and `createElement` for all nine `ElementKind` variants with positive default dimensions (in particular directly selectable default text geometry), `fontFamily: 'sans'` and validation of all `overrides`. |
| `src/domain/commands.ts` | Immutable (`immutable`) execution of all `DocumentCommand` variants (`add`, `update`, `delete`, `reorder`, `rename`, `set-component-sets`, `set-metadata`, `batch`, `replace`) including `null` field deletion, field-wise merging of `style` and `metadata`, one-time shifting of container descendants in absolute coordinates, preservation of visible connector end points when detaching/deleting, rejection of deviating document IDs in `replace`, and atomic batch execution (`MAX_BATCH_COMMANDS = 1000`, `MAX_BATCH_DEPTH = 4`). |
| `src/domain/controller.ts` | Revision-managed `DocumentController` (`createController`): detached snapshots, CAS check (`expectedRevision`, `REVISION_CONFLICT` with `currentRevision`), ignoring of semantic no-ops without revision/history/subscriber side effects, fault-tolerant subscriber notification after commit, and conflict-protected undo/redo per `actorId` at field, reference and z-order level (`HISTORY_CONFLICT` / `HISTORY_EMPTY`). |
| `tests/unit/domain/domain-extended.spec.ts` | Supplementary requirement-oriented unit tests for `createDocument`/`createElement` (all 9 element kinds), `replace` with a deviating document ID, JPEG/WebP magic-byte check, `reorder` permutations and undo conflicts, as well as dependency and subscriber isolation in the controller. |

---

## 2. Comparison with the binding S1 v2 decisions

1. **No Node dependencies in `src/domain/`:**
   The entire domain uses only standardized ECMAScript and Web APIs (`TextEncoder`, `Uint8Array`, `URL`, `crypto.randomUUID` with a deterministic fallback) and is fully compatible with `tsconfig.app.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `verbatimModuleSyntax: true`, `"types": []`).
2. **Patch semantics and null deletion (AG-01):**
   `null` removes optional element fields or individual metadata keys (`metadata: null` removes the entire field). `undefined` is rejected with `DomainValidationError` in documents, patches and metadata as a non-JSON-capable value. `points: null` on connectors as well as changes to `id`/`kind` or duplicate IDs within an `update`/`delete` are rejected.
3. **Container world coordinates and connector tracking (AG-02):**
   Shifts of a container (`dx`, `dy`) move its transitive descendants exactly once by the same delta, provided the child has no own explicit position change in the same `update`. Size changes alter only the container boundary; reparenting alters no geometry. Bound connector end points (`from`/`to`) are resolved on target movement, target rotation and before cascading deletion with the same clockwise transformation.
4. **Conflict-protected per-actor undo/redo (AG-05):**
   `src/domain/controller.ts` evaluates for every undo/redo step (`evaluateTransition`) field by field whether the properties changed by the actor, container parent relationships, connector bindings and z-order neighborhoods in the current document still match the expected state. Uninvolved elements and fields of other actors remain untouched. In case of competing changes to the same field, new dependencies (e.g. a foreign child in an added container) or non-reconstructable stacking order, the operation is rejected without side effect with `DomainConflictError` (`code: 'HISTORY_CONFLICT'`) and reported in `getHistoryState(actorId)` via `undoConflict`/`redoConflict`.

---

## 3. Concerns and notes for follow-up sprints

There are **no blocking objections** to the binding contract S1 v2; all requirements from `docs/contracts.md` could be implemented without contradiction. Two non-blocking points for S2+ for Codex's attention:

1. **Limiting the history depth per actor (S2+):**
   For S1 the controller holds the undo/redo entries per `actorId` in memory (`dataUrl` strings of assets, as immutable JS strings, occupy no duplicate memory). For very long sessions with many coarse geometry transactions, an optional limit (e.g. `MAX_HISTORY_ENTRIES_PER_ACTOR`) can be added in S2.
2. **Explicit asset compaction (AG-09 / S2+):**
   As laid down in `docs/contracts.md`, `delete` deliberately keeps orphaned assets in the document. Once an explicit compaction command is added in a later sprint, it should be reconciled with the active undo/redo stacks of the controller, so that no undo of a deleted `image` element fails on a missing `assetId` reference.

---

## 4. Checks and open verification gaps

- **Checked state:** Implementation of `src/domain/*.ts` and `tests/unit/domain/domain-extended.spec.ts` against `src/domain/types.ts` and `tests/unit/domain.spec.ts`.
- **Static contract and type check through code inspection:** All exports, method signatures, error types and limits were compared line by line against `docs/contracts.md`, `tsconfig.app.json` and `tests/unit/domain.spec.ts`.
- **Execution of CLI checks (`npm run typecheck:config`, `npm run test:unit`):** **not run** (reason: shell/process tools were blocked in this run as specified; the execution of the test and typecheck commands is done by Codex).
