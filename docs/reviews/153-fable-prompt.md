You are the independent critical reviewer for Sketchdraw issue #153 as well as the inventory fixes #154–#156. The user demands genuine sparring with Fable 5.2/high. Please review the code and output a concrete critical review report in German. Do not implement, do not write anything, do not contact external services; Read/Grep/Glob only. Do not claim any tests: you are not given an execution tool. The calling Codex documents model/effort/runtime separately based on CLI events.

Assignment: import/export SVG, Mermaid and draw.io. SVG/draw.io already exist. New is a synchronous, safe Mermaid flowchart adapter (explicitly NOT general support for all Mermaid types); the existing panel is extended with a file/text preview; file bridges are extended. Please assess the smallest sensible solution; do not demand a huge complete Mermaid engine. A flowchart subset and clear error messages are intended.

Read AGENTS.md/CLAUDE.md as needed first, then specifically:
- src/interop/mermaid.ts (new), types.ts, index.ts, common.ts, diagnostics.ts, limits.ts
- src/interop/drawio.ts, in particular envelope/page selection and table; export.ts/SVG only relevant paths
- src/renderer/components/InteropPanel.vue
- src/platform/browser-bridge.ts, electron/ipc-contract.ts, electron/persistence.ts (Mermaid MIME/extension/export and size/atomicity rules)
- tests/unit/interop/mermaid.spec.ts, tests/unit/interop/153-review.spec.ts, tests/unit/platform/mermaid-export.spec.ts, tests/ui/interop.spec.ts, new interop step tests/electron/desktop.spec.ts.

Critical questions:
1. Is generated Mermaid also syntactically valid in real Mermaid 12.3? Escaping, Unicode, quotes, entities, labels/IDs, subgraphs, free endpoints, duplicate/dangling IDs, empty documents, cycles.
2. Do imported shapes/edges/texts actually correspond to the source, or is content silently lost? Are unsupported instructions rejected and layout/styles/images/metadata losses clearly diagnosed? No activation of HTML/JS, external network or callback.
3. Can an outdated/metadata-manipulated envelope overwrite contents after external editing? Active page projection vs complete state. Own unchanged round trips may hold entire pages/images/notes; do not describe the portable projection as lossless.
4. Are resources limited before expansion/allocation (input, text, entities, node/edge product, depths, tables, comments)? Loops/regex pathological cases, prototype keys. Guards must be practical; do not claim an overall RSS guarantee.
5. UI: format/file/page change during asynchronous read/snapshot/download, dirty cancel, wrong preview or old snapshot, role/guest protection. Is download of .mmd/text/plain actually released in renderer/preload/main?
6. Regression #154: a later own draw.io page must read back IDs/metadata exactly, but foreign changes on every page must not be lost through a stale envelope. #155: a table must not create a huge cell matrix before the domain limit. #156: font color separate from outline color.

P2P files from earlier work are uncommitted and are not part of this review assignment. Do not broadly re-check their old diff. Do not read secrets/.env/auth files.

Output: at most 8 material findings, by priority, each with concrete file/line/case, impact, minimal fix and a sensible regression. Keep unverified hypotheses separate; do not present guesses as reproductions. If there are no further findings, name the clearly limited scope and test gaps. Do not merely repeat the implementer's assumptions.
