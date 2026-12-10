# ADR 0004: Yjs as CRDT data layer

Status: accepted and implemented as a vertical production slice. Acceptance and remaining operating limits are maintained in [#71](https://github.com/J-ARTS/de.sketchdraw.io/issues/71); the transport follows [ADR 0003](./0003-trystero-proxy-assisted-collaboration.md) and [#72](https://github.com/J-ARTS/de.sketchdraw.io/issues/72).

## Decision

Yjs becomes the binding collaborative runtime data layer of Sketchdraw. `SketchDocument` remains the validated, human-readable and Git-friendly file, diagram-as-code, import, export and MCP projection format. A Yjs document therefore does not replace the open file format; it holds the jointly editable runtime state of that format.

The CRDT layer remains separate from the network. Trystero is the first automatic transport adapter; Strict Direct remains available. Local recovery uses `y-indexeddb`, without introducing a central document store.

## Reference and sources

OpenPencil combines Vue 3, `@trystero-p2p/mqtt` 0.26, Yjs 13.6, `y-indexeddb` 9.0 and `nanoevents` 9.1. The source reference is commit [`1c1986b20d15f2556c563d6c59d14a006269a40a`](https://github.com/open-pencil/open-pencil/commit/1c1986b20d15f2556c563d6c59d14a006269a40a).

Particularly relevant are the following OpenPencil patterns:

- one `Y.Doc` per room with separate maps for nodes, images, metadata and variables;
- bundled scene-graph events in one Yjs transaction;
- state-vector sync on peer join and incremental `updateV2` messages;
- awareness for cursors, selection, presence and agents, separate from the persistent document;
- `y-indexeddb` as local room copy;
- an own tree CRDT for parent changes and order instead of a naive list;
- typed scene-graph events via `nanoevents`, including buffered delivery after a successful batch;
- normalization and migration of version-dependent fields.

Sources: [OpenPencil Tech Stack](https://openpencil.dev/development/tech-stack), [OpenPencil Architecture](https://openpencil.dev/development/architecture), [OpenPencil Collaboration](https://openpencil.dev/programmable/collaboration), [OpenPencil SceneGraph Events](https://github.com/open-pencil/open-pencil/blob/1c1986b20d15f2556c563d6c59d14a006269a40a/packages/scene-graph/src/events.ts), [OpenPencil Buffered Events](https://github.com/open-pencil/open-pencil/blob/1c1986b20d15f2556c563d6c59d14a006269a40a/packages/scene-graph/src/buffered-events.ts), [Yjs Shared Types](https://docs.yjs.dev/getting-started/working-with-shared-types), [Yjs Awareness](https://docs.yjs.dev/getting-started/adding-awareness), [Yjs UndoManager](https://docs.yjs.dev/api/undo-manager), [y-indexeddb](https://docs.yjs.dev/ecosystem/database-provider/y-indexeddb).

## Target model

```text
UI / Diagram as Code / MCP / Plugins
              │
              ▼
    Domain Commands + IAM Gate
              │
              ▼
    CrdtDocumentStore (Y.Doc)
       │                 │
       │                 ├── Awareness (volatile)
       │                 └── y-indexeddb (local recovery cache)
       ▼
Validated SketchDocument Projection
       │
       ├── File / Git / Import / Export
       └── Renderer snapshot

Y.Doc updates ⇄ CollaborationTransport ⇄ authenticated peers
```

All local changes begin as validated `DocumentCommand`s or as equivalent, strictly typed text/presence operations. An adapter translates them into a Yjs transaction. The UI and all external interfaces read a validated `SketchDocument` projection. This keeps existing domain rules and the open text format intact.

## Typed event layer with nanoevents

`nanoevents` is used as a small, typed notification boundary between the CRDT store, projection, renderer, persistence and transport. The event layer replaces neither commands nor Yjs transactions and stores no state of its own.

The event contract initially contains:

- `document:committed` with origin, local/remote, affected element IDs and local projection counter;
- `element:created`, `element:updated`, `element:deleted`, `element:reparented` and `element:reordered`;
- `presence:changed` for already validated awareness projections;
- `sync:status` for transport and initial sync state;
- `persistence:synced` and `persistence:error` for the local recovery cache.

Events are published only after a successful domain/Yjs transaction. Several element changes of a gesture or a batch command are buffered and then delivered in stable order. Listener errors must not roll back an already committed state and do not block further listeners; they are collected and reported via the existing error channel. Events contain compact IDs and deltas instead of complete document copies.

The migration selectively replaces the scattered listener sets in domain, session and collaboration code. Vue components keep their local `emit()` events; `nanoevents` is not used as a global UI bus.

OpenPencil wraps `createNanoEvents()` for this purpose in a synchronous emitter with nestable buffering. Sketchdraw adopts this pattern with its own error and transaction rules. `nanoevents@9.1.0` is MIT-licensed and has no runtime dependencies. A temporary browser bundling yielded 236 bytes minified or 179 bytes gzip; the often-cited size of 108 bytes depends on measurement method and compression.

## Versioned Yjs schema

The first draft uses named top-level types:

| Yjs type | Content |
| --- | --- |
| `meta: Y.Map` | CRDT format version, document ID, title and safe metadata |
| `elements: Y.Map<Y.Map>` | elements by stable ID; scalar fields granular, complex values normalized |
| `placements: Y.Map<Y.Map>` | parent history, page/frame and order key for deterministic tree and Z order |
| `texts: Y.Map<Y.Text/Y.XmlFragment>` | simultaneously editable text and formatted annotation text |
| `assets: Y.Map<Uint8Array>` | limited binary data separate from element metadata |
| `componentSets: Y.Map` | versioned component sets by ID |
| `comments: Y.Map` | threads and messages by stable IDs; message content as `Y.Text` |
| `tasks: Y.Map` | tasks by stable ID; status and rank separately changeable |

Yjs values must not be passed on as mutable JSON objects outside a transaction. Projections are cloned and checked by the existing domain validation.

### Tree and order

`SketchDocument.elements` simultaneously encodes the element set and the back-to-front order; `parentId` maps containers. A single `Y.Array` with removal and reinsertion is insufficient for concurrent moves. Sketchdraw therefore uses its own placement structure with:

- stable element ID;
- parent entries with a deterministically comparable move clock;
- cycle-free conflict resolution;
- order keys between siblings;
- deterministic orphan handling when parent and child are changed or deleted simultaneously.

OpenPencil's implementation following the tree CRDT approach of Evan Wallace is the reference. The code is not copied blindly; the Sketchdraw model additionally requires frames, a flat global Z order, connector endpoints and domain limits.

### Text, comments and tasks

A whole text field as a scalar `Y.Map` value would overwrite parallel text input. Editable element text, annotations and comment texts therefore use `Y.Text` or a structured Yjs representation with stable block/run IDs. Task status, rank and external Jira reference remain separate fields, so independent changes can be merged.

## Authorization and untrusted updates

Yjs solves convergence, not identity or permission. `Y.Doc.clientID`, awareness client ID and Trystero peer ID are not Sketchdraw identities.

Each remote update is transmitted in a signed Sketchdraw envelope. The envelope binds at least document, session, actor, grant, permission epoch, sequence, update hash and protocol version. Viewers may not send document updates. Revoked or expired grants are rejected before the Yjs application.

Yjs cannot roll back an applied faulty update like an ordinary domain transaction. The first secure adapter therefore validates in this order:

1. transport, frame, decompression and update size limit;
2. signature, session, role, grant and replay check;
3. apply the update to a limited shadow copy of the current `Y.Doc`;
4. validate the complete `SketchDocument` projection and domain limits;
5. only then apply the same update to the active `Y.Doc`.

This strategy is initially deliberately conservative and must be measured under real document sizes. Later incremental validation may replace it only when the same security and convergence properties are proven. Update duplicates are idempotent through Yjs; the Sketchdraw sequence check additionally limits replay and resource abuse.

Fully decentralized offline editing limits immediate revocability: an offline peer that was authorized earlier knows an old permission. On reconnection, updates are therefore checked against the permission epoch and a documented revocation rule. This product behavior must be explicitly tested and explained in the interface before release.

## Revision, commit and conflicts

Today's controller has a single global integer revision and rejects writes with a deviating `expectedRevision`. This prevents real multi-writer offline convergence. With Yjs the following applies:

- state vectors and updates determine the causal synchronization state;
- an integer `revision` remains only a local, monotonic projection and UI counter;
- file storage continues to use snapshot and version token;
- functional request IDs remain for idempotency and agent results;
- commit confirmations confirm domain acceptance and projection, not a globally identical reception order of all peers.

The migration takes place behind the existing `DocumentSnapshotSource` and gateway boundaries. Only when convergence, IAM and file tests pass is the previous `DocumentAuthority` controller replaced as the sole state source.

## Undo and redo

`Y.UndoManager` supports `trackedOrigins`. Sketchdraw creates stable local origins for human, agent, code and import and maintains a matching undo history per local actor. Removed transactions are not included in the local undo stack. Gestures and batch commands each form one transaction; `stopCapturing()` separates technically completed steps.

Cursor, selection and viewport do not belong in the undo stack. For deleted or concurrently moved elements, undo must be tested against the already converged state.

## Awareness

Awareness holds exclusively volatile information: presence, cursor, selection, viewport/follow mode and limited agent activity. The data is validated at runtime, size-limited and removed on peer departure. Prompts, responses, tokens, file paths, credentials and complete document content are neither distributed nor persisted as awareness.

## Local persistence and files

`y-indexeddb` stores CRDT updates per document/room identifier in the Chromium profile and enables restart as well as offline work. This copy is a recovery cache:

- a `.sketchdraw` file remains the explicit portable and Git-friendly source;
- opening a file creates or migrates a Yjs document from a validated snapshot;
- saving projects and validates an atomic `SketchDocument` snapshot;
- leaving a room, replacing a document and deleting the cache have unambiguous lifecycle rules;
- room ID, document ID and file path are not equated;
- outdated updates are handled via format versions and migrations, not silently interpreted.

## Assets and storage limits

Assets are stored binary and deduplicated by content hash. Metadata references the hash. Hard limits apply per asset, update, document and session. Initial sync and asset transfer run separately from interactive updates, so that large images do not block cursors and text changes.

Yjs history, tombstones and IndexedDB growth are measured. Compaction may take place only through a validated snapshot into a new document generation; all peers must recognize the generation change.

## Implemented state of 18.10.2026

The productive renderer now creates local document authorities with `createCrdtController()`. The existing `DocumentController`, `DocumentAuthority`, file, MCP, diagram-as-code and plugin contracts are retained. `revision` is a local projection counter; the new transport exchanges Yjs state vectors and `updateV2` deltas.

The implementation lies under `src/crdt/`:

- `projection.ts` maps document metadata, elements, order keys, assets, component sets, annotation blocks and runs, table cells, comments and tasks onto versioned Yjs types. Element, comment, task and cell texts use `Y.Text`.
- Concurrent parent changes are repaired deterministically during projection: invalid references are resolved, and in a cycle the lexicographically largest element ID loses its parent edge. The CRDT data remain identical on all replicas; the next local snapshot writes the repair back.
- `controller.ts` checks remote updates first for size, document binding and complete shadow projection. Viewer updates are rejected before active application. Per actor, a `Y.UndoManager` manages exclusively the matching local origin.
- `awareness.ts` limits and validates presence, cursor, selection and agent status; this data is no part of document updates or IndexedDB snapshots.
- `persistence.ts` uses a document-bound `y-indexeddb` cache and loads it first into a shadow instance. Wrong document IDs, damaged data and cache changes are not silently accepted.
- `nanoevents` publishes compact commit, update and persistence events after the commit. Listener errors are isolated; complete document copies are not an event payload.

Direct runtime dependencies are exactly pinned and MIT-licensed:

| Package | Version | Use |
| --- | --- | --- |
| `yjs` | 13.6.32 | CRDT document, state vectors, updates and undo |
| `y-protocols` | 1.0.7 | awareness |
| `y-indexeddb` | 9.0.12 | local recovery cache |
| `nanoevents` | 9.1.0 | typed event boundary |

`npm audit --omit=dev` reported no known production vulnerability at the checked state. Trystero is loaded dynamically: the normal renderer chunk including Yjs, Vue, fonts and existing functions is 1,064.93 kB, 326.05 kB gzip; Automatic P2P lies in its own chunk with 403.13 kB or 123.47 kB gzip. For the normal renderer chunk the existing size warning remains visible.

The deterministic tests cover parallel text and rich-text changes, comment replies, tasks, add/delete/reorder, cyclic moves, different reception orders, state-vector reconnect, duplicates, viewer/schema/size defense, actor-local undo, awareness as well as IndexedDB restart, key isolation and deletion. Large assets remain stored in the open v1 file format as limited data URLs; hash-based binary compaction is still a storage optimization and no prerequisite for the current projection.

## Migration steps

1. **Schema spike:** Yjs schema, snapshot projection and deterministic two-document convergence without network.
2. **Local store:** commands, text and undo via `CrdtDocumentStore`; existing renderer continues to read snapshots.
3. **Persistence:** `y-indexeddb` with recovery, cache lifecycle and format migration.
4. **Transport:** signed updates via the adapter from ADR 0003; awareness remains separate.
5. **Authority migration:** replace global revision assumptions with state-vector/grant contracts.
6. **Release:** real offline, proxy, load, storage, file, MCP and plugin regressions.

## Test strategy

A deterministic in-memory provider connects several `Y.Doc` instances and varies delivery order, duplicates, disconnection and reconnection. At least the following are checked:

- parallel add, update and delete of the same and of different elements;
- concurrent reparenting and reordering including cycle attempts;
- parallel text input and formatting;
- comments, replies, resolving, task status and Jira references;
- undo/redo per actor with intermediate remote changes;
- state-vector initial sync and incremental reconnect;
- identical canonical `SketchDocument` projection after each complete synchronization;
- file round trip and diagram-as-code round trip;
- restart via IndexedDB and clean cache deletion;
- rejected viewer, session, grant, replay, oversize and schema attacks;
- storage and latency limits with large documents and assets.

OpenPencil's random and concurrent-edit tests serve as the reference for the harness. Sketchdraw adds its stricter IAM, file and domain invariants.
