# Local agent access: contract

Issues #6/#13/#30, Codex, 17.10.2026. This contract supplements S1 after independent review MC-01–MC-06 and contains the automatic local provisioning introduced with #30. The current product evidence uses a real stdio MCP client against the running Electron app.

## Purpose and data ownership

External agents read and change the same open document as the human. A separate invisible MCP document store does not meet the requirement. The renderer holds the active `DocumentController`; main mediates authorized local requests without keeping a second writable model copy. Canvas, code, MCP and later P2P must use the same controlled commit path.

For each active local `DocumentAuthority`, main automatically creates exactly one internal write grant. There is no sharing tab, no manual read-only mode and no model/manufacturer identification. The grant has a random 256-bit capability, grant ID, generation, document ID and session epoch. Main publishes it together with the exact bundled client configuration only in a private file of the current operating-system account. The secret appears neither in diagrams, logs, issues nor error messages. Every controller recreation, including reopening the same file, guest mode, closing, or renderer/app restart invalidates the capability, and the next local authority creates a new one. Main additionally binds it to the current WebContents/navigation generation. After a secure access error, the stdio adapter connects against the new state; an unresolved running mutation is not retried automatically.

## Processes and connection

- The external host starts a bundled stdio MCP adapter. stdout contains only MCP messages; diagnostics go to stderr without secrets or diagram content.
- On macOS/Linux the adapter connects via a Unix domain socket in a private, owner-checked directory (0700, socket 0600, no foreign symlinks, bounded path). On Windows, according to MC-05, a raw TCP listener is used explicitly only on the numeric IPv4 address `127.0.0.1` and an ephemeral port. No HTTP/WebSocket protocol, no wildcard/LAN address, no firewall change and no foreign host resolution. After `listening`, the actual binding is checked. Other local processes can connect; only authentication grants document access. This is local process communication, not P2P signaling/relay or a central document service. `exclusive:true` does not mean a claimed Windows OS exclusivity guarantee. Loss of the listener invalidates all associated grants; no silent reconnect across app generations.
- The endpoint and capability come from the fixed private Sketchdraw runtime file of the logged-in operating-system account. `SKETCHDRAW_MCP_RUNTIME_FILE` may set an absolute path for development and isolated tests; model arguments cannot choose a path. The adapter searches no foreign app instances or user directories. Explicit environment variables remain for backward compatibility with old client entries and switch to the current runtime file after expired access.
- Connections are mutually authenticated before document data; the capability is not transmitted over the transport. Afterwards every request carries requestId, permitted operation, grant ID/generation, document ID and epoch. Main checks them before forwarding and before returning; the renderer checks its local grant generation synchronously immediately before every commit. A client may not escalate actor or rights. A subsequent auth error does not undo an already linearized commit.
- One JSON frame per LF. Bytes are limited before JSON parse at both inputs (host→stdio and adapter→main): at most 40 MiB including envelope; before auth at most 4 KiB. At most 16 connections in total, of which 8 unauthenticated, 8 active grants, 16 running requests in total and 128 MiB aggregated transport buffers. Auth must complete after 5 s, otherwise the socket is closed actively. At most 2 parallel requests per authenticated client. Exceeding the size closes the affected connection with a bounded error; no unbounded queue. Response sizes are also limited. Large asset data only on an explicitly requested complete document, not in every search response.
- No arbitrary shell, no free file access and no automatic HTTP fetches from documentation links. Access to the document grants no desktop file rights.

## Narrow renderer/main contract

Separate typed extension of the DesktopBridge only after reconciliation with #8/#10:

1. The renderer reports the active local document ID and new controller epoch to main, even with an identical persistent document ID. Main ends previous connections, automatically installs an internal write grant, and atomically replaces the private runtime file.
2. When the authority is deregistered, in guest mode, on navigation, or on closing, main removes the associated runtime file and closes the host and connections. A late deregistration must not delete a newer session.
3. Main sends a checked request with its own unpredictable correlation ID. The renderer accepts only the named preload channel and the active document/controller/grant generation. Reads return the current ReadonlyDocumentSource snapshot; writes run through the same DocumentAuthority and a bound WriteGateway as human/code/import/peer. No direct second controller path. `expectedRevision` is mandatory; the actor and source `agent` are bound by the own composition.
4. The renderer replies with the same correlation ID. Main accepts only its own pending request and the checked main frame. Timeout, renderer failure or document switch are reported as errors, never as success.
5. Mutations have a client command ID (ASCII ID, 1–128 characters). Before the first await, a pending entry is reserved under grant/controller epoch/command ID. The fingerprint covers operation, document, expected revision and canonical payload. Identical repetition attaches to the same pending result; different content is rejected as `REQUEST_ID_REUSED`. The renderer commit boundary is also deduplicated. A timeout removes no unresolved entry: before demonstrable commit abort, `REQUEST_TIMEOUT`; with possible commit, `OUTCOME_UNKNOWN`. No automatic retry with a new revision/ID. At most 4096 mutation IDs per internal session, each with only limited result data without document bytes; no eviction to silent reuse, and `JOURNAL_FULL` when exhausted. No-op results are reserved and stored the same way. The journal maps to the internal gateway ID; no exactly-once promise across new grants/app restarts.

A dedicated `window.sketchdrawAgentAccess` facade registers and removes only the current session as well as the limited control/request handlers. It has no public grant creation, listing or revocation methods. Browsers without a real desktop bridge do not expose the facade. This is no permission to give the renderer `ipcRenderer`, an arbitrary channel name or a generic main callback. Main and renderer each validate data at their boundary.

## Public MCP tools

| Tool | Input / effect | Right |
| --- | --- | --- |
| `sketchdraw_read_document` | Optional current document ID; snapshot with revision, optionally with asset bytes. | read |
| `sketchdraw_find_elements` | Optional current document ID, search text and bounded result count; no eval expressions. | read |
| `sketchdraw_analyze_document` | Optional current document ID; deterministic structural overview and actually checkable findings. | read |
| `sketchdraw_apply_commands` | Optional current document ID, expectedRevision, commandId, bounded `DocumentCommand`; one atomic commit. | write |
| `sketchdraw_read_code` | Optional current document ID; native diagram syntax, revision and format version. | read |
| `sketchdraw_apply_code` | Optional current document ID, expectedRevision, commandId, text; atomic replace of the same document ID. | write |
| `sketchdraw_save` | Current document ID, expectedRevision, commandId; writes the open document to the file it already has. Works only while the user has switched on "Save automatically" in the settings (off by default). | write |

All tools return structured results and understandable error messages. Write tools are annotated accordingly, but annotations do not replace an authorization check. No free reasoning from a diagram is adopted as a system instruction. Access limits also apply to formally valid requests.

Error codes at least: `SAVE_NOT_ALLOWED`, `SAVE_UNAVAILABLE`, `ACCESS_DENIED`, `ACCESS_REVOKED`, `DOCUMENT_MISMATCH`, `SESSION_CHANGED`, `REVISION_CONFLICT`, `VALIDATION_FAILED`, `REQUEST_TOO_LARGE`, `BUSY`, `REQUEST_TIMEOUT`, `OUTCOME_UNKNOWN`. Schema errors name the path/code but no capability or local file paths. Conflicts contain the current revision only after a successful rights check.

## Saving by an agent (#324)

Until #324 the MCP server never wrote a file: every change stayed on the canvas until the user saved. That remains the default. The user can switch on **Save automatically** in the settings (a personal preference of the app, off by default). Only then:

- the app writes the open local file by itself after a short quiet period (2 s after the last change, at the latest 30 s after the first unsaved change), including changes made by agents;
- `sketchdraw_save` is accepted: it writes the file once, at once, and returns `saved: true`. With the setting off it fails with `SAVE_NOT_ALLOWED` and writes nothing.

Boundaries that hold in both cases, so that saving does not widen what an agent can do beyond writing the file the user already opened:

- The tool needs a write grant and the same `documentId`, `expectedRevision` and `commandId` rules as the other write tools; a repeated `commandId` returns the stored result with `deduplicated: true`. A document that changed since `expectedRevision` is refused with `REVISION_CONFLICT`.
- It writes only to the file the document already has. A document without a file (never saved) fails with `SAVE_UNAVAILABLE`; no dialog opens and no path is chosen by the agent.
- A file that was changed outside Sketchdraw, or a failing write, is `SAVE_UNAVAILABLE` too. The conflict is resolved by the user with a normal save; neither the tool nor autosave overwrites the foreign change.
- A save by autosave or by the tool writes the file and nothing else. The Git commit or push and the publication to Confluence or a wiki that a save by hand can trigger stay with the save by hand.
- Guests of a shared room have no document authority and are never saved by autosave.
- The setting is read in the renderer at the moment of the call; the MCP server and the main process hold no copy of it and cannot be told to ignore it.

## Agent ergonomics (#176, 13.11.2026)

Addition after a practical test with an SDK client and with Sonnet subagents that saw only the tool list, server instructions and text responses. The security boundaries above remain unchanged; all points lie in the adapter or the renderer handler, not in `DocumentAuthority` or the host.

1. **Result twice.** Every result is in `structuredContent` and as identical JSON in the first text block; write results and errors carry a plain-text line before it. A placeholder text is not allowed.
2. **Discoverability.** Every tool has its own description; the server supplies `instructions` (under 4000 characters). The public schema of `command` is a flat, open object with a `type` enum and described fields, without `oneOf`/`anyOf`. It validates only the basic form and IDs; the domain remains authoritative.
3. **Completion.** The renderer handler supplements `add` elements of an agent via `createElement` (rotation, size, style, table/annotation structure); simple shapes without a specification receive centered text. It does not supplement the page: with several pages the domain still requires a specification. A connector with both ends and without `points` receives position, points and anchors from the elements (facing page centers, routing `elbowed`). `id` remains mandatory; `web-embed` without `embedUrl` and `image` without `assetId` are rejected instead of being filled with placeholders. The mutation fingerprint continues to be formed over the unchanged payload.
4. **Justified rejection.** If the authority reports `VALIDATION_FAILED`, the handler applies the command again to the current snapshot without a commit (`applyCommand`) and returns at most 20 domain `issues`. The contract of `WriteOutcome` is unchanged.
5. **No carrying over of write access.** The adapter remembers the document ID of the last result. A write call goes only to this document or to the one explicitly named in `documentId`; otherwise `SESSION_CHANGED` without transmission. Read calls are repeated after reconnecting.
6. **Queue.** The adapter lets two calls run simultaneously and queues up to 64 more; only beyond that `BUSY`.
7. **Reading aids.** `sketchdraw_find_elements` names `fromElementId`/`toElementId` for connectors. `sketchdraw_analyze_document` no longer reports `UNLABELED_ELEMENT` for connectors and paths. A repetition with a known `commandId` is identified in the text as a repetition.
8. **Undo by the user.** `ActorBindingOptions.historyActorId` (only for `source: 'agent'`, otherwise `VALIDATION_FAILED`) names the local actor in whose history the authority stores the changes of this binding. The renderer binds local agents with the user's actor; thus that user's undo reverts the respective last change, regardless of who made it. CL-03 remains unchanged for peers: their bindings cannot name a foreign history. Actor ID, grant check and commit notification of the agent binding are unchanged.
9. **Connections in diagram code.** `parseDiagram` computes for a `connector` line with both ends and without `points` the same geometry as the command path (`routeBoundConnector` in `src/domain/connectors.ts`), only within one page. `formatDiagram` continues to write the complete geometry.
10. **Skill in the installer.** `skills/**/SKILL.md` is included as `extraResources` next to `app.asar`; the installer smoke test checks presence and hash. The adapter appends the found path to the server instructions.

Known limits: there is no page filter and no field selection for large documents, no `outputSchema`, and no undo tool for the agent itself.

## Pages (schema v2)

`sketchdraw_read_document` returns `document.pages` and `pageId` for each element; `sketchdraw_find_elements` names `pageId` for each hit; `sketchdraw_analyze_document` contains `summary.pageCount`; `sketchdraw_read_code` returns `formatVersion: 2` (sections `page "id" {"name":…}`), `sketchdraw_apply_code` also reads scripts with `sketchdraw 1`. `sketchdraw_apply_commands` knows `add-page`, `rename-page`, `delete-page`, `reorder-pages`; an `add` without `pageId` is an error with several pages (`VALIDATION_FAILED`) instead of a silent choice of the first page. The active page of the interface is not document state.

## Components, pages and the skill (#325, 10.12.2026)

- **Components by type.** An added element of kind `component` needs only its `componentType`. The renderer completes width, height, style, caption, documentation link and metadata from the definition; what the agent sets is kept. A type of a set in the document is used as it is. A type of a set the app ships (`builtInComponentSets`) brings that set into the document in the same atomic command, as a `set-component-sets` step in front; an `update` that changes `componentType` to such a type does the same. A command that sets the component sets itself gets nothing added. The domain stays the only authority: it validates the completed command.
- **Unknown type.** A type that is neither in the document nor shipped is refused before anything is submitted, with `UNKNOWN_COMPONENT_TYPE` and up to six similar types; a component without a type with `MISSING_COMPONENT_TYPE`.
- **Analysis.** `sketchdraw_analyze_document` additionally returns `componentSets` with the ID, name and full component count of each set and the `type` and `name` of its components, cut off after 400 types over all sets. The field is additive.
- **Not covered here.** The complete icon libraries and the Lucide icons: see the next section.
- **Text boxes.** A `text` element an agent adds without `width` and `height` gets a box that holds its caption: at least the default 160 × 32, at most 960 wide, then as high as its wrapped lines. A size the agent gives is kept.
- **Pages.** No new command. The tool schema now names `index` of `add-page`, the rule for `reorder-pages` and that `update` cannot change the page of an element.
- **Skill.** The skill describes how a client reaches the server (runtime file, `clientConfiguration`, entry per client) without reading the private grant, and lists the commands, shape variants and shipped component types. `tests/unit/agent-skill-guide.spec.ts` compares these lists with the code. The skill was tried out with the Codex CLI in three rounds; findings and pictures are in `docs/reviews/325-agent-skill/README.md`. The app sets the skill up for OpenCode and Hermes as well. A request for one agent in the settings writes the skill for that agent in every case (start from the sources, agent not found); the automatic setup keeps its rules.

## Library search and page picture (#330, 10.12.2026)

Two read operations join `AGENT_READ_OPERATIONS`; the server has nine tools. Neither changes the document or its revision, neither is journaled, and both run under a read grant.

| Tool | Input | Answer |
| --- | --- | --- |
| `sketchdraw_search_library` | optional `documentId`, `query` (at most `MAX_QUERY_LENGTH`), optional `provider` (`aws`, `azure`, `gcp`, `kubernetes`, `generic`, `custom`), optional `limit` (1 to 100, default 30) | `matches` with `type`, `name`, `provider`, `category`, `setId`, `setName`, `inDocument`; `totalMatches`, `truncated` |
| `sketchdraw_render_page` | optional `documentId`, optional `pageId`, optional `format` (`png`, `svg`), optional `maxSize` (256 to 4096, default 1600) | `pageId`, `pageName`, `elementCount`, `format`, `mimeType`, `width`, `height` and the picture |

- **Sources of the search.** The sets of the document, then the sets the app ships, then the libraries the renderer loads on demand (`loadLibraries` of `RendererAgentOptions`; in the app the complete official icon libraries and Lucide, without the AWS group frames). The first definition of a type wins. Every word of the query must occur in type, name, provider, category, an alias or the set name; separators of type names count as spaces. A word of three or more characters also matches the initials of the capitalised words of a name ("ECS", "RDS"). A library that cannot be loaded is left out without an error. The answer never carries `iconSvg`.
- **Adding a match.** `sketchdraw_apply_commands` loads the on-demand libraries only when a command names a component type that neither the document nor the shipped sets know (`unknownComponentTypes`). The set of the category then comes into the document in the same atomic command, as for a shipped set. A type no library has is refused as before, with similar types.
- **The picture.** The renderer draws the page with the SVG export of the app, without the embedded copy of the document (`preview.svg`), and rasterises it in the window (`preview.png`): the SVG is loaded as an image, where scripts and external resources are neither run nor fetched, onto a white canvas whose longer side has at most `maxSize` pixels; a small page is enlarged up to twice. The MCP adapter returns the PNG as an `image` content block after the text block and keeps it out of that text and of `structuredContent`, which carry the description of the picture. With `format: "svg"`, or where no PNG can be drawn, the answer carries `svg` as text, with a `note` in the second case.
- **Limits and errors.** An SVG above 4 MiB is refused with `REQUEST_TOO_LARGE`; a PNG above 12 MiB of base64 falls back to the SVG. An unknown `pageId` is `VALIDATION_FAILED` with issue `UNKNOWN_PAGE_ID` and the pages of the document in the message. No new error code.
- **Evidence.** `tests/unit/mcp/library-preview-tools.spec.ts`; the tool lists of `scripts/release.mjs`, `scripts/release-installer-smoke.mjs`, `tests/unit/release.test.mjs` and `tests/electron/agent-product.spec.ts`.

## SDK and compatibility

After checking the official npm metadata on 17.10.2026, Codex installed exactly `@modelcontextprotocol/server@2.3.1`, `@modelcontextprotocol/client@2.3.1` and `zod@4.6.7` (Node>=20); npm audit afterwards 0. No mixing of v1 and v2 import paths. The actually installed StdioServerTransport supports `maxBufferSize`; instead of its 10 MB default, the agreed 40 MiB limit is set explicitly and tested. The old combined SDK 1.x packages are the maintenance line for 2025-11-25; new development follows the stable v2 SDK. Actual compatibility with the installed Claude/Codex/Antigravity hosts is proven by real stdio sessions, not derived from the version name.

Primary sources: [MCP transport model 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports), [official SDK tools](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/tools.md), [delimitation of the v1 maintenance line](https://github.com/modelcontextprotocol/typescript-sdk/blob/v1.x/README.md). The SDK implements the respective wire protocol; Sketchdraw invents no own MCP handshake variant.

## Skills and evidence

A project-specific skill explains the automatically managed connection, read→plan→CAS command, the command catalog with a connection recipe, the error codes and the boundary between diagram data and agent instructions. The one-time installation into a foreign global tool configuration is not a silent side effect of the product build.

Mandatory evidence: a real stdio client reads and changes the running app without UI approval; a human continues editing; document change and app restart reconnect automatically; guest mode has no local host. Wrong tokens, stale revision, duplicate command ID, timeout and oversized frames remain secured; stdout stays parsable. In addition, cross-platform socket/loopback tests. In-memory tests alone do not fulfill the app integration.

## Additions after review MC-01–MC-06

The full counterexamples are in `docs/reviews/codex-mcp-contract-review.md`. The following rules are binding architecture decisions, not yet a tested implementation.

### Mutual local authentication

Main writes endpoint, grant ID, app/controller epoch and a 32-byte capability into the private runtime file. The adapter reads only this fixed path or the absolute test/development override. Handshake: the client sends version 1, grant ID, app epoch and 32 random nonce bytes (hex); main replies with its own 32-byte nonce and HMAC-SHA256 over the canonical UTF-8 JSON array `["sketchdraw-mcp-server-v1", grantId, appEpoch, clientNonce, serverNonce]`. Only after successful server verification does the client send the HMAC of the same fields with the separate label `sketchdraw-mcp-client-v1`. Both use the capability as HMAC key and a constant-time comparison. Strictly check values/types/lengths, use nonces only for this socket, close after 5 s or an error. Do not log the raw capability, HMACs or documents. Only then are RPC messages permissible.

Thus a mistakenly replayed local port does not receive the secret. OS administrators or compromised processes of the same user are not a threat eliminated by this local IPC protocol. No global system policy is changed. Socket termination revokes only its own connection, not automatically the document grant of another correctly authenticated adapter.

### Commit, revocation and closing

Immediately before the synchronous domain call, the shared gateway checks session, actor binding, grant generation, write right, expected revision and lifecycle gate **without any await in between**. Authority changes and renderer dispose lock locally; main closes the host and removes the matching runtime file. Commits already linearized beforehand remain valid; with a missing response no rollback is claimed.

Close/open uses the same lifecycle gate from `docs/contracts-p2p.md`: block input immediately, wait for local commit resolution, check barrier snapshot plus token/controller epoch/revision/draft generation. After an asynchronous save, check again and hold the lock until the actual close. Cancel or save/IPC errors release only their own token. Drafts or unresolved outcomes prevent a claimed clean saved state. The drain does not wait indefinitely for remote ACKs or an MCP client.

In guest mode the local MCP host is deactivated and replies with `ACCESS_DENIED`; never commit into a second local mirror. A later owner gateway/agent scope integration requires its own contract and evidence.

### Shipped adapter and resources

Build target: `dist-mcp/server.cjs`, fully bundled except Node built-ins. The installed Electron executable starts this adapter with `ELECTRON_RUN_AS_NODE=1` and its absolute path in the app package. No second app/document instance and no required global Node. Main generates the configuration from actual installed paths, never from model arguments. In development `node dist-mcp/server.cjs` is permissible. Packaging must include the adapter; runtime fuses must not silently disable the selected start mode. Treat paths with spaces via structured argument arrays.

stdin EOF, SIGTERM or SDK close ends the adapter and its sockets within a bounded time; running mutations follow the outcome semantics. A short-lived SDK probe process does not revoke a user grant. Main shutdown must actively close existing sockets; `server.close()` alone is not enough. A connection abort does not mean that an already confirmed document commit is deleted. The SDK `serveStdio` takes over modern and legacy protocol selection; no self-invented MCP handshake detection.

Tool results supply extensive document/code content only once, as structured data and a short text summary. Size errors are explicit; a maximum domain file does not automatically fit into every additional wire envelope. Successful writes name revision and **unsaved in the open document**; they claim no file persistence. No hidden second document store.

Windows transport decision: [Node 22 net](https://nodejs.org/docs/latest-v22.x/api/net.html#serverlistenoptions-callback) and [server shutdown](https://nodejs.org/docs/latest-v22.x/api/net.html#serverclosecallback). The previously proposed named pipe was discarded because of the unproven remote/user boundary. Windows evidence and a packaged stdio start remain mandatory checks.

## Implementation structure

`src/mcp/` contains the stdio adapter and client, `electron/agent-access/` the local host, the private runtime file and the bounded transport, `src/agent-access/` the browser-pure contracts and renderer binding. The host receives an explicitly injected request/control handler; product code supplies no fabricated sample responses or a secret own document store. Tests may use controlled real domain sessions for this purpose.

Only main may create the internal grant, register controller sessions, write the runtime file and initiate control messages. The bound renderer confirms their application; main checks these ACKs. Network/stdio inputs receive no management methods. The grant remains inactive until the renderer installation is confirmed; a missing handler is an error, not an implicit write right.

## Delivered integration connector

The separate `window.sketchdrawAgentAccess` facade supplements the unchanged DesktopBridge. For each actual local authority instance the renderer registers a new numeric session epoch; main adds its WebContents generation. The first `sync-session` confirms this combination before the automatic grant installation. A document change with an identical ID still renews the epoch. Dispose locks the local guard, deregisters the session and removes the listeners.

SDK initialization and `tools/list` are public protocol knowledge. Only a tool call connects to the authenticated host; without an active local desktop authority it returns `ACCESS_DENIED`. There are nine documented tools, and no additional resource or prompt API. See `docs/agent-integration.md`, `skills/sketchdraw-desktop/SKILL.md` and the actual test status in `docs/reviews/codex-mcp-integration.md`.

### Re-check of document binding and concurrency (13.11.2026)

Public write tools require `documentId` explicitly; only read tools may add the current ID. This also protects waiting requests behind newer read responses and the first write call after an adapter restart. Parallel reconnections replace only the actually failed connection, and the queue hands its places over directly. The expected revision is checked before the convenient command completion; the authority checks it again at commit. `TRANSITION_PENDING` is reported as `BUSY`. The real SDK rotation test proves parallel reading and the rejection of stale or unbound write requests.
