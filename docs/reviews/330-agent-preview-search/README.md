# Library search and page picture for agents (#330)

Date: 10.12.2026. Ticket: [#330](https://github.com/J-ARTS/de.sketchdraw.io/issues/330). Author: Claude Code (Fable 5.2). Follows [#325](../325-agent-skill/README.md), where two agents asked for a picture and could not reach the complete icon libraries.

## What was added

- `sketchdraw_search_library`: searches the sets of the document, the sets the app ships and the libraries the app loads on demand (complete AWS, Azure, Google Cloud and Kubernetes icon libraries, Lucide). A match is added by its `type` alone; the set of its category comes into the document with that command.
- `sketchdraw_render_page`: draws a page with the SVG export of the app and returns it as a PNG image block, or as SVG text.

The contract is in `docs/contracts-mcp.md`, section "Library search and page picture".

## Against the running app

A probe page was drawn through the MCP adapter of the development app: an isometric symbol, an AWS symbol from a library that is loaded on demand (`application-load-balancer-elastic-load-balancing`), a Lucide icon, a hexagon and three connectors. `sketchdraw_render_page` answered in about a quarter of a second with this PNG (1600 × 482 pixels, 69 kB):

![Page picture from the running app](live-preview.png)

Also checked there: `maxSize: 600` gives 600 × 181 pixels; `format: "svg"` gives the vector source; an unknown page names the pages of the document; only the three sets that were used came into the document. The probe page and its sets were removed afterwards.

## With the Codex CLI

Setup as in #325 (Codex CLI 0.172.0, model from the user's configuration, MCP server given per call). [The task](task-aws-web.md) asked for a small AWS architecture from library symbols, found by search and checked with the picture.

Codex searched eight times, drew the page in one command, looked at the picture, corrected two details (the distance between the border of the VPC and a label, a kink in a connector) and looked again. This is the last picture it received:

![The picture Codex received](codex-aws-web.png)

| Finding | Consequence |
| --- | --- |
| The search for "ECS" found two side entries, not the service: the libraries do not list the abbreviation as an alias. | A word of three or more characters also matches the initials of a name. "ECS" now finds nine entries in the AWS library, among them "Amazon Elastic Container Service". |
| A line break in the caption of a component was drawn as a space. | The skill says that the caption of a component is one line. |
| The development app was restarted twice during the run (`SESSION_CHANGED`, `DOCUMENT_MISMATCH`). Codex read the new document and went on, as told for this run. | None; this concerns the development start only. |

## Open

- The picture uses the fonts of the system, like every SVG the app exports without embedded fonts. Line breaks and sizes follow the same text measure as the canvas.
- The AWS group frames (VPC, subnet, region) are left out of the search: they are containers with a look of their own, not components. Codex drew the VPC as a dashed container.
- Not run: `npm run test:electron` and a run in the packaged app. `tests/electron/agent-product.spec.ts` lists the nine tools.
