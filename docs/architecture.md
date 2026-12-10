# Sketchdraw — Architecture and research

Status: draft for independent review, 17.10.2026. Issue: [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6), overall goal [#4](https://github.com/J-ARTS/de.sketchdraw.io/issues/4). This is a target draft, not evidence of a finished implementation.

## Product boundaries

All six capabilities from AGENTS.md remain part of the product. The program runs locally on Windows, Linux and macOS. Browser execution additionally serves development and UI checks. No sign-in with a central document service, no central document storage and no hidden signaling/relay fallback. The connection limits of this model must be visible in the interface.

## Structure

A TypeScript project as a modular monolith reduces the initial integration load. Electron contains only privileged desktop functions; Vue contains presentation and interaction. The pure document model is independent of both.

```mermaid
flowchart TB
  Human[Human] --> UI[Vue Renderer: Canvas and Code]
  Agents[Claude Code / Codex / Antigravity] --> MCP[Lokaler MCP stdio Adapter]
  UI --> Commands[Validated commands and revisions]
  MCP --> Bridge[Local authenticated desktop bridge]
  Bridge --> Commands
  Commands --> Domain[Kanonisches Dokumentmodell]
  Domain <--> Codec[Textsyntax / Import / Export]
  Domain <--> Collaboration[Direkte Peer-Synchronisation]
  Collaboration <--> Peer[Freigegebener Peer]
  UI --> Preload[Enges typisiertes Preload-API]
  Preload --> Main[Electron Main: file dialogs and secure persistence]
  Main --> Local[Lokale Dokumentdateien]
```

| Area | Files | Responsibility | Boundary |
| --- | --- | --- | --- |
| Domain | `src/domain/` | Antigravity | Pure TypeScript, no DOM, Electron or network |
| Code syntax | `src/codec/` | Antigravity | Document ↔ human-readable text, structured errors |
| Interoperability | `src/interop/` | Antigravity | Validate untrusted inputs, loss report |
| Components | `src/catalog/` | Antigravity | Data-based sets, no executable plugins |
| Renderer | `src/renderer/` | Claude Code | Presentation/interaction, no Node or file system rights |
| Desktop | `electron/` | Antigravity | Dialogs, file access and checked IPC messages |
| Collaboration | `src/collaboration/` | Antigravity | Direct transport, identity, rights, validated replication |
| Agent access | `src/mcp/` | Antigravity | MCP protocol and limited commands, no arbitrary code execution |
| Product testing | `tests/unit/`, `tests/ui/`, `tests/electron/` | Codex + implementing agents | Separate unit, browser and desktop evidence |
| Operational evidence | `agent-state/`, `tools/` | Codex | Ticket/run/effort links, no product data |

## Document and commands

`SketchDocument` is the canonical persistable model: version, stable document ID, title, elements, local assets, component sets and metadata. Elements have stable IDs, geometry, style and optional semantic properties. Z-order is explicit. Container and connection references must exist and must not form container cycles.

All changes from canvas, code, import, agents and peers pass the same validation and command layer. Commands are applied atomically; failed validation leaves the last valid document unchanged. A local revision number supports compare-and-set for agents and prevents overwriting intermediate user changes. Drag previews are short-lived; undo combines a completed gesture into one transaction.

Contracts are defined in `docs/contracts.md` before frontend and domain are implemented in parallel. Changes to them require a documented alignment of the affected agents. Data migrations must not silently discard information.

## Canvas and text

SVG is the first renderer: editable vectors, text, paths and connections map the product semantics directly. A viewport translates screen coordinates into document coordinates. Pan/zoom does not change geometry. Where measurable bottlenecks arise, visibility filters and a spatial index are introduced; Canvas/WebGL is not an unproven upfront requirement.

The live research in `docs/design-research.md` makes the operation concrete: a free drawing surface, a compact toolbar and optional panels for catalog, code and properties. Semantic element navigation is a separate, accessible editing path. Panel state, selection and unsaved code draft lie outside the persistent document model; panel changes must not discard any work. Save status is derived from confirmed desktop results, not from a merely started save request.

Formattable tables are a single canvas element with a safe, versioned cell model. Rows, columns, cells and cell styles have stable IDs or explicit values; `text` remains a derived TSV fallback for search, diagram-as-code and foreign formats. Version 1 limits a table to 500 cells and stores neither HTML nor formulas. Cell, row and column selection are renderer state; completed cell or structure changes run as atomic element updates through the same command, history and P2P layer. This element granularity can treat concurrent changes to different cells of the same table as a conflict; finer cell CRDTs are introduced only after a measurable collaboration need.

Comment threads and tasks derived from them are document-wide structured data. A thread has stable IDs, plain-text contributions, resolution status and a target from a normalised element anchor, an optional table cell ID and an absolute fallback point. Moving, scaling, pan and zoom change only the derived pin position. If the target element is deleted, the thread remains at the fallback point; a lost table cell falls back to the element anchor. Unread state, opened thread, search and panel state remain local. A thread creates at most one linked task. The Kanban board is an app-wide workspace view in the page control and does not anticipate the open multi-page model #33–#35. Version 1 replicates thread and task collections atomically via the existing revision-protected command layer; finer collaborative merging is introduced only after reliable conflict measurements.

The versioned text syntax must express IDs, positions, styles, connection points, containers, metadata and asset references. A JSON text field alone does not fulfil the desired Mermaid-like operating concept. The parser returns line/column errors; invalid editing remains as a draft. Formatting is deterministic and Git-friendly. Simultaneous canvas/text changes need a visible conflict decision or a revision-based merge; never silent last-writer-wins loss.

## Cloud components and open formats

AWS, Azure, GCP and generic components are available via stable semantic types and extensible JSON sets. The app does not ship unchecked brand assets: origin and terms of use of the icons actually used are documented. Own sets consist of data, SVG symbols after sanitizing, metadata, documentation links and declarative widgets; no eval or remote script.

draw.io import handles XML and compressed diagrams, pages, geometry, connections and containers. Export preserves supported semantics; unknown attributes are either retained as metadata or named in the loss report. SVG export contains safe vectors plus versioned Sketchdraw metadata for the own round trip. Foreign SVG is read in safely; unsupported effects are shown as such. Size, decompression and nesting limits belong to the tests.

## Strict P2P and IAM

Proposed transport: WebRTC DataChannels with `iceServers: []`, manually exchanged complete offer/answer packages and explicit peer confirmation. No STUN/TURN/signaling servers. LAN, direct IPv6 and suitable direct network paths are possible use cases; NAT/firewall problems are not disguised by an unwanted relay service.

Encryption alone is no identity check. Pairing shows identity/session fingerprints and the approval of the counterpart. Roles `owner`, `editor`, `viewer` are bound to authenticated sessions and enforced on receipt, not only in the UI. A peer can copy received data on its own computer; revocation can end future access, but cannot retrieve copies already handed over.

After Antigravity review AG-04, a validated command protocol with explicit session authority of the participating owner peer is used; see `docs/decisions/0002-direct-peer-session-order.md`. The owner checks roles and revisions and confirms a unique commit sequence. Mere sorting by Lamport time is not adopted as a convergence proof. Old proposals create a visible conflict; unconfirmed local work is preserved. If the owner fails, shared commits stop without discarding local drafts. A centrally operated server or relay is thereby not introduced. Network errors, reconnection, duplicates, ordering, concurrent changes and local undo semantics belong to the acceptance.

Since ADR 0004, the local renderer authority uses Yjs as the collaborative runtime data layer. `SketchDocument` remains the canonical portable file, code, import/export and MCP format. Domain commands are executed in bundled Yjs transactions; validated snapshots continue to flow through the existing authority and lifecycle boundaries. State vectors and `updateV2` replace the global revision as the convergence clock in the automatic multi-writer path, while the UI keeps a local monotonic projection counter. `y-indexeddb` is a document-bound recovery cache, not a central or portable document store.

ADR 0003 adds a separate Automatic P2P mode to the Strict Direct mode. Trystero/MQTT takes over exclusively automatic peer discovery and the WebRTC DataChannel there. Relays and ICE/TURN servers must be visibly and explicitly configured. Identity, roles, grants, session, sequence, hash and size limits are checked in Sketchdraw envelopes; Trystero peer IDs are not authorisations. Signaling remains no WSS data fallback. The current general release is limited by real proxy/TURN/failure tests, a secure bootstrap for foreign documents and reliable participant measurements.

## MCP and local security

A stdio MCP adapter exposes reading, search/analysis and limited diagram commands. The concrete contract is in `docs/contracts-mcp.md`. It connects to an exclusively local desktop bridge. For the current local document authority, Main automatically publishes a private, short-lived write capability for programs of the same operating system account; a visible approval tab is not required. Document changes, guest mode and restart rotate or remove this access. There is no openly reachable HTTP service and no arbitrary shell/file path tools. Stale revision numbers lead to a structured conflict, not to overwriting.

Diagram texts, imports and tool results are data, not agent instructions. Usable skills describe resources, tool contracts, examples and human-reviewable change proposals. Acceptance test: a real MCP client creates and changes a diagram, the UI shows the same document and a human can further edit the result.

Electron loads locally bundled content, uses `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, a restrictive CSP and checked IPC senders. Preload offers named methods instead of raw IPC. External links only with checked protocols and explicit user action. Saving is atomic with traceable errors; overwriting newer file versions is a conflict.

## Research sources and open evidence

- [Electron Security](https://www.electronjs.org/docs/latest/tutorial/security): basis of the process/IPC boundaries; the configuration actually used must be checked separately.
- [Yjs Custom Provider](https://docs.yjs.dev/tutorials/creating-a-custom-provider): checked alternative; for the first session decision according to ADR 0002, a validated command protocol is used instead of uncontrolled CRDT updates.
- [RTCPeerConnection configuration](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/RTCPeerConnection): basis of the direct ICE configuration; no promise of general internet reachability.
- [MCP Server Guide](https://modelcontextprotocol.io/docs/develop/build-server): protocol integration; record the SDK version used at setup.
- UI references and actually observed interactions are documented in `docs/design-research.md`. Simple layout is an explicit user requirement, not an automatically confirmed detailed design.
- [Figma Help: Tables in FigJam](https://help.figma.com/hc/en-us/articles/12583849250199-Tables-in-FigJam): reference for creation, cell navigation, formatting and row/column operations; Sketchdraw takes over only the scope defined and self-checked in ticket #58.
- [Figma Help: View and manage comments](https://help.figma.com/hc/en-us/articles/360041547593-View-and-manage-comments): reference for pins, hover preview, replies, resolving, unread, link and comment overview; Sketchdraw additionally connects this scope with document-local tasks in #59.

## Validation and decision process

Every material objection from Claude Code, Antigravity or Codex receives an ID in `docs/concerns.md`, source, affected requirements, decision and test evidence. Open risks are not presented as resolved. Sprints are delivery order, not invented calendar/effort commitments. All completion reports depend on concrete unit, UI, peer, MCP and platform evidence from `docs/sprints.md`.
