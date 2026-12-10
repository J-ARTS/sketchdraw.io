# Codex implementation Interop — Issue #12

Status: 17.10.2026, local uncommitted changes. Actual tool: OpenAI Codex. The five helper files previously delivered by Antigravity (`types`, `limits`, `diagnostics`, `xml`, `compression`) were retained, checked and corrected; this delivery is not a further Antigravity execution. Codex took over with explicit user approval after external quotas were exhausted. GitHub status, ledger and Graphify are coordinated by Root.

## Implemented contract

`src/interop/index.ts` exports the synchronous, pure APIs `inspectDrawio`, `importDrawio`, `importSvg`, `prepareDrawioExport`, `prepareSvgExport`, `exportDrawio`, `exportSvg`, contract types, `InteropError` and limits. No controller, file access, network, live DOM or renderer import. Preview, dirty/save dialog, user confirmation and commit remain the task of the store/frontend integration.

- draw.io: real mxGraph XML, raw-DEFLATE/URI/Base64 pages, explicit multi-page selection, user-object cells, parent/port coordinates, rotation, containers, native shapes, inert HTML labels, embedded raster images, local `def(n)` image references, and bound/free connectors. Stencils, layouts and routing that cannot be represented exactly receive diagnostics or labeled placeholders.
- SVG: native primitives, groups/containers, nested viewports, transform chains, local `use` expansion, images, text and M/L/H/V/C/S/Q/T/A/Z paths. Curves are converted adaptively into editable paths; Bézier and arc deviation are checked independently and numerically. Skew/mirroring is converted into paths for vectors. Unsupported text layouts and clip/filter/style effects are reported approximations.
- Both exports produce native editable drawing objects for all nine domain types. Components receive safe catalog icons in SVG and labeled rectangles with a loss report in draw.io. No pure JSON wrapper. Visible text uses `text || label || ''` as the canvas does; the root finding on label-only, empty `text` and component label is corrected and secured without metadata.
- Own round trips retain the complete validated document only after comparison of the entire native projection: namespace identity, attributes, order, root bounds, transformations, texts, image bytes and additional native objects. Attribute order, comments and structural formatting are irrelevant. Unknown projection versions or native changes yield `EMBEDDED_MODEL_STALE`; damaged envelope data yields `EMBEDDED_MODEL_INVALID`. The visible projection remains authoritative on fallback.
- Export results contain the report and `requiresConfirmation`; string compatibility functions throw `LOSS_CONFIRMATION_REQUIRED` on warnings. The import function returns no partially valid candidate. Explicit ID/title overrides are reported.

## Security and resource checks

Saxes processes XML namespace-aware with input, node, depth and attribute limits. DTDs, entities, processing instructions, XInclude, duplicate attributes/IDs and reference cycles are rejected. The XML node limit is applied jointly to the outer file and the selected unpacked page for compressed draw.io files. Export outputs are also checked against the XML import limits before return. Text, diagnostics, provenance, generated points, asset bytes and canonical document size remain limited. Diagnostics are capped at 200 entries at intake, followed by a truncation warning.

The portable inflater uses the pinned `fflate@0.8.3` with at most 1,024 compressed bytes per push; output bytes are checked before being added to the result collection. The source analysis of the installed implementation accounts for the 32 KiB look-back window, at most 258 output bytes per DEFLATE length pair and the buffer growth `cbuf(bt + 131072)`. The temporary working volume per bounded push therefore stays finite and in the low MiB range; the exact derivation is documented at the wrapper. This is an analysis of the pinned version, not a measured heap benchmark. Completeness and remaining bytes of the stream are additionally checked; these private state fields must be re-verified on any fflate update. Negative tests cover output limit, truncated streams and appended bytes.

Active SVG/HTML content is neither executed nor used as live DOM. External resources receive diagnostics/placeholders. Image assets are limited to domain-validated PNG/JPEG/WebP data. Color names are explicitly limited to the set documented in `common.ts`; unknown colors/CSS are approximated with a report. Local reference expansion and curve generation check their budgets before unbounded growth.

## Actual checks

Checked state: files in `src/interop/`, `tests/unit/interop/`, `tests/fixtures/interop/` on 17.10.2026; Darwin arm64, Node v22.16.0, Vitest v5.0.5.

| Check | Result |
| --- | --- |
| `./node_modules/.bin/vitest run tests/unit/interop/interop.spec.ts` | Passed: 30 tests, 1 file; final run 16:38:43, 340 ms. |
| `./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --noUnusedLocals --noUnusedParameters --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2023,DOM --types node src/interop/*.ts tests/unit/interop/interop.spec.ts` | Passed, exit 0; including the test file. |
| draw.io/SVG third-party program acceptance, renderer/desktop integration, complete repository suite | Not run here; will be checked separately by Root after the frontend connection. |

The 30 tests comprise independent native XML, compressed pages and page selection, all nine element types with exact own round trip and additional native projection without metadata, labeled shapes, text ink/opacity, images, port/container/anchor geometry, transform order, local reuse, all curve commands and numerical error bounds, and negative parser, compression, reference, metadata and budget cases. No test is skipped.

Earlier negative runs were not counted as passed: they uncovered a padding-bit error in the adopted Base64 decoder and a wrong image URI separation in the draw.io style. Both were corrected; an initially invalid test component definition was also corrected. The last green run contains these corrections and the subsequent Root label finding.

The frontend reviewer then found an incomplete `ElementStyle` in the new label test. This was corrected with complete defaults. The targeted typecheck was therefore extended to the test file; its first run without explicit Node types failed on `node:fs`/`node:path`/`Buffer`; the run documented above with available Node types is green.

The fixtures `native.drawio` and `native.svg` are explicitly hand-written independent references, not files exported from foreign surfaces. Provenance and remaining acceptance are stated in `tests/fixtures/interop/README.md`.

## Sources and remaining integration

For the native draw.io image syntax, the primary documentation was checked: `image=data:image/png,<base64>` drops `;base64` because of the style separator; import supplements it for the domain's own data-URL asset. See [Shapes and Stencils](https://github.com/jgraph/drawio/wiki/Shapes-and-Stencils). Page compression, root user objects and `defs/def data` were compared with [File Format](https://github.com/jgraph/drawio/wiki/File-Format).

Next steps outside this backend scope: Root checks real diagrams.net editing and browser SVG display; the frontend connects page selection, preview, diagnostics/loss confirmation and existing document switching rules. The 96 MiB export limit that Root edited in the file adapter must be able to carry this output, while native documents keep their 32 MiB limit. Platform/UI/MCP/P2P authorization is not replaced by pure conversion. No claim of a completed overall integration or a completed GitHub ticket.
