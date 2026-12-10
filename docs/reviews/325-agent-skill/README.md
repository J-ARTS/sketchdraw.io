# Agent skill in practice: three rounds with the Codex CLI (#325)

Date: 10.12.2026. Ticket: [#325](https://github.com/J-ARTS/de.sketchdraw.io/issues/325). Author: Claude Code (Fable 5.2).

The skill `skills/sketchdraw-desktop/SKILL.md` was rewritten and then tried out with another agent: the Codex CLI drew and changed diagrams in the running desktop app through the `sketchdraw` MCP server, guided only by the skill and a description in prose. What went wrong in a round went into the skill or into the agent-facing completion of commands before the next round.

## Setup

- Codex CLI 0.172.0, `codex exec`, model and reasoning effort as set in the user's `~/.codex/config.toml` (`gpt-6-astra`, `ultra`).
- The MCP server was given to each call with `-c mcp_servers.sketchdraw.…` from `clientConfiguration` of the runtime file. Nothing was written to the Codex configuration. The two write tools were allowed for the call with `mcp_servers.sketchdraw.tools.<tool>.approval_mode="approve"`.
- The skill was copied to `~/.codex/skills/sketchdraw-desktop/` before each round.
- Target: the development app (`npm run dev:electron`) with an unsaved document. Autosave was off; no call saved anything.
- Pictures: the commands Codex sent were taken from the `--json` log, applied to an empty document with `prepareAgentCommand` and `applyCommand`, and drawn with the app's own SVG export (`prepareExport`). The development app was restarted several times by parallel work during the rounds, so the live document could not be kept for a screenshot.

The descriptions follow the examples of the `drawio-design` skill (`example-deployment`, `example-flowchart`): [task 1](task1-deployment.md), [task 2](task2-change-diagram-and-pages.md), [task 3](task3-confirm.md).

## Before the first drawing

| Finding | Consequence |
| --- | --- |
| Codex had the skill but not the server: `codex mcp list` showed no `sketchdraw`. The skill said nothing about how a client reaches the server. | New section "Connect": runtime file per platform, `clientConfiguration`, one row per client, and the rule never to read out the private grant. |
| `codex exec` refused the write tool: "MCP tool call requires approval, but approval policy is never". The call never reached Sketchdraw. | The skill says how such a refusal looks and that it changed nothing; the integration guide names the setting. |
| A restart of the development app changes the document session; Codex stopped and asked, as the skill demands for `SESSION_CHANGED`. | Correct behaviour. No change. |

## Round 1: a deployment diagram from a description

![Deployment diagram drawn by Codex](round1-deployment.png)

One `add-page` with 61 elements and one correction. Zones, nodes, tags, software rows, labelled connectors and the legend match the description; nothing overlaps.

| Finding | Consequence |
| --- | --- |
| Codex drew the three line samples of the legend as `path` with `points` in document coordinates. Points are relative to `x`/`y`, so the lines landed elsewhere; it replaced them with thin rectangles, the dashed one with five of them. | Skill, "Connectors": a line that joins nothing is a `connector` without ends, with a worked example and the rule that `points` are relative. |
| A text element is not grown on the canvas: a caption wider than the box wraps and is cut off below the height. Codex sized every text itself; a client that does not would lose text. | A `text` without `width` and `height` gets a box that holds its caption (`fitText` in `src/agent-access/agent-commands.ts`); the skill gives the rule of thumb for a box an agent sizes itself. |
| Codex tried to look at the canvas and reported that MCP offers no picture. | Skill, "Workflow": how to check a layout from the geometry. A preview tool would be a new tool; see "Open". |

## Round 2: change the diagram and the pages

![Changed deployment diagram](round2-deployment-eu.png)
![Flowchart on a new page](round2-ablauf.png)
![AWS symbols from the shipped set](round2-cloud.png)

Rename a node, add a row, restyle a connector, add an isometric library symbol with a connector, remove a legend entry; rename a page, create two pages, reorder all pages. Two write calls after one `REVISION_CONFLICT` that Codex resolved as the skill says. The shipped component sets came into the document with the commands that used them.

| Finding | Consequence |
| --- | --- |
| "checkout" stands twice in its node: Codex renamed the title text and also set `label` on the box. A `label` is drawn as the caption while `text` is empty. | Skill, "Commands": `label` is drawn while `text` is empty, `description` never; a box with a separate title text keeps both empty. |
| Codex moved the legend and patched two of its children in the same `update`; those two stayed behind. The domain does not move a child along that is patched in the same command. | Skill: the rule and the two ways around it. Whether the domain should move such a child is a question for the domain owner; see "Open". |
| After a move the `height` of a connector no longer matched its route; Codex "corrected" it. | Skill: `width` and `height` of a connector or path carry no meaning. |

## Round 3: confirmation

![Deployment diagram after round 3](round3-deployment.png)
![New page with sticky notes](round3-risiken.png)

The task aimed at the three points of round 2 and at pages. One write call, no rejected call, no question; Codex reported nothing unclear. It renamed the node through its title text only, moved the legend in one command and patched the children in the next, drew the new line sample as a connector with relative points, and created the page with `index`.

## Open

- **No picture for the agent.** Both agents that tried asked for one. A read-only tool that returns the SVG of a page would let an agent check its own work. It is a further tool and a contract change; not part of #325.
- **Parent and child in one `update`.** A child that is patched in the same command as its parent is not moved along. Documented in the skill; the domain could instead apply the parent's move first.
- **Complete icon libraries.** The full AWS, Azure, Google Cloud and Kubernetes libraries and the Lucide icons are loaded on demand in the library panel and cannot be searched through MCP. Usable are the sets in the document and the sets the app ships.
- **Logos of the agents.** The tiles under "AI agents" show letters. The logo files are third-party trademarks and are not in the repository; sources and terms are in `THIRD_PARTY_ICONS.md`.
- **Development app.** A restart or hot reload starts a new document session; an agent run that is under way then ends with `SESSION_CHANGED`. This concerns the development start only.
