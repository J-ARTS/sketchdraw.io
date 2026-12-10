# Graphify root-cause check and safe update path #145

Delegated Codex reviewer `interop_audit`; Root coordinates integration, the final serial graph writes and ticket closure. Skill used: `/Users/jeremyteichmann/.codex/skills/evo-subgraph-maintenance/SKILL.md`. No new ontology, no automatic upgrading of findings to product knowledge, no benchmark claim.

## Confirmed cause

Graphify 0.8.44 retains non-AST nodes from the existing graph when the code is rebuilt. `build.build_from_json()` deduplicates supposed ghost nodes by `(basename(source_file), label)`. The implementation considers `source_location` as the canonical characteristic and thereby also lets two non-AST nodes collapse into each other. Different ledger runs deliberately point to identically named artifacts; their JSON pointers and IDs differ. These nodes are not duplicates. The global node-count protection then reacts to the overall reduction.

The original error was reproduced exactly: source state `7781fa5` in a temporary `git archive` checkout, starting graph from `ac86d5f`, `graphify update .` reports **5,174 instead of 5,201** and refuses to write with exit 1. The candidate was copied by a temporary observer before `_check_shrink`; the protection function itself ran unchanged and continued to refuse. No `--force`.

The difference consists of **272 removed own ledger nodes**, **79 missing AST IDs** and **324 new AST IDs**: `5201 - 272 - 79 + 324 = 5174`. An explanation via traceability alone would therefore be incomplete. The full list of the 79 non-ledger IDs and the hashes are in `2026-11-13-graphify-evidence.json`; the starting graph contains `built_at_commit=2919afe662de6c739c116c32ad8a2ee490e6e13c` and is older than the reproduced source state.

A concrete symbol case that still exists: `src/renderer/components/ColorPicker.vue` contains the definitions `current` and `hueColor` (lines 20/21) in both `ac86d5f` and `7781fa5`. The starting graph has `components_colorpicker_current` and `components_colorpicker_huecolor`; a current direct `graphify.extract.extract_js(Path(...ColorPicker.vue))` produces only the file node, no edges and no calls. This is a reproduced Vue SFC extraction gap, not a legitimate symbol deletion. The case is recorded as the separate follow-up issue [#183](https://github.com/J-ARTS/de.sketchdraw.io/issues/183) (outside the original ticket scope). The wrapper does not restore symbols that have already been lost historically.

A second actual temporary rebuild on today's starting graph reduced 6,490 to 6,254 nodes: 304 own ledger nodes lost (294 artifacts, 10 concerns), 68 AST nodes new, no old non-ledger ID lost. The separate source-only rebuild confirmed the code nodes still present.

## Limited correction

`tools/graphify-update.py` separates exclusively `_traceability_owner=sketchdraw-work-ledger-v1` before extraction and reuses the existing canonical ledger projection afterward. No patch of the globally installed Graphify library, no force and no relaxed node protection.

- Both `GRAPHIFY_OUT` and the process working directory lie in the temporary area. This is necessary because upstream writes `detect._MANIFEST_PATH` relative to the CWD. A first exploratory run with only `GRAPHIFY_OUT` had therefore updated the local manifest; this side effect was reported to Root immediately. There was no blind reset of the file that had already been changed by others. All further trial runs isolated both paths.
- Foreign nodes/metadata remain the starting basis. Foreign edges or hyperedges pointing at the separated own nodes lead to an error.
- After upstream success, **all previous non-ledger IDs** must still be present, even when the total count rises. Graph type changes are rejected. Legitimate source deletions require a separate reconciliation; the wrapper grants no automatic approval.
- Before publication, the ledger, Git-recorded inputs and existing graph outputs are compared again. Changes during extraction lead to an error.
- `--check` runs the same extraction/validation without publishing. A normal run writes each file atomically; the entire file group remains a documented non-atomic transaction. Graph writers must run serially.
- `built_at_commit` comes from the real repository, not from the temporary CWD. The graph nevertheless describes the checked working tree; a commit stamp alone does not confirm a clean working copy.

Documented procedure in `docs/graphify-traceability.md`: `python3 tools/graphify-update.py`, then `python3 tools/graphify-links.py`, then `python3 tools/graphify-links.py --check`.

## Evidence and closure limits

`python3 -m unittest discover -s tools/tests -v`: **30/30 passed**, including eight new checks for isolated output, owner boundaries, hidden node loss with overall growth, error/dry-run without write effects, and parallel input/ledger/graph changes. Last log `/tmp/sketchdraw-145-python-final.log`.

An actual `python3 tools/graphify-update.py --check` passed: 4,056 source nodes plus 2,555 own ledger nodes, no previous non-ledger ID lost, no force. Log `/tmp/sketchdraw-145-wrapper-check.log`. The working tree continued to develop in parallel afterward; this trial run does not replace Root's final serial update/merge/check run.

Reproduction logs: `/tmp/sketchdraw-145-historical.log`, `/tmp/sketchdraw-145-historical-capture.log`, `/tmp/sketchdraw-145-capture.log`, `/tmp/sketchdraw-145-vue-extract.json`. Lasting count/hash/ID evidence in `2026-11-13-graphify-evidence.json`.

#145 is professionally prepared for integration. Required before closure: integrate the code, perform the final wrapper run in the stable working tree, re-merge the ledger and confirm `--check`; continue Vue extraction follow-up error #183 separately. The actual Fable re-check of the wrapper is completed in the joint follow-up audit; details and Codex cross-check below.

## Fable follow-up review and cross-check

Original: `2026-11-13-interop-fable-followup.md`, metrics `.json`, session `0741b543-de19-44b1-bfc6-99048bffebdf`, actual `claude-fable-5-2`, completed successfully. No tests run by Fable.

- Outdated raw update instructions in AGENTS/CLAUDE: confirmed; handed to Root for a coordinated change.
- Missing operational reconciliation path for legitimate deletions: documented manual procedure added in `docs/graphify-traceability.md` (secured basis, complete ID difference, concrete source evidence, independent review, precisely limited basis adjustment, renewed wrapper/merge/check run). No new blanket acceptance and no force.
- Double reading of the starting graph could overlook a small race window: confirmed and corrected; `before["graph.json"]` uses the bytes read first. Regression covers a change exactly between the two read times.
- UTF-8 decoding only during publication could produce partial changes: confirmed and corrected; all outputs are decoded before the first write. Regression with an invalid report byte checks that the live files remain unchanged.
- Office/Google conversion can write to `root/graphify-out/converted` upstream: relevant formats are not present in the visible project corpus per file search, so no actually triggered side effect of this audit. The wrapper is checked for this repository's source inventory; newly added convertible documents or a Graphify version change require renewed checking. No universal sandbox contract is claimed.
- Edge/hyperedge semantics are not a completeness guarantee newly provided by the wrapper. Existing foreign endpoint references are validated; the current graph has no hyperedges. The field presumed lost by Fable, which is stored only under `graph.hyperedges`, is prevented in the simple case by the existing merge of old graph metadata; no general semantics test is derived from this. Source node loss is checked independently of overall growth. The confirmed Vue extraction gap remains #183.

After both wrapper corrections, 30 Python tests passed; Root runs the actual final wrapper run serially. No third Fable run is claimed for the small follow-up corrections.
