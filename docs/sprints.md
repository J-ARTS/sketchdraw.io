# Sprint Plan and Acceptance

Overall goal: [#4](https://github.com/J-ARTS/de.sketchdraw.io/issues/4). S0–S5 are implemented and verified against the [complete native CI](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39046419226). [Release v0.1.1](https://github.com/J-ARTS/de.sketchdraw.io/releases/tag/v0.1.1) contains exactly three native installers; their public downloads match the verified CI files. The repeated publish run confirms the identical release without changes. Concrete results, historical failed attempts and limits are in the [consolidated evidence](reviews/release-validation.md). The final GitHub reconciliation confirms 28 closed of 29 tickets; only the optional follow-up task #27 remains planned. The additional [main CI](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39049794209) on `38f5170` is also successful on all three operating systems.

The user approved the temporary takeover of implementation by Codex. Genuine Claude Code, Antigravity Gemini and additionally requested Antigravity Claude runs reached their quotas; delivered contributions remain attributed to them. The regular responsibilities remain in place; actual execution and unknown effort values are recorded separately in the work ledger.

| Sprint | Result | Tickets | Lead | Dependency |
| --- | --- | --- | --- | --- |
| S0 | Research, architecture, contracts and verifiable orchestration | #5, #6, #7 | Codex; concerns from Claude Code and Antigravity | none |
| S1 | Startable app, document engine, usable whiteboard | #8, #9, #10 | Antigravity: shell/engine; Claude Code: UI | contracts from S0 |
| S2 | Cloud catalog and bidirectional diagram code | #11 | Antigravity: parser/catalog; Claude Code: code/catalog UI | engine and whiteboard |
| S3 | Open formats and real external agent editing | #12, #13 | Antigravity: adapter/MCP; Claude Code: import/agent UI | validated commands |
| S4 | Encrypted direct collaboration and roles | #14 | Antigravity: transport/IAM; Claude Code: pairing/presence | data/command contracts, security review |
| S5 | Full integration, platform evidence and actual release with three installers | #15, #24 | Codex; bug fixes by the respective owner | S1–S4 |

## Acceptance matrix

| Requirement | Unit/integration evidence | UI/system evidence |
| --- | --- | --- |
| Freehand drawing, text, images, shapes, connector, container | Geometry, references, commands, asset validation | Create, edit, save and reopen each element type |
| Pan/zoom, selection, resize, undo/redo | Coordinate conversion, transaction history | Mouse/keyboard interactions and gestures at several zoom levels |
| AWS/Azure/GCP/generic, own sets/widgets/metadata/links | Catalog schema and round trips | Insert component, import set, edit metadata |
| Diagram as code | Parser/formatter, stable IDs, invalid input, revisions | Code→canvas and canvas→code; error draft is retained |
| draw.io and SVG | Real format fixtures, compression, security, loss reports | Import, visible warning, export, re-import |
| MCP/skills | Real stdio client, access/revisions, tool errors | Agent change appears and can be edited by a human |
| Strict P2P and IAM | Pairing, role checks, conflicts, duplicates | Two real peers, viewer attack, reconnect, offline error path |
| Desktop Windows/Linux/macOS | Typecheck/build/packaging per platform | Electron smoke test, native file dialogs/persistence; only platforms actually run are reported as verified |
| Final release assets | Tag/version/revision equality, exactly three assets, repetition without overwriting foreign assets | Windows x64 NSIS `.exe`, macOS arm64/M1 `.dmg`, Linux x64 `.deb`: real package/start check on a matching platform before publication |
| Simple accessible design | Component states | Screenshots, keyboard/focus, contrast, 1280×800 and a more compact window, light/dark |
| Ticket/tool/effort graph | Reference integrity, null metrics, unique run totals | graphify query/path and synchronized ticket status |

## Definition of Done

A work package is only implemented and verified when acceptance criteria are proven by real results, associated error paths have been checked, independent findings have been addressed and issue/run/artifacts are current. Local implementation remains open until integration. The overall goal requires all rows of the matrix; a green smoke test does not replace a capability check.

## Agent coordination

- Claude Code: `src/renderer/`, associated UI tests, design research and its own concerns report.
- Antigravity: `src/domain/`, `src/codec/`, `src/catalog/`, `src/interop/`, `src/mcp/`, `src/collaboration/`, `electron/`, package/build configuration and its own concerns report.
- Codex: shared architecture contracts, test strategy, independent integration/UI checks, sprint control, graphify and concern decisions.
- Fix shared contracts before concurrent edits. File ownership is limited to the respective assignment, not a blanket lock.
- Record models and modes from actual tool/UI evidence. Never attribute executed work to a merely planned model.
- The table names the regular owners; the user-authorized temporary Codex takeover is additionally recorded per issue and run. Unknown runtime, token and cost values remain unknown.
