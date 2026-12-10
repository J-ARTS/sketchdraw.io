# #210: correction of the live observation and Fable run evidence

Status: 2026-11-16T08:05:29.408891+00:00. Delegation registered before start in #210 comment 6910746850. This re-check changes only documentation, ledger/task and its ledger-graph projection. No product, UI, tenant, GitHub or commit action; no renewed tests.

## Confirmed live progress (Root observation)

- The supposed hang was based on outdated CUA accessibility/screenshot data. A harmless click on a heading, expressly not on "Sync now", showed the current app status "Diagram in Confluence updated", last 08:43 local time.
- In the already open original Chrome LiveDoc 164037 both PNGs were visible without browser reload. Root keeps `tenant-initial-page1.png` and `tenant-initial-page2.png` as evidence.
- The local MCP title change on 2026-11-16T07:54:31.253Z changed revision 0→1 to "AWS Bedrock & AgentCore · Live-Architektur". The answer reported `saved:false`, `unsaved-open-document`; no saving operation is derived from this. The first image updated automatically visibly (`tenant-local-edit.json`, `tenant-local-update-page1.png`).
- Supplementary Root evidence: page 2 also shows the new header "Live-Architektur" without reload of the original tab (`tenant-local-update-page2.png`). Real Git update and restart remain open. The local Git fixture base is `a68fb10c3bd21f31da85f113b6949ed1209f6c06` (exclusively local bare repository, no GitHub push). Root asks the user to open the Git plugin area.
- GitHub issues #208/#210 remain in progress. According to Root the bodies have meanwhile been corrected to the confirmed transfer; comments 6910746850/6910748642 preserve the correction history. No overall closure is claimed. The separately updated version history shows initially V1→V2/08:43 and after the local title change still page version 2 (`tenant-version-history-v2.png`, `tenant-live-checkpoint.json`). The two image changes are directly visibly proven; no V3 is claimed.

## Historical captures remain unchanged

`tenant-first-transfer-pending.json`, `tenant-first-transfer-pending.png` and `tenant-transfer-later-observation.json` remain byte-identical. Their "syncing" statements are historical observations recognized as stale and not evidence of an ongoing hang. This classification stands separately here, in the ledger and in the current task checkpoint; the earlier evidence is not retroactively rewritten. All currently present tenant evidence was mirrored unchanged into the integration worktree.

## Actual Fable results and measured values

| Run | Actual completion | Runtime | Turns | Incremental tokens | Incremental cost |
| --- | --- | ---: | ---: | ---: | ---: |
| CLI 6, investigation | Root SIGINT, process per Root exit 0; result `error_during_execution`, `is_error:true`, `aborted_streaming` |336.215 s|27|4185578|7.204830 USD|
| CLI 7, report correction | Result `success`, `is_error:false`, `completed` |50.597 s|4|1100557|0.715523 USD|

The session is `728fee98-1c17-4d6b-88d8-8669564c95e6`, actual tool Claude Code CLI 2.1.323, actual model claude-fable-5-2. Cost and token counts come from `model_usage_since_last_result`. The cumulative costs 9.9753938→17.1802238→17.8957468 were not recounted as individual runs. The four added token categories are input, output, cache creation and cache read; thinking token counts are already part of the output count. `duration_api_ms` is no additional runtime value.

The archived files `fable-live-hang-result.json` and `fable-live-observation-correction-result.json` contain only the respective terminal results, no thinking texts or raw conversation logs. `fable-live-usage-review.json` documents the category reconciliation with the previous cumulative result. Fable's report was transferred verbatim from the integration worktree; its statement "time, tokens, cost unknown" is supplemented by these measured completion data, not changed retroactively in its text.

## Isolated render evidence and limits

`fable-live-render-run-evidence.json` archives only the actual tool result lines from event 160: "Running 2 tests using 1 worker" / "2 passed (7.0s)". No renewed test run. The render log shows both PNGs decoded, no page errors, raster time 341 ms (first image source 3533 ms to second PNG completion 3874 ms), handover to the fake bridge 3874 ms, answer 3908 ms. PNGs: 3202×2608/571969 bytes and 2562×3606/774755 bytes. Fixture hash `bdf3038570b04d6b0141faa0bf2405238f2d24ff3923c0754eef1c10f62cc888`, 53000 bytes, 62 elements, no assets.

The check took place in headless Chromium with an invented bridge, not in Electron/packaged app or at the tenant. The live link was predefined via fake getSettings; the test proves no real linking. A complete network block is not proven in the harness; the relevant upload bridge is however synthetic. The fault-injection switches not executed deliver no results. The successful tenant observations come separately from Root.

## Source integrity

Current integration state against the existing evidence: 275/275 source/test hashes identical, 11/11 core hashes and 14/14 final UI/context hashes identical. `live-observation-source-verification.json` contains the concrete hashes. The older export.ts deviation already belongs to the documented main integration; it is no change of these two Fable runs. Not every configuration file has an earlier full-hash proof; the independent reader found no changes against HEAD for selected root/build configurations. No product correction was made and no hang was reproduced.

## Separate export finding #215 and limited reference preparation

[Issue #215](https://github.com/J-ARTS/de.sketchdraw.io/issues/215) was checked read-only against GitHub: "SVG/Confluence export: long annotation paragraphs are not wrapped and are cut off", open/planned, labels bug, ui, interface, testing. `tenant-initial-page2.png` shows the text overflow reported by Root. The general export correction does not belong to the scope of #210.

Root has prepared a workaround with short paragraph blocks and better page names exclusively in the local Git fixture: commit `6aa1e14df8f67115e9fe577ca0613f5cde676fa7`, not yet pushed. `tenant-git-reference-validation.json` documents the existing successful validateDocument check: 62 elements, two pages, 38 annotation blocks. This is a preparation proof, not an executed auto-pull/tenant test; no check was repeated here.

Root created `tenant-live-checkpoint.json` separately in both checkouts: content identical except for `recordedAt` (less than one millisecond apart). Both original files remain unchanged; the hash evidence names the different hashes explicitly.

## Ledger completion of this limited assignment

Ledger and current task checkpoint are identical in both checkouts. Serial ledger projection and `--check` passed in both checkouts, also after the completion note: 2857 traceability nodes and 3964 links. All 273 earlier measurement records as well as foreign graph records and uninvolved issue/run entries remain preserved. The new Fable runs are recorded once with their actual incremental measured values. Git/restart and, according to Root's checkpoint, the tenant conflict evidence remain open.
