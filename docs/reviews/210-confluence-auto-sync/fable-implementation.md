# #210 Confluence live sync – implementation report (Claude Code)

- Ticket: #210 (reference: #208 live acceptance, #209 codec loss)
- Executing tool / model: Claude Code (Claude Agent SDK), `claude-fable-5-2`
- Run ID: not assigned to me – please assign in the ledger via Codex
- Base: `main` 96c0039, branch `codex/210-confluence-live-sync`, state: local, not committed
- Time / tokens / cost: not measured (unknown)
- Status: implemented and checked locally with unit tests; **not** run against a real tenant, **not** in Electron and **not** in the browser (see "Not run"). Not closed, no statement about #208.

## Summary

A locally saved diagram can be explicitly linked to a Confluence page in the existing plugin dialog (Jira → "Diagramm live in Confluence" (Diagram live in Confluence)). After that, the running desktop app renders **all** diagram pages as PNG after every change and publishes them via the Atlassian plugin – without any further „Senden“ (send) step:

- local changes (including undo, code, agents) with a 3 s collection window,
- versions arriving via the existing Git watcher/auto-pull, as soon as they are loaded,
- once after opening the diagram as a reconciliation (restart case).

Each diagram page is its own versioned attachment with a fixed file name. The page itself is only touched to insert or remove images of the diagram; everything else remains preserved character for character. The old manual „Senden“ (send) path only writes now if the page loses nothing in the process.

## Architecture

| Part | File | Task |
| --- | --- | --- |
| Managed section | `src/domain/confluence-live.ts` | Finds own `<ac:image>` elements via the attachment name and plans the smallest insertion/removal. No parse-and-rewrite of the page; unclear markup → `unsafe`, nothing is written. |
| Loss check | `src/domain/atlassian.ts` (`confluenceStorageLoss`) | Names what the annotation codec (#209) would remove from a page. |
| Contracts | `src/domain/plugins.ts` | `ConfluenceLiveLink` in the settings snapshot, `setConfluenceLiveLink`, `publishConfluenceLive` (both optional in `PluginBridge`). |
| Execution | `electron/plugin-service.ts` | Link in the profile, serialised publication, binding to file/diagram/profile/site/account, error classes, loss protection for „Senden“ (send). |
| IPC | `electron/main.ts`, `electron/preload.ts` | Two new actions over the existing plugin channel. |
| Rendering | `src/renderer/lib/confluence-live-image.ts` | Existing SVG export per page (without embedded document) on a white sheet with a title line; PNG via canvas. |
| Control | `src/renderer/state/confluence-live-sync.ts` | Collecting, one publication at a time, retry with pauses, context changes. |
| Store | `src/renderer/state/whiteboard.ts`, `contract.ts` | Triggers, context (who may publish when), status in `state.confluenceLive`. |
| UI | `src/renderer/components/PluginSettings.vue`, `i18n/en.ts` | Link, status, "Jetzt synchronisieren" (Sync now), unlink, notes. |

### Flow of a publication (main process)

1. Read the page (`GET /wiki/api/v2/pages/{id}?body-format=storage`).
2. For each diagram page: look up the attachment by name (`GET …/pages/{id}/attachments?filename=`). The uploaded content carries its SHA-256 in the version comment; if it matches, nothing is uploaded. Otherwise `PUT /wiki/rest/api/content/{id}/child/attachment` (multipart, `X-Atlassian-Token: nocheck`, `minorEdit=true`) → new version of the same attachment.
3. Only if the page does not show exactly the diagram's pages: quiet window (1.5 s), read the page again, **text and version must be unchanged**, then `PUT /wiki/api/v2/pages/{id}` (`status: current`, version N+1), then read again and check that the images arrived.
4. Only then `synced`. The result is recorded in the profile (only if something was actually transferred).

File names: `sketchdraw-<12 hex from diagram ID>-<12 hex from page ID>.png`. Two devices with the same link meet the same attachments; the content hash is formed from the SVG and is device-independent.

### Authority and abort

- The link is stored **only** in the active profile (`plugins.json` in the app data), with canonical file path, diagram ID, site URL and page ID. None of this is stored in the diagram. A copied profile template does not inherit links; the old folder configuration file cannot introduce any.
- Every request of a running publication checks before sending and after every wait: project generation, active profile, active document, plugin active, site URL, account (email and token entry), link unchanged, service not terminated. Otherwise `cancelled`, without any further request.
- Renderer: guest/room, unsaved, other diagram under the same file name, other site, disabled plugin, pending external change, save conflict and running document changes do not publish. A result from an old context is discarded.
- Only PNG bytes travel (signature and size checked, max. 10 MB, max. 100 pages). No SVG, no embedded document, no comments/tasks.

### Retry

`retry` (network, 409, 429, 5xx, page is being edited, response lost) → 5 s, 15 s, 45 s, 2 min, 5 min, then stop with error status. Restarted by the next change, "Jetzt synchronisieren" (Sync now) or the `online` event. `failed` (401/403/404, foreign diagram, unreadable markup) does not retry by itself; further edits ask again at most once per minute. Lost responses are not retried blindly: the next run reads the state in Confluence first.

## Atlassian research

- Live Docs run via Pages v2; content can change within a version (announcement, given by Codex; read back by me).
- CONFCLOUD-83848: updates with draft status do not create a version → here only `status: current` is written.
- Attachments: v1 "Create or update attachment" creates a new version if the name already exists and requires `X-Atlassian-Token: nocheck` (official v1 documentation).
- **Not proven:** whether an open Live Doc view shows the new image after a new attachment version without a page change. Reports contradict each other (one developer report: new bytes appear; CONFCLOUD-71173: preview can break after an API upload). See concern B1.

Sources: https://community.developer.atlassian.com/t/please-test-update-your-confluence-cloud-apps-to-function-in-live-docs-by-may-30-2025/89849 · https://jira.atlassian.com/browse/CONFCLOUD-83848 · https://developer.atlassian.com/cloud/confluence/rest/v1/api-group-content---attachments/ · https://community.developer.atlassian.com/t/uploading-a-new-version-of-an-attachment-breaks-the-image-preview/46980 · https://github.com/178inaba/atlio/issues/111

## Concerns

| No. | Failure case | Impact | Status / alternative | Proposed check |
| --- | --- | --- | --- | --- |
| B1 | The page keeps showing the old image after a new attachment version (retained version `ri:version-at-save`/media ID or cache of the live editor). | The actual user goal would not be visible despite `synced`. | **Open, can only be clarified on the tenant.** Alternative: after each upload rewrite the own image element (then a page change again per edit, see B2) – deliberately not built while the behaviour is unknown. | Tenant: change diagram, reload page **and** observe an open Live Doc session; check the `storage` body for `ri:version-at-save`. |
| B2 | Someone types exactly between the last read and the `PUT` of the page. | That input can be lost; the REST API offers no protection for it. | Mitigated: page change only when setting up and when diagram pages are added/removed; quiet window, full text comparison, version check, 409 → retry. Residual risk remains (order of magnitude one request duration). Alternative: never insert the section automatically; the user places the image once themselves. | Tenant: type in the Live Doc while linking; expected „wird gerade bearbeitet“ (is currently being edited) and no loss. |
| B3 | Confluence does not accept the markup or renames the attachment (`<ac:image ac:align ac:layout ac:alt ac:width><ri:attachment ri:filename/></ac:image>` at block level). | Setup ends with retry/error instead of an image. | Assumption from the storage format, not checked on the tenant. | Tenant: first publication on the empty page 164037, then read the body. |
| B4 | The v2 attachment list returns no comment or ignores `filename`. | No recognition of the own upload via the hash. | Fallback built in: version recorded in the profile per file; in the worst case one additional version per occasion, no loop. | Tenant: "Jetzt synchronisieren" (Sync now) twice without change → no new attachment version. |
| B5 | The confirmed working state is published, even if it is not yet saved. | Confluence can be briefly ahead of file/Git; this resolves itself on the next opening. | Corresponds to "after local changes". Alternative: publish only on saving – product decision. | Decision in the ticket. |
| B6 | Deleted diagram page. | Image disappears from the page; the attachment remains in the attachment list. | Deliberately no automatic deletion of foreign visible data. | – |
| B7 | SVG is rasterised as an image and cannot load the app fonts. | Text wrapping can deviate slightly from the canvas. | As with the existing SVG export (`FONT_RENDERING_DEPENDENT`). PNG max. 4096 px edge length, 2× density. | Visual check of the AWS reference. |
| B8 | Link depends on the file path. | After moving or "Save as" the link must be re-established; each device links itself. | Intended (no silent sending for copies or foreign devices). | – |
| B9 | The loss protection for „Senden“ (send) is strict. | Most real pages (bold, links, tables, images, also the diagram section) can no longer be overwritten. | Intended; **#209 is thereby not solved, only mitigated.** New metadata key `sketchdraw.atlassian.pageBodyHash`; older elements without hash are checked via version and current page. | – |
| B10 | Two app instances (no single-instance lock). | One publication of one changes `plugins.json`; the other then reports "extern geändert" (changed externally) (#181) and locks settings until restart. | Mitigated: writing happens only if something was really transferred. Alternative: sync notes in a separate file. | Two instances, one publishes. |
| B11 | With an active link, a fingerprint (`JSON.stringify` of title, pages, elements) is formed per document snapshot. | Additional cost for very large diagrams, also through the 5-s Jira check. | Prevents any unnecessary rendering. | Measurement on a large diagram. |
| B12 | The sync status is only visible in the plugin dialog. | A persistent error does not stand out outside the dialog. | Deliberately no permanent notices; suggestion: status point in the document card (own `ui` ticket). | – |

## Checks

Environment: macOS (Darwin 23.6), Vitest 5.0.5, working state as above.

| Check | Command | Result |
| --- | --- | --- |
| Type check (4 projects) | `npm run typecheck` | passed |
| Entire unit suite | `npx vitest run --config vitest.config.ts` | passed: 118 files, 1198 tests |
| New tests individually | `npx vitest run tests/unit/domain/confluence-live.spec.ts tests/unit/confluence-live-service.spec.ts tests/unit/renderer/confluence-live-image.spec.ts tests/unit/renderer/confluence-live-store.spec.ts` | passed: 9 + 19 + 3 + 16 |
| Counter-check | Trigger in the store or job check in the service temporarily removed | 11 tests failed as expected; change reverted |
| AWS reference from #208 | One-off test: `aws-bedrock-agentcore.sketchdraw.json` rendered page by page and read with the strict XML parser | passed; test file removed again |
| i18n | `npx vitest run tests/unit/renderer/i18n-coverage.spec.ts` | passed |

Covered (selection): local change → new rendered image; Git reload → new image; unsaved work + external change → pause, no overwriting; multiple pages, added/removed pages; link survives restart; foreign content preserved character for character (including a CDATA dummy, moved/scaled images); concurrent editing (text changes without version, 409); lost responses on upload and page change without double version; 401/404/429/503/network; profile, document, account, site change and deactivation during a running publication; guest, unsaved, foreign diagram; PNG only; real HTTP run against a local server (multipart, headers, JSON).

### Not run

- **Real tenant** (at Codex): not a single call against Atlassian.
- **`tests/ui/confluence-live.spec.ts`** (new, Playwright): written, **never started** – Playwright was blocked in this session. It is the only test for the real rasterisation in the window (`rasterizeSvgToPng`) and for operating the dialog; in the unit tests the rasterisation is replaced. Please treat as unverified.
- **Electron**: no run. Unverified therefore is the handover of the PNG bytes (`Uint8Array`) via contextBridge/IPC. `npm run test:electron` also builds into `dist*`; I did not trigger this because of the running app. No new Electron test.
- Height/layout measurement in the browser, dark-theme visual check, axe for the new section.
- The restart via the window's `online` event is implemented but has no test.
- `node --test tests/unit/*.test.mjs`, Python Graphify tests, `tools/graphify-update.py`/`graphify-links.py` (not my area or blocked).
- GitHub: `gh` was blocked. I could **not read** issue #210 and worked from the task text and `agent-state/tasks/210-confluence-live-sync.md`; nothing commented, no label set.

## Changed files

Changed: `electron/main.ts`, `electron/plugin-service.ts`, `electron/preload.ts`, `src/domain/atlassian.ts`, `src/domain/index.ts`, `src/domain/plugins.ts`, `src/renderer/components/PluginSettings.vue`, `src/renderer/i18n/en.ts`, `src/renderer/state/contract.ts`, `src/renderer/state/whiteboard.ts`

New: `src/domain/confluence-live.ts`, `src/renderer/lib/confluence-live-image.ts`, `src/renderer/state/confluence-live-sync.ts`, `tests/unit/domain/confluence-live.spec.ts`, `tests/unit/confluence-live-service.spec.ts`, `tests/unit/renderer/confluence-live-image.spec.ts`, `tests/unit/renderer/confluence-live-store.spec.ts`, `tests/ui/confluence-live.spec.ts`, this report.

Not touched: `agent-state/work-ledger.json`, `docs/concerns.md`, `graphify-out/`, dependencies, credentials. No commits.

## Behaviour changes to existing functionality

- `updateConfluencePage` reads the page before writing and refuses if the page has changed or loss is imminent (previously: blind overwriting).
- `getConfluencePage` additionally returns `bodyHash`; linked pages store it in the element metadata.
- Errors of the Atlassian requests are internally a separate class with status code; the text is unchanged.
- Empty text of the Confluence search in the dialog reworded; search hits have two actions ("Live verknüpfen" (Link live), "Einbinden" (Embed)).

## Next steps

1. Codex: run `npm run test:ui -- tests/ui/confluence-live.spec.ts` and record the result in the ticket; on failure back to Claude Code.
2. Codex: tenant acceptance on page 164037 in this order – link (B3), change visible (B1), without change no new version (B4), typing during setup (B2), Git pull with a clean and with an unsaved state, restart.
3. Depending on B1: decision whether the image element must be rewritten after an upload.
4. Concerns B1–B12 into `docs/concerns.md`; product decision on B5.
5. Ledger, Graphify, issue comment and status label by Codex.
