# Fable 5.2 / high — Import and export #153

Actual independent read-only review via Claude Code CLI 2.1.321; session `a2327c2e-97f8-479d-b658-60aea0a73996`, call `--model claude-fable-5-2 --effort high`. Measured metrics separately in `153-fable-metrics.json`, brief in `153-fable-prompt.md`. The original report below explicitly contains hypotheses; the Codex cross-check follows afterwards. Fable ran no tests.

## Original report

The review was carried out exclusively by reading; I ran nothing, and all cases are derived from the code, not measured. Result: #154 and #155 hold on reading, #156 only with an explicit `fontColor`. The Mermaid adapter has two blockers: quadratic regexes before the limits, and missing evidence that the export is valid in real Mermaid.

- **State of the file:** `src/interop/mermaid.ts` was changed during the review (subgraph membership was added). Line references refer to the second reading state.
- **Graphify:** I could not run `graphify query`, because only Read/Grep/Glob were available to me.

## Findings

### F1 · P1 · Quadratic regexes run before the size limits (question 4)

- **Case a, `mermaid.ts:307`:** The fence regex `/^```mermaid\s*\r?\n([\s\S]*)\r?\n```$/i` runs on up to 96 MiB before the 8 MiB limit takes effect. An input consisting of the fence line, N line breaks and an `x` without a closing fence costs about N²/2 steps, because `\s*` and `[\s\S]*` backtrack against each other.
- **Case b, `mermaid.ts:34`:** The HTML check `/<\/?[a-z!][^>]*>/i` runs before the text limit in line 45. A label `A["<a<a<a…"]` without `>` scans to the end for every `<a`; `group()` (line 138) even passes the entire statement.
- **Impact:** `convert()` runs synchronously in the renderer (`InteropPanel.vue:52`). A few hundred KB already freezes the surface, even when text is merely pasted.
- **Minimal fix:**
  - Split the fence linearly: check the first line, `endsWith`, `slice`, `includes`.
  - In `label()`, first cap the raw length (e.g. `MAX_TEXT_LENGTH * 10` because of entities).
  - Write the tag check as an `indexOf` loop that aborts as soon as no `>` follows any more.
- **Regression:** Both inputs with N = 200,000 must end under a fixed time limit with `MERMAID_SYNTAX_UNSUPPORTED` or `LIMIT_EXCEEDED` respectively. The test in `mermaid.spec.ts:105` only uses `'x'.repeat` and does not hit this case.

### F2 · P1 · Validity in real Mermaid is unproven; three outputs are suspicious (question 1)

- **Proven:** `mermaid` is not listed in `package.json`. Unit, UI and Electron tests only check the own importer or `/^flowchart\s/m` (`tests/ui/interop.spec.ts:153`, `desktop.spec.ts:131`).
- **Suspicion a, `mermaid.ts:384–390`:** Text-less elements become `n0[""]` or `subgraph n0[""]`. To my knowledge, Mermaid's string token requires at least one character; then the entire diagram would be a parse error. The UI round-trip test exports exactly such a rectangle.
- **Suspicion b, `mermaid.ts:368`:** `:` and `/` remain unescaped.
  - `fa:fa-home` would be rendered by Mermaid as an icon.
  - For a line with `style` or `classDef` plus `:` and an entity (e.g. label `stylesheet https://a.b/c?x=1`), Mermaid's entity preprocessing, to my recollection, removes the last `;`, and the text is distorted.
- **Suspicion c:** Line breaks become `#10;`; Mermaid renders this as whitespace without any diagnostic pointing to it.
- **Minimal fix:** Output empty text as `" "` and normalise it to `''` on import; remove `:` and `/` from the whitelist; add a warning for multi-line labels.
- **Timing:** Every change to `projection()` already makes exported v1 files "stale", because the projection is the verification key. The fix therefore belongs before the first release.
- **Regression:** Run `mermaid.parse()` once in the target version as a dev test over fixtures: empty text, `fa:fa-x`, `style:x(y)`, Unicode, self-edge, edge to a subgraph, free endpoint, empty document.

### F3 · P2 · Valid Mermaid is silently misread instead of rejected (question 2)

- **Case a, `mermaid.ts:154–168`:** The labelled form blindly searches for the next `-->`.
  - `A --x B --> C` yields an edge A→C with label "x B"; node B disappears. The same applies to `--o`.
  - `A -- t --- B --> C` yields A→C with label "t --- B".
  - `A -- t ---> B` yields the label "t -".
  - Analogously for `==` and `-.`. The existing test only covers `A---oB`.
- **Case b, `mermaid.ts:134–138`:** `subgraph Data Layer` receives the ID `Data`. A second `subgraph Data Store` is rejected as a duplicate; a node `Data` referenced later hangs on the subgraph instead of on a node of its own.
- **Impact:** Content and topology deviate from the source without diagnostics; fidelity is reported as `supported-subset`.
- **Minimal fix:**
  - After `--` or `==`, reject a directly following `x` or `o` as `UNSUPPORTED`.
  - Reject unquoted edge text containing `--`, `==`, `-.` or `.-`, as well as `-`, `=` or `.` at the edges.
  - For subgraph titles with spaces, assign a synthetic, non-referenceable ID.
- **Regression:** `errorCode(…, 'MERMAID_SYNTAX_UNSUPPORTED')` for the five edge cases; two subgraphs with the same first word must be importable.

### F4 · P2 · CRLF destroys the own round trip (questions 3 and 6)

- **Case, `mermaid.ts:350`:** The comparison is character-exact apart from `trim()`. After `git autocrlf` (default on Windows) or an editor with CRLF, `visible` contains `\r\n`, and the import reports `EMBEDDED_MODEL_STALE`.
- **Impact:** The direction is safe and is diagnosed. Nevertheless, an own file whose content is unchanged loses other pages, images, notes and IDs after confirmation. This contradicts the goal "Git-friendly".
- **Minimal fix:** Normalise `visible` to `\n` before the comparison. This is lossless, because the own projection encodes CR and LF in labels as `#13;` and `#10;`.
- **Regression:** `importMermaid(contents.replace(/\n/g, '\r\n'))` yields `own-roundtrip`. In addition, a counter-test that a real label change with CRLF is still "stale".

### F5 · P2 · Restored multi-page document shows the wrong preview and no diagnostic (questions 3 and 5)

- **Case:** The preview always shows `pages[0]` (`InteropPanel.vue:29`). However, only the page from the file's `pageIndex` is verified. Whoever exports page 2 and imports it again sees page 2 in the text field and page 1 in the preview.
- **Missing diagnostic:** `finish(ctx, options, document)` returns no diagnostics on this path and `requiresConfirmation=false`.
- **Impact:** The projection binds only the texts and topology of one page. All other pages, assets, comments and links come unverifiably from the comment line, are presented as "own unchanged round trip" and are not shown before being taken over. The trust model corresponds to opening a native file; nothing is overwritten, because the import creates a new document.
- **Minimal fix:** Add an info diagnostic `EMBEDDED_MODEL_RESTORED` with the page number and the verified page, and show the verified page in the preview.
- **Regression:** UI test: export page 2 with embedding, import it again; the preview contains "Zweite Seite" (second page) and the report names two pages.

### F6 · P2 · The entire file is mirrored into the text field (question 5)

- **Case, `InteropPanel.vue:68` and `:129`:** `source` is bound to `<textarea :value>`. An own export with embedded images (embedding is the default, assets up to 20 MiB) is a single Base64 line in the two-digit MiB range. `tests/ui/interop.spec.ts:103` fixes the mirroring for small files.
- **Impact:** I expect layout stalls and high memory consumption exactly in the own round trip; I have not measured this.
- **Minimal fix:** Mirror file contents only up to about 200 KB; above that, show the file name and a note; `source` remains internally.
- **Regression:** UI test with a `.mmd` of several MiB including envelope: the text field stays empty, the preview shows the own round trip.

### F7 · P3 · #156 separates the font colour only with explicit `fontColor`

- **Case, `drawio.ts:103–107`:** If `fontColor` is missing, `textColor` stays empty, and renderers such as the table fall back to the outline colour (`ElementView.vue:23`, `drawio.ts:333`). A foreign cell with `strokeColor=#ff0000` but no `fontColor` receives red text; draw.io uses the default font colour there.
- **Fixed in place:** `153-review.spec.ts:95` explicitly requires this fallback. That is a decision for Codex, not an oversight.
- **Minimal fix:** For foreign cells without `fontColor`, set the default ink (own exports always write `fontColor`), or at least report `STYLE_APPROXIMATED`.
- **Regression:** A rectangle with `strokeColor=#ff0000` and no `fontColor` yields `textColor !== '#ff0000'`.

## Unverified hypotheses

- **Keyword prefix:** The IDs `endpoint{n}` (`mermaid.ts:401`) begin with `end`. Older Mermaid lexers broke at such prefixes; `free{n}` would be a cheap hardening.
- **Edge container ↔ child:** An edge between a subgraph and its own descendant may fail in Mermaid's layout.
- **Projection drift:** The changes to `export.ts` could make envelopes from v0.1.1 "stale". The direction would be safe, but a fixture file from v0.1.1 is missing as a test.
- **Coordinate limit:** Deeply nested large graphs (6 groups per level, depth 5) could exceed `MAX_COORDINATE_ABS` and return only a generic `INVALID_DOCUMENT`.
- **Guest role:** I did not trace `requestTransition('import')` for guests and viewers. The menu entries in `MainMenu.vue:78–79` are static and not locked by role.

## Reviewed without finding

- **#154:** A later page is restored via the envelope of the first page (`drawio.ts:214`). The entire file is compared (`:167`), so foreign changes to any page produce "stale". The tests in `153-review.spec.ts:37–60` cover this.
- **#155:** The text and cell product limits take effect before `createTableDocument` (`drawio.ts:323–329`).
- **Download:** `.mmd` and `text/plain` are consistently permitted in the browser bridge, IPC contract, preload, main and persistence and use the same atomic write path.
- **Export races:** `serial`, authority and revision checks discard outdated snapshots; the format watcher cleans up synchronously.
- **Security on import:** HTML, Markdown, `click`, `style`, directives and `&` are rejected. Lookups run via `Map` and `Object.hasOwn`. An envelope in quotation marks or in the middle of a line has no authority.

## Test gaps

- No run against a real Mermaid parser.
- No time-limit tests for pathological inputs.
- No CRLF round trip.
- draw.io: no case for a foreign-added or compressed-and-re-saved page.
- Mermaid: `<br/>` and YAML front matter are rejected. Front matter is misleadingly reported as "diagram type not supported".

P2P files, SVG import and domain validation were not checked. The report was not filed under `docs/reviews/` as instructed; the ticket comment and `docs/concerns.md` are with Codex.

## Codex cross-check and corrections

The original report remains unchanged. Fable read only code; the following reproductions, changes and tests come from Codex and its separately responsible subagents. All changes are local/uncommitted, base `bd610f6`, branch `codex/149-hyperdht-relay`.

| Finding | Decision and actual evidence |
| --- | --- |
| F1 | Accepted. Fence processing and tag check made linear; 500,000 raw label characters before scans, then 50,000 decoded characters. Pathological 200,000-repetition inputs in a separate abortable process: 0.31 ms fence, 11.32 ms HTML prefix, 16.32 ms raw label in the documented run. Regression limits the process to 5 s and an individual conversion to 1.5 s. No guarantee for arbitrary hardware/RSS. |
| F2 | Partly confirmed by the actual Mermaid 12.3 parser. Empty `n0[""]` and empty groups were invalid; `stylesheet https://…` and `style:x(y)` lost entity semicolons. Empty label is now a single space, colons/slashes encoded; own import normalises the empty placeholder. Multi-line texts receive a concrete layout note. 19 official parser/data-model cases now pass; label texts checked. The general absence of a parser run does not apply to Codex: eight cases already ran in parallel with Fable, but these edge cases were missing. |
| F3 | Accepted. Small preceding cases did indeed swallow B; unsupported decorated/long/plain-labelled arrows are now explicitly rejected. Fully quoted labels remain possible. Multi-word group titles receive synthetic IDs independent of the first title word, checked against real Mermaid semantics. |
| F4 | Accepted. Only structural CRLF is normalised to LF in the own projection comparison; label CR/LF are encoded numerically. Own CRLF round trip and an edited counter-check passed. |
| F5 | Accepted as a transparency/preview error, not as additional document authority. Restoration provides `source.pageId` plus `EMBEDDED_MODEL_RESTORED` with the page number, the verified page and the origin of the other content. The UI shows this page. Page-2 export/re-import with two pages actually tested. |
| F6 | Unbounded textarea mirroring in the old code confirmed; the claimed stall was not measured. Files over 200 KiB remain internal, without a textarea in the DOM. Actual UI test with a >3 MiB Mermaid file and a real PNG confirmed full image content in the preview and after takeover; an explicit new code input discards only the preview. |
| F7 | Recorded separately and confirmed as #157: four new pre-cases red. Default font colour independent of the frame, `#000000` as a limited light-theme assumption; missing/unresolved theme information is diagnosed. Explicit colours and unchanged own round trips are preserved. 77 existing/added SVG/draw.io tests passed. Primary source: [draw.io Styles](https://github.com/jgraph/drawio/wiki/Styles). |

In addition, before the final report Codex corrected the actual Mermaid group assignment of already referenced nodes as well as label-only nodes and connectors. Valid hierarchical memberships were checked against Mermaid 12.3; cyclic and too-deep containers are explicitly rejected.

### Limits and refuted hypotheses

Empty documents and `endpoint` prefixes pass in the actual Mermaid 12.3 parser; no speculative product changes were made for them. Container-to-child connections pass parsing, but there is no new complete pixel/layout proof for the Mermaid renderer. Icon triggers were checked against the actual renderer pre-processing and its RegExp before HTML entity decoding; this does not replace a font/pixel proof. Multi-line text is preserved in the parser; a line wrap by a foreign renderer is explicitly not promised as identical.

SVG and draw.io remain limited adapters. The existing external fixtures and new regressions were executed; a renewed interactive acceptance of all files in the draw.io web application is not part of this run. Windows/Linux, installer and release of this local revision were not executed. Guest protection is secured by the existing authority checks and the complete unit/Electron acceptance; the pure adapter grants no write capability.

### Artefacts

- `153-fable-metrics.json`: actual model, session, duration and usage; no invented implementation metrics.
- `153-mermaid-reference-check.mjs`, `153-mermaid-reference.json`, `fixtures/153-mermaid/`: 19 reproducible official parser/data-model cases, synthetic test content.
- `fixtures/153-mermaid/fable-f2-before.json`: actual F2 prior results.
- `153-mermaid-adversarial.json`: measured limited adversarial run.
- `153-local-validation.json`: final hash states, commands, results and remaining limits after the review.
