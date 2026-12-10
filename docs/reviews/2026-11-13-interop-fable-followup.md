Actual independent Claude Code follow-up review, CLI 2.1.323, model claude-fable-5-2, effort high. Session `0741b543-de19-44b1-bfc6-99048bffebdf`; Read/Glob/Grep, no tests or edits. Result `success`, `is_error: false`. Original report before the Codex post-corrections; cross-check in `2026-11-13-interop-audit.md` and `2026-11-13-graphify-audit.md`. Metrics in `2026-11-13-interop-fable-followup.json`.

**Verdict:** No blocker in #155, #156, #180 and in the wrapper code. For #145 two P2 points in the workflow remain; the rest is P3 or speculative. I read statically only and ran no tests. `graphify query` (required by the hook) did not run because I only have Read/Glob/Grep available.

## Findings

**P2 – #145: Binding instructions still name the unsafe command**
- **Location:** `CLAUDE.md:81`, `AGENTS.md:184` and `AGENTS.md:191` prescribe `graphify update .`; only `docs/graphify-traceability.md:39` names the wrapper.
- **Error case:** An agent follows CLAUDE/AGENTS and starts the raw update on the mixed live graph. Upstream refuses only on net shrinkage (`graphify/watch.py:373`). As soon as the growth exceeds the collapse, the collapsed graph is written live, without the non-ledger check.
- **Fix:** Switch the three lines to `python3 tools/graphify-update.py`.

**P2 – #145: No release path for the intended blocking of deletions**
- **Location:** `tools/graphify-update.py:43-46`; `docs/graphify-traceability.md:46` only says "reconciled separately".
- **Error case:** Upstream discards every AST node not re-extracted in a full build (`watch.py:614-620`). Every removed or renamed symbol therefore blocks the wrapper permanently. On shrinkage the wrapper also passes on upstream's hint "Pass --force to override" (`watch.py:380`), which invites circumvention. The error message shows only ten IDs (`:45`).
- **Fix:** Document the procedure, or add `--accept-removed FILE`, which publishes only on exact set equality with the missing IDs; in `--check` output the full list.
- **Test:** Exact set published; subset or superset aborts byte-identically.

**P3 – #145: `graph.json` is read twice**
- **Location:** `tools/graphify-update.py:74` and `:80`.
- **Error case:** If the file changes in between, the race check (`:122`) compares against the newer state. The wrapper then publishes a merge based on the older `previous`.
- **Fix:** `before["graph.json"] = original`.

**P3 – #145: Decoding inside the publication loop**
- **Location:** `tools/graphify-update.py:127-128`.
- **Error case:** A staging file that is not UTF-8 encoded throws only after `graph.json` and `manifest.json` have already been replaced.
- **Fix:** Decode all outputs before the first write.

**P3 – #180: Mixed-color comparison is case-sensitive**
- **Location:** `src/interop/export.ts:268`; the domain allows both spellings (`src/domain/validation.ts:201`), the export normalizes to lowercase (`src/interop/common.ts:60`).
- **Error case:** `#ABCDEF` next to `#abcdef` produces a false `STYLE_APPROXIMATED` warning including `requiresConfirmation`.
- **Fix/test:** Compare in lowercase; a test with two same-colored cells in differing spelling expects no `table.colors` diagnostic.

**P3 – #180: Warning text is wrong for `embedDocument: false`**
- **Location:** `src/interop/export.ts:269`.
- **Error case:** The text claims "remain in embedded metadata only", although nothing is embedded; the remaining cell colors are lost.
- **Fix:** Set text and `effect: 'omitted'` depending on `embed`.

## Checked without finding

- **#155:** The order text limit → split → cell product → padding → allocation is correct (`src/interop/drawio.ts:342-350`). The padding sum corresponds exactly to the length of `tablePlainText`, and the split is bounded by the text limit.
- **#156:** `tableColor` receives only values normalized by `color()` and returns valid six-digit hex for all branches (`drawio.ts:151-163`).
- **#180:**
  - v1 uses only the outer colors (`export.ts:266-270`) and matches the fixture.
  - The comparison runs over the entire `mxfile` root (`drawio.ts:184-186`).
  - Unknown or format-foreign versions yield `EMBEDDED_MODEL_STALE` (`common.ts:168-170`).
  - `drawio-v2` arises only via `prepareExport` for draw.io; SVG and Mermaid stay v1.
  - Relabeling between v1 and v2 holds only if both projections are identical anyway.
- **Wrapper against upstream 0.8.44 (installed source):**
  - An absolute `GRAPHIFY_OUT` redirects graph, lock and cache (`watch.py:11,428`; `cache.py:282-283`).
  - The manifest is CWD-relative (`detect.py:27`).
  - The CLI ends with code 1 on refusal (`__main__.py:3358-3363`).
  - `GRAPHIFY_FORCE` is removed from the environment (`graphify-update.py:94`).
  - The "no change" paths leave the staging graph unchanged and are therefore uncritical.

## Speculative limits

- **Live write access despite staging:** The Office/Google conversion writes fixed to `<root>/graphify-out/converted` (`detect.py:1084,1123`), also with `--check`. There are no such files under `docs/`; I did not search the rest of the repo. The wrapper check covers only seven file names.
- **No version binding:** The upstream properties above apply only to 0.8.44; a version check in the wrapper would be cheap.
- **Only node IDs are compared:** The wrapper does not check edges and hyperedges. Upstream retains edges with existing endpoints and top-level hyperedges (`watch.py:622-629`). The live graph has `"hyperedges": []`. Hyperedges stored only under `graph.hyperedges` would be silently lost.
- **v1 validation for other element types:** It is only as exact as today's exporter. The fixture covers table and rectangle; I could not pull a diff against HEAD without Git. A deviation would fall back to native import, i.e. fail-safe.
- **v0.1.1 and `drawio-v2`:** The published version probably opens new exports only as native import; I did not see the old reader code.
- **Cosmetics and runtime:** `GRAPH_REPORT.md` loses the line "Built from commit", because `_git_head()` runs in the staging directory (`watch.py:183`). The snapshot hashes all unversioned files twice, including `artifacts/`.

**Confidence:** Medium to high for the TypeScript paths, because I read all named functions and tests completely. Medium for the wrapper: I checked upstream only statically at the named locations, and the deduplication in `build_from_json` not at all.
