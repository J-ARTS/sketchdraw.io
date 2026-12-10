# Architecture Concerns Register

Issue [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6). Entries are open questions or decisions, not automatically proven facts.

| ID | Source | Concern | Status / Decision | Required evidence |
| --- | --- | --- | --- | --- |
| C-001 | User: Strict P2P | Without signaling/relay infrastructure, general internet reachability is not guaranteed. | Requirement kept; manual pairing and clear error display. | Two direct peers and an unreachable peer; configuration without STUN/TURN. |
| C-002 | Codex architecture draft / Antigravity AG-04 | Unchecked CRDT updates can bypass roles and schema invariants. | ADR 0002: validated commands, owner peer as explicit sequencer; runtime evidence still open. | Viewer manipulation, invalid updates, conflict/reconnect tests. |
| C-003 | Codex architecture draft | Two separate document states for canvas/code cause data loss. | One canonical model; text draft kept separately, applied with revision checks. | Bidirectional round trips and simultaneous changes. |
| C-004 | Codex architecture draft | Imports and SVGs can carry active content or decompression load. | Parser limits, sanitizing and loss reports required. | Malicious/oversized XML/SVG fixtures. |
| C-005 | Codex Graphify agent | A run with multiple tickets must not be counted multiple times in the total effort. | Totals by unique run ID; attribution kept separate from measurement. | Graph adapter unit tests. |
| C-006 | Codex Graphify agent | A Graphify code refresh can lose manually added ticket/tool nodes. | Deterministic traceability merge after code refresh. | Rebuild and query/path after refresh. |
| C-007 | Runtime observation / official Claude Code documentation | Claude window control not released; CLI 2.1.185 ignores the newly documented parameter `--effort ultracode`. | First run ended. Continuation with explicit session setting `ultracode=true` and `xhigh`; the actual workflow with two Sonnet 5.5 reviewers is already demonstrated, and the full report exists. The effective internal Ultracode flag evaluation remains not separately observable; the real workflow and Sonnet 5.5 reviewers are proven. | Runtime events and finished report; neither the start nor the ignored parameter proves the full mode. |
| C-008 | Codex live research DR-C04 | SVG rendering alone offers no accessible object editing. | Claude Code adds semantic element navigation, named tools, keyboard operation and clickable alternatives to dragging. | UI-T04/T05/T15 from `docs/design-research.md`; screen reader check separate. |
| C-009 | Codex live research DR-C05 | Permanently open panels displace the free drawing surface; closing can lose code drafts. | Optional panels; on small windows one active area, draft state retained independently. | UI-T01/T07/T14; check focus and draft when the window size changes. |
| C-010 | Codex live research DR-C06 | Local work is confused with confirmed saving; save errors can stay hidden. | Save status derived exclusively from confirmed persistence; errors and external file conflicts keep the local draft. | UI-T10, failed write and external change; DesktopBridge contract checked by external reviewers. |
| C-011 | Claude Code, multi-page proposal | Schema v2 makes new documents unreadable for older app versions (v0.1.x) and v1 peers. | ADR 0006: migration v1 → v2 on load; schema error on open/join instead of silent corruption; note in the release notes. No v1 export. | Test: v1 file and preview pages open losslessly; v2 is clearly rejected by the schema check. |

Research reconciliation: DR-C01/DR-C02 deepen C-003 (lossless syntax and draft revision), DR-C03 deepens C-001 (own pairing flow, no general link promise), DR-C07 deepens C-004 (asset provenance, safe SVGs and a concrete loss report). Evidence and UI-T01–T15: `docs/design-research.md`.

The three Graphify adapter review findings from #7 (path collisions, parallel relationships in the simple graph, orphaned hyperedges) are tracked there with regression tests. The modeling decision is conservative: on possible loss of foreign data, abort and never overwrite a source file.

## Antigravity Review and Decisions

Source: `docs/reviews/antigravity-architecture.md`, real Gemini-4-Argon-High run `antigravity-architecture-002`. The table documents Codex decisions, not product tests that have already passed. Responsibility for implementation: Antigravity; UI connection: Claude Code; evidence review: Codex.

| Review ID | Decision / rationale | Evidence / ticket |
| --- | --- | --- |
| AG-01 | Accepted: JSON-compatible null deletion, field-wise styles/metadata and fixed connector endpoints in contract v2. | JSON round trip, partial style and detached connector; #9. |
| AG-02 | Accepted: world coordinates, container rotation 0, descendants moved exactly once; resize does not scale children. | Nesting, reparenting, external connectors; #9/#10. |
| AG-03 | Accepted: opaque file handles, version tokens, structured results, serialized atomic saving. No absolute atomic CAS against arbitrary foreign processes is claimed. | External change, concurrent saves, write errors; #8. |
| AG-04 | Partly accepted: validated commands with role checks. Mere Lamport ordering is no convergence proof without replay/finality; for S4 an explicit session owner is planned as sequencer, see ADR 0002. | Two peers, stale revision, viewer attack, order/resync; #14. |
| AG-05 | Accepted and specified: batch atomic, history per actor, inverse intervention with field/dependency checks. Even an inverse command must not overwrite foreign follow-up changes. | Foreign element retained; same field produces a history conflict; #9. |
| AG-06 | Accepted: parser receives resource context; code draft keeps its base revision. No silent asset loss and no automatic application of an old draft. | Images/ComponentSets in the round trip, competing draft; #11. |
| AG-07 | Accepted: local capability with document/rights scope, mandatory CAS, UDS/named pipe as target; diagram texts remain untrusted data. | Invalid token, read-only write attempt, wrong document, stale revision; #13. |
| AG-08 | Pairing states, flow and diagnostics accepted. The proposed blanket 3-second partial response was not adopted: full ICE gathering or an explicit timeout/restart. Time and network claims from the review require their own measurement. | Direct peers, expired package, gathering timeout, unreachable; #14. |
| AG-09 | Metadata command accepted. Automatic deletion of all unreferenced assets on an ordinary delete was rejected: history and code drafts could need the resources. First size limits; later explicit compaction with reference checks. | Metadata patches, image delete/undo without loss; #9/#11. |
| AG-10 | Accepted: shared limits and structured errors, specified in contract v2. A MIME prefix check alone is not enough: Base64, byte signature and decoded size must be checked too. | Limits, prototype pollution, invalid assets/URLs; #9/#12. |

## External Contributions

- Claude Code: UI/UX, operating complexity, canvas/text conflicts, accessibility, performance, testability.
- Antigravity: first report received and decided above; further runtime/security evidence is outstanding.

Each external report receives a referenced file and is incorporated into this table. Dissent may remain open; Codex must name a reasoned decision and the matching validation step.

## Decisions on the Claude Code Review

Source: `docs/reviews/claude-architecture.md`, run `claude-architecture-002`, two actual Sonnet 5.5 reviewers. The 14 deduplicated concerns related largely to v1. The following decisions are included in v2; they are not yet runtime evidence.

| ID | Decision / rationale | Evidence and ticket |
| --- | --- | --- |
| CL-01 | Controller API, batch, CAS and history fixed together. | Atomicity/revisions; #9/#15. |
| CL-02 | World coordinates instead of the proposed relative child coordinates; this gives canvas and agents shared geometry. Containers move descendants once; connectors materialize anchors. | Nested containers, reparenting, connector move/delete; #9. |
| CL-03 | Per-actor history accepted. Partial undo rejected: a complete HISTORY_CONFLICT on touched foreign changes, no silent partial operations. | Foreign adds retained, same field blocked; #9. |
| CL-04 | JSON null deletion and partial style/metadata merge accepted. | Wire round trip / partial style; #9. |
| CL-05 | Delete detaches connectors with a visible fallback. Reorder remains a complete permutation plus CAS for S1. | Delete/cascade/order conflicts; #9/#10. |
| CL-06 | File handles/versions, structured save results, close handshake and menu channel added. A browser download claims no confirmed saving. | External change, save race, draft close; #8/#10. |
| CL-07 | Resource context, draft base revision, diagnostic code/area added. Domain exceptions and parser results deliberately kept separate. | Code round trip / error area / stale draft; #11. |
| CL-08 | Persistent label/description and semantic object list accepted. | Keyboard, screen reader, round trip; #10/#15. |
| CL-09 | Font tokens and bundled fonts; explicit text geometry instead of model-changing DOM measurement. Path resize changes points/box atomically. | Fonts, text/path sizes, cross-platform check; #10. |
| CL-10 | Central menu/shortcut path, native text undo, IME drafts and canvas scope defined. | No double undo, composition retained; #10. |
| CL-11 | Deterministic IDs in tests, time-free domain, canonical JSON without geometry rounding, fixed limits. | Byte-identical round trip, NoOp, limits; #9/#15. |
| CL-12 | Screen-space targets, numeric/clickable alternatives, zoom 10–400%. | Interaction at different zoom levels; #10. |
| CL-13 | Catalog instantiation/widgets specified before S2. No invented preliminary domain exports in S1. | Catalog contract and set round trip; #11. |
| CL-14 | Overlay panels do not change the viewport; lower bound 960×640; implementation in checkable slices. The effort estimate does not limit product scope. | Small windows, focus, external changes; #10. |

Claude decides the design within these contracts independently (E-01–E-14 in the report). Component support in the model is S1; catalog creation follows in S2. The eight free whiteboard tools are now implemented.

## Desktop Implementation Review

Source: `docs/reviews/antigravity-desktop.md`, actual run `antigravity-desktop-001`; independent Codex review in `docs/reviews/codex-desktop-findings.md`.

| ID | Decision / status | Evidence and ticket |
| --- | --- | --- |
| AG-D01 | Relative imports in the desktop area already avoid the described alias deviation. No confirmed current build error; later alias use requires a coordinated build configuration. | Electron bundle and Electron type check on macOS passed; #8. |
| AG-D02 | Sandbox boundary retained. In the checked preload bundle `electron` is the only external `require`; this does not replace the outstanding real window start. | Static bundle check passed; native bridge/isolation check after renderer integration; #8/#15. |
| AG-D03 | Save and close only after confirmed `saved` of the current state. Conflict, abort, error or a mere browser download must not trigger a close release. Changes made during saving must also be retained. | Renderer/Electron integration test required; #10/#15. |
| CD-01 | Check a custom scheme URL with explicit protocol/host/port; `URL.origin` alone gives no reliable authority for `app:`. | Independent regression test reproduced #17; passed after repair, see docs/reviews/desktop-validation.md. |
| CD-02 | Save-as and export must also protect a target file that was originally missing against an interim foreign change. The known minimal OS residual gap stays named separately. | Two independent file-system cases reproduced #22; passed after repair, see docs/reviews/desktop-validation.md. |
| CD-03 | Symlink aliases must use the same write lock and the real target identity; a successful save must not silently replace a file link with another file. | Two independent file-system cases reproduced #23; passed after repair, see docs/reviews/desktop-validation.md. |

Further confirmed domain findings are in `docs/reviews/codex-domain-findings.md`: rotated connectors (#18), type change in undo (#19), size budget before commit (#20) and safe revision boundaries (#21). The original 18 passed domain acceptance tests did not cover these edge cases; separate regression tests check the repairs.


## MCP Contract Review and Adoption

Source: `docs/reviews/codex-mcp-contract-review.md`, independent Codex reviewer. No MCP product tests have passed yet. The following decisions are in the revised `docs/contracts-mcp.md`.

| ID | Decision | Required evidence |
| --- | --- | --- |
| MC-01 | Accepted: local grant/session check synchronously directly before commit; main revocation completes only after the gate ack. Previously linearized commits must not be retroactively presented as unchanged. | Interrupted write, revoke/downgrade, lost response. |
| MC-02 | Accepted: shared WriteGateway and lifecycle barrier for all writers, including revision/draft generation and the close token. | Save/close against agent, peer and human changes; cancel unlocks correctly. |
| MC-03 | Accepted: pending ID reserved before await, fingerprint including operation/revision, identical requests merged. Max 4096 IDs per internal session without unsafe eviction; afterwards `JOURNAL_FULL` until the next automatically created document/app session. | Concurrent identical/changed IDs, no-op, timeout before/after commit. |
| MC-04 | Accepted: every new controller instance receives a new epoch, also for the same document file; navigation/crash invalidates main grants. | Same document and old capability/revision after reopening. |
| MC-05 | Named-pipe target for Windows replaced by an exclusively numeric 127.0.0.1 listener; Unix keeps the private UDS. Mutual nonce-bound HMAC authentication does not hand the capability to a foreign replayed port. Local reachability is not presented as OS user isolation. | Wrong secret, foreign endpoint, listener restart, bound address, auth/buffer limits; Windows run. |
| MC-06 | Packaged Electron executable starts the bundled dist-mcp/server.cjs with explicit run-as-Node mode. EOF/abort cleans up within limits; the SDK probe process does not revoke user approval. | Packaged adapter without checkout or global Node, path with spaces, real host and EOF. |

Domain repairs #18–#21 now pass 32 tests including the original independent regressions (`docs/reviews/domain-validation.md`). Desktop #17/#22/#23 passes 32 tests (`docs/reviews/desktop-validation.md`). UI/platform integration remains separately open; no overall release follows from these results alone.

## Integration Decisions of 17.10.2026

| ID / Source | Decision and current evidence |
| --- | --- |
| PP-01, independent Codex P2P contract review | Peer bindings carry a session assignment; explicit finalization releases their journals only after the irrevocable end of the session. Shared authority delivered with 19 tests; real peer acceptance separate. |
| AG release, actual Antigravity report | Three defined installers, bundled MCP start and honest signing statements adopted. No license or email invented. Metadata uses the confirmed repository identity. |
| Codex release review, five findings | Windows shell, missing MCP bundle, foreign drafts, missing real package starts and unconfirmed remote digests corrected. 21 script tests passed; positive native installer checks open. |
| MCP lifecycle, frontend Codex review | When the document changes, the old authority may already be closed. Lock local grants first; clean up listeners/secrets completely in any case. New regression passed. |
| Frontend lifecycle, Codex review | Failed or stale close barriers answer main with cancel; empty title drafts block saving instead of being silently lost. 58 renderer unit cases passed after correction. |
| CI/MCP, root review | The unit SDK test needs the real adapter bundle. `test:unit` builds it itself so that a clean checkout does not depend on local legacy artifacts. |

The current MCP product acceptance with the real SDK and a visible canvas is in `docs/reviews/codex-mcp-integration.md`. Regular responsibilities remain in place; a temporary Codex takeover was expressly approved by the user. The additionally requested real Claude models via Antigravity also reached quota limits. These limits are recorded as run results, not as a completed implementation.

## Table Review and Decisions (#58)

Source: actual local Claude Code run for issue #58. On 18.10.2026 Antigravity showed a quota limit until 24.10.2026 and could not accept a task. The actual implementation was therefore done by Codex in the expressly permitted deputy mode. The official behavior comparison relies on [Figma Help: Tables in FigJam](https://help.figma.com/hc/en-us/articles/12583849250199-Tables-in-FigJam).

| ID | Concern from the review | Decision and evidence |
| --- | --- | --- |
| TB-01 | The existing text editor has only one editing session and is unsuitable for several cell instances. | Accepted. The table remains one element; exactly one cell receives a safe text editor when needed. `Tab`/`Shift+Tab`, `Escape` and Ctrl/Cmd+Enter are checked in cell context. |
| TB-02 | Element-granular commands can cause parallel changes to different cells of the same table to collide. | Deliberately accepted and named in `docs/architecture.md`. Atomic, lossless conflicts matter more for version 1 than an unproven cell CRDT. |
| TB-03 | Many `foreignObject` instances can make rendering and export inconsistent. | Accepted. The read display and the SVG projection use safe native text/vector primitives; only the active cell uses an HTML textarea. |
| TB-04 | `Tab` can leave canvas focus and make cell navigation inaccessible. | Accepted. The active cell editor intercepts `Tab` and `Shift+Tab`; the ARIA grid, named cell buttons and the axe check complement the keyboard path. |
| TB-05 | Additional table actions can overfill the context-sensitive toolbar. | Accepted. Frequent text formatting stays directly visible; structural actions are bundled in their own popover; edge handles offer the most common insert actions. |
| TB-06 | Tables can bypass Diagram-as-Code, SVG/draw.io, copy, undo and P2P. | Accepted. A versioned domain model with derived TSV is carried by validation, clone/equality, commands, code syntax and embedded exports; unit and UI tests cover the regression. |

## Comment and Task Review (#59)

Source: actual local Claude Code run in `docs/reviews/claude-comments-059.md`. Antigravity could not accept a task because of the documented quota limit (`docs/reviews/antigravity-comments-059.md`). Codex implements temporarily in the expressly approved deputy mode.

| ID | Decision / current status | Required evidence |
| --- | --- | --- |
| CL-CMT-01, 07, 13 | Comments and tasks are structured v1 document data and are preserved in JSON as well as in Diagram-as-Code. Version 1 replicates both collections atomically with CAS; no unproven CRDT convergence. | JSON/code round trip, history and P2P regression. |
| CL-CMT-02, 03, 04 | Author ID and display name are separate. Own editing and the viewer lock apply in the UI and in the shared authority; no cryptographic IAM proof is derived from this. | Negative foreign-author/viewer test and a real peer path. |
| CL-CMT-05 | Deleted elements release the binding and keep the absolute fallback point. Missing cells fall back to the table element. | Move/resize/delete/cell-structure tests. |
| CL-CMT-06 | Completed thread and task writes are regular history transactions. | Undo/redo regression. |
| CL-CMT-08 | Collaboration pins do not appear in the visible SVG/draw.io projection; the exact Sketchdraw envelope retains them. A privacy note for exports remains separate product work. | Interop round trip and visible export comparison. |
| CL-CMT-09 | Element copies do not duplicate comment threads or tasks. | Clipboard regression. |
| CL-CMT-10 | Copying a link uses the existing clipboard abstraction and reports errors. | Browser/Electron test. |
| CL-CMT-11, 12 | Fixed quantity, text and document limits; plain text only. | Limit and XSS display test. |
| CL-CMT-14 | Pins are a screen overlay outside the SVG and the minimap. Visibility filtering is added only when a measured need arises. | UI performance profile with a large document. |
| CL-CMT-15 | Tasks are an app-wide workspace view next to pages. The multi-page model #33–#35 remains untouched. | Navigation test and schema round trip. |

## Yjs and Trystero Implementation Limits (#71/#72)

| ID | Concern | Decision and evidence |
| --- | --- | --- |
| CRDT-01 | A valid concurrent reparenting can create a container cycle after the merge. | The projection resolves invalid parent/connector/asset references and deterministically removes the parent edge of the lexicographically largest ID of a cycle. The two-peer regression with simultaneous counter-movements passes. |
| CRDT-02 | A whole rich text, comment or task field as a map scalar would lose parallel inputs. | Annotation blocks and runs as well as element, cell, comment and task texts use nested Yjs types or `Y.Text`; IDs and rank maps merge independent insertions. Convergence tests pass. |
| CRDT-03 | A remote Yjs update can permanently damage the active document before the domain check. | The size and IAM check run before a complete shadow copy and a validated `SketchDocument` projection. Only the confirmed state is applied actively. Fuzzing and memory profiling remain later hardening. |
| AUTO-01 | Trystero MQTT solves signaling behind WSS proxies but provides no WSS data fallback. | The UI names signaling and ICE/TURN separately; there is no silent relay path. Real PAC/NTLM/Kerberos/TURN checks remain open in #72. |
| AUTO-02 | A full mesh with 100 participants produces 4,950 peer pairs. | No 100-participant promise. #72 remains open until 25/50/100 measurements and a topology limited accordingly. |
| AUTO-03 | An automatic invitation for a foreign document must not silently replace unsaved local work. | The current UI prototype requires the same, already open document ID and rejects other documents. A lifecycle-protected initial bootstrap with a visible save/discard decision remains open before general release. |


## Multi-Page Compatibility Boundary (#33–#35)

| ID | Concern | Decision and evidence |
| --- | --- | --- |
| MP-01 | The user needs a working plus action immediately, while the public schema v2, MCP, P2P and the multi-page interop contracts from #33/#34 are not yet fully implemented. A page list held only locally would lose content on restart; a premature claim that schema v2 is finished would also be wrong. | The renderer temporarily persists validated inactive page snapshots in versioned compatibility metadata and keeps the active page as a regular v1 element list. Page switches are atomic via the existing `replace` command and thus stay in history, save and authority. This meets the current plus/switch requirement but is **not a completion of schema v2**. #33/#34 remain open, must migrate the metadata deterministically and convert Diagram-as-Code, MCP, P2P and interop document-wide. Checked: content separation, save/reopen, undo/write path and browser UI. |

## Native Integration and Third-Party Program Acceptance

- **P2P network, #14:** The local macOS host does not reach an ICE connection. The same state f8c55fb passes both real Chromium/Electron transport tests on the unchanged Ubuntu runner (run 39041998555, job 117423198082). No STUN/TURN/relay was added and the sandbox was not weakened. The third product UI test found an ambiguity between a confirmed element and a retained draft; separate semantic layers and an explicit result check are required.
- **Guest order, #14:** A confirmed owner reply can arrive before the asynchronous document transfer. Codex then holds the exact request and its draft and blocks saving until the confirmed mirror. Independent drafts are not deleted during the result check. Renderer regressions check both orders.
- **Manual pairing, #14:** The earlier 30-second timeout immediately after importing an offer impermissibly shortens the manual response exchange. Codex checks the starting points of the connection and confirmation timers; the original five-minute invitation must not be extended.
- **Interop, #12:** A real diagrams.net round trip retains labels and connection bindings; its change expectedly invalidates the old own metadata envelope. However, the native group display suppresses the container frame; a visible rectangular container is being checked.
- **Desktop test, #15:** The original shell test opened a real native save dialog in the complete app and wrongly assumed that the renderer does not answer close itself. The test has been adjusted to a real dirty document, controlled dialog cancel and the visible discard/cancel decision. The earlier failure remains documented.


## Confirmed Follow-Up Check: Platform Integration

- **Precision on the early P2P evidence:** The first Electron transport test allowed Playwright's default `--no-sandbox` and was therefore not an OS sandbox proof. The second Linux run `39042878369` at `654a416` passes explicitly with `chromiumSandbox:true`, without a switch-off and with checked isolated windows. Chromium is recorded separately as a browser comparison. Locally the browser connection now passes; Electron still reaches no ICE candidate pairs on the developer host. This network limit is not bridged by an external relay service.
- **P2P feedback, #14/#15:** The second native product check found an actual overlap of the result-check button by the success message. A shared vertical feedback area fixes the cause. The unchanged two-app flow and new regressions at 1280 and 480 pixels pass locally; no forced click and no softened mirror condition. Evidence: `docs/reviews/codex-p2p-feedback.md`.
- **Windows test lifecycle, #15/#24:** The first Windows run showed hanging process teardown and locked profile files. Tests and the installer smoke test use the same bounded cleanup, for exclusively their own process tree; primary check errors are kept if an additional cleanup error occurs. The new Windows native confirmation is outstanding.
- **Property draft, #25:** For a single object, a rejected draft value was wrongly shown as "Different". Recorded as its own ticket; the correction may neither discard the draft nor hide actual mixed multi-selections.
- **Completed local corrections:** Pairing deadlines now start at the correct manual steps and do not extend the original invitation. The draw.io container has a visible native display, checked with an actual diagrams.net round trip. The desktop test now checks the real dirty dialog and the controlled native save cancel. The second CI confirms all desktop checks on Ubuntu and macOS; the three-installer release is kept separate.


## Release Acceptance and Separate Follow-Up Findings

- **Empty CI signing values, #26:** The actual macOS installer build at `a041cea` fails because Electron Builder 26.15.3 evaluates `CSC_LINK=""` as an existing path. Codex accepts the finding: remove missing optional values before the builder runs; keep real credentials and valid empty certificate passwords. Mandatory evidence: reproducing unit cases, an independent review and an actual DMG start with the same empty CI environment. Regularly responsible: Antigravity; actual correction by the temporarily authorized Codex.
- **Default keychain notarization profile, #27:** The independent Codex review proves in the installed builder that `APPLE_KEYCHAIN_PROFILE` alone suffices; our resolver additionally requires `APPLE_KEYCHAIN`. Accepted as a separate follow-up error. The planned ad-hoc distribution without notarization is not affected; no expansion of the current release. Next step for Antigravity: align the resolver and three configuration regressions. Real notarization later needs a native proof with the existing signing configuration.
- **Native installers at `a041cea`:** Release run 39044870745 confirms Windows NSIS and Linux DEB, including the actually extracted app and MCP. macOS remains blocked by #26; publication was correctly skipped. The complete product CI on all three operating systems, including Windows process teardown and sandboxed P2P, passed earlier. This does not replace the outstanding joint three-installer release.
- **Draft resumption, #28:** At `c4bdfd6` all three real installer checks and the joint artifact validation pass. However, the publish step does not find its just-created bot draft via the tag endpoint (404), although the releases list contains it. Codex accepts a targeted, paginated search for exactly this tag; the immutable release ID, bot identity, ownership marker and all byte checks remain mandatory. The resumption uses unchanged, already natively checked installers of the same product revision; this gives no permission to rewrite foreign drafts or tags.

- **Confirmed conclusion at `c4bdfd6`:** #26 is confirmed by the actual macOS CI installer. All three installers were published in [v0.1.1](https://github.com/J-ARTS/de.sketchdraw.io/releases/tag/v0.1.1) and downloaded publicly; SHA-256 and sizes match the native CI evidence. #28 is locally corrected and independently checked (58 Node cases, of which 38 are release cases). Codex carried out the recovery; the subsequent Actions publish confirms `already-published-idempotent`. The first local upload exceeded 120 seconds; a measurement showed roughly 0.65 MB/s. Only asset uploads now have 600 seconds. #27 remains a separate optional follow-up task. Evidence: `docs/reviews/release-validation.md` and `docs/reviews/release-v0.1.1-verification.json`.

## HyperDHT / Relay Implementation (#149, 11.11.2026)

Source: explicit user order and an independent Codex architecture review (`/root/hyperdht_architecture_review`); implementation by Claude CLI/Sonnet 5.5/high. The following points are requirements or open check gates, not an acceptance that has already passed.

| ID | Failure case / impact | Decision / responsible | Required check evidence |
| --- | --- | --- | --- |
| HD-01 | DHT peer search and UDP hole punching do not reach devices behind blocked UDP; HyperDHT `relayThrough` alone is no WSS fallback. | The user specifies: decentralized discovery and voluntary native relay peers without an own fixed server. WSS remains an optional, independent gateway path for UDP blocks. Codex: architecture; Claude: actual implementation. No promise for every firewall or for existing public relay capacity. | Real relay data exchange with a failed direct path; both participants may be UDP-blocked; timeout/reconnect/abort. |
| HD-02 | A PIN as sole key or PIN-HMAC allows offline guessing with an eavesdropped handshake. | Only after a host-authenticated E2E channel with a pinned key, with the PIN checked inside it; host-wide attempt limiting, expiry, fresh connection keys. No PIN in URLs or relay state. | Wrong PIN, manipulated host-key pinning, replay, identity rotation against the rate limit, relay capture without plaintext. |
| HD-03 | The previous Automatic guest is installed as local authority; a viewer can write locally and agent access can be wrongly activated. | Separate bug recorded; the new mode must enforce the room role/connection state and the absence of local guest authority. Codex checks store and MCP, not only the wire role. | Viewer UI/code/import/undo as well as MCP guest access; editor, reconnect and leaving. |
| HD-04 | Native HyperDHT dependencies are pulled into the renderer/bundle or missing from the installer. | HyperDHT in main, limited validated IPC, external native runtime modules packaged correctly. | Electron build, real native connection and package check; report platform evidence separately. |
| HD-05 | Upstream reports unchecked relay/probe fan-out in HyperDHT; an open generic DHT proxy amplifies resource attacks. | A limited own relay service instead of unchecked productive use of the experimental `@hyperswarm/dht-relay`. Upstream risk is monitored; no claim that an application limit fixes all native DHT risks. | Message/handshake/socket/queue budgets; malformed/oversize/idle/close tests; source https://github.com/holepunchto/hyperdht/issues/296 . |

### Clarification after the user correction and the community relay proposal

- **HD-06 — Shared helper:** Global random candidate lists can be disjoint for host and guest. Host registration and room-specific discovery must match; two real helpers and failover are tested in an isolated DHT. Limited native application forwarding with an inner E2E channel is the chosen implementation, not an unchecked open UDX proxy.
- **HD-07 — Lifecycle of the DHT announcement:** Asynchronous announce/unannounce/refresh operations can complete after a stop or a registration exchange. A generation check and a regression with delayed completion are required; old operations must not remove a new session or republish a stopped one. Source: independent Codex architecture review, 11.11.2026.
- **HD-08 — Upstream patch state:** HyperDHT #296 and the associated PR #300 were still open on 11.11.2026. The installed version 6.36.0 still has, in the checked server path, the outgoing relay connection setup requested by the client. Own app quotas are no remedy for this underlying risk. [Upstream PR](https://github.com/holepunchto/hyperdht/pull/300).
- The user attachment confirms voluntary helpers and proposes `blind-relay`, `relayThrough`, signed host lists and consent. Examples are checked against the installed APIs; no invented public starting candidates and no automatic telemetry. Architecture decision: `docs/reviews/149-decentralized-relay-decision.md`.

- **HD-09 — Precise defense against foreign relay specifications:** The documented HyperDHT firewall hook now blocks a non-null `remoteHandshakePayload.relayThrough` before 6.36.0 dials the foreign key. A real isolated negative test confirms 0 outgoing host dials; the normal connection afterwards succeeds. This blocks exactly this app entry point, not all Noise/handshake state processed before the hook or all probe paths from upstream #296. Source: additional user review, Codex native cross-check / R30.
- **HD-10 — Fragment counter alongside the byte budget:** Empty encrypted continuation records allowed arbitrarily many array entries with 0 usable bytes. Canonical 60 KiB continuations and non-empty final fragments, released on close; the own attack repro is now rejected at the first record, and the 8 MiB transfer still passes. Source: Codex final review / R29.


## HD-11 — Fable 5.2: Sizes, Backlog and Reconnect (#149/#151)

Source: actual Claude Code call `claude-fable-5-2 --effort high`, session `5db4e51b-d87f-4bd2-a71a-44ca84903e8c`; original report and counter-check in `docs/reviews/claude-149-fable-sparring.md`.

Confirmed findings: large valid Yjs states exceeded the normal 4 MiB update channel; send errors were swallowed. Relay control frames disconnected connected participants already at a 64 KiB backlog, and a total buffer budget was missing. The direct search ended prematurely after four seconds. PIN locks also ended the reconnect of already authenticated guests; short successful authentications reset the error budget without limit.

Decision: large documents, including images, pages and notes, are supported via a separate, limited Yjs transfer, per the explicit user requirement. Normal updates keep their protection limit. Relay control frames use the normal target budget after join and additionally a shared 64 MiB adapter budget; this is no RSS/kernel/UDX memory promise. The direct search runs until the shared deadline; reconnect is limited in time and by attempts. PIN renewal and final locks are not bypassed. An early relay link is released only expressly while a direct start is still pending.

Root/Codex additionally corrected three independently reproduced errors in the new transfer: hash buffer reservations are released only after hashing completes; the document ID is also checked after the merge into the shadow state; blocked send operations stay abortable. The original reproductions pass after the correction. A real image/reconnect proof via a local relay and native HyperDHT passed; final overall acceptance: 751 unit, 10 browser and 7 Electron tests passed. Details and package hashes in `docs/reviews/149-local-validation.json`. No internet NAT or fleet release.


## HD-12 — Remaining Helper Search and Suitability (#152)

Fable names search load without backoff, announcement without proven suitability, and a missing payload self-test. Codex confirms in the current source the three-second cycle with fewer than two helpers and the announcement after a successful list. Separate follow-up order [#152](https://github.com/J-ARTS/de.sketchdraw.io/issues/152): limited backoff/jitter, separate suitability states and a check for silently discarding helpers. Not implemented in the current large-scope fix. Public discovery/bootstrap/Sybil and auth-slot limits remain documented; real network acceptance in #72. Responsible: Codex architecture/testing; regular logic/interface implementation: Antigravity.


## IO-153 — Interoperability and Legacy Regressions (11.11.2026)

Source: user order #153 and independent Codex legacy review. The existing SVG/draw.io adapters from #12 are retained; Mermaid is added as an expressly limited flowchart adapter. Other diagram types, styles and active content are rejected rather than silently omitted. Portable Mermaid does not preserve canvas geometry, images or full document semantics; loss diagnostics and optional, checked document metadata are kept apart.

- **IO-154:** Own draw.io metadata was only findable on the first page; when a later page was selected, IDs/extra data were lost. The fix reads the first envelope, still compares all visible pages before restoration, and only then narrows to the selection. Regressions for edited selected and unselected pages. [#154](https://github.com/J-ARTS/de.sketchdraw.io/issues/154).
- **IO-155:** From row/column maxima, an arbitrarily larger cell matrix was created before validation. The text limit and the 500-cell product budget are now checked before `createTableDocument`; a short, sparsely filled input reproduced the error. [#155](https://github.com/J-ARTS/de.sketchdraw.io/issues/155).
- **IO-156:** Table import took `stroke` as the text color despite an explicit `fontColor`. Now a separate font color with the previous fallback. [#156](https://github.com/J-ARTS/de.sketchdraw.io/issues/156).

Regular responsibility: Antigravity Logic/Interface; actual implementation by the Codex deputy; overall check by Codex. Fable 5.2/high checks the concrete change state separately, still without a final result. No complete Mermaid or draw.io compatibility is claimed; our own round trips are no proof for all third-party programs.

### IO-153-F — Actual Fable 5.2/high Sparring

Source: CLI session `a2327c2e-97f8-479d-b658-60aea0a73996`, original report `docs/reviews/claude-153-fable-sparring.md`. Review exclusively read-only, no Fable test runs. Codex takes over the confirmed cases: linearly bound the adversarial fence/HTML text check (F1); correct real Mermaid 12.3 parse errors for empty labels and the actual entity text distortion for `style:`/URL text (F2); circle/cross/long-edge syntax must not swallow nodes (F3); CRLF must not invalidate our own metadata (F4); make the verified page and the complete restoration visible in the import (F5); do not multiply large embedded files in the text field without asking (F6).

F7 is delimited as [#157](https://github.com/J-ARTS/de.sketchdraw.io/issues/157): a missing draw.io font color must remain independent of the outline. Default color semantics checked against [draw.io Styles](https://github.com/jgraph/drawio/wiki/Styles); no full takeover of foreign editor themes is promised.

The F2 hypotheses about empty documents and `endpoint` prefixes were refuted with the actual Mermaid 12.3 parser. Eight reference cases already existed before Fable's report; the blanket statement "no real parser run" concerns the files it read, not the entire actual test scope. Additional concrete F2 repros are in `docs/reviews/fixtures/153-mermaid/fable-f2-before.json`. Layout errors between container and child are only an unverified renderer hypothesis, not a confirmed bug.

Responsible: Codex overall check and temporary implementation deputy; the separate backend/frontend file owners are documented in #153. Corrections and the renewed final acceptance are running.

Conclusion of the local IO-153 counter-check: F1–F7 corrected in the confirmed parts and secured by tests; 830 unit, 13 UI and 7 Electron tests as well as 19 actual Mermaid 12.3 parser cases passed. Unconfirmed hypotheses and remaining layout/platform limits are kept in the original review with a separate Codex disposition. #153–#157 remain open until integration. Source hashes/commands: `docs/reviews/153-local-validation.json`.

## Uniform Dropdowns (#158, 11.11.2026)

- **UI-158-01 — Menu outside short views:** An independent Codex review (`/root/dropdown_collaboration`) reports the enforced minimum height of 120 px in `use-anchored-popover.ts`. Root confirms the bottom edge at 264.98 px with a 240 px window height. Decision: limit the actually available space and scroll the options inside. Responsible: Codex for check/correction; Claude Code for the central UI implementation. The reproducing Playwright test passes after the correction; the follow-up review has no further finding.
- **UI-158-02 — Dynamic suggestions and locks:** Root reproduces unfiltered reopening without a name match, and a locked active entry after a change to the option list. Keep the filter on close, observe changes to the options and reference only activatable entries as the active ARIA successor. Both regressions pass. Evidence: `docs/reviews/158-dropdown-review.md`, `tests/ui/custom-dropdowns.spec.ts`.


## Plugin Configuration and Project Boundaries (#160, 11.11.2026)

Source: independent Codex audit `/root/plugin_configuration_audit`; the actual Fable 5.2/high sparring is filed separately.

- **PL-160-01 — Outdated project context:** After new/import/guest, the previously opened folder with its active Jira configuration could persist; after saving, the renderer lacked the update. Decision: explicit local document context, or release via null, immediate clearing on a switch, and protection against late responses. Responsible: Codex architecture / backend deputy / testing. Runtime evidence follows.
- **PL-160-02 — Non-public Git properties:** `refreshRuntime` distributed the stored Git configuration, including the encrypted token, into a public snapshot. The TypeScript type does not remove fields. Decision: explicit public properties and a fresh runtime status on folder switch; ciphertext and plaintext must never appear in the snapshot. No proof of decryption or external disclosure is claimed.
- **PL-160-03 — Configuration hard to reach:** Defaults not installed, no entry point to save, tabs not reachable with arrow keys, and draft loss caused by snapshots. Decision: preinstalled disabled plugins, a direct entry to the configuration, independent drafts, visible feedback and checked keyboard navigation. Responsible: Claude Code UI; Codex overall check.
- **PL-160-04 — Failed save activates settings:** The independent review `/root/plugin_backend_review` reproduces EISDIR caused by a directory at the configuration path: saving fails, but `listJiraIssues` already uses the new configuration. Decision: activate configuration changes only after successful atomic persistence; regression with a forced write error. Source and counter-check in the #160 review; not to be considered fixed before the regression passes.
- **PL-160-05 — Vue proxy at Electron:** Fable H1 was reported as a hypothesis; Codex reproduces it independently with the actual Electron 44.9, sandbox and context isolation: a plain object works, the proxy throws `An object could not be cloned.` (`docs/reviews/160-electron-proxy-probe.json`). Decision: explicit plain DTOs in the store before both configuration calls. The new reactive/structuredClone regression passes; the complete native product run follows.

PL-160-04 independently confirmed after correction: the same EISDIR case no longer produces a remote request (previously 1, now 0); the configuration is activated only after successful persistence. Independent backend review: 79 focused tests, no remaining material findings. The complete root unit run without the translation suite, which was still being edited in parallel, passes with 842 tests. UI/Electron acceptance is still outstanding. Unknown or damaged configuration files remain as a follow-up error delimited in [#161](https://github.com/J-ARTS/de.sketchdraw.io/issues/161).


### PL-160 Final Local Review

Actual Fable 5.2/high read-only review completed; the UI implementation attempts produced no edits and were interrupted. Codex root implemented the UI; Codex delegated agents implemented the backend/store and test changes. The original report and the exact execution metadata are in `docs/reviews/160-fable-sparring.*` and the interrupted-run JSON files.

- **PL-160-06 — Disabled fieldset focus:** The independent Codex UI review found inherited disabled controls still in the focus traversal. `focusableWithin` now checks the native `:disabled`; a reverse-Tab browser regression passes.
- **PL-160-07 — Pending old project:** Local pending flags survived project changes, and old finally blocks could clear newer operations. Request ownership and context/dialog invalidation now isolate them; the deferred A/B response regression passes.
- **PL-160-08 — Draft validation presented as cancellation:** A failed DSL validation did not set the persistence lastError. The save CTA now shows the newly emitted validation error; the actual code-editor UI regression passes without opening the file dialog.

PL-160-01 through PL-160-08 are addressed locally, with an independent post-fix review. Both configurations persist through the real built Electron UI/preload/main path; folder reuse and separation pass. Final evidence: `docs/reviews/160-local-validation.json`. No live credentials, remote-service acceptance or main integration is claimed. #160 remains in review until integration; #161 remains planned.


## MCP Usability Test #176 — Decisions of 13.11.2026

Source: Issue #176, `docs/reviews/mcp-usability-2026-11-13-claude.md`, implementation `8df3006`; independent acceptance in the ticket review of 13.11.2026. Regular responsibility: Antigravity (interfaces), Codex (architecture/testing), Claude Code (skill/ergonomics per user order). The following decisions are no substitute for the separately logged test run.

| Finding | Decision and remaining limit | Required evidence |
| --- | --- | --- |
| MCP-176-01: results only structured | JSON additionally in the text block; clients receive identical payloads. `outputSchema` remains an optional later extension. | SDK test reads only `tools/list` and text responses. |
| MCP-176-02: undiscoverable commands | Described command union and concrete validation details. Repeat IDs remain used up even after rejection; a corrected payload uses a new ID. The second, purely validating pass may neither mutate nor bypass access protection. | Schema, rejection and unchanged-document-state tests. |
| MCP-176-03: identical descriptions | Own descriptions and server instructions convey the workflow without a skill. | Tool discovery in the built adapter. |
| MCP-176-04: document switch | Write calls always require the explicitly stated `documentId` and revision. This prevents silent carry-over behind waiting readers and after an adapter restart. Parallel rotations replace only the specifically failed connection. An unknown write result remains `OUTCOME_UNKNOWN`. | Real adapter/host test across document rotation, and targeted requester regressions. |
| MCP-176-05: concurrency | Two active requests, bounded queue with 64 entries; overload remains a visible `BUSY` error. | Parallel calls as well as queue limit and release on error. |
| MCP-176-06: connection geometry | Command and code paths add geometry from valid endpoints since `b524af8` via the same domain helper. Canonically emitted diagram code remains fully explicit. This replaces the earlier restriction to the command path. Deviating default styles remain documented; explicit style values are retained. | Geometry/page/default and code round-trip tests. |
| MCP-176-07: undo of foreign changes | The earlier local decision on separate user history is replaced by the #176 implementation `b524af8`, published in parallel: only trustworthily bound local agents name the human history owner. Human undo/redo thus captures their changes; new agent changes clear the human redo stack. Peer bindings may not name a foreign history owner. Identity and grant remain unchanged; there is no agent undo tool. | Authority regressions for shared undo/redo, redo invalidation and rejected peer takeover; real Electron agent test with Cmd/Ctrl+Z. Skill and integration help name the current contract. |
| MCP-176-08: large responses | For large documents: first `analyze_document` / limited `find_elements`, full text only when needed, asset bytes opt-in. Clients that pass both text and `structuredContent` to the model carry double context costs; the double response remains required for clients without structured output. Page/field filters are not stated as present and are no precondition of this ergonomics acceptance. | Size and limit checks and the documented workflow. |
| MCP-176-09: skill delivery | Ship the skill as a readable resource with the app and document the copy paths. No unrequested change to foreign client configuration. A configuration copy button is a later UX improvement. | Package configuration and the actually generated directory package: check skill file and content equality. |

## Ticket Sparring with Fable 5.2 of 13.11.2026

Actual independent source reviews: Claude Code 2.1.323 / `claude-fable-5-2` / high. The original reports and measured CLI values are in `docs/reviews/2026-11-13-*-fable.{md,json}`. Codex reproduces, implements and tests; Fable ran no tests. The ticket status in GitHub remains authoritative. Follow-up reviews and the overall integration are reported separately in the respective acceptance reports.

| Objection / source | Decision, responsibility and evidence |
| --- | --- |
| MCP-F1/F2/F3/F7, #176: waiting or first write calls after a restart can hit the wrong document; competing reconnections and queue releases interfere. | Codex: mandatory document ID, replacement only of the specifically failed connection, and reserved queue slots. Real SDK/host rotation test with eight parallel readers and old/unbound writers; separate rejection/schema/limiter regressions. |
| MCP-F5/F6, #176: state changes and stale revisions produce misleading validation errors. | Codex: `BUSY` with a repeat instruction; revision checked before command completion. Close barrier and stale connector regression-checked. The endpoints are correctly updated by `syncConnectorEndpoints`; a later confirmed, diverted anchor choice in move+add is corrected by carrying the batch geometry forward. A further real SDK test covers a parallel initial build with a stale environment. |
| Interop-F1/F3, #156/#155: permissible foreign colors violate the narrow cell contract; padding exceeds the text budget after allocation. | Codex: normalize colors directly at the cell contract, diagnose approximations, check the full label budget before the factory. Red regressions before, green afterwards; see the interop acceptance. |
| Interop-F2, #180: portable export confuses table cell color with the outer outline. | Codex: new `drawio-v2` projection; old v1 files checked exclusively against the unchanged v1 projection. Both versions and manipulated multi-page files tested; no generic metadata fallback. |
| Plugin-P1/P2/P3, #161/#168/#181: insufficient legacy check, outdated instance file and asynchronous profile switch. | Codex: shared semantic boundaries, optimistic file-state comparison and a renewed, current renderer query. Valid legacy takeover is kept per #168. No atomic multi-process comparison is promised; deterministic second-instance/file-race/rename-error/renderer regressions. |
| P2P-D1/D2, #152: fixed search frequency and untested registration are overrated. | Codex: limited backoff with jitter and minimum interval; quarantine only on a proven forwarding error. No additional registration-intensive self-probe; authenticated actual guest traffic and heartbeat check the path. External NAT/proxy reach remains unproven. |
| P2P-E1, #179: a faulty guest ends the host session. | Codex: authenticated peer generation, bounded separate send queues and targeted error/capacity handling. Regression with a real encrypted relay and two guests; a valid guest and the host remain usable. |
| P2P-E7, #182: the shared relay budget penalizes the next uninvolved connection. | Independently reproduced with the default budgets. Codex checks the forwarding target before the payload budget and limits overload without an arbitrary session abort; own overload/cleanup test required. |
| Graphify, #145/#183: ledger ghost dedupe and missing Vue SFC symbols are mixed into one node count. | #145 isolates the source rebuild and its own ledger projection, checks actual IDs and protects against race/loss. The historical 5201→5174 difference is decomposed. The external Vue extractor error is tracked separately in #183 and is not presented as fixed by the wrapper. |

Independent Codex follow-up review of `b524af8` (#176): local human undo/redo and the peer delimitation accepted. Confirmed P2: the shared connector route calculation must not silently replace explicitly faulty `points`, `anchor` or `connectorRouting`. Ten rejection regressions were red beforehand and green after restricting the logic to the fields actually omitted. Report: `docs/reviews/2026-11-13-mcp-b524af8-codex.md`; overall state `c2988e1`.


## Confluence Live Doc Acceptance (#208 / #209, 15.11.2026)

Source: Codex subagent `/root/plugins_audit`, root source comparison at `96c0039`; no Claude/Fable contribution in this partial task.

- **CF-208-01 — Lossy complete export:** A local codec probe confirms the loss of bold formatting, link targets, numbering and table structure. The complete page body is replaced when sending. Decision: separate correction #209; live acceptance initially only at the empty target chosen by the user and exclusively with deliberately created reference content. Responsible: Antigravity logic, Claude Code UI, Codex tests. Evidence open: preservation or effective loss protection, and an isolated live round trip.
- **CF-208-02 — A live doc version is no complete content comparison:** According to [Atlassian](https://community.developer.atlassian.com/t/please-test-update-your-confluence-cloud-apps-to-function-in-live-docs-by-may-30-2025/89849), content can still change within one version. The current plugin contract preserves only the page version and sends the complete body. Decision: do not blanket-replace pages v2/current with draft; check subtype/status and the import basis as a future protection contract. An additional pre-comparison can detect visible changes but guarantees no atomic concurrency control. Responsible: Codex architecture/testing; Antigravity integration. Evidence open: a controlled parallel change to native live docs, including the same version; no actual tenant data overwrite observed. [Update contract](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-id-put), [known draft live-doc problems](https://jira.atlassian.com/browse/CONFCLOUD-83848).

### CF-210 — Preliminary Counter-Check of the Running Fable Implementation

Source: independent Codex checker `/root/plugins_audit`; exact source hashes and reproduced probes in `docs/reviews/210-confluence-auto-sync/codex-early-domain-review.md`. Fable is still writing; no final release.

- **CF-210-01 (P1):** Same-named attachments of foreign Confluence pages are recognized as own images. This can remove foreign images or report a nonexistent local embedding as complete. Decision: consider the container reference, keep foreign references. Fable corrects; Codex requires both regressions and a re-review.
- **CF-210-02 (P2):** XML character references in the file name cause duplicates or replace an existing image while losing its placement/width. Decision: safe decoding for the identity comparison; no rewriting in case of uncertainty. Fable corrects; Codex checks the unchanged original markup output.

- **CF-210-03 (P1):** The legacy send reads tenant A and writes to B after an interim switch; operation-wide context protection is required. **CF-210-04 (P2):** A missing body hash bypasses protection against same-version live-doc changes; older annotations must be reloaded before writing.
- **CF-210-05 (P1):** Foreign same-named attachments and foreign follow-up versions are overwritten. Persist the attachment ID and the confirmed ownership/version basis; conflicts must stop visibly. Do not derive an atomic CAS guarantee from a mere pre-comparison.
- **CF-210-06 (P2):** Retry-After is discarded; the server deadline must be enforced throughout. **CF-210-07 (P2):** With a lost upload result and a missing digest a second version arises; reconcile the unknown outcome or explicitly pause, do not retry blindly.
- **CF-210-08 (P2):** Deactivating/reactivating and direct A→B→A make old jobs valid again; an irrevocable context epoch is required. **CF-210-09 (source finding, P2):** A renderer/window end does not yet invalidate plugin jobs; a native runtime regression is required.

CF-210-03 to -08 were reproduced with synthetic PluginService mock responses; -09 is so far only a source review. Evidence and hashes: `docs/reviews/210-confluence-auto-sync/codex-early-backend-review.md` and `backend-review-probes.json`. Responsible: the Fable correction round; Codex checks independently afterwards. No tenant overwrite observed.

### Actual Fable Concerns B1–B12 (#210)

Source: Claude Code 2.1.323 / `claude-fable-5-2` / high, session `1e3c6764-0512-4678-a4f5-36c774ecb57b`, original `docs/reviews/210-confluence-auto-sync/fable-implementation.md`. These are explicit open limits and decisions, not a confirmed live release.

| Source | Decision / required evidence |
| --- | --- |
| B1/B3: an open live doc view can keep an old media version; inserted storage markup could be normalized. | Check the actual target 164037 with a local and a Git update, without manual sending or reload. An upload confirmation is not enough; the necessary follow-up correction is made by Fable. |
| B2: input between the last body comparison and the page PUT. | A quiet window and full comparison mitigate the risk but provide no atomic lock. Check foreign content during setup and on page change; name the remaining API limit as open. Do not claim an absolute concurrency guarantee. |
| B4: missing digest in the attachment metadata. | Fable's proposal of an additional version is insufficient for an unknown outcome: CF-210-07 requires a reconciliation or a visible stop; do not retry blindly. |
| B5: confirmed local changes are published before the file is saved. | Covered by the user's request for updates on local changes. Protect drafts/conflicts separately; check the operating condition in UI and acceptance. |
| B6: a deleted diagram page removes the embedding but keeps the attachment. | An appropriate, limited change; no automatic attachment deletion. The ownership check CF-210-01/-05 remains mandatory. |
| B7: font and raster differences, maximum edge 4096 pixels. | Real browser rasterization plus a visual AWS reference acceptance; do not claim a pixel-identical canvas display. |
| B8: a moved or copied file must be re-linked. | Deliberate local authority binding; Save As/copy must not create an unnoticed second publication instance. |
| B9: strict protection blocks rich legacy pages. | Suitable provisional protection; #209 remains open until a full codec/UI/live proof. An old annotation without a base hash must reload (CF-210-04). |
| B10: two app instances can trigger a profile file conflict. | Keep the existing protection against external profile changes. Do not state it as a multi-process CAS; do not start a second product instance with the same profile in parallel with the live acceptance. |
| B11: complete visible document fingerprint per snapshot. | No performance regression measured yet; measure specifically for conspicuous large documents; no unsupported performance promises. |
| B12: status only visible in the plugin dialog. | Permissible for the current acceptance; permanent visibility in the main window remains a possible follow-up improvement, without an additional automatic notification flood. |


### CF-210 Re-check of the First Correction Round (2026-11-15)

- CF-210-01/-02: independently confirmed corrected at domain SHA256 `58e917bde80ae8b5d5fbde201b13b091687c6f7663aba5499827b0f17c48375a`; nine pure domain counter-probes passed (`docs/reviews/210-confluence-auto-sync/domain-correction-recheck.json`). No statement about native or tenant acceptance.
- CF-210-03 to -08: independent synthetic backend probes at snapshot `c539133102c2bb45e1518414606fa28123e000a54adf429ab877b0f6914b226a` confirm the respective protection paths. `releaseRenderer()` invalidates active and waiting jobs; the real native window lifetime remains to be checked. Fable runs final tests in parallel; verify the final source equality before release.
- **CF-210-10 (P1, new re-review finding):** A job that is already waiting meets `assertLiveJob` immediately after a context change; its still-empty local `published`/`pending` maps are nevertheless saved by `remember()` in the `catch`. This deletes confirmed attachment assignments. A subsequent publication can take over a foreign Sketchdraw version as an unknown own attachment and overwrite it. Synthetic sequence: confirmed v1 → active delayed job plus waiting job → configuration change → both aborted → ownership deleted → foreign v20 is overwritten as v21. Source: independent Codex probe under `/tmp/sketchdraw-210-correction-review/`, backend snapshot above. Decision: aborted, never-initialized jobs may not store link states; confirmed and unclear upload states of other jobs are retained. Responsible: the next actual Fable correction; regression for queue abort and the subsequent foreign-version conflict required. No final correction yet.

- **CF-210-11 (P2, new re-review finding):** The visual fingerprint does not account for Component Set icons and only checks image data by length. Two valid local code replacements (used SVG icon red→blue, and a used PNG with an equally long data URL) change the real SVG export but trigger no automatic publication; only manual synchronization updates it. Real store, code parser and SVG; desktop/raster synthetic; no Git-specific error claimed. Evidence: `docs/reviews/210-confluence-auto-sync/correction-fingerprint-probes.json`, store SHA256 `7674802e0439fbc6b4c1d6afcc2adffbe5973c65d694413d7f11e70ee51d84cd`. Decision: capture all visible export data or a reliable content identity; task/comment changes still not transferred unnecessarily. Responsible: the next Fable correction with both automatic regressions.
- CF-210-10 remains confirmed after the additional Fable abort correction at backend SHA256 `f35b01385dcb4dba3cc2fc5c7bee95a1ec91cac6db2fdca5bc2aa685ea04ef51`, also with a fake that respects AbortSignal. The actual fetch abort itself is additionally confirmed (`correction-abort-probes.json`). Full independent report: `codex-correction-review.md`.

### CF-210-10 / CF-210-11: Independent Correction Evidence (2026-11-15 22:40 UTC)

Codex `/root/live_correction_review` confirms both corrections on backend SHA `8b509dd9b25839f682eb52af14413f91f50061ad851737cf16abee80afad3380` and store SHA `4dbba88658312bd9257fbc26a8dfa3da5fece3fe40776f21b47a4acc9f05b19a`. Twelve backend probes, including the retained attachment assignment and foreign version 20, two abort probes and both automatic icon/image-data publications, passed. Earlier failing evidence is retained. Report: `docs/reviews/210-confluence-auto-sync/codex-final-correction-review.md`; hashes and structured results alongside. The Fable process is still active; a final-state hash comparison is required. This does not replace the native/tenant acceptance.

### #210 Design System Integration and Test Origin (2026-11-15)
- **UI-210-INTEGRATION-01 (P2):** An independent Codex re-review finds fixed design values in the new live CSS block. AGENTS.md requires shared tokens. Decision: the actual Fable run corrects only the new block / tokens.css; existing legacy styles and logic are retained. Evidence: `docs/reviews/210-confluence-auto-sync/final-integration-review.md`; targeted story/design-system check and terminal hash comparison pending.
- **Fable integration report, foreign UI server on port 5173:** The standard Playwright configuration can silently reuse a foreign working tree. The first 29-test run does not count. Actually valid 29 + 56 UI checks run with their own server on port 5183 and `reuseExistingServer` false; nine story probes with their own synthetic files. Root records the test origin. No claim that the foreign server was terminated.
- **Native input interruption:** The integrated main test passes, including Git/restart; the second close test is already interrupted during drawing by `buttons0`/`lostpointercapture` at foreign coordinates. No CUA during this run, so the cause remains open. Targeted, exclusive rerun instead of weakened form/upload assertions.
- **Graph refresh #183:** The guard refuses 20 missing non-ledger nodes; the first ten Vue functions are still present in the source. The existing extraction issue #183 is continued; no forced node loss and no claim of a regression of the fixed wrapper issue #145. Check the ledger projection separately.

### #210 Final Local Evidence (2026-11-15 23:17 UTC)
- UI-210-INTEGRATION-01 independently confirmed fixed; final PluginSettings SHA256 `a4256e5c8312179fdd84309024d38b3a73a61e633ecf8302d358e608f0dee4d1`. Only the new live CSS block changed; 13 review files and 11 core files compared at the terminal.
- Native final-state check 2/2 passed without a source change or parallel UI work. The capture loss from the preliminary run remains documented as a historical input interruption; the final lifecycle evidence of 10.301 s passed. The native main case: 83.114 s. Evidence `integration-native-final-*.json`.
- The B1/B3 real opened LiveDoc media update remains open; no tenant publication. The old app process cannot be ended via CUA; the manual quit step is pending. #208/#210 are therefore open/blocked.
- Fable's concerns about the foreign dev server are recorded separately in #214; there is currently no implementation of this follow-up issue.
- The integration working-tree graph refresh was checked separately: the guard refuses 222 missing old IDs, including App.vue symbols after the upstream relocation to WorkspacePage.vue (#211). This must be assessed in addition to the original 20-symbol extraction gap #183, not blanket-assigned all 222 to #183. The previous graph remains; the candidate was not forced. Evidence: `integration-graph-refresh-blocked.log`.


### CF-217-01 — Old Cache Blocks New File/Git Authority (16.11.2026)

Source: independent Codex reproducer with real product functions and exclusively synthetic fake-indexeddb; `docs/reviews/217-mcp-git-authority/review.md`, `controlled-result.json` and `controlled-manifest.json`. Root live note: `tenant-authority-diverged-before-restart.png`. Related issue 217, origin 208/210.

- **Finding (P1, confirmed in isolation):** After a file/Git installation with the same document ID, the old CRDT cache is asynchronously replayed outside the authority. It can overwrite the authoritative new file contents; the authority ends with AUTHORITY_DIVERGED. The store still shows the new content and "saved". The real agent binding and save fail; the real CloseHandshakeCoordinator receives cancel. The earlier sole CUA explanation for the unfinished process is not sufficient. An actual restart remains unproven.
- **Decision:** File/Git state takes precedence; prevent stale hydration during a normal installation. Merely using `authority.applyExternalUpdate` is not enough, because it would still allow a cache fallback. The explicit recovery via `createPersistedCrdtController` is retained. No circumvention of the authority, grant, P2P guest or quit security boundaries. Late old generations may not affect a new session.
- **Responsibility:** Claude Code / Fable 5.2 implements on explicit user order; Codex: architecture/testing and native/live acceptance. Run 42982 / session `64f445c3-ea0d-4cab-9925-03e9d2364df9` is active; no release.
- **Required evidence:** A same-ID older cache plus new file/Git content remain exactly intact after asynchronous processing; new agent read/write connection, old binding invalid, normal save and quit. Fast switch/dispose, late cache work and explicit recovery are additionally checked. Root then confirms the actual process change/restart and the persisted live link.
- **Evidence limit:** The first run's exit 2 remains (store reproduced, low-level healthy); a controlled synthetic cache order on an identical product prefix exits 0. Do not claim an exact native registration IPC stage from mocks; no user caches, runtime contents or credentials were read.

### CF-217-02 — Second Cache Holder Interrupts the Recovery of the First (16.11.2026)

Source: independent Codex run `/root/live_correction_review`, delegated in #217 comment 6912104646; `docs/reviews/217-mcp-git-authority/concurrency-review.md`, `concurrency-result.json` and `concurrency-source-manifest.json`. Root confirmed the result. The check applies to the archived intermediate state with persistence SHA256 `727cd5490975d45d8d25e2581290cff0555b19d00e17850256c5d7035c4242fd`; no tenant or native multi-window proof.

- **Finding (P2, confirmed in isolation):** Two active persistence handles use the same key. The second attach deletes the database and thereby closes the connection of the first. Its following valid change is committed in the healthy authority, but raises `InvalidStateError` on persistence. The explicit recovery does not contain this change. Exit 0 confirms the error reproduction, not a correction release.
- **Decision:** Regulate cache ownership and generations so that a second attach leaves no silently broken persistence promise for an active holder. The one-way boundary remains: an old cache must not get back into an authoritative file/Git authority. Authority, guest and quit safety checks are retained.
- **Responsibility and status:** The main run, Claude Code CLI 2.1.323 / `claude-fable-5-2` / high, ended successfully on 16.11.2026 at 09:10:03 UTC; product acceptance remains open because of this independent finding. The Fable correction run exec 26260 has been running since 09:12:36 UTC in the same session. Codex is responsible for the re-review and the native/live acceptance; the Codex finding is not a Fable result.
- **Required evidence:** Two still-active holders of the same key; a valid change of the first after the attach of the second; and a traceable recovery result without InvalidStateError or silent loss. Then a targeted cache/authority regression check, and the native MCP, save, regular quit and restart check by root.
- **History and limits:** CF-217-01 remains as the original finding. The first Fable run reports 427 + 69 affected unit checks; typecheck and build passed; the native test is only prepared. No actual restart is proven: the old PID 99302 runs with AUTHORITY_DIVERGED, and the CUA selection in the activity display reports `noWindowsAvailable`. Do not start a second process with the same profile.


### CF-217-02 — Correction Report of 16.11.2026, 09:20 UTC

- The actual Fable correction run finished successfully; `docs/reviews/217-mcp-git-authority/fable-concurrency.md` reports the finding fixed. Attach no longer deletes the database; atomic transactions write exclusively from the controller. Recovery contains the complete state of the last writer. The old mirror copy is dropped.
- Fable evidence: 30/30 targeted tests four times, 433/433 affected unit checks, typecheck and build passed; no native execution by Fable. Test-state persistence SHA256 `581dd836497f1cd31b8454932cdbf901bffeb990742fad32585f4b4c708c23dd`. Root starts the independent native acceptance (exec 11937); started is not passed. The independent review and the native result are outstanding, so there is no final release of the concern.
- Limits remain explicit: only one state in the cache; with changing holders, a complete rewrite; a storage layout coupled to y-indexeddb 9.0.12; transaction/versionchange behavior in Chromium still to be accepted. Real app termination/restart, the tenant conflict proof and target-branch integration remain open. The history and repro record is retained.

### CF-217-02 — Independently Confirmed Correction, 16.11.2026

Codex confirms the limited concurrency case on the freeze of 09:21:02 UTC: two active holders remain error-free, both authorities are healthy, and the edit of the first after the second attach appears in the explicit recovery. `docs/reviews/217-mcp-git-authority/codex-concurrency-final-review.md` and associated probe/hash artifacts. This specific concern is fixed in the isolated test scope; the native quit and real restart acceptance are not replaced by this.

### CF-218-01 — macOS Does Not Quit the Application Regularly (16.11.2026)

Source: root native acceptance `docs/reviews/217-mcp-git-authority/native-final-report.json`, stage `normal quit`, and the additional unchanged test `docs/reviews/218-macos-quit/217-quit-diagnostic.json`. New issue [#218](https://github.com/J-ARTS/de.sketchdraw.io/issues/218), origin #217/#210/#208.

- **Finding:** After a successful file/Git exchange, a new MCP connection, writing and saving, the macOS application does not terminate on a regular quit request. The #217 restart section is therefore not reached. Root is investigating the missing explicit quit intent and the premature `before-quit` cleanup as implementation causes; the running empty-window diagnosis is not to be reported as complete.
- **Decision:** Check the quit intent, renderer release and final cleanup in an orderly way. Preserve the document/authority and unsaved/cancel protection; no forced process abort as proof of a regular quit.
- **Responsibility:** Root Codex diagnoses, checks the architecture and runs the native tests. The actual Fable implementation is planned; record it as running only after its start is confirmed. UI/tenant actions remain exclusively with root.
- **Evidence:** A regular quit of a previously running process ends with exit 0 without a signal; afterwards a restart and a functioning MCP/file/Git connection. Unsaved/cancel paths must not lose services prematurely.
- **Evidence limits:** The follow-up attempt `218-quit-diagnostic.json` already fails while drawing, so there is no quit proof. The previous attempt kept the old test because of a Python KeyError. #210 passes two native cases; this is not a successful #217 quit. 512 source/test files unchanged in the original native freeze; no actual user app restart confirmed.


### CF-218-01 — Saved Empty-Window Probe Confirmed; Correction Running

Root reproduced on 16.11.2026 at 09:33 UTC the error also with a really saved empty app: after a regular quit no window remains, but process exit and signal remain null. Evidence: `docs/reviews/218-native-quit/native-saved-before-{report,diagnostic}.json`. The earlier empty-window probe failed before the quit because of a wrong "saved" expectation for unsaved-new and does not count as quit proof. Actual Fable run exec 25024 has been running since 09:33:52 UTC; no terminal correction or acceptance. An independent review and the complete native quit/restart check remain required.


### CF-218-01 — Fable Correction Terminal, Independent Overall Check Open

Fable completed the correction successfully on 16.11.2026 at 09:49:29 UTC. According to the report, the application keeps the quit intent until the confirmed close answer, clears it on rejection and releases services only in `will-quit`. Repeated close requests keep the running request. 43 unit checks, typecheck and build, as well as six final isolated native #218 checks, passed. Evidence: `docs/reviews/218-native-quit/fable-implementation.md` and `fable-native-final-report.json`.

Root's complete native check with six tests (exec 71449) and the independent final read-only review were still running at the handover state. No final concern release, no real app/tenant restart and no target-branch integration may be derived from the Fable result. Earlier false probes and the current platform limits remain retained.


### CF-217-01 / CF-218-01 — Native Overall Check and Limited Review Completed

Root confirms on 16.11.2026 at 09:52:16 UTC the terminal native overall run with 6/6 and exit 0. The file/Git switch keeps functional MCP grants; reading, writing, saving, regular quitting, restart and renewed file editing work in the isolated macOS fixture. A quit abort keeps the plugins, repetitions keep an open question, and the final save ends without a signal. Independent final review: no open material lifecycle finding. The concrete code corrections are confirmed within this scope; a real user app/tenant restart and target-branch integration remain open.

### CF-218-02 — Backend Test Expected the Old Close-ID Rotation (fixed)

The independent review found a P2 contract conflict in the existing backend test: a repetition without an answer expected a new message/ID, although an open request is now retained. Root changed only the test: same ID on repetition, afterwards cancel and a new ID on the next request, the old answer still rejected. Complete backend suite 4/4 passed, 13.279 seconds. Evidence: `docs/reviews/218-native-quit/codex-final-review.md` and `backend-report.json`. This is a root Codex test correction, not a Fable implementation and not a weakened security test. In the source review this test finding is also designated CF-218-01; this separate local identifier avoids confusion with the original quit bug.

### Graph Refresh after #217/#218 — Legacy Protection Still Active

Exactly one protected refresh in the integration working tree refuses 222 missing non-ledger nodes, including old `src/renderer/App.vue` symbols. The existing graph remains byte-identical; no force, no manual node loss. Evidence: `docs/reviews/218-native-quit/graph-refresh-result.json`. The earlier difference after the App.vue/WorkspacePage relocation remains separate from the original Vue extraction gap #183; do not release all 222 nodes blanket as legitimate deletions or as #183. The ledger projection is checked separately.


### #210/#217/#218 — Complete Fable Reconciliation and Exact Live Assignment

A fresh, actual Fable 5.2 review of all pending code changes has been running since 16.11.2026 11:49:32 UTC: 33 integration files and 22 original files, 35 different paths, 16 identical shared versions. No terminal release yet. The original code still contains older cache/quit versions; copied review reports apply to their documented integration state.

The new live MCP evidence at 11:51:32 UTC is unambiguously assigned to the packaged process PID 33132 via Unix socket peer metadata. The earlier 11:44 response remains without this retroactive assignment. The old app PID 99302 was ended; a successful analyze proves document access after restart, not an already persisted Atlassian link, a renewed tenant publication or a regular quit in the user profile. These acceptances remain open. No secrets or runtime contents were read for the assignment.


### FABLE-FULL-210 — Full Review with Open Findings and Limited Coverage

Source: actual fresh Claude Code / Fable 5.2 review, session `5aa92638-1d2c-4ecc-b644-a106b55ff379`, `docs/reviews/210-confluence-auto-sync/full-fable-review/fable-review.md`. A terminal CLI success is no complete acceptance. Purely static, no own tests or builds. The original diff and a graph query were refused by the harness; several test/original files remain partially or not reviewed line by line.

- **B1/P2, #210:** According to the review, configuration saving may reset an attachment state that was updated in parallel. Root checks independently; afterwards a Fable correction and concurrency regression if needed.
- **B2/P2, #210:** According to the review, the write path may persist a profile state that can no longer be read (too many historical pages or an invalid document path). Independent check and write/read contract regression open.
- **B3, #217:** An explicit recovery connection, or a deliberate cache reduction/documentation, is to be recorded as a product/architecture decision. No silent expansion from the review.
- **B4/B5/B7, #210:** Reject an unsafe page before upload; observe the error hold time also when editing during a run; report the image size understandably.
- **B6, pre-existing:** A renderer crash prevents a regular close; track separately; no invented issue number and no automatic scope extension.

The actual follow-up correction run and the coverage review will only be started after the root check. Earlier native checks remain assigned to their code freeze; they do not replace the new open findings.

### FABLE-FULL-210 — Root Confirmation, Limited Correction and Separate Follow-Up Issues

B1 and B2 were independently confirmed by root; the actual Fable correction run exec 74582 has been running since 16.11.2026 12:05:43 UTC. Scope: B1/B2/B4/B5/B7 and the complete coverage review. No terminal correction acceptance. Source `docs/reviews/210-confluence-auto-sync/full-fable-review/correction-prompt.md`, registration #210 comment 6915919024.

For B2, blind deletion of historical attachment ownership is rejected: IDs and versions secure the conflict protection for returning diagram pages. Instead, the same write/read validation and capacity check runs before removing mutations; ownership and pending evidence are retained. The required regressions are still outstanding.

B3 is recorded as a planned product gap in [#219](https://github.com/J-ARTS/de.sketchdraw.io/issues/219) separately; #217 claims no recovery surface. B6 is planned as a pre-existing crash/close case in [#220](https://github.com/J-ARTS/de.sketchdraw.io/issues/220); no native reproduction or implementation in this correction run.

Independent static confirmation of B1/B2/B4/B5/B7 by root and `live_correction_review` archived: `docs/reviews/210-confluence-auto-sync/full-fable-review/codex-findings-review.md`. No new test run in this review. Exact follow-up titles (German, as on GitHub): #219 „CRDT-Recovery nach Authority-Korrektur ausdrücklich anbieten und vom Datei-/Git-Stand trennen“ (Explicitly offer CRDT recovery after an authority correction and separate it from the file/Git state); #220 „Abgestürzter Renderer kann reguläres Schließen und Beenden dauerhaft verhindern“ (A crashed renderer can permanently prevent regular closing and quitting). Both remain planned.


### FABLE-FULL-210 — Corrections Reported, Partial-Upload Journal Alias Still Open

Checkpoint 2026-11-16T12:21:55.350472+00:00; source: the actual Fable correction run `full-fable-review/fable-correction.md` and root's subsequent independent static assessment. According to Fable, B1/B2/B4/B5/B7 are corrected and documented with 137/137 targeted unit tests, typecheck and build; independent acceptance and a fresh native check remain outstanding. All 33 integration and 22 original change entries were read according to Fable; unchanged remnants were partly not read in full. The original code remains unchanged and contains the old findings.

**B8, #210 — Alias in the partial-upload journal:** Root confirms the error case statically; an isolated reproduction is running; the actual Fable correction is recorded only after a separate start message. Risk: the ownership/progress proof of a started partial upload is not reliably separated from the configuration state. A concrete reproduction proof and a suitable journal snapshot correction remain open; no invented check results. Do not remove historical ownership wholesale. Responsibility: Claude Code for the correction after root's release; Codex for the independent check.

**Live acceptance:** The Jira link „Architektur“ (Architecture) / 164037 is visible after restart, no re-linking; a fresh local title change is assigned to package process PID 33132. The UI synchronization time is still the old 09:20, so there is still no proof of a renewed tenant transfer. Evidence `docs/reviews/218-native-quit/tenant-restart-edit.json`. #219 recovery and #220 renderer-crash closing remain separately planned. The graph projection is still explicitly pending; no source graph refresh.


### FABLE-FULL-210 B8 — Independently Reproduced, Actual Correction Running

Checkpoint 2026-11-16T12:23:41.419676+00:00. The Codex probe `docs/reviews/210-confluence-auto-sync/full-fable-review/codex-b8-alias-probe-result.json` confirms the error at service SHA `87caa6ee618fa3cfcd8d0e215d9a96474d5f2fb161a57e9e2da05d0699f686dc`: after confirmed replacement of image 1 and rejected replacement of image 2, the disk stays at the old published state with both entries pending; memory contains the confirmed progress. A restart without the removed digest wrongly blocks image 1. No network, no parallel settings, no product PASS.

The actual Fable B8 run exec 33672 has been running since `2026-11-16T12:21:47.168043+00:00`, same session, scope Service and the matching unit spec. Adopt the parser copy or separate the snapshots; keep the ownership/unknown-upload protection and the history. The independent re-review and fresh native acceptance remain open. The causation/reproduction contribution is assigned to Codex, not Fable.

Later real live observation closes the earlier tenant gap for the old #218 package: automatic upload after restart, UI at 13:17 CET and the new Chrome heading confirmed. Root reports regular saving and quitting without a force quit; the final quit evidence follows. This is no acceptance of new correction sources. The graph projection remains postponed.


B8/live-evidence supplement 2026-11-16T12:24:46.759454+00:00: canonical independent reproduction report `docs/reviews/210-confluence-auto-sync/full-fable-review/b8-independent-before/review.md` archived with result/manifest/harness; finding unchanged, correction run active. The actual regular quit of the old #218 package in the user profile is now proven by `docs/reviews/218-native-quit/tenant-normal-quit.json`: Cmd+S, Cmd+Q, PID 33132 absent without a force quit. The process query exit 1 is not an app exit code. Fresh correction sources remain unaccepted; the graph projection remains postponed.


### FABLE-FULL-210 B8 — Correction Reported, Independent Acceptance Pending

Checkpoint 2026-11-16T12:26:02.616087+00:00. The actual Fable report `docs/reviews/210-confluence-auto-sync/full-fable-review/fable-b8.md`: the normalized parser copy was adopted into the profile state; mutable job maps were decoupled. Targeted regressions were red before fix 2/2, and afterwards 139/139 tests are green. The finding/reproduction remains assigned to Codex. Final service SHA according to root: `91b4310efad6c074dcc9cd29565395005eb5fe169f20ae60b356ff360a59a2c4`.

Status **fixed according to Fable; independent review running**. Typecheck/build/native after B8 still pending at root. Real tenant restart evidence comes from the older package and does not count as current source acceptance. #219/#220 and the separate #217 registration observation unchanged; the final graph projection remains postponed.


### FABLE-FULL-210 — Six Corrections Independently Accepted, Coverage Clarified

Checkpoint 2026-11-16T12:33:56.378257+00:00: `codex-correction-review.md` and `b8-independent-after/review.md` confirm B1/B2/B4/B5/B7/B8 in the limited final source state; B8 was reproduced/checked before and after independently. Fable's `fable-final-review.md` corrects earlier full-reading, translation and hash statements and confirms all change hunks 33+22, with 17 whole and 16 hunk files in the integration, and the disclosed inherited original coverage. Root AST 64/64 identical; currently 12 shared hash versions. Older reports remain archived as history.

A direct root typecheck and build with exit 0 close the typecheck pipeline that had not previously been separately secured. Native 5/6 initial plus 1/1 individual rerun, 447 sources unchanged; no 6/6 first run is claimed. The final package confirms the existing link and automatic upload at 13:30 in the PluginUI; an empty Chrome screenshot and an empty process list are no new browser/PID/quit evidence.

Remaining open: target-branch integration, #217 registration error visibility, and separately #219 recovery / #220 renderer crash; layout pages and the two-device conflict were not newly accepted. The original contains older product versions. Root authorizes a one-time protected source graph attempt and a subsequent serial ledger projection; guard result still open, no force.


### FABLE-FULL-210 — Settings Concurrency Planned Separately as #221

Checkpoint 2026-11-16T12:37:01.105814+00:00. The exact follow-up ticket [#221 „Gleichzeitige Plugin-Einstellungsänderungen können unabhängige Werte überschreiben“](https://github.com/J-ARTS/de.sketchdraw.io/issues/221) (Concurrent plugin settings changes can overwrite independent values), confirmed by root after a duplicate search. Pre-existing static observation from Fable's correction report: independent settings can use the same old snapshot. Reproduction/fix pending; no scope extension of the six corrected findings. The B1 protection of the live links is separated from this.

A new one-time source refresh with protection still refuses 222 missing non-ledger nodes; the stock remains byte-identical, no force. The source graph was not updated; the ledger projection follows separately. The final app package via `/private/tmp` is correctly assigned to PID 55685; the earlier empty process display is clarified as an intermediate state, no new quit evidence.


Final handover 2026-11-16T12:39:37.583018+00:00: root confirms #208/#210/#218 open in review, #217 open in progress. See `docs/reviews/210-confluence-auto-sync/full-fable-review/final-acceptance.md` and the GitHub comment links there. #208 layout/external conflict acceptance, #217 registration error visibility and target branch integration remain open. #219/#220/#221 are planned separately. No renewed source graph refresh; the final ledger projection and check follow serially after this status reconciliation.
