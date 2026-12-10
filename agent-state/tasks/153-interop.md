# #153 — SVG, Mermaid, draw.io Import/Export

- Status: in progress, locally on existing `codex/149-hyperdht-relay` / `bd610f6`. Previous P2P changes #149–#151 preserved, not integrated.
- User request: import/export three formats and actual Fable-5.2/high sparring.
- SVG/draw.io already exist from #12. Mermaid is new as an explicitly named editable flowchart adapter; do not claim full support for all Mermaid diagram types.
- Ownership: lifecycle agent only new `src/interop/mermaid.ts`/tests/fixtures; guest agent only InteropPanel/en.ts/UI tests; architecture agent after handover only drawio.ts and its own regressions; Root shared types, platform/Electron contract, platform tests, review/GitHub/graph.
- Inventory review reproduces #154, loss of own metadata on a draw.io page selected later, and #155, unbounded table allocation before validation. Separate issues were created before the fix.
- Contract: importMermaid/prepareMermaidExport/exportMermaid synchronous, existing interop diagnostics and confirmation, .mmd/text/plain, data model in comment only when the visible projection is unchanged. No live DOM or code execution.
- Root platform check: 3 suites / 12 tests passed, `/tmp/sketchdraw-153-platform.log`; new Mermaid file bridge plus existing export budgets and IPC protection. No Mermaid/UI/overall acceptance yet.
- External Fable sparring not yet started. Will only run on a concrete diff via the existing ClaudeCode 2.1.321; log model/high effort.
- Next step: finalize adapter/panel, correct repros, have Fable review, verify findings, update tests/issue/ledger/graph.

## Interim acceptance

- Mermaid and panel implemented; four additional membership regressions after verification against the actual Mermaid 12.3. Groups are closed at `end`, later references do not remove membership; cyclic/too-deep hierarchies rejected.
- Confirmed: full typecheck; 99 suites / 804 unit tests; 11 interop UI, 7 Electron, 61 build lifecycle and 22 Python tests; build. New Electron stage saves all three formats via real renderer/preload/IPC/atomic persistence; only the OS dialog response isolated.
- Official Mermaid 12.3 parser/graph data checked against eight synthetic cases, evidence `docs/reviews/153-mermaid-reference.json`; no pixel-rendering proof.
- #154, #155, #156 open with `status: review`, local fixes verified, target-branch integration pending. Comments 6805970154 / 6805970735 / 6805970980.
- Actual Claude Code 2.1.321 run Fable 5.2/high is running, session `a2327c2e-97f8-479d-b658-60aea0a73996`, Read/Grep/Glob only. Root is waiting for the final result. Prompt `docs/reviews/153-fable-prompt.md`.
- Graphify code update rejected by the existing node protection: 5,882 new / 6,052 existing nodes. No force; known #145. Final traceability follows after the review is complete.

## Final handover

- #153–#157: local implementation and acceptance completed; GitHub status review / integration pending. No commit, push, merge or release of this change.
- Fable run `claude-153-fable-sparring`: actually ClaudeCode 2.1.321 / claude-fable-5-2 / high / session a2327c2e-97f8-479d-b658-60aea0a73996, completed successfully; original report, metrics and Codex disposition in docs/reviews. Not to be presented as a Fable implementation/tests.
- All seven finding groups independently assessed. Confirmed backend/UI/default color errors corrected, speculative parser errors specifically refuted. Additionally secured early subgraph memberships and label-only elements. Three subagents with separate files completed.
- Final check: 830 unit, 13 interop UI, 7 Electron, 61 lifecycle and 22 Python tests; typecheck/build/diff check green. 19 actual Mermaid 12.3 parser/graph data cases and limited adversarial 200k cases passed. Real >3 MiB Mermaid/image UI round trip checked.
- Authoritative source hash/command evidence: docs/reviews/153-local-validation.json. No new complete Mermaid layout/pixel acceptance, Windows/Linux or installer of this revision claimed. No Mermaid runtime package in the product dependencies.
- Graphify code update rejected again by protection (5912 vs 6052), #145 still open; no force. Traceability is generated/checked separately after the final ledger state.
- Next step: read the current GitHub state, integrate the local branch codex/149-hyperdht-relay on the basis of bd610f6 including the previous P2P fixes in a targeted way, run CI/platform check. Close #153–#157 only after target-branch integration. Preserve foreign .claude/.idea changes.

GitHub reconciliation confirmed: #153–#157 actually open with only `status: review`, comments:
- https://github.com/J-ARTS/de.sketchdraw.io/issues/153#issuecomment-6806165260
- https://github.com/J-ARTS/de.sketchdraw.io/issues/154#issuecomment-6806165583
- https://github.com/J-ARTS/de.sketchdraw.io/issues/155#issuecomment-6806166050
- https://github.com/J-ARTS/de.sketchdraw.io/issues/156#issuecomment-6806166217
- https://github.com/J-ARTS/de.sketchdraw.io/issues/157#issuecomment-6806166845

Traceability merge and --check passed; graph protection #145 documented separately as https://github.com/J-ARTS/de.sketchdraw.io/issues/145#issuecomment-6806166944.

## Main integration (2026-11-11)

User-authorized commit, fast-forward merge and push completed at `bdfbb20`. Initial CI: Linux product checks/package passed; direct P2P product-UI test still used controls hidden by the new layout. Test-only selector correction independently reproduced and verified: all 3 native P2P tests passed. Final CI pending after correction; tickets remain review. Durable evidence: `docs/reviews/149-153-main-integration.json`. No release published. Earlier local-only entries are historical.
