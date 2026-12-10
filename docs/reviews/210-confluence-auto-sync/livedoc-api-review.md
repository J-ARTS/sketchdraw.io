# Confluence Live Docs: public REST contracts for #210

Research: Codex `/root/live_correction_review`, 2026-11-15. Exclusively official Atlassian documentation, its linked public OpenAPI file and Atlassian's public bug report. No tenant request, credential, UI or product change.

## Result for the observed search

**No missing `subtype` parameter proven as an error.** Atlassian's Live Docs announcement explicitly describes the unfiltered `GET /pages` as a shared list of normal pages and Live Docs. `subtype=live` restricts to Live Docs, `subtype=page` to normal pages. Live Docs use the same page API; in responses `subtype: "live"` marks their type. [Atlassian: Live Docs support](https://community.developer.atlassian.com/t/please-test-update-your-confluence-cloud-apps-to-function-in-live-docs-by-may-30-2025/89849).

Root has meanwhile clarified the original observation: the active document was unsaved ("Unbenannt" / untitled), `hasPluginProject` was false, and `searchConfluencePages()` returned without a request. The UI nevertheless reported a completed search. Therefore there was **no real search API test** yet, neither proof of missing LiveDoc support nor an evidenced tenant/REST error. The running main process was also still the older build.

## Exact parameters and status values

Source for the following table: the [OpenAPI v2](https://dac-static.atlassian.com/cloud/confluence/openapi-v2.v3.json?_v=1.8516.157) linked directly from the official REST reference, stored locally for research only under `/tmp/sketchdraw-210-atlassian-openapi-v2.json`. The rules come from `paths` and `components.requestBodies.PageUpdateRequest`, not from the more general ContentStatus enums.

| Operation | Contract |
| --- | --- |
| `GET /wiki/api/v2/pages` | `status` is an array; by default `current` and `archived`. Allowed: `current`, `archived`, `deleted`, `trashed`. **No `draft`** in this list filter. |
| Same list | `subtype`: `live` or `page`; `title` as server-side filter; `id` and `space-id` as arrays; `cursor` for following pages. `limit`: 1–250, default 25. |
| `GET /wiki/api/v2/pages/{id}` | `get-draft=true` requests the draft version, default false. `status`: `current`, `archived`, `trashed`, `deleted`, `historical`, `draft`. `version` selects an earlier published revision. |
| Reading the body | `body-format=storage` or `atlas_doc_format` are supported for the list and for the single retrieval. Single retrieval offers further representations. |
| `PUT /wiki/api/v2/pages/{id}` | Required: `id`, `status`, `title`, `body`, `version`. Write status only `current` or `draft`. `current`: current version number +1. `draft`: version number **1**. |
| Update of the draft | Switching from `current` to `draft` can replace an existing draft. `subtype` does not belong in the update payload. |

A general `ContentStatus` enum additionally contains `any`; no additional list or write status may be derived from it.

## Live content and version semantics

A successful `current` update is, according to the REST reference, merged with an existing draft; with larger deviation the new body can replace the draft completely. A comparison of two identical `current` GETs therefore does not prove that no newer contents exist simultaneously in the editor. [Official update-page reference](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-id-put).

Atlassian explicitly describes the editor content as possibly newer than the last published or automatically saved revision and provides separate Forge editor APIs for it. That is no promise that REST reading or an attachment update automatically refreshes every already open browser editor. The actual live display remains a separate acceptance. [Atlassian: editor and snapshot difference](https://community.developer.atlassian.com/t/please-test-update-your-confluence-cloud-apps-to-function-in-live-docs-by-may-30-2025/89849).

Atlassian's still unresolved bug report also describes: `status=draft`, `version.number=1` updates LiveDoc content, but alone does not create a new current version after the usual time window. As a workaround Atlassian names a later current update with a matching version number. This is a documented behavior note, not a recommendation to switch product code unexamined to draft writing. [CONFCLOUD-83848](https://jira.atlassian.com/browse/CONFCLOUD-83848).

## Minimal next step / possible Fable addition

1. First open the saved reference diagram and run the existing search in the actual plugin. **Do not derive a `subtype=live` quick fix** from the earlier observation.
2. If a real list does not find the known target: examine paging and the configured space. The code fetches only the first page with 100 entries and then filters locally. That is a comprehensible discoverability limit, currently not a proven error for page 164037. The official list is paginated. [Get pages](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-get).
3. A targeted URL/ID resolution for the explicitly specified page is a sensible small product proposal: validate the ID from one's own site URL and check it via the existing plugin service via `GET /pages/164037`. This removes the dependence on the first search results page. This is a recommendation, not an executed change.
4. For safe body writing into native Live Docs, read and compare type/status and, where appropriate, the draft deliberately; never treat a current body as the newest editor content across the board. `get-draft=true` is a documented REST read path whose concrete behavior at the target still has to be checked. The existing open finding on the draft/body conflict remains; this research proves no atomic write safety and does not require an automatic switch to draft writing.

For the immediately next Fable correction round, no additional confirmed subtype correction follows from the supposedly empty search. CF10 and CF11 remain confirmed regardless. Native LiveDoc reading/writing and actual browser update must be checked on the concrete target page.
