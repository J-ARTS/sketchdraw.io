# Independent architecture review (Antigravity) of issue #6 (epic #4)

- **Reviewer / role:** Google Antigravity (`logic`, `interface`, `iam`, `devops`)
- **Model & mode:** Gemini 4 Argon (High), read-only plan / review mode (`/plan`)
- **Reviewed state:** Embedded target drafts from [AGENTS.md](../../AGENTS.md), [docs/architecture.md](../../docs/architecture.md), [docs/contracts.md](../../docs/contracts.md), [docs/sprints.md](../../docs/sprints.md), [docs/concerns.md](../../docs/concerns.md) and [src/domain/types.ts](../../src/domain/types.ts).
- **Note on execution:** Purely static review of drafts and contracts of the supplied text state. **No** tools, shell commands, builds, linters or runtime tests were run and no files were changed. The reviewed product files are target drafts and not yet implemented.

---

## 1. Overall assessment of the architecture draft

The draft in [docs/architecture.md](../../docs/architecture.md) and [docs/contracts.md](../../docs/contracts.md) cleanly maps the six core capabilities from [AGENTS.md](../../AGENTS.md) onto a modular TypeScript monolith with a strict separation between the domain model (`src/domain/`), the Vue renderer (`src/renderer/`), the privileged Electron shell (`electron/`) and adapters (`src/codec/`, `src/interop/`, `src/catalog/`, `src/mcp/`, `src/collaboration/`).

Before the parallel implementation of sprint 1 (#8, #9, #10) starts, however, there are **ten concrete contractual and security-relevant gaps** that should be decided and fixed by Codex in [docs/concerns.md](../../docs/concerns.md) and [docs/contracts.md](../../docs/contracts.md), so that no silent architecture decisions arise between domain and UI.

---

## 2. Prioritized concrete concerns (trigger, impact, alternative, validation)

### AG-01 (P0 / Critical) — `DocumentCommand` (`update`) cannot delete optional references via JSON and overwrites `ElementStyle` completely

- **Affected area:** Domain types & commands ([`SketchElement`](../../src/domain/types.ts), [`ElementStyle`](../../src/domain/types.ts), [`DocumentCommand`](../../src/domain/types.ts), [docs/contracts.md](../../docs/contracts.md))
- **Trigger:**
  1. A user or agent removes an element from a container (`parentId` should be removed), disconnects a connector end (`from` or `to` should be removed) or deletes `text` / `documentationUrl`. The `update` command uses `patch: Partial<Omit<SketchElement, 'id' | 'kind'>>`. When transmitted via JSON (Electron IPC, MCP, P2P), keys with the value `undefined` are removed by `JSON.stringify` (`{ parentId: undefined }` becomes `{}`).
  2. An `update` command changes only one style property (e.g. `style.fill`), but according to the type definition must always pass the complete [`ElementStyle`](../../src/domain/types.ts) object.
  3. When a connected shape is deleted, [docs/contracts.md](../../docs/contracts.md) states: *"betroffene Connectoren verlieren gelöschte Referenzen und behalten ihre sichtbaren Endpunkte"* (affected connectors lose the deleted references and keep their visible endpoints). The connector without `from`/`to` then lacks the information where its detached endpoint lies, unless `points` stores at least the start and end point in the element coordinate system.
- **Impact:** Optional properties (`parentId`, `from`, `to`, `assetId`, `documentationUrl`, `text`) cannot be reset via IPC / MCP / P2P. Partial style updates overwrite other style fields in concurrent changes. Detached connectors are geometrically underdetermined.
- **Alternative:**
  1. Define a dedicated type `ElementPatch` in [src/domain/types.ts](../../src/domain/types.ts) that uses `style?: Partial<ElementStyle>` and explicitly allows `null` as a delete sentinel for optional fields (`parentId?: string | null`, `from?: Endpoint | null`, `to?: Endpoint | null`, `text?: string | null`, `documentationUrl?: string | null`, `metadata?: Record<string, string | null> | null`).
  2. For `kind: 'connector'`, contractually specify that `points` always contains at least two points (start and end point relative to `x, y`); when a referenced target element is deleted, the respective [`Endpoint`](../../src/domain/types.ts) reference (`from`/`to`) is set to `undefined`, while the last calculated endpoint coordinate in `points` is retained.
- **Validation:** Unit test in `tests/unit/domain/`: JSON round trip (`JSON.parse(JSON.stringify(command))`) of an `update` command that removes `parentId` and `from` via `null` and changes only `style.stroke`; deletion of a shape connected to a connector and verification of the remaining connector geometry.

---

### AG-02 (P0 / Critical) — Unresolved coordinate semantics for `parentId` (container nesting)

- **Affected area:** Domain types & geometry ([`SketchElement`](../../src/domain/types.ts), [docs/contracts.md](../../docs/contracts.md))
- **Trigger:** A container (`kind: 'container'`) with contained child elements (`parentId === container.id`) is moved, scaled or rotated, or an element is moved into or out of a container by `update`.
- **Impact:** [src/domain/types.ts](../../src/domain/types.ts) documents for `points` (`Element-local points, not screen coordinates`), but for `x` and `y` of an element with `parentId` it does not say whether they are stored relative to the parent container or absolute in the document coordinate system (world space). If `src/domain/`, `src/renderer/` and `src/interop/` (draw.io uses parent-relative coordinates by default) make different assumptions here, elements jump on reparenting, connectors between elements in different containers compute wrong anchor points, and moving a container behaves inconsistently between UI and code syntax.
- **Alternative:**
  - Specify explicitly in [docs/contracts.md](../../docs/contracts.md): `x` and `y` in [`SketchElement`](../../src/domain/types.ts) are **always absolute document coordinates (world space)**; `rotation` for `kind: 'container'` is restricted to `0`.
  - Contractually define whether an `update` of `x`/`y` on a `container` inside [`applyCommand`](../../docs/contracts.md) automatically moves all descendants by `(\Delta x, \Delta y)` (recommended, so that agent / code updates also stay consistent) or whether the caller must carry all descendants along in the same `update` command.
- **Validation:** Unit test for multi-level nested containers (container A → container B → shape C with a connector to shape D outside): moving container A, reparenting shape C and checking all world coordinates as well as the acyclicity check (`A -> B -> A` must be rejected with a validation error).

---

### AG-03 (P0 / Critical) — Local persistence: [`DesktopBridge`](../../src/domain/types.ts) can neither save existing files directly nor detect external file conflicts

- **Affected area:** Local persistence & Electron IPC ([`DesktopBridge`](../../src/domain/types.ts), [docs/architecture.md](../../docs/architecture.md), [docs/contracts.md](../../docs/contracts.md))
- **Trigger:**
  1. [docs/architecture.md](../../docs/architecture.md) requires: *"Speichern ist atomar mit nachvollziehbaren Fehlern; Überschreiben neuerer Dateiversionen ist ein Konflikt."* (Saving is atomic with traceable errors; overwriting newer file versions is a conflict.)
  2. [`DesktopBridge`](../../src/domain/types.ts), however, defines only `openDocument(): Promise<{ text: string; name: string } | null>` and `saveDocument(text: string, suggestedName: string): Promise<{ name: string } | null>`. Neither an opaque file handle / token for the opened target file nor a version token (`mtimeMs` / content hash) is passed, and return values know no structured conflict or I/O error state (`null` cannot be distinguished from "user cancelled the dialog").
- **Impact:** Either every `Ctrl/Cmd+S` opens a new "Save as" file dialog again, or the Electron main process implicitly holds a global file path without a version check, so that files changed externally (e.g. by `git pull` or a text editor) are silently overwritten. At the same time, for security reasons, the renderer must not send free file system paths to the main process (arbitrary file write risk).
- **Alternative:**
  - The Electron main process manages a map of released file paths per session behind an opaque `fileHandleId: string` and computes a `diskVersionToken: string` on read / write (e.g. SHA-256 hash + `mtimeMs`).
  - Extension of [`DesktopBridge`](../../src/domain/types.ts) in [src/domain/types.ts](../../src/domain/types.ts):
    - `openDocument(): Promise<{ text: string; name: string; fileHandleId: string; diskVersionToken: string } | null>`
    - `saveDocument(options: { text: string; suggestedName: string; fileHandleId?: string; expectedDiskVersionToken?: string; saveAs?: boolean }): Promise<{ status: 'saved'; name: string; fileHandleId: string; diskVersionToken: string } | { status: 'cancelled' } | { status: 'conflict' | 'error'; message: string }>`
  - Atomic writing in the main process via a temporary file in the same target directory (`<filename>.<random>.tmp`), `fileHandle.sync()` (`fsync`) and subsequent atomic `fs.promises.rename()`.
- **Validation:** Electron / persistence test (#8): open a file, change the target file externally on the file system, call `saveDocument` with the original `expectedDiskVersionToken` → the return must be `status: 'conflict'` and the externally changed file must remain intact.

---

### AG-04 (P0 / Critical) — Replication & IAM (C-002): unchecked CRDTs vs. validated command protocol and role enforcement on receipt

- **Affected area:** Strict P2P & IAM (`src/collaboration/`, [docs/architecture.md](../../docs/architecture.md), C-002 in [docs/concerns.md](../../docs/concerns.md))
- **Trigger:**
  1. A connected peer with the role `viewer` manipulates its local client and sends write operations (`add`, `update`, `delete`, `replace`) or role changes via the WebRTC DataChannel.
  2. Two `editor` peers simultaneously move containers into each other (`A -> B` on peer 1, `B -> A` on peer 2) or delete an element while the other peer binds a connector to it.
- **Impact:** With binary CRDT replication (e.g. Yjs update streams), individual fields do converge, but document-wide invariants (acyclicity of `parentId`, referential integrity of `from`/`to`, schema limits) and fine-grained role checks are bypassed, unless every update is applied to a shadow document and the whole CRDT session is discarded on errors. In addition, `Y.Doc` would create a second state store alongside [`SketchDocument`](../../src/domain/types.ts) (contradicting C-003).
- **Alternative:** Use a **validated, cryptographically signed command protocol** (detailed rationale and protocol draft in section 3) with Ed25519 signature checking, `RoleGrant` certificates issued by the session `owner` (`owner` | `editor` | `viewer`), and deterministic application via [`applyCommand`](../../docs/contracts.md).
- **Validation:** Two-peer security and conflict test (#14):
  1. An authenticated `viewer` peer sends a signed `DocumentCommand` → the receiver rejects it with `ERR_ROLE_FORBIDDEN` before [`applyCommand`](../../docs/contracts.md).
  2. Two `editor` peers concurrently create a container cycle (`A -> B` and `B -> A`) → the first command in the deterministic order wins, the second is rejected by [`applyCommand`](../../docs/contracts.md) because of cycle formation; both peers converge to the same valid [`SketchDocument`](../../src/domain/types.ts) state.

---

### AG-05 (P1 / High) — Undo/redo architecture in multi-actor operation (human, code, MCP agent, peer) and transaction bundling

- **Affected area:** Commands & undo/redo ([`DocumentCommand`](../../src/domain/types.ts), [`CommandContext`](../../src/domain/types.ts), [docs/contracts.md](../../docs/contracts.md))
- **Trigger:**
  1. A user interaction (e.g. dragging a component from the catalog, automatically connecting it to an existing element and adjusting the z-order) requires several atomic operations (`add` + `update` + `reorder`), but [`DocumentCommand`](../../src/domain/types.ts) has no `batch` type.
  2. The human user makes a change (revision 1 → 2), then an MCP agent or peer adds an element (revision 2 → 3), and the user presses `Undo`.
  3. The document contains several images (`SketchAsset.dataUrl`), and the undo stack stores complete [`SketchDocument`](../../src/domain/types.ts) copies on every change.
- **Impact:** Without a `batch` command, one logical gesture falls apart into several undo steps. A naive snapshot rollback on `Undo` overwrites intermediate changes by MCP agents or peers. Full document snapshots lead to high memory consumption with embedded images if `assets` is not structurally shared or kept as inverse deltas.
- **Alternative:**
  1. Extend [`DocumentCommand`](../../src/domain/types.ts) with `{ type: 'batch'; commands: DocumentCommand[] }` (atomic execution: if one partial command fails, the original document remains unchanged).
  2. Provide a function `applyCommandWithInverse(document: SketchDocument, command: DocumentCommand): { document: SketchDocument; inverse: DocumentCommand }` in `src/domain/index.ts`.
  3. Implement undo/redo in the session controller as an **inverting forward transaction**: a local undo applies the stored `inverse` command of the respective actor via [`applyCommand`](../../docs/contracts.md) to the current document state and increases `revision` by 1, instead of jumping back to an outdated overall snapshot.
- **Validation:** Unit test in `tests/unit/domain/` (#9): (a) a `batch` command with a faulty third partial step leaves the original document unchanged; (b) `human` edit → `agent` edit → `human` undo keeps the `agent` edit and increments `revision` from 2 to 3.

---

### AG-06 (P1 / High) — Diagram-as-code (`src/codec/`) and canvas conflicts: loss of assets / component sets on `replace` (C-003)

- **Affected area:** Canvas / code synchronization ([`parseDiagram`](../../docs/contracts.md), [`DocumentCommand`](../../src/domain/types.ts), C-003 in [docs/concerns.md](../../docs/concerns.md))
- **Trigger:** A document contains embedded image assets (`assets`) or imported `componentSets` with SVG icons. The user edits the diagram source in the code panel, whereupon [`parseDiagram(source: string)`](../../docs/contracts.md) is called and the result is applied to the document; or during an unsaved text draft (`draft`) an agent / canvas user changes the document.
- **Impact:** Since a human-readable, Mermaid-like syntax is not supposed to contain megabyte-sized base64 `dataUrl` blobs or complete catalog SVGs inline, `parseDiagram(source: string)` cannot, without knowledge of the existing document, produce a complete [`SketchDocument`](../../src/domain/types.ts) that passes validation of `assetId` and `componentType` references. In addition, the contract lacks the conflict interface for the case `draftBaseRevision !== session.revision`.
- **Alternative:**
  1. Extend the signature in `src/codec/index.ts` to `parseDiagram(source: string, contextDocument?: SketchDocument): ParseResult` (takes `id`, `assets` and `componentSets` from `contextDocument`, insofar as they are referenced in the text) and additionally provide a helper `diffDocumentToCommand(prev: SketchDocument, next: SketchDocument): DocumentCommand` that generates targeted `batch` commands (`add`/`update`/`delete`/`reorder`) instead of a blind full `replace`.
  2. In the session controller for the code editor, maintain the state `{ draftText: string; baseRevision: number; isDirty: boolean; diagnostics: ParseDiagnostic[] }`. If `baseRevision` deviates from `session.revision` on applying, no automatic overwrite is performed; instead a typed `CodeSyncConflict` (with a list of the element IDs changed on the canvas vs. in the text) is reported to the UI.
- **Validation:** Unit test (#11): format a document with an `image` element (`assetId`) and a custom component (`formatDiagram`), change an element label in the text, parse with `parseDiagram(text, baseDoc)` → `assets`, `componentSets` and unchanged element IDs are preserved; a second test checks the rejection / conflict message for an outdated `baseRevision`.

---

### AG-07 (P1 / High) — Secure local MCP access: authentication of the local desktop bridge, mandatory CAS and prompt-injection defense

- **Affected area:** MCP & local security (`src/mcp/`, `electron/`, [docs/architecture.md](../../docs/architecture.md))
- **Trigger:**
  1. The stdio MCP adapter (`src/mcp/`) connects at runtime to the open Electron app via a local bridge. If this bridge is an unauthenticated localhost port or an unprotected IPC socket, arbitrary local processes or browser web pages (via local requests) can access open architecture diagrams.
  2. An external agent reads a diagram (revision `N`), computes changes and calls a write tool without sending `expectedRevision: N`, while the user has already produced revision `N+1` in the canvas.
  3. A foreign imported diagram contains malicious instructions in `SketchElement.text` or `metadata` (indirect prompt injection) that a reading agent interprets as a system command.
- **Impact:** Unauthorized local read / write access to diagrams, overwriting of user changes by slow agent runs or unwanted destructive changes through prompt injection.
- **Alternative:**
  1. **Local transport & capability auth:** The bridge between Electron main and the stdio MCP process uses a Unix domain socket (macOS / Linux, file permissions `0600`) or a named pipe (Windows, ACL restricted to the current user) and requires during the handshake a short-lived, cryptographic 256-bit capability token that defines the permitted scopes (`read` | `write`) and released `documentId`s.
  2. **Mandatory compare-and-set (CAS):** All mutating MCP tools require `documentId` and `expectedRevision: number` as mandatory parameters. If `expectedRevision !== currentRevision`, the change is rejected and a structured conflict (`{ error: 'REVISION_CONFLICT', currentRevision }`) is returned.
  3. **Data encapsulation:** MCP read tools explicitly mark all free text originating from diagrams as untrusted payload and permit only the generation of validated [`DocumentCommand`](../../src/domain/types.ts) payloads (no file, shell or network operations).
- **Validation:** Integration test (#13): (a) access to the local bridge without a valid token, or with a `read`-only token for a write command, is rejected; (b) a write command with an outdated `expectedRevision` returns `REVISION_CONFLICT`; (c) a valid agent write command appears in the UI and can be undone by the user via undo.

---

### AG-08 (P1 / High) — Strict P2P without STUN/TURN: WebRTC non-trickle ICE gathering, mDNS limits and pairing token expiry (C-001)

- **Affected area:** Strict P2P transport (`src/collaboration/`, [docs/architecture.md](../../docs/architecture.md), C-001 in [docs/concerns.md](../../docs/concerns.md))
- **Trigger:** With `new RTCPeerConnection({ iceServers: [] })` and no signaling server, all ICE candidates must be contained in the manually exchanged offer / answer package (non-trickle ICE). In practice three effects occur:
  1. `iceGatheringState === 'complete'` can be blocked for 10–30 seconds by virtual network interfaces (Docker, VPN adapters, WSL).
  2. Chromium / Electron often generates `.local` mDNS candidates for local interfaces, which are not resolved in some corporate LANs or over VPN interfaces without multicast routing.
  3. If the manual copy/paste exchange of offer and answer by the human takes longer than the internal WebRTC ICE timeout, the DTLS handshake fails without the cause being recognizable to the user.
- **Impact:** P2P connections fail even within the same LAN / VPN or hang when creating the invitation code, and the user receives no clear diagnosis.
- **Alternative:**
  1. **Gathering with timeout guard:** ICE gathering waits for `iceGatheringState === 'complete'`, but aborts in a controlled way after a timeout (e.g. 3,000 ms) as soon as at least one direct `host` candidate has been collected.
  2. **Compact, signed pairing package with expiry time:** The exchanged token contains, in addition to the compressed SDP, the Ed25519 public key, the DTLS fingerprint, a timestamp (`issuedAt`, `expiresAt`) and a diagnostic summary of the candidate types found (`lan-ipv4`, `ipv6`, `mdns-only`).
  3. **Visible connection state machine:** explicit states (`gathering-candidates` → `awaiting-peer-answer` → `verifying-fingerprint` → `connected` | `failed-unreachable` | `failed-timeout`) in the collaboration contract, so that the UI can clearly show connection limits according to C-001.
- **Validation:** Two-peer test (#14) with `iceServers: []`: (a) successful connection setup including fingerprint verification; (b) a simulated unreachable peer / expired answer token deterministically leads to the state `failed-unreachable` or `failed-timeout` with a clear error message.

---

### AG-09 (P2 / Medium) — Unbounded growth of [`SketchDocument.assets`](../../src/domain/types.ts) and missing metadata update command

- **Affected area:** Domain types & commands ([`SketchDocument`](../../src/domain/types.ts), [`DocumentCommand`](../../src/domain/types.ts))
- **Trigger:**
  1. A user adds images (`kind: 'image'`) with `SketchAsset.dataUrl` and later deletes the image elements again via `{ type: 'delete', ids }`. [docs/contracts.md](../../docs/contracts.md) does not specify whether orphaned entries in `document.assets` are removed.
  2. Document-wide metadata (`SketchDocument.metadata`) should be updated, but [`DocumentCommand`](../../src/domain/types.ts) only knows `rename` (for `title`) and `set-component-sets`, but no command for `metadata`.
- **Impact:** Deleted images remain permanently as base64 blobs in the `.sketchdraw` file and bloat storage, persistence and P2P synchronization. Document metadata can only be changed via a complete `replace` of the document.
- **Alternative:**
  1. On `{ type: 'delete', ids }` in [`applyCommand`](../../docs/contracts.md), automatically clean up from `document.assets` those assets that are no longer referenced by remaining elements (the inverse `add` command generated by `applyCommandWithInverse` contains the deleted [`SketchAsset`](../../src/domain/types.ts) objects, so that undo works losslessly).
  2. Extend [`DocumentCommand`](../../src/domain/types.ts) with `{ type: 'set-metadata'; metadata: Record<string, string | null> }`.
- **Validation:** Unit test: add an image element with an asset → delete the element (`document.assets` is empty) → perform undo (image element and asset are restored).

---

### AG-10 (P2 / Medium) — Missing concrete validation limits (`DOMAIN_LIMITS`) and error class for [`validateDocument`](../../docs/contracts.md) (C-004)

- **Affected area:** Input validation & interop ([docs/contracts.md](../../docs/contracts.md), [`ValidationIssue`](../../src/domain/types.ts), C-004 in [docs/concerns.md](../../docs/concerns.md))
- **Trigger:** According to [docs/contracts.md](../../docs/contracts.md), [`validateDocument(input: unknown)`](../../docs/contracts.md) and [`deserializeDocument(text: string)`](../../docs/contracts.md) are supposed to throw structured validation errors and check size, element, text and nesting limits. In [src/domain/types.ts](../../src/domain/types.ts), however, these limits and the thrown error structure are not yet defined as exported constants / classes.
- **Impact:** UI (`src/renderer/`), domain (`src/domain/`) and interop (`src/interop/`) apply deviating limits or cannot evaluate thrown validation errors in a typed way according to [`ValidationIssue`](../../src/domain/types.ts).
- **Alternative:** Export in `src/domain/` an error class `DomainValidationError extends Error { readonly issues: ValidationIssue[] }` and a constant object `DOMAIN_LIMITS`:
  - `MAX_DOCUMENT_JSON_BYTES: 25 * 1024 * 1024` (25 MiB)
  - `MAX_ELEMENTS: 10_000`
  - `MAX_CONTAINER_DEPTH: 32`
  - `MAX_ID_LENGTH: 128` (only safe ASCII characters `^[a-zA-Z0-9._:-]+$`)
  - `MAX_TEXT_LENGTH: 50_000`
  - `MAX_POINTS_PER_ELEMENT: 10_000`
  - `MAX_ASSET_BYTES: 10 * 1024 * 1024` (10 MiB, strict check of the `data:image/(png|jpeg|webp);base64,...` prefix)
  - `MAX_COORDINATE_ABS: 1_000_000`, `MAX_DIMENSION: 1_000_000`
  - Prohibition of the keys `__proto__`, `constructor`, `prototype` in all `Record` structures (`metadata`, `assets`), already in the JSON reviver of [`deserializeDocument`](../../docs/contracts.md).
  - URL allowlist for `documentationUrl`: only `https:` and `http:` (prohibiting `javascript:`, `data:`, `file:`, `vbscript:`).
- **Validation:** Unit test suite with boundary and negative cases (oversized JSON, `__proto__` payload, `NaN`/`Infinity`, `javascript:` link, deep container tree of more than 32 levels).

---

## 3. Reasoned architecture recommendation: CRDT vs. validated, signed command protocol (on C-002)

### Recommendation
For Sketchdraw, **a validated, cryptographically signed command protocol with deterministic conflict resolution** is recommended – **not** a direct binary CRDT protocol (such as unchecked Yjs update streams) as the canonical replication layer.

### Comparison and rationale

| Criterion | Unchecked CRDT (e.g. Yjs update stream) | Validated, signed command protocol (recommendation) |
| --- | --- | --- |
| **Canonical model (C-003)** | Requires a parallel `Y.Doc` alongside [`SketchDocument`](../../src/domain/types.ts); risk of divergence between CRDT state and domain state. | Works directly on [`SketchDocument`](../../src/domain/types.ts) and [`DocumentCommand`](../../src/domain/types.ts). A single source of truth for UI, code, MCP and P2P. |
| **Document invariants** | Concurrent `parentId` changes (`A -> B` and `B -> A`) converge in CRDTs at field level, but produce **invalid container cycles** or dangling connector references. | Every command runs through [`applyCommand`](../../docs/contracts.md). If a conflicting command violates acyclicity or referential integrity after the preceding steps, it is deterministically rejected. |
| **IAM & role checks (C-002)** | Binary CRDT deltas are hard to check in advance for granular role permissions (`viewer` vs. `editor` vs. `owner`) and size limits. | Every packet is a `SignedCommandEnvelope` with the sender's Ed25519 signature. The receiver checks signature and `RoleGrant` (`owner`/`editor`) **before** calling [`applyCommand`](../../docs/contracts.md). |
| **Local undo/redo & MCP** | The Yjs UndoManager easily collides with external full / partial updates from diagram-as-code and MCP. | Identical command and inverse-command semantics for human, code editor, MCP agent and P2P peer. |
| **Dependencies & attack surface** | Additional complex CRDT runtime and binary parser attack surface for untrusted peer inputs. | Pure TypeScript based on the existing domain validation and WebCrypto (`Ed25519`, `SHA-256`). |

### How the recommended command protocol works (`src/collaboration/`)
1. **Authenticated session & role binding:**
   - During pairing, the peers exchange their Ed25519 public keys, bound to the DTLS fingerprint, and confirm the shared short SAS fingerprint.
   - The session creator (`owner`) signs a `RoleGrant` for each peer (`{ sessionId, peerId, peerPublicKey, role: 'owner' | 'editor' | 'viewer', issuedAt }`).
2. **Signed command envelopes:**
   - Every write change is transmitted as a `SignedCommandEnvelope`: `{ sessionId, commandId, actorId, lamportClock, baseRevision, command: DocumentCommand, signature }`.
   - `viewer` peers may send only volatile `PresenceMessage` packets (cursor / viewport); incoming `SignedCommandEnvelope` packets from a `viewer` are discarded immediately at the entry gatekeeper.
3. **Deterministic order & reconnect:**
   - The session `owner` (or, with several editors, a deterministic total order by `(lamportClock, actorId)`) orders concurrent commands into a unique sequence.
   - Concurrent element patches (`update`) on different elements or different fields of the same element commute; in the event of a conflict on the same field, the higher tuple `(lamportClock, actorId)` deterministically wins. If a target element has already been deleted by an earlier-ordered `delete`, a subsequent `update` on this element is discarded.
   - After each applied command step, state equality between peers can be checked via `SHA-256(serializeDocument(doc))`. On reconnect, peers synchronize missing commands from the last common sequence or adopt a snapshot signed by the `owner` and checked locally via [`validateDocument`](../../docs/contracts.md).

---

## 4. Limited implementation plan for #8 (setup / persistence) and #9 (domain / commands / undo)

> **Important caveat:** This plan describes the proposed implementation for Antigravity in sprint 1 (#8 and #9). Before implementation begins, Codex decides on the contract clarifications named in section 2 (in particular AG-01, AG-02, AG-03, AG-05, AG-10) and releases the contracts in [docs/contracts.md](../../docs/contracts.md). No silent contract changes are made.

### 4.1 Division of responsibilities in sprint 1
- **Antigravity (#8 & #9):** project / build / test skeleton (`package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`), Electron main and preload process (`electron/`), secure local file persistence including browser fallback adapter, and the pure domain engine (`src/domain/`) together with unit and Electron persistence tests (`tests/unit/domain/`, `tests/electron/`).
- **Claude Code (#10):** Vue 3 renderer, canvas / whiteboard interaction and UI components (`src/renderer/`) as well as UI tests (`tests/ui/`).
- **Codex (#6, #7, sprint coordination):** release of the shared contracts in [docs/contracts.md](../../docs/contracts.md) and [src/domain/types.ts](../../src/domain/types.ts), acceptance of the test evidence and maintenance of Graphify / work ledger.

---

### 4.2 Work package #9: domain engine, validation, commands & transaction undo (`src/domain/`)

#### Planned file structure (`src/domain/`)
1. **[src/domain/types.ts](../../src/domain/types.ts)** *(adapt only after coordination / release by Codex)*:
   - Addition of the agreed contract types (if released by Codex: `ElementPatch` with nullability for optional fields + `Partial<ElementStyle>`, `batch` command, `DomainValidationError`, `DOMAIN_LIMITS`).
2. **`src/domain/limits.ts` [NEW]**:
   - Central limit values (`DOMAIN_LIMITS`) for JSON byte size, element count, text lengths, coordinate range, container depth, asset sizes and permitted URL schemes (`https:`, `http:`).
3. **`src/domain/validation.ts` [NEW]**:
   - Runtime validation `validateDocument(input: unknown): SketchDocument` without external schema dependencies or with a lightweight, deterministic validator.
   - Protection against prototype pollution (`__proto__`, `constructor`, `prototype`), checking for finite numbers (`Number.isFinite`), non-negative `width`/`height`, normalized `anchor` coordinates (`0 <= x, y <= 1`), unique stable IDs, existence of `assetId` and `from`/`to` references, and cycle detection in `parentId` chains (DFS with depth limit).
4. **`src/domain/factory.ts` [NEW]**:
   - `createDocument(title?: string): SketchDocument` (creates an empty document of `schemaVersion: 1` with a stable ID and default values).
   - `createElement(kind: ElementKind, overrides?: Partial<SketchElement>): SketchElement` (sets valid default geometry, default [`ElementStyle`](../../src/domain/types.ts) and element-type-specific mandatory fields).
5. **`src/domain/commands.ts` [NEW]**:
   - `applyCommand(document: SketchDocument, command: DocumentCommand): SketchDocument` (pure function without mutation of the input document).
   - Atomic execution for `add`, `update`, `delete` (including cascading deletion of container descendants and clean cleanup of affected connector references), `reorder` (check for a complete permutation of existing element IDs), `rename`, `set-component-sets` and `replace`.
   - Every result runs through the invariant check before being returned; on errors the original document remains unchanged.
6. **`src/domain/history.ts` [NEW]**:
   - Transaction-based session / history controller (`DocumentSession` + undo/redo stack for completed command transactions, separate from transient pointer-move previews, including `expectedRevision` check).
7. **`src/domain/serialization.ts` [NEW]**:
   - `serializeDocument(document: SketchDocument): string` (deterministic JSON with stably sorted object keys and 2-space formatting for Git friendliness).
   - `deserializeDocument(text: string): SketchDocument` (byte-limit check before `JSON.parse`, safe JSON reviver against `__proto__` and subsequent `validateDocument`).
8. **`src/domain/index.ts` [NEW]**:
   - Public barrel export exactly according to [docs/contracts.md](../../docs/contracts.md).

---

### 4.3 Work package #8: project setup, Electron shell & secure local persistence (`electron/`)

#### Planned file structure (`electron/` & root configuration)
1. **`package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts` [NEW]**:
   - Minimal, reproducible configuration for TypeScript (`strict: true`), Vue 3, Vite, Electron and Vitest.
   - Scripts: `typecheck`, `test:unit`, `build`, `dev:browser`, `dev:electron`.
2. **`electron/main.ts` [NEW]**:
   - Creates a `BrowserWindow` with hardened security settings according to [docs/architecture.md](../../docs/architecture.md):
     - `contextIsolation: true`
     - `sandbox: true`
     - `nodeIntegration: false`
     - `webSecurity: true`
   - Blocks unauthorized navigation (`will-navigate`) and new windows (`setWindowOpenHandler`), sets a restrictive content security policy (no remote scripts, no `unsafe-eval`).
3. **`electron/ipc-handlers.ts` & `electron/persistence.ts` [NEW]**:
   - Checks `event.senderFrame` on every IPC call (only the local main window is allowed) as well as the payload structure and size limits.
   - `openDocument`: native `dialog.showOpenDialog` (`.sketchdraw`, `.json`), size check before reading, validation via `deserializeDocument`, return to the renderer.
   - `saveDocument` / `exportFile`: native `dialog.showSaveDialog` (or saving to a registered file handle with a conflict check against external changes, if AG-03 is accepted), validation of the content to be saved, **atomic writing** via a temporary file in the target directory + `fsync` + `rename`.
   - `openExternal`: strict URL parser check (`https:` / `http:` allowlist) before handing over to `shell.openExternal`.
4. **`electron/preload.ts` [NEW]**:
   - Exposes via `contextBridge.exposeInMainWorld('sketchdraw', ...)` exclusively the named methods of [`DesktopBridge`](../../src/domain/types.ts); no raw `ipcRenderer` in the renderer.
5. **`src/platform/browser-bridge.ts` [NEW]**:
   - Explicit browser test / development adapter for [`DesktopBridge`](../../src/domain/types.ts) (file selection via `<input type="file">` and download via Blob), clearly separated from native Electron tests.

---

### 4.4 Planned verification plan for #8 and #9 (not yet executed)

As soon as Codex releases the contracts and the implementation [the source text is truncated here, mid-word]

---

## Integrator note

Unchanged substantive response from the real Antigravity CLI run `antigravity-architecture-002`; local link targets normalized. The file reviewed was a snapshot provided by Codex, not a runtime. The returned text ends incompletely in the verification plan; the recommendations are processed further as review input, not treated as a finished implementation. The CLI reported 0 seconds and 0 tokens for this non-empty report; this telemetry is implausible and is recorded in the ledger as unknown. The process duration was measured independently.
