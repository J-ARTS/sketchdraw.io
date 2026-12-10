Actual Claude Code review from 13.11.2026, CLI 2.1.323, `claude-fable-5-2 --effort high`, session `f9c4893e-d23e-4684-8a7b-76dd039d34c1`. Read/Glob/Grep only; no tests. Metrics in `2026-11-13-interop-fable.json`. The original report contains unverified hypotheses; Codex cross-check in `2026-11-13-interop-audit.md`.

# Sparring #153–#157 — Fable 5.2/high, read-only

I did not execute anything; all cases are derived from the code, not measured. I could not run `graphify query` because I only had Read/Glob/Grep available.

**Result:** In the Mermaid adapter, the panel and the envelope verification I found no new material defect. Two new P2 findings concern table colors in the draw.io path (#156), plus two P3 edge cases (#155, #157).

## 1) Completion readiness per ticket

| Ticket | Assessment |
| --- | --- |
| **#153** | Ready to close after reading. All three formats hang off the existing panel, the export runs via `bridge.exportFile`, and the Mermaid note explicitly names only flowcharts. Errors only produce a preview; the dirty abort keeps it. A guest receives a new local document on import, with no write access to the host document (`whiteboard.ts:778–788`, `:818–820`). |
| **#154** | Ready to close. The later page is restored via the envelope of the first page; the whole file tree is always compared (`drawio.ts:170–173`, `:219`). Moved or duplicate envelopes grant no authority without complete projection equality. |
| **#155** | Core criteria met: text and cell product checks come before `createTableDocument` (`drawio.ts:328–334`), and the splitting is linear. A P3 edge case returns the wrong error code (F3). |
| **#156** | Met and tested for six-digit hex colors. For other explicit color notations the whole import aborts (F1), and our own export writes the border color as `fontColor` for tables (F2). I would fix F1 before closing or track it as a linked follow-up bug. |
| **#157** | Ready to close. The default ink `#000000` is independent of the border, `fontColor=default` is mapped with a warning, and our own round trips remain untouched (`drawio.ts:103–112`). `#000000` is mirrored in dark mode via `themeColor`, so it stays readable. P3 note on the diagnostic budget (F4). |

## 2) Findings

### F1 · P2 · Table cell with a non-six-digit color discards the whole file (#156)

- **Location:** `src/interop/drawio.ts:338`, `src/interop/common.ts:57–70`, `src/domain/validation.ts:201` and `:478`.
- **Cause:** `color()` passes `#rgb`, `#rgba`, `#rrggbbaa`, `rgb()/rgba()` and `transparent` (from `none`) through unchanged. The domain requires exactly `^#[0-9a-fA-F]{6}$` for cell `fill` and `color`.
- **Minimal input:** the `foreignTable` helper from `153-review.spec.ts` with `fontColor=#f00;`. Likewise `fontColor=rgb(255,0,0)`, `fontColor=none`, `fontColor=#ff000080` or `fillColor=#fff`.
- **Expected:** red cell text; for alpha or `none` an approximation with `STYLE_APPROXIMATED`.
- **Actual:** `finish()` throws `INVALID_DOCUMENT` (`common.ts:144–150`). The whole file, including its other pages, cannot be imported. No partial import and no mutation occurs.
- **Reach in our own path:** An outer table style set via MCP such as `stroke: '#f00'` ends up as `fontColor=#f00` in the export via `safeTextColor`. The portable or stale re-import then fails in the same way.
- **Fix:** Normalize to six-digit hex before assigning to `entry.style`: expand `#rgb`, convert `rgb()`, and set alpha and `transparent` to the default with a warning. This does not change the projection.
- **Regression:** the five inputs above; each import succeeds and the cell color is six-digit.

### F2 · P2 · Own draw.io export writes the border color as `fontColor` for tables (#156/#157, export side)

- **Location:** `src/interop/export.ts:20–22` and `:264`, `src/domain/factories.ts:37`, `src/renderer/components/SelectionToolbar.vue:239–249`.
- **Cause:** `safeTextColor` returns `textColor ?? stroke`. The outer table style has `stroke: '#cbd5e1'` by default and no `textColor`. The toolbar changes only the cell styles for tables, never the outer style.
- **Sequence:** Create a default table and label it. Export as draw.io without an embedded model, or with a model and then change anything in draw.io. Import again.
- **Expected:** cell ink as in the original (`#242424` or the chosen cell color).
- **Actual:** All cells receive `color: '#cbd5e1'` on `#ffffff`, that is, barely legible text. Because the color counts as explicit, there is no diagnostic. In draw.io itself the label also appears light gray. The SVG export is correct; it uses `cell.style.color` (`export.ts:87`).
- **Fix:** In `nativeDrawio`, derive `fontColor` and `fillColor` for tables from the cells (uniform cell color, otherwise the first cell).
- **Catch:** This changes the `drawio-v1` projection. Already exported files with tables then verify as stale and lose the envelope restore. Therefore this belongs in its own ticket with a deliberate decision; Root decides.
- **Regression:** default table, `prepareDrawioExport(doc, { embedDocument: false })`, re-import, cell color differs from the outer `stroke`.

### F3 · P3 · Filled tabs near 50,000 characters return `INVALID_DOCUMENT` instead of `LIMIT_EXCEEDED` (#155)

- **Location:** `src/interop/drawio.ts:328` and `:340`, `src/domain/validation.ts:1174`.
- **Cause:** The raw length of the label is checked. `tablePlainText` pads missing cells with tabs, up to about 456 characters more.
- **Minimal input:** `'a\tb\tc\td\te\tf\tg\th\ti\tj\n' + 'x'.repeat(49_975) + '\ny'`. That is 49,997 raw characters and 30 cells; padded 50,015.
- **Expected:** `LIMIT_EXCEEDED` or acceptance.
- **Actual:** `INVALID_DOCUMENT` from `finish()`. No partial result, no over-allocation; only the code deviates from the criterion.
- **Fix:** Check the padded length before `createTableDocument`: raw length plus the sum of `columnCount − row.length`.

### F4 · P3 · Per-cell theme hint halves the diagnostic budget (#157)

- **Location:** `src/interop/drawio.ts:110–112`, `src/interop/diagnostics.ts:40–47`.
- **Cause:** Every labeled cell without `fontColor` produces its own warning, because the dedup key contains path and ID. For draw.io files this is the normal case. With `html=1`, `TEXT_FORMATTING_LOST` is added.
- **Consequence:** From around 100 labeled vertices onward the limit of 200 is reached before the edge loop runs. `EDGE_ENDPOINT_UNRESOLVED` and detached terminals disappear behind `DIAGNOSTICS_TRUNCATED`. Before #157 the threshold was about 200.
- **Fix:** Report the missing `fontColor` hint once per page. Unresolved explicit values such as `default` may stay per cell.

## 3) Remaining limits and hypotheses

- **Bidirectional export edges:** The 20 fixtures under `docs/reviews/fixtures/153-mermaid/` contain no `<-->`, `<-.->` or `<==>`. The export produces `n0 <-->|"t"| n1` (`mermaid.ts:441–445`). I expect Mermaid 12 to accept this; however the stored parser evidence does not cover it. One fixture in the existing checker would suffice.
- **Valid Mermaid with misleading code:** `A -->|a) b| C` and `subgraph "Titel"` end as `MERMAID_SYNTAX_INVALID` instead of `UNSUPPORTED`. There is no partial import and no silent loss.
- **Many envelopes:** With `pageIndex: 'all'`, every page with its own envelope triggers a full verification attempt (`drawio.ts:263`). This is bounded by 100 pages and 96 MiB; unmeasured and not a blocker.
- **Projection drift:** A fixture of a v0.1.1 export is still missing as a test. The direction stays safe (stale instead of a wrong restore).
- **Not checked:** SVG import, P2P session teardown during import as a guest beyond the authority switch, pixel and layout fidelity in draw.io or Mermaid.

## Nothing found after reading

- **Mermaid import:** Statement splitting, edge shapes, subgraph membership and label decoding lead to explicit rejection on deviations. The scans are linear, and the limits apply before expansion.
- **Mermaid envelope:** It only applies at the start of a line outside quotes and brackets. The comparison is exact to the character apart from `trim()` and CRLF; duplicates are an error.
- **Panel races:** `serial`, authority and revision checks discard stale file reads and export snapshots. The watcher on format, embedding and page cleans up synchronously. `pendingImport` is a deep copy and is discarded on abort or close.
- **Export limits:** Browser bridge and Electron persistence use 96 MiB for interchange formats, matching the adapter.
