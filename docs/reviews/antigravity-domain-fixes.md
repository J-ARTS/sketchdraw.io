# Antigravity domain repair report — issues #18, #19, #20, #21

## Run and tool metadata

- **Responsible agent:** Google Antigravity (`logic`, `interface`)
- **Model / mode:** Gemini 4 Argon (High)
- **Assigned tickets:** [Issue #9](https://github.com/J-ARTS/de.sketchdraw.io/issues/9), [Issue #15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15), follow-up bugs `#18`, `#19`, `#20`, `#21` per `docs/reviews/codex-domain-findings.md`
- **Tool use:** Exclusively file tools (`view_file`, `replace_file_content`, `write_to_file`) within the approved write area (`src/domain/` except `types.ts`, `tests/unit/domain/`, `docs/reviews/antigravity-domain-fixes.md`). No changes to `src/domain/types.ts` or to the independent test files `tests/unit/domain.spec.ts`, `tests/unit/domain-review.spec.ts` and `tests/unit/geometry-acceptance.spec.ts`.

---

## 1. Repaired findings and checked follow-up paths

### #18 — Inverse rotation for bound end points of rotated connectors
- **Cause:** `syncConnectorEndpoints` (`src/domain/geometry.ts`) and the detaching path in `delete` (`src/domain/commands.ts`) converted the world anchor point (`resolveAnchorWorldPoint(target, anchor)`) into local connector coordinates merely by translation (`world.x - connector.x`, `world.y - connector.y`), without inverting the connector's own rotation around its bounding-box center `(connector.x + connector.width / 2, connector.y + connector.height / 2)`.
- **Solution and follow-up paths:**
  - In `src/domain/geometry.ts` the browser-pure function `worldToElementLocalPoint(element, world)` was added, which for `rotation !== 0` exactly inverts the clockwise rotation of the connector around its box center `(x + width / 2, y + height / 2)` (`R(-theta)`) and handles cardinal angles (`0°`, `90°`, `180°`, `270°`) losslessly, while the target transformation `resolveAnchorWorldPoint(target, anchor)` remains unchanged.
  - `syncConnectorEndpoints` (`src/domain/geometry.ts`) uses `worldToElementLocalPoint` both for `from` (`points[0]`) and for `to` (`points[last]`). The inverse transformation therefore applies for `add`, for direct `update` (movement, resizing or rotation of connector or target) and for implicit movement through shifted parent containers.
  - The detaching path during direct or cascading deletion of a target element in `delete` (`src/domain/commands.ts`) likewise uses `worldToElementLocalPoint(el, world)`, so that the visible world end point is exactly preserved after removing `from`/`to`.

### #19 — Restoration of `ElementKind` after `replace` in per-actor undo/redo
- **Cause:** `SCALAR_ELEMENT_FIELDS` in `src/domain/controller.ts` did not contain `kind`, because `update` patches may not change `kind`. However, since `replace` (or `delete` + `add` of the same element ID in a `batch`) can validly change `kind` with the same element ID, `evaluateTransition` ignored the `kind` difference between `expectedDoc` and `targetDoc`.
- **Solution and follow-up paths:**
  - `'kind'` was added to `SCALAR_ELEMENT_FIELDS` (`src/domain/controller.ts`) without restricting valid `replace` transactions.
  - Uninvolved fields of other actors (e.g. foreign position or text changes on the same element) remain untouched during undo/redo of a `kind` change; competing `kind` changes by another actor are recognized as `HISTORY_CONFLICT`.
  - In `evaluateTransition` the connector and container consistency checks were extended to `expEl.kind`, `curEl.kind` and `tgtEl.kind` as well as to the own geometry of bound connectors (`hasSameGeometry(nextEl, tgtEl)`); invalid feature combinations after a `kind` change (e.g. foreign `points`, `rotation !== 0` on containers or foreign child references on non-containers) are rejected as `HISTORY_CONFLICT` via the final `validateDocument(candidateDoc)` check.

### #20 — Canonical JSON byte budget (`MAX_DOCUMENT_JSON_BYTES`) at all validation and commit boundaries
- **Cause:** `validateDocument` did check individual limits (element count, text lengths, asset bytes) but not the UTF-8 byte size of the canonical JSON serialization (`32 MiB`). As a result, `validateDocument`, `applyCommand`, `createController` and `controller.dispatch` could accept documents that only failed later during the subsequent `serializeDocument` with `DOCUMENT_JSON_TOO_LARGE`.
- **Solution and follow-up paths:**
  - In `src/domain/validation.ts`, `canonicalizeValue`, `formatCanonicalDocument` and `validateAndSerializeDocument` were combined as browser-pure, input-preserving helper functions.
  - `validateDocument` now checks, for every structurally valid document, the exact canonical JSON output (recursively sorted keys, `-0 -> 0`, 2 spaces indentation, `LF` line breaks including a closing `\n`, JSON string escaping such as `\"`/`\\`/`\uXXXX` and UTF-8 byte encoding via `TextEncoder`) against `DOMAIN_LIMITS.MAX_DOCUMENT_JSON_BYTES`.
  - `serializeDocument` (`src/domain/serialization.ts`) uses `validateAndSerializeDocument(document).serialized` directly, without mutual recursion (`validation -> serialize -> validation`) and without double serialization.
  - The budget therefore applies before any state, revision or history mutation in direct `validateDocument`, `applyCommand`, `createController`, `controller.dispatch`, `deserializeDocument` as well as in `controller.undo` / `controller.redo` / `controller.getHistoryState` (via `evaluateTransition`).

### #21 — Safe integer revisions (`Number.isSafeInteger`) and overflow protection for `dispatch`, `undo`, `redo`
- **Cause:** `createController` and `validateCommandContext` checked revisions with `Number.isInteger` instead of `Number.isSafeInteger`, which accepted `2 ** 53` and let `revision + 1 === revision` break the CAS invariant. In addition, when `currentRevision === Number.MAX_SAFE_INTEGER` there was no overflow check before incrementing in `dispatch`, `undo` and `redo`.
- **Solution and follow-up paths:**
  - `createController` and `validateCommandContext` (`src/domain/controller.ts`) now require `Number.isSafeInteger(...)` and `>= 0` (with `-0 -> 0` normalization) and reject `2 ** 53` with `DomainValidationError` (`code: 'INVALID_REVISION'`).
  - Semantic no-ops in `dispatch` (including multi-step `batch` commands without net change) return before the increment check and remain unrestrictedly permissible at `Number.MAX_SAFE_INTEGER`.
  - State-changing `dispatch`, `undo` and `redo` calls check `Number.isSafeInteger(currentRevision + 1)` before every mutation of `currentDoc`, `currentRevision`, `undoStack`/`redoStack` and before subscriber notifications; on impending overflow `DomainConflictError` (`code: 'REVISION_OVERFLOW'`) is thrown.
  - `getHistoryState(actorId)` likewise takes `Number.isSafeInteger(currentRevision + 1)` into account and consistently reports `canUndo: false` or `canRedo: false` at `Number.MAX_SAFE_INTEGER`, including the conflict justification.

---

## 2. Changed files

- `src/domain/geometry.ts`: `worldToElementLocalPoint` added and integrated into `syncConnectorEndpoints`.
- `src/domain/commands.ts`: `worldToElementLocalPoint` used when detaching in `delete`; redundant second validation in `add` without adjusted connectors avoided.
- `src/domain/validation.ts`: canonical JSON serialization and UTF-8 byte budget check (`MAX_DOCUMENT_JSON_BYTES`) integrated into `validateAndSerializeDocument` / `validateDocument`.
- `src/domain/serialization.ts`: `serializeDocument` switched to `validateAndSerializeDocument` (no recursion).
- `src/domain/controller.ts`: `'kind'` added to `SCALAR_ELEMENT_FIELDS`, connector/container transition checks sharpened, `Number.isSafeInteger` check and `REVISION_OVERFLOW` protection before state/history/revision mutation implemented in `dispatch`, `undo`, `redo` and `getHistoryState`.
- `tests/unit/domain/domain-extended.spec.ts`: additional unit tests for `#18`, `#19`, `#20` and `#21` including follow-up paths added.
- `docs/reviews/antigravity-domain-fixes.md`: this repair report.

---

## 3. Checks

- **Checked state:** Local repair of `src/domain/` and `tests/unit/domain/domain-extended.spec.ts` against `docs/reviews/codex-domain-findings.md`, `tests/unit/domain.spec.ts`, `tests/unit/domain-review.spec.ts` and `tests/unit/geometry-acceptance.spec.ts`.
- **Static code and contract check:** All four reproduced failure scenarios and their follow-up paths were checked against the independent regression tests and the requirements of `tsconfig.app.json`.
- **CLI test and typecheck execution (`npx vitest run tests/unit/domain.spec.ts tests/unit/domain-review.spec.ts tests/unit/geometry-acceptance.spec.ts tests/unit/domain/`, `npm run typecheck:config`):** **not run** (reason: shell/RunCommand tools are prohibited in this run as instructed; execution is done by Codex).
