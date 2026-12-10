# Azure DevOps plugin: implementation, field mapping and server compatibility

Status 22.11.2026, tickets #281 (shared interface) and #284 (plugin). Implementation: Claude Code.

## What is implemented

- Plugin "Azure DevOps" in the marketplace of the plugin dialog, not preinstalled. Settings and token are stored per profile; the token is stored encrypted like the Atlassian data and is never returned to the interface.
- One implementation for Azure DevOps Services (cloud) and Azure DevOps Server (`electron/azure-devops.ts`). Both speak the same REST interface; they differ in the address (organization or collection) and in the known API versions. The API version is therefore a setting (default cloud 7.1, server 6.0). A second plugin for the server is thus not necessary.
- Boards: load work items via WIQL (at most 100), read, create, change, change state. Read-only mode.
- Task board: the store addresses Jira and Azure Boards via a shared access (`TicketApi` in `src/renderer/state/whiteboard.ts`; contract `WorkItemProvider`/`WorkItemSummary` in `src/domain/plugins.ts`). A task remembers system and key (`external.provider`: `jira` or `azure-devops`).

## Field mapping

| Task | Azure Boards | Jira | Remark |
| --- | --- | --- | --- |
| Title | `System.Title` | `summary` | |
| Description | `System.Description` (HTML) | `description` (ADF) | Read and written as plain text; formatting is lost when writing in the target system (as with Jira, #270). |
| Status | `System.State` | workflow transition | Azure: state via the category of the type (Proposed, InProgress, Resolved, Completed). If the type has no state of the category (Agile task does not know "Resolved"), the change is rejected and reported. |
| Assignee | `System.AssignedTo` | `assignee` | Azure resolves names or addresses itself; ambiguous names are rejected. |
| Due date | `Microsoft.VSTS.Scheduling.DueDate` | `duedate` | Not every process has the field on every type; then Azure rejects the write. |
| Labels | `System.Tags` | `labels` | **Open** (see below). |
| Components | `System.AreaPath` | `components` | **Open**. Azure has no components as a separate field. |
| Estimate | story points, effort or original estimate depending on process | story points or time estimate | **Open**. The field must be detected per project. |

## Addendum 23.11.2026: ticket card fields, search, wiki

**Labels, components, estimate** (#281, #283) are read and written for both systems:

| Field | Azure Boards | Jira |
| --- | --- | --- |
| Labels | `System.Tags` (separated by "; "; a label containing a semicolon is rejected) | `labels` (a label containing a space is rejected) |
| Components | `System.AreaPath` (exactly one path; in the dialog "Bereich (Area Path)") | `components` (by name) |
| Estimate | the first existing field of story points, effort, original estimate; numbers only | story points, if the site has such a field (detected via the field list, the first matching one); otherwise time estimate (`timetracking.originalEstimate`) |

**Search and resolve address**: Jira via JQL (`key = …` or `text ~ …`), Azure via WIQL (`[System.Id] = …` or `[System.Title] CONTAINS …`). A pasted address is recognized as a ticket only under the address of the connected site or organization (`parseTicketUrl`).

**Wiki** (#284, `electron/azure-devops-wiki.ts`): find pages of the project's wikis, link a page of the diagram with a wiki page and show it there as an image that follows every change – like #240 for Confluence, via the same access in the store (`WikiProvider`).

- The image is uploaded as an attachment of the wiki. Its name contains the hash of the image; the same image is never uploaded twice. Earlier images remain as attachments in the wiki repository; the plugin deletes nothing.
- The page receives exactly one block between two comment lines (`<!-- sketchdraw:… -->`). Only this block is written; it may be moved on the page. Text outside remains untouched.
- Writing takes place with the read version of the page (`If-Match`). If someone has meanwhile changed the page (412 or 409), nothing is overwritten and publication is repeated.
- A page of the diagram is linked with at most one wiki (Confluence or Azure DevOps). The link lies in the profile, not in the diagram, and applies to the organization and project for which it was created.
- "Read only" transmits nothing to the wiki. Additionally required token scope: "Wiki: Read & write".

Additional calls:

| Call | Purpose |
| --- | --- |
| `GET /{project}/_apis/wiki/wikis` | Wikis of the project |
| `GET /{project}/_apis/wiki/wikis/{wiki}/pages?path=/&recursionLevel=full` | Page tree for the search |
| `GET /{project}/_apis/wiki/wikis/{wiki}/pages?path=…&includeContent=true` | Read page; version in the `ETag` header |
| `PUT /{project}/_apis/wiki/wikis/{wiki}/attachments?name=…` (Base64, `application/octet-stream`) | Upload image |
| `PUT /{project}/_apis/wiki/wikis/{wiki}/pages?path=…` with `If-Match` | Write page |

Assumptions about the wiki that a test must confirm by the owner:

- **Form of the attachment**: The content is sent as Base64 text with `application/octet-stream`. The documentation page for "Attachments – Create" could not be retrieved during implementation; from the documentation only address, method and the parameter `name` are confirmed.
- **Existing attachment**: An attachment of the same name counts as already uploaded if Azure DevOps responds with 409 or with 400 and "already exists". If a server responds differently, the second publication of the same image fails and reports this.
- **Image size**: The width is given in the notation of the Azure DevOps wiki in the image reference (`=640x`).
- **API version**: The wiki calls use the set version. For Azure DevOps Server 2019 (5.0/5.1) they may be available only as a preview version (`5.0-preview.1`); the setting allows this.
- **Wikis from code** ("publish as code"): The search shows them; whether writing to a protected branch succeeds depends on its rules and has not been checked.

## Open

1. **Real test** against an organization and against a server by the owner, for boards, ticket cards and wiki.
2. **Both systems enabled**: A new task gets its ticket in Jira; a task without a ticket can be created in Jira or Azure DevOps in a targeted way in the dialog. There is no preselection per profile.
3. **Which fields a provider can write** cannot be queried as a property of the contract; the interface offers all seven fields and shows the tracker's rejection. Due as soon as a third provider is added.
4. **Embedding wiki pages** (like an embedded Confluence page as annotation) does not exist for Azure DevOps; the wiki is Markdown, the annotation follows the Confluence storage format.

## Server compatibility

Checked against simulated interfaces (`tests/unit/azure-devops.spec.ts`, `tests/unit/azure-devops-wiki.spec.ts`), **not against a real server and not against a real organization**. Calls used:

| Call | Purpose |
| --- | --- |
| `GET /_apis/projects/{project}` | Connection test |
| `POST /{project}/_apis/wit/wiql?$top=100` | Query |
| `GET /_apis/wit/workitems?ids=…` | Read work items |
| `POST /{project}/_apis/wit/workitems/${type}` (JSON Patch) | Create |
| `PATCH /_apis/wit/workitems/{id}` (JSON Patch) | Change, state |
| `GET /{project}/_apis/wit/workitemtypes/{type}/states` | States of a type |

Assumptions that a test must confirm by the owner:

- **API version**: 6.0 for Azure DevOps Server 2020, 7.0/7.1 for 2022, 5.0/5.1 for 2019. The state list of a type may on older servers be available only as a preview version; if the server responds to it with 400 or 404, the plugin uses the usual state names (New, Active, Resolved, Closed).
- **Sign-in**: Personal access token as Basic sign-in with an empty user name. Servers that allow only Windows sign-in (NTLM/Kerberos) are not supported.
- **HTTPS only**: The token is sent with every request; addresses with http are rejected. Servers with a certificate from their own certificate authority need it in the system certificate store.
- **Older response forms**: "Assigned to" as text "Name <address>" instead of as an object is read.

## Security

- Network access only in the main process; redirects are not followed (`redirect: 'error'`); responses over 2 MB are discarded.
- A sign-in page instead of data (status 203 in the cloud) counts as a rejected token.
- Calls work only for a stored local diagram; guest and unsaved documents trigger nothing. A response that arrives after a change of project, profile or settings is discarded.
- Required token scope: "Work Items: Read & write" and for the wiki "Wiki: Read & write"; for read-only "Work Items: Read". The dialog names this.
- Wiki: paths are checked before every call (no `..` segments, no control characters, no `?` or `#`); the title of the diagram is written as pure alternative text and cannot form its own Markdown.
- Documents with Azure tickets (`external.provider: "azure-devops"`) are not opened by version 0.1.8: its check knows only `jira`.
