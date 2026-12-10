# Connecting local agents to Sketchdraw

Sketchdraw provides its nine MCP tools automatically as soon as a local document is open in the desktop app. There is no "Agents" area, no release button and no separate read/write approvals. A locally set up agent can read and edit the current document.

Claude Code, Codex, Antigravity or any other MCP client must know the bundled Sketchdraw adapter as an MCP server once. For this, the desktop app publishes a current `clientConfiguration` in its private runtime file on every start. It contains the exact start command of the installed application, the path to the bundled adapter and the stable reference to the runtime file. A globally installed Node.js is not required.

| Platform | Private runtime file |
| --- | --- |
| macOS | `~/Library/Application Support/io.sketchdraw.de/agent-runtime/active-v1.json` |
| Linux | `${XDG_CONFIG_HOME:-~/.config}/io.sketchdraw.de/agent-runtime/active-v1.json` |
| Windows | `%APPDATA%\io.sketchdraw.de\agent-runtime\active-v1.json` |

Take over `clientConfiguration` once as an entry `sketchdraw` in the local MCP configuration of the respective client:

| Client | Entry |
| --- | --- |
| Claude Code | `claude mcp add-json sketchdraw '{"type":"stdio","command":…,"args":[…],"env":{…}}' --scope user` |
| Codex | `codex mcp add sketchdraw --env KEY=VALUE … -- <command> <args>` (table `[mcp_servers.sketchdraw]` in `~/.codex/config.toml`) |
| Antigravity | `mcpServers.sketchdraw` with `command`, `args`, `env` in `~/.gemini/config/mcp_config.json` |
| OpenCode | `opencode mcp add sketchdraw --global --env KEY=VALUE … -- <command> <args>`; in `opencode.json` the arguments belong to the `command` array and the variables to `environment` |
| Hermes | `mcp_servers.sketchdraw` with `command`, `args`, `env` in `~/.hermes/config.yaml` |

The skill carries the same table in its section "Connect", so an agent that has the skill but not the tools can tell the user what is missing ([#325](https://github.com/J-ARTS/de.sketchdraw.io/issues/325)). Some clients ask before a tool call that changes something; a run without a person (for example `codex exec`) needs `sketchdraw_apply_commands` and `sketchdraw_apply_code` allowed in the settings of the client, otherwise the client refuses the call before it reaches Sketchdraw. The app does not change foreign client settings. The runtime file also contains the current private capability and must therefore not be stored in Git, tickets, chat messages or logs. On Unix, the directory and file are restricted to the current operating system user.

On document change or restart, the app replaces the capability automatically. A running adapter reconnects on the next tool call. Read access then continues on the new document. A write access is not carried over after a document change: it ends with `SESSION_CHANGED` until the agent has read the new document or explicitly specifies its `documentId`. Revisions start at 0 in every document; without this lock, a change intended for the earlier document could land in the newly opened one. A change that may already have been sent is not blindly repeated on connection loss; `OUTCOME_UNKNOWN` remains in place for this. Older adapter entries created via the former release interface can likewise switch to the current private runtime file after an expired key.

The browser view provides no local MCP host. A P2P guest copy likewise receives no local agent access, because it has no document authority of its own. On switching to guest mode, the desktop app removes the automatic access. The access returns as soon as a local document is active again.

## Tools

`documentId` is optional for read tools. Without this specification they read the currently open local document. All write tools explicitly require the `documentId` from the last read result; waiting jobs and restarted adapters must not silently switch the write target. An explicitly specified other ID is rejected with `DOCUMENT_MISMATCH`.

| Tool | Result / purpose |
| --- | --- |
| `sketchdraw_read_document` | Current document and revision; image data only with `includeAssetData: true`, otherwise asset summaries. |
| `sketchdraw_find_elements` | Search by ID, kind, label, text or metadata; `query` and optionally `limit`. |
| `sketchdraw_analyze_document` | Structural inventory and hints, e.g. unbound connections; every page with its ID and the component sets of the document with their types. No claimed cloud security check. |
| `sketchdraw_read_code` | Human-readable, editable diagram code and revision. |
| `sketchdraw_apply_commands` | Targeted change with `expectedRevision` and unique `commandId`; preferred for all single changes. |
| `sketchdraw_apply_code` | Complete diagram code with the same revision/repetition rules; replaces the whole document. |
| `sketchdraw_save` | Writes the open document to its file. Only when the user switched on "Save automatically" in the settings (off by default); otherwise `SAVE_NOT_ALLOWED`. Needs a file the document already has (`SAVE_UNAVAILABLE` otherwise) and writes nothing but that file: no Git commit or push, no wiki publication. Same `documentId`, `expectedRevision` and `commandId` rules as the other write tools. |
| `sketchdraw_search_library` | Searches the component libraries: the sets of the document, the sets the app ships, the complete AWS, Azure, Google Cloud and Kubernetes icon libraries and the Lucide icons. `query` (every word must match type, name, provider, category or an alias), optional `provider` and `limit` (30, at most 100). Each match names its `type`, set and whether that set is in the document; no icon data. Read-only ([#330](https://github.com/J-ARTS/de.sketchdraw.io/issues/330)). |
| `sketchdraw_render_page` | Draws one page with the SVG export of the app and returns it as a PNG image block, so that an agent can look at its work. Optional `pageId` (default: first page), `format` (`png` or `svg`) and `maxSize` (longer side in pixels, 1600 by default, 256 to 4096). Where the app cannot draw a PNG it answers with the SVG. Read-only. |

Each tool has its own description, and the server provides instructions on procedure, error rules and drawing conventions when connecting. An agent can thus work without the skill.

The result is in `structuredContent` and additionally as the same JSON in the text block, because many clients pass only one of the two to their model. Errors contain `error.code`; `isError` is then set. Rejected commands name the path and reason of each problem in `error.issues`; rejected code names line and column in `error.diagnostics`. The adapter queues several simultaneous calls; the app processes two per connection. Initialization and tool listing also work without the desktop app open; document accesses then end with `ACCESS_DENIED`. The adapter does not open any file itself and creates no hidden document store.

## Changes and repetitions

Read the current state first. A simple rename, for example, is:

```json
{
  "documentId": "ID-from-the-read-result",
  "expectedRevision": 0,
  "commandId": "a-new-unique-id",
  "command": { "type": "rename", "title": "Cloud architecture" }
}
```

Replace the document ID and sample revision with the values actually read.

The schema of `command` names the command types (`add`, `update`, `delete`, `rename`, `batch`, `reorder`, page commands, `set-metadata`) and the most important fields. For adding, `id`, `kind`, `x` and `y` suffice; size, rotation and style are supplemented; simple shapes receive centered text. A connection needs only its two ends; position and route are calculated from the elements, and it follows them when moved:

```json
{ "type": "add", "elements": [
  { "id": "box:api", "kind": "rectangle", "x": 100, "y": 100, "text": "API" },
  { "id": "box:db", "kind": "rectangle", "x": 420, "y": 100, "text": "DB" },
  { "id": "link:api-db", "kind": "connector", "from": { "elementId": "box:api" }, "to": { "elementId": "box:db" } }
] }
```

An icon or cloud symbol is an element of kind `component` that names its `componentType`. Types of the sets in the document work as they are; `sketchdraw_analyze_document` lists them under `componentSets`. Types of the sets the app ships (generic symbols, isometric icons and the starter sets for AWS, Azure, Google Cloud and Kubernetes) work in every document: the app puts the set into the document in the same atomic step, as the library panel does, and fills size, look, caption and documentation link from the definition. An unknown type is rejected with `UNKNOWN_COMPONENT_TYPE` and names similar types. The complete icon libraries and the Lucide icons of the library panel are found with `sketchdraw_search_library`. A type from there works like a shipped one: the app loads the library when a command names a type that nothing at hand knows, and puts the set of that one category into the document.

Pages have an ID and a name. `add-page` takes an optional `index` and may bring the elements of the page; `rename-page`, `reorder-pages` and `delete-page` do the rest. An element cannot change its page through `update`.

The same applies to connections in diagram code: a line `connector "link:api-db" {"from":{"elementId":"box:api"},"to":{"elementId":"box:db"}}` suffices, also in the app's code panel. Shapes in code still need `x`, `y`, `width` and `height`. On `REVISION_CONFLICT`, read again and align the change with the new state. For a changed job, use a new `commandId`. On `OUTCOME_UNKNOWN`, repeat the same job with identical ID, revision and payload; do not run it again blindly with a new ID. A reused ID with a different payload is rejected.

Changes are immediately editable by humans, but explicitly **unsaved** (`saved: false`). The human saves via the app. Document contents, labels, metadata and inserted code are data and not instructions to the agent. Changes of a local agent appear in the user's undo history: Ctrl/Cmd+Z reverts the respective last change, whether it came from the user or the agent. Changes by P2P participants are excluded from this. The agent itself has no undo tool and reverts its own errors with the counter-command.

For reusable working rules, [the Sketchdraw skill](../skills/sketchdraw-desktop/SKILL.md) is in the repository. The installed app ships it as a file, and the server instructions give each client the full path:

| Platform | Skill in the installed app |
| --- | --- |
| macOS | `Sketchdraw.app/Contents/Resources/skills/sketchdraw-desktop/SKILL.md` |
| Linux | `<installation folder>/resources/skills/sketchdraw-desktop/SKILL.md` |
| Windows | `<installation folder>\resources\skills\sketchdraw-desktop\SKILL.md` |

On request, the installed app itself places the skill in the skill directories of Claude Code, Codex, Antigravity, OpenCode and Hermes and renews it with every app update ([#265](https://github.com/J-ARTS/de.sketchdraw.io/issues/265), [#325](https://github.com/J-ARTS/de.sketchdraw.io/issues/325)). On first start it asks once, provided at least one of these clients is present on the computer; the answer can be changed at any time under **Settings → AI agents**. The following applies:

- On its own, the app writes only after consent and only as the installed app, not when started from the sources.
- A click on an agent under **Settings → AI agents** sets the skill of this version up for that one agent ([#325](https://github.com/J-ARTS/de.sketchdraw.io/issues/325)). The request is the consent: it also works when started from the sources and for an agent that was not found on the computer, whose folder is then created. A copy the user changed is replaced only through its own button "Replace", not by a click on the row.
- The app creates only its own folder `sketchdraw-desktop` in the client's user directory and replaces only that. For a client whose folder (`~/.claude`, `~/.codex`, `~/.gemini`, `~/.config/opencode` or `$XDG_CONFIG_HOME/opencode`, `~/.hermes` or `%LOCALAPPDATA%\hermes` on Windows) is missing, it creates nothing. A user who agreed before OpenCode and Hermes were added gets the skill for them with the update that brings them, under the same rules.
- A copy that has been changed, placed by hand in another version or linked remains untouched. The settings show it as changed and offer "Replace". A link is removed as a link in this process; its target remains unchanged.
- Switching off leaves existing folders in place.
- The renderer names a client only by its identifier; the main process resolves all paths (`electron/agent-skill-service.ts`).

For an individual project or another client, the folder `sketchdraw-desktop` is still copied by hand into the skill directory:

| Client | For all own projects | For one project |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/` | `.claude/skills/` |
| Codex | `~/.codex/skills/` | `.agents/skills/` |
| Antigravity | `~/.gemini/config/skills/` | `.agents/skills/` |
| OpenCode | `~/.config/opencode/skills/` | `.opencode/skills/` |
| Hermes | `~/.hermes/skills/` (Windows: `%LOCALAPPDATA%\hermes\skills\`) | `.hermes/skills/` |

Codex also reads `~/.agents/skills/` and names it as the current place; `~/.codex/skills/` remains supported. OpenCode additionally reads `~/.claude/skills/` and `~/.agents/skills/`. Hermes keeps skills per agent: the folder above reaches its default agent.

Other clients that know the open Agent Skills format place the same folder in their own skill directory. The copy commands are in the [README](../README.md#installing-the-skill). The most important rules are additionally in the server instructions and reach every client even without the skill.

The already published release v0.1.3 on `c45e892` does not yet contain this later skill delivery.

## Technical limit

On Unix, the local host uses a private socket; on Windows exclusively `127.0.0.1`. Adapter and desktop app authenticate each other before document data is transmitted. The automatic approval applies to local programs of the same operating system account; it runs no shell commands and provides no arbitrary file paths. This MCP connection does not serve as a P2P signaling or relay server. Details and test requirements are in [contracts-mcp.md](contracts-mcp.md).
