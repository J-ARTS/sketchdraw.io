# Acceptance of #153–#157 and follow-up defect #180 on 13.11.2026

Responsibility: Codex root coordinates the target branch, GitHub and closure; the delegated Codex reviewer `interop_audit` performs the cross-check and temporary implementation. Actual external sparring: Claude Code 2.1.323, `claude-fable-5-2`, effort `high`, read/glob/grep only. Fable ran no tests. No commits, pushes or ticket closures by this reviewer.

Checked basis: `main` at `8df300656e28f6a7fb19ae9f6185ae236725fc9c`. Existing parallel changes by other reviewers were preserved. The earlier interop corrections from `bdfbb20` are ancestors of this state; the initial core sources and regressions corresponded to the checksums in `153-local-validation.json`. Graphify was queried first in a targeted way; the hits gave too little specific context, so source review followed.

## Criteria decision

| Ticket | Finding / acceptance | Step still required |
| --- | --- | --- |
| #153 | SVG, draw.io and Mermaid flowchart reachable in the existing panel; real downloads, preview/confirmation, cancellation, page selection and accessible operation confirmed by 13 current UI tests. Existing conversion, security, resource and platform regressions passed. The actual Fable sparring produced three confirmed table findings, now corrected. | Root integrates the new corrections and performs the overall acceptance. |
| #154 | Own model is also read from page 1 for a later page, checked against the visible tree of all pages and only then limited to the selection. Manipulations on both pages discard metadata. New v1/v2 checks retain this behavior. | Root reconciliation after integration. |
| #155 | Existing cell product limit applies before the factory. New edge case: sparse label with 49,997 characters becomes 50,015 characters through padding; now rejected before the factory with `LIMIT_EXCEEDED`. Regression monitors actual factory calls. | Integrate the new local change. |
| #156 | Font color independent of the border; new normalization covers `#rgb`, `#rgba`, `#rrggbbaa`, `rgb()` and `rgba()`. The cell contract remains six-digit opaque hex. Alpha/transparency and fractions are explicitly approximated. | Integrate the new local change. |
| #157 | Missing/unresolved font color receives independent black with a theme note; explicit colors and unchanged own models are preserved. Shapes/text/tables and unchanged own roundtrip checked. | Root reconciliation; no additional product fix needed. |
| #180 | Export defect reproduced and minimally corrected independently: cell font/fill instead of outer table style; separate outline is preserved. Old v1 files remain verifiable, new v2 files use the new projection. | Integration and root acceptance; independent re-check completed. |

The older CI blocker named in the tickets is outdated: the current run [43388981883](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/43388981883) read out via GitHub on `8df3006` has five successful jobs, including Windows/Linux/macOS, UI/Electron/directory package and P2P. This CI confirms the basis, not the new local changes of this audit.

## Fable findings and independent cross-check

Original report: `2026-11-13-interop-fable.md`; actual metrics: `2026-11-13-interop-fable.json`. Session `f9c4893e-d23e-4684-8a7b-76dd039d34c1`, actual model from assistant events `claude-fable-5-2`, result `success`, `is_error: false`, 44 turns, 474.973 seconds. The CLI reports 5.8534772 USD list price; this is not a payment record. One joint review run, not a multiple full allocation of the effort to each ticket.

- **F1, P2 confirmed (#156):** Supported foreign color notations were passed unchanged to the narrower cell contract and caused `INVALID_DOCUMENT` for the whole file. Ten color regressions failed before the change. Normalization now lies immediately before the assignment to cell styles; transparent ink/fill uses black/white with a diagnosis, partial alpha keeps the hue opaque with a diagnosis.
- **F2, P2 confirmed (#180):** The default table projected the outer contour `#cbd5e1` as font, while cells use `#242424`. Five of eight new export cases failed before the fix. The first visible cell now supplies font/fill; mixed colors trigger `STYLE_APPROXIMATED` for `table.colors`. The exactly formatted table remains in metadata. The existing flat native table model is not extended.
- **F3, P3 confirmed (#155):** Padding tabs could exceed the text budget only after allocation. The additional budget calculation takes `sum(columnCount - row.length)` into account before `createTableDocument`. The repro failed before the correction and passed afterwards; no factory call in the rejected case.
- **F4, P3 checked, no further blocker (#157):** Many missing font colors consume the limited diagnosis budget. `DiagnosticCollector.finalize()` explicitly adds `DIAGNOSTICS_TRUNCATED` as a warning on truncation. No claim of lossless conversion arises and no silent bypassing of confirmation. A different prioritization would be an optional UX improvement, not an unfixed data error.
- Further review hypotheses (Mermaid arrow variants, deliberately limited syntax, large metadata) were not adopted as confirmed defects. No general Mermaid compatibility or identical foreign layouts are claimed.

## Projection contract #180

The envelope structure remains `format=sketchdraw-interop`, `version=1`, `encoding=base64-json`; only new draw.io exports raise `projection` to `drawio-v2`. SVG/Mermaid remain with their existing projections. `decodeEnvelopeWithProjection` accepts only the known format/version combinations.

`drawio-v1` is reconstructed exclusively with the old outer table color; `drawio-v2` exclusively with the new cell color. `drawioProjectionForValidation` is an internal check path, not an option for normal exports. Both compare the complete visible XML tree. There is no blind trust in metadata, no general version fallback and no attempt to overwrite external visible changes with old metadata.

The fixture `tests/unit/interop/fixtures/table-colors-v1.drawio` was created before the export change with the unchanged v1 exporter. It contains table cell colors, own IDs/metadata and two pages. Regressions check v1 restore, v2 restore, page manipulations, wrong/unknown version, color change with stale envelope, portable reimport and mixed colors.

## Actual checks

Environment macOS 14.6.1 arm64, Node 22.16.0. Tests run by Codex, not by Fable. The logs are stored locally under `/tmp`; source hashes and result summary in `2026-11-13-interop-validation.json`.

| Check | Result |
| --- | --- |
| Initial interop/Mermaid platform units | 10 files / 138 tests passed. |
| New import regressions before fix | 11 failed, 18 passed; expected red. |
| Interop after F1/F3 correction | 10 files / 149 tests passed. |
| New #180 regressions before fix | 5 failed, 3 passed; expected red. |
| `npm run test:unit -- tests/unit/interop tests/unit/platform/mermaid-export.spec.ts` after all product fixes | 11 files / 159 tests passed including both post-review regressions; `/tmp/sketchdraw-interop-final-unit.log`. |
| Interop UI after core fixes, before the two small diagnosis corrections | 13/13 passed, 23.8 seconds; isolated temporary Playwright configuration on port 5187, same tests/browser/assertions, `/tmp/sketchdraw-interop-final-ui.log`. |
| `npm run typecheck` | Failed due to a parallel MCP type deviation at `src/mcp/server.ts:39`, `DocumentConnection` versus `AgentClient`; handed over to Root. Interop changes without type errors reported there. Root has subsequently confirmed the corrected overall typecheck and 48/48 MCP tests successfully; the earlier failed attempt remains as history. |
| `git diff --check` for own areas | Passed. |

Windows/Linux, installers, publication and general foreign-program layout fidelity were not run again here for these new local changes. The existing historical 19 Mermaid reference parser cases are earlier evidence, not a new run. Root takes over the final overall check and integration.

## Independent follow-up review and final corrections

Actual follow-up run `0741b543-de19-44b1-bfc6-99048bffebdf`, model `claude-fable-5-2`, 45 turns, 386.089 seconds, `success`, `is_error: false`. Original report and unchanged CLI metrics: `2026-11-13-interop-fable-followup.md` / `.json`; reported list price 4.0630112 USD. This joint run covers #145/#155/#156/#180 and is likewise counted once.

Fable found no blocker in budget, color normalization or version checking. Two small confirmed export diagnosis defects were then corrected: equal-colored hex values differing only in capitalization no longer produce a mixed-color warning; in the portable export the warning names the actual loss (`effect: omitted`) without promising embedded metadata. Two targeted regressions and the complete interop/platform unit suite now pass with 159 tests. The original v1 projection remains unchanged. No third Fable run is claimed for these limited follow-up corrections. The UI was checked before these two diagnosis corrections; Root takes over the final overall state.

## Handover

Own product files: `src/interop/common.ts`, `src/interop/drawio.ts`, `src/interop/export.ts`; regressions `tests/unit/interop/153-review.spec.ts`, `tests/unit/interop/table-export.spec.ts`, `tests/unit/interop/fixtures/table-colors-v1.drawio`. Factual result update in #180, comment 6848065693. The separate Graphify assignment #145 is documented in `2026-11-13-graphify-audit.md`. Unpublished changes are not yet a ticket closure.
