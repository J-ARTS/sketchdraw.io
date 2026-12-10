# Independent review of the local MCP contract

Issues: [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6), [#13](https://github.com/J-ARTS/de.sketchdraw.io/issues/13). Status: 17.10.2026. Reviewer: internal Codex subagent `dependency_review`, no Claude/Antigravity contribution.

The 57-line draft `docs/contracts-mcp.md` was examined against `docs/contracts.md`, `src/domain/types.ts`, the existing controller, main, preload, sender-check and close-handshake implementations as well as build/packaging configuration. MCP is not yet implemented. The following sequences are concrete counterexamples to the draft, not claimed executed MCP tests. Product files were not changed.

## Findings before release for implementation

### MC-01 — P1: Subsequent auth check does not prevent an already executed commit

**Contract location:** `docs/contracts-mcp.md:16`, `:24–27`.

Main checks before forwarding and after asynchronous waiting. According to the draft, the renderer checks only document/epoch and then uses the controller. In the case of a revocation or downgrade in the same document, the document epoch may remain unchanged: main has already forwarded a write, the user revokes, the renderer nevertheless executes the write, and main discards only its response. The visible change has then already happened. A correction of the response status does not undo it.

**Minimal extension:** A grant needs a generation and a state checked locally in the renderer. Directly before each commit, document session, grant generation, write right and lifecycle gate must be checked synchronously; no `await` may lie between check and `dispatch`. UI revocation, downgrade and document change lock locally **before** the asynchronous message to main. A revocation triggered by main locks new forwarding there immediately and is complete only after a renderer gate ACK. Commits already linearized before this point remain valid commits; a lost or revocation-suppressed return path must not be reported as "nothing changed". Main also checks rights before returning cached results.

**Proof:** pause a write between main check and renderer execution; revoke locally; then continue. No commit after the local lock. Separate case: commit synchronously, then main revocation before the response; the status must not claim a rollback.

### MC-02 — P1: The existing close handshake does not protect against a late agent commit

**Contract location:** `docs/contracts-mcp.md:9`, `:27`; `docs/contracts.md:96`.

`electron/close-handshake.ts:56–74` checks only the pending request ID and closes after `decision: close`. `electron/main.ts:343–351` still has no write lock. Example: the renderer checks a clean state or saves revision 12; during the dialog/IPC continuation agent revision 13 is committed; then the window is closed. The agent may receive a successful volatile commit whose data the app loses on closing. Revocation only at `closed` is too late for this.

**Minimal extension:** Before the final close check, set a renderer-wide lifecycle gate and classify started commits unambiguously as before/after it. All writers must use the same boundary: human, code, import, MCP, peer as well as undo/redo. Afterwards reject new commits or hold them waiting. The close process must connect request ID, document session, checked revision and draft generation. After an asynchronous save/dialog, check again; human changes or still open text/code drafts also count. On later change, abort or check again. Hold the lock until the actual closing. Release it reliably on cancel, failed save or failed close IPC. An outdated close process must not release a newer lock.

**Proof:** during save/close, insert a controlled agent write and text draft change; no silent loss. Cancel and save errors must subsequently re-enable the permitted agent commits.

### MC-03 — P1: Confirmed results alone are not sufficient for command ID deduplication

**Contract location:** `docs/contracts-mcp.md:28`, `:39–45`.

The draft mentions only stored confirmed results. Two requests with the same command ID may arrive before the first result is stored. With different content and consecutive expected revisions, both could be committed. CAS checks the revision, not the identity of an operation. A timeout after forwarding also does not say whether the renderer has already committed.

**Minimal extension:** Before the first `await`, reserve an entry under `(grantId, sessionEpoch, commandId)`. A canonical fingerprint covers operation, document, `expectedRevision` and payload. The same ID/fingerprint attaches to the same pending promise or receives the same confirmed result; a different fingerprint is rejected immediately. The renderer executes the same identity check at its commit boundary or demonstrably owns the only entry responsible for it. Confirmation and synchronous commit must not leave a repetition window open. An expired waiter removes no still-unclear entry.

`REQUEST_TIMEOUT` may mean "not committed" only if the process was demonstrably aborted before the commit. If a commit is possible: `OUTCOME_UNKNOWN`, exact repetition with identical ID/revision or result comparison; no automatic new write with a fresh revision. The statement "after cache expiry CAS protects" applies to semantically effective commits within the same unbroken controller session; no-ops do not increase the revision under S1. Limits and the expiry of the result cache must therefore be part of the contract, without pretending a global exactly-once guarantee.

**Proof:** parallel identical/different payloads under the same ID; timeout before and after commit; adapter restart with unchanged main/renderer; cache expiry; no-op. Each case names the actual commit counter and revision.

### MC-04 — P2: Controller recreation with the same document ID must change the session

**Contract location:** `docs/contracts-mcp.md:9`, `:24–27`; `docs/contracts.md:43`, `:47`.

Explicitly named is the opening of a **different** document. However, the domain has a persistent document ID and creates a new controller with revision 0 by default. Also reopening the same file, reload or restore can therefore produce the same ID and a previously used revision. Without a new session an old write would fit again despite CAS. The existing sender check in `electron/security.ts:191–244` checks the current main frame; it does not replace a controller/navigation generation proof.

**Minimal extension:** Every controller recreation changes the session, independent of document ID or content. Main additionally binds grants to its current WebContents/navigation generation and automatically does not reinstate grants after crash, reload, navigation or new main page. The first renderer message only registers the controller and permits no reuse of an old grant. Old pending responses/close IDs are invalidated.

**Proof:** reopen the same document and write with the old capability, old epoch and again matching revision; the write must be rejected. A renderer restart between commit and response yields no success for the new session.

### MC-05 — P2: "Local named pipe" is not yet proof of an exclusively local Windows boundary

**Contract location:** `docs/contracts-mcp.md:14–16`.

The draft names token checking, but leaves open whether the document capability or a Windows access token is meant. A capability authenticates requests; it does not automatically make a reachable pipe endpoint local. Microsoft describes separate DACL/logon SID boundaries against remote access and other logon sessions. The examined libuv source state also shows pipe creation with the default security descriptor and without `PIPE_REJECT_REMOTE_CLIENTS`; no general locality guarantee may be derived from this for a later Node implementation. This is a source check, not a Windows runtime test. [Microsoft: named pipe access rights](https://learn.microsoft.com/en-us/windows/win32/ipc/named-pipe-security-and-access-rights), [libuv 1.51.0: pipe creation](https://github.com/libuv/libuv/blob/v1.51.0/src/win/pipe.c#L505-L513).

**Minimal extension:** Name the document capability and the operating-system access boundary separately. For the actually bundled Windows runtime, require proven protection against foreign users/logon sessions and remote pipe access; until then mark the claim "no network service" as unproven. Do not change global firewall/system configuration as a silent workaround. For Unix continue to use a private directory, owner/symlink check and a limited socket path.

**Proof:** a local permitted user works; another user/another session and a remote pipe attempt fail. A random name and a missing capability alone do not replace this platform proof.

**Later-examined alternative by root:** Only under Windows operate the private adapter channel as raw, limited JSON via `127.0.0.1` and an ephemeral port; Unix keeps UDS. This architecture decision is compatible with the vision and avoids the unproven named-pipe boundary. It provides local reachability, not user/session isolation; document access remains protected by capability and grants. No fundamental packaging blocker found, but still no Windows runtime test.

Do not output `exclusive: true` as Windows OS exclusivity: Node describes thereby cluster handle sharing, and the examined libuv code precisely does not set `SO_EXCLUSIVEADDRUSE`. Main must check the actually bound IPv4 address; the adapter accepts exclusively numeric `127.0.0.1` with a valid port, without host fallback. Loss/replacement of the listener invalidates its grants; outdated ports must not trigger a transparent resumption of old grants. Limit unauthenticated first frames, time, connections and total buffer. An idle timeout must actively close the socket; closing the listener alone does not end existing connections. [Node: listener options and shutdown](https://nodejs.org/docs/latest-v22.x/api/net.html#serverlistenoptions-callback), [libuv: Windows TCP bind](https://github.com/libuv/libuv/blob/v1.49.2/src/win/tcp.c#L256-L266).

### MC-06 — P2: The bundled stdio start and abort path is not yet defined

**Contract location:** `docs/contracts-mcp.md:13`, `:15`, `:49–57`.

The external host is to start a bundled adapter. The existing build creates only `main.cjs` and `preload.cjs`; the packages contain no defined adapter entry or runtime start contract yet. A later example `node <repo>/adapter.js` would not cover the installed desktop app. Without a defined abort path, a stdio process ended by the host can also leave open socket requests behind or unintentionally end the document grant.

**Minimal extension:** Before #13, define the actually shipped executable path including arguments and runtime: without a developer checkout, without a required global Node and with paths containing spaces. Starting the adapter must not open a second document instance. stdin EOF/process abort ends its connection and not-yet-started work; already linearized writes follow MC-03. Transport reconnect creates no new document session and does not lift a revocation. A missing app, outdated capability and new app endpoint receive clear, limited errors instead of endless reconnection.

The official stdio protocol treats stdin EOF as the primary portable shutdown. SDK v2 can start a short-lived additional probe process for automatic detection; its end must not revoke the actual release. `serveStdio` supports both protocol generations, so no own MCP handshake is needed. [stdio](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio), [SDK protocol versions](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/protocol-versions.md), [legacy support](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/serving/legacy-clients.md).

**Proof:** packaged app plus real host on all target platforms, start from a foreign working directory and a path with spaces; EOF, host abort, probe process, app restart and adapter restart. stdout contains exclusively protocol messages.

## Still to be decided explicitly on contract details

- **Grant per tool:** The draft binds the actor to the capability, but describes one grant per document. If Claude, Codex and Antigravity share the same capability, they also share actor/history and cannot be revoked individually. Minimal option: several named grants per document with their own main-assigned actor. A tool name transmitted by the client remains an assertion, not a verified identity.
- **Transport budgets:** The 40 MiB limit must apply at both inputs before the JSON parse: host→stdio adapter and adapter→main. The number of open connections, the total buffered bytes, pending requests and deduplicated results need concrete limits. Do not unnoticed double complete documents in responses as large text and structured content at the same time. The SDK documentation distinguishes byte and tool element limits; the actual stdio configuration must be tested against the 32 MiB domain limit. [SDK tools and limits](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/servers/tools.md).
- **Durability:** A successful MCP commit is initially only a change to the open document. Tool results should name the revision and the actual unsaved state; a missing save tool is permissible, a claimed file save success is not. On app/renderer crash a confirmed unsaved state may be lost; MCP must not "solve" this boundary through a second secret document copy.

## Shared boundary with P2P and UI

The following minimal contract extension is being reconciled with the P2P reviewer; this is still not a product implementation:

- An asynchronous `WriteGateway.submit` encapsulates the otherwise synchronous, private controller for all writers including undo/redo. The request contains operation, `expectedRevision` and the document session from persistent `documentId` plus a non-reusable controller epoch. Actor and grant come from the checked caller context, not from arbitrary payload fields. Even before the previously revision-free synchronous `undo`/`redo` methods, the gateway checks CAS immediately.
- Directly before the synchronous controller call, the gateway checks session, actor binding, grant generation/write right, CAS and lifecycle gate without another `await`. A previous asynchronous check does not replace this step.
- `beginTransition(close | replace)` returns a unique barrier token, blocks new entries and classifies already accepted work unambiguously. Work not yet linearized is canceled/rejected before the final state check or completed in a controlled manner under the same lock. Already linearized commits belong to the checked state. Waiting must not depend on indefinitely pending network/MCP responses: commit completion and external delivery are different states.
- Close ACK and lifting a lock are bound to barrier token and session. Cancel/errors may release only their own active lock. A confirmed document change replaces the session and invalidates old requests; a mere transport reconnect does not.
- A guest mirror remains read-only. Guest MCP requests must run via the owner and its bound peer/grant actor. No direct mirror dispatch and no foreign actor ID freely selectable by the peer; generated actor identifiers must also satisfy the existing domain limits.

## Confirmed foundations and limits of the review

The narrow local transport, main-assigned actors, mandatory CAS and shared domain fit the goal. For stdio, environment variables are expressly provided as credential delivery; no additional OAuth server is required for this. [Official MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).

Sources and existing code were read and the official SDK metadata checked. No MCP server installed or started, no product/GitHub/graph write operation executed and no platform or security test declared as passed. Implementation and inclusion in `docs/concerns.md`/contracts are coordinated by root.
