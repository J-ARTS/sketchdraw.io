# #210 Confluence live sync: correction report (Claude Code)

- Ticket: #210 (reference #208, #209); response to `codex-early-domain-review.md`, `codex-early-backend-review.md`, the three probe JSONs and the first UI run (`ui-first-run/`).
- Executing tool / model: Claude Code (Claude Agent SDK), `claude-fable-5-2`. No subagents. Run ID: not assigned to me.
- Status: local on `codex/210-confluence-live-sync`, not committed. Time / tokens / costs: not measured.
- Status: all seven mandatory corrections and the UI finding are implemented and checked locally. **No** tenant call, **no** Electron run, no operation of the user's app. Acceptance remains with root.
- This report replaces in `fable-implementation.md`: the statements on the upload endpoint (`PUT …/child/attachment`), concern B4 and the sentence that the UI spec was never started.

## UI finding: Escape did not close the dialog

Reproduced with `npm run test:ui -- tests/ui/confluence-live.spec.ts`. The cause was the **product**, not the test:

1. A running action locks the controls of the dialog. The browser takes focus away from a locked element without an event; it then lay on `<body>` (measured: `activeElement = BODY`).
2. The key thereby bypassed the dialog and went to the global key handler (`App.vue`). It treated Escape as "clear selection" and called `preventDefault()` – the native closing remained off (measured: `keydown Escape, defaultPrevented = true`, no `cancel`).

Affected was every action in the plugin dialog that locks controls, not only the new one. In addition, Delete/Backspace in this state would have deleted elements behind the modal dialog.

Corrections:

- `App.vue`: a key that comes from outside the dialog while a modal dialog is open is not a canvas shortcut; it keeps its native meaning.
- `PluginSettings.vue`: focus remains in the dialog. If the focused element loses its operability, focus waits on the dialog frame and returns to the element as soon as it is operable again.
- After "Verknüpfung lösen" ("unlink"), focus moves to the section heading instead of the search field (there the first Escape would only have cleared the search text).

The acceptance assertions were not weakened but extended: focus lies on "Jetzt synchronisieren" ("synchronize now") after linking and transferring; with forced loss of focus Delete/Backspace do not change the diagram; Escape closes; after unlinking focus lies on the heading and Escape closes again.

## Mandatory corrections

### 1. Foreign container references and XML character references (`src/domain/confluence-live.ts`)

- An image is its own only if it has exactly one source: a `<ri:attachment>` **without** child element whose decoded file name matches its own pattern. An attachment with `<ri:page>`, `<ri:blog-post>` or other content belongs to another container: it is neither removed nor counted as "diagram is shown".
- File names are decoded for the comparison (numeric references, the five predefined entities). The markup remains unchanged; position and width of an image written this way are preserved.
- Not safely readable → `unsafe`, nothing is written: unknown entity, invalid or impossible character reference, bare `&`, duplicate attribute.
- Several sources in one image (`ri:url` next to it, second attachment) or a name that only looks like an own name: foreign, remains in place.
- Duplicate desired names are rejected. The contract "existing images are not reordered" now stands in the module comment and has a test.
- `isPngImage` additionally checks the header chunk with the real size and the end chunk (the nine-byte signature from `domain-probe.json` is rejected).

### 2. No overwriting of foreign attachments (`electron/plugin-service.ts`)

- For each file name the following is stored: attachment ID, last self-confirmed version, content hash.
- New attachment: `POST …/child/attachment` (creation only; fails if the name already exists). Known attachment: `POST …/child/attachment/{id}/data`. The name-based "create or update" is no longer used.
- Decision per run:

| State in Confluence | Behavior |
| --- | --- |
| No attachment of this name | create |
| Attachment exists, unknown here, current version carries no Sketchdraw note | **conflict**, no write |
| Attachment exists, unknown here, current version carries the note `Sketchdraw <sha256>` | same content: adopt without upload; different content: update via ID |
| Known ID, known version | on changed diagram update via ID |
| Known ID, **other** version | same content per note: adopt; otherwise **conflict**, no restoring |
| Other ID under the same name | **conflict** |

- The earlier test that enshrined restoring after a foreign change is replaced: now conflict, no new version, neither with the same nor with a changed diagram.
- Way out for the human, named in every conflict message: check the attachment in Confluence and delete or rename it; afterwards Sketchdraw creates it anew.
- No atomic CAS: between the check and the upload someone can insert a version; this run does not detect that. This is stated in the code and below under the limits.

### 3. Legacy "send" protected across the whole operation

- `updateConfluencePage` holds the authority from the call onwards and checks it before every request and after every waiting period (reading, writing, confirmation reading). The probe case "GET on A, switch, PUT on B" sends **no** request after the reading any more.
- `expectedBodyHash` is mandatory (type, preload, main process). Without it: abort without a single request. The renderer no longer sends older annotations without hash and asks for reloading; "Neu laden" ("reload") sets the hash.
- #209 (lossless codec) remains open; here only the protection.

### 4. Retry-After

- The request wrapper reads `Retry-After` (seconds or date) at 429/503, remembers the point in time per site and sends **no** request to this site until then – regardless of who triggers it (publication, "send", search, Jira). Upper limit 6 hours against defective headers.
- The result carries `retryAt`. The scheduler starts no attempt before this point, also not through edits, "Jetzt synchronisieren" or the `online` event. The dialog shows "Nächster Versuch nicht vor …" ("next attempt not before …").
- The number of automatic attempts remains limited; the end is a visible error status; the next change or a manual start begins anew.
- Tests with a controlled clock: service (clock injected, 3600 s, check at 0 s / 1 s / 3599 s / 3600 s) and scheduler (fake timers, five points in time within the hour, exactly one attempt at 3600 s).

### 5. Upload with lost response

- Before the first byte, a note is stored in the profile per file (hash, version before, attachment ID). If it cannot be stored, nothing is sent.
- The next run first clarifies each note against Confluence:
  - version unchanged → not arrived → send again.
  - version higher, note with this hash → own upload → adopt, no second upload.
  - version higher, no note readable → **visible pause**, no upload, the note remains – also after a restart.
- The note is read in v2 and, if it is missing there, additionally via the classic API (`…/child/attachment?filename=&expand=version`).
- What a run safely knows (confirmed uploads) is stored, however it ends.

### 6. Irrevocable epochs and window lifecycle

- A counter in the service rises with **every** change of the authority: document change (also within the same folder), unlink project, profile change, every saving of the Atlassian settings (even with identical values), install/uninstall plugin, set/unlink link, quit, window gone. Running and waiting work carries the value from the start and ends as soon as it no longer applies. Resetting to the old state yields a new value.
- With the epoch change, running protected requests are aborted (`AbortSignal`) instead of waiting in the background until the timeout.
- `electron/main.ts`: on navigation/reload of the main frame, renderer crash and closed window, the main process calls `releaseRenderer()` – also when the process lives on without a window (macOS). A new window works normally as soon as it names its diagram.

### 7. Coverage

The tests for all pages, local changes and Git reload from the first report are retained (`confluence-live-store.spec.ts`, now 18 tests).

## Checks

Environment: macOS (Darwin 23.6), Vitest 5.0.5, Playwright 1.64.1 (Chromium, headless, local test page with mock bridge).

| Check | Command | Result |
| --- | --- | --- |
| Type check (4 projects) | `npm run typecheck` | passed |
| Complete unit suite | `npx vitest run --config vitest.config.ts` | passed: 119 files, 1225 tests |
| The five files for #210 | `npx vitest run tests/unit/domain/confluence-live.spec.ts tests/unit/confluence-live-service.spec.ts tests/unit/renderer/confluence-live-image.spec.ts tests/unit/renderer/confluence-live-store.spec.ts tests/unit/renderer/confluence-live-scheduler.spec.ts` | passed: 74 tests (14 + 35 + 3 + 18 + 4) |
| Counter-check epochs | epoch comparison in both checks temporarily removed | 2 tests red (A→B→A delivered `synced`, legacy send delivered `resolved`); reverted, green again |
| UI, focused | `npm run test:ui -- tests/ui/confluence-live.spec.ts` | previously failed (line 117), passed after correction |
| UI, plugin dialog overall | `npm run test:ui -- tests/ui/confluence-live.spec.ts tests/ui/plugins.spec.ts` | passed: 27 tests |
| UI, complete suite | `npm run test:ui` | passed: 233 tests (run twice, see below) |

Assignment to the probes:

| Probe | Regression |
| --- | --- |
| cross-page attachment removed / satisfies | Domain: "treats an attachment of another page…"; service: "leaves an image of the same file name on another page alone…" |
| entity-in-prefix / entity-in-page-key | Domain: "recognises its own file name behind XML character references…" |
| duplicate attributes, mixed sources, duplicate desired, nine-byte PNG | Domain: "decides nothing…", "does not own an image with more than one source…", "accepts only…" |
| existing foreign attachment overwritten | Service: "never overwrites a file of the same name…" |
| foreign update after known version | Service: "treats a version it did not write as a conflict…" |
| unknown outcome without digest | Service: "pauses visibly when Confluence cannot confirm the content, across a restart…" |
| positive control with digest | Service: "recognises its own upload by the digest…" |
| Retry-After discarded | Service: "keeps every attempt away from the site…"; scheduler: 3600-s test |
| legacy write changes tenant | Service: "never continues on another site, account, profile or diagram…" (6 variants) |
| missing expectedBodyHash | Service: "requires the content the annotation was loaded from…"; store: "does not send a page that was embedded before…" |
| A→B→A, disable→reenable | Service: "never revives a publication…" (17 variants, each running and waiting job) |
| navigation/crash/close | Service: the same list, "works again for a new window…", abort test via real HTTP; wiring in `main.ts` only as source-text check |

### Complete UI suite

The correction to the global key handler affects every modal dialog, therefore the complete suite was run, not only the plugin dialog:

- Run 1 after the focus corrections: 233 passed, 5.6 min.
- Afterwards I refined the key handler for superimposed modal dialogs (`closest('dialog:modal')` instead of the first dialog in the document).
- Run 2 on the final state: 233 passed, 5.5 min.

Final state additionally: `npm run typecheck` passed, `npx vitest run --config vitest.config.ts` 119 files / 1225 tests passed.

During my runs an Electron test run by root was in progress in a snapshot copy (`…/sketchdraw-210-native-snapshot-…`); I did not touch it.

## Limits that remain

1. **No atomic protection when attaching.** Confluence offers no "only if version N still current". A version that someone inserts between check and upload is overwritten by this run; it is not detected.
2. **Ownership without a local entry relies on the version comment.** After a new link or on a second device an attachment counts as a Sketchdraw attachment if its current version carries the note `Sketchdraw <sha256>`. Whoever sets this text by hand releases the attachment. If a tenant delivers the comment through neither of the two APIs, new linking ends in conflict until the attachment is deleted.
3. **Unclear upload without a readable note pauses permanently** until a human deletes the attachment. A content comparison by download is not built: the download path redirects to another host, and I did not want to connect that with credentials without tenant checking.
4. **Two devices with diverging diagrams** end up in a version conflict instead of overwriting each other. Identical content (e.g. after a Git pull) is adopted without upload.
5. **Writing the page text** remains as in the first report (B2): typing between the last reading and the `PUT` cannot be excluded by the API.
6. **Pauses of the server** apply per site in the running process; they are not stored across a restart. After a restart a request goes out and receives the pause again.
7. **Attachment IDs:** v1 and v2 can deliver the ID with or without `att`. Comparison is without prefix; for the data endpoint a purely numeric ID is given `att`. Unchecked on the tenant.
8. **Window gone, renderer alive:** should `did-start-navigation` fire without the page reloading, the main process has no project any more until the renderer reloads its settings; until then publication reports a visible error. Same assumption as the existing cleanup of the direct connections at the same place.
9. **Unreadable file names block the page:** if any image on the page contains an attachment name with an unknown entity, the whole page counts as not safely readable and the diagram section is not written (uploads of existing attachments continue).

## Open acceptance gaps (with root)

- Real tenant, page 164037: creation (`POST`), updating via `…/{id}/data`, form of the attachment ID, comment in v2 and v1, `Retry-After` in practice.
- Visibility of a new attachment version in the open live doc (B1 of the first report) – still unproven.
- Electron: transfer of the PNG bytes via IPC; `releaseRenderer` on real reload, crash, closing and continued life without a window on macOS; resumption in the new window.
- Git chain for real: push → auto-pull → loaded document → changed image in Confluence, with a clean and with an unsaved state (fixture `live-git-fixture.json`).
- Restart with existing link, including the case "note about a sent upload is present".
- Dark theme, height measurement of the bars and axe for the new section.
- `tests/electron/*`, `node --test tests/unit/*.test.mjs`, Python/Graphify checks: not run by me.

## Not possible in this session

`gh` and `graphify` were blocked: issue #210 not read, nothing commented, graph not queried or updated. Ledger, `docs/concerns.md`, `graphify-out/` and the Codex review files are untouched.

## Changed files of this round

Changed: `electron/main.ts`, `electron/plugin-service.ts`, `electron/preload.ts`, `src/domain/confluence-live.ts`, `src/domain/plugins.ts`, `src/renderer/App.vue`, `src/renderer/components/PluginSettings.vue`, `src/renderer/i18n/en.ts`, `src/renderer/state/confluence-live-sync.ts`, `src/renderer/state/whiteboard.ts`, `tests/ui/confluence-live.spec.ts`, `tests/unit/confluence-live-service.spec.ts`, `tests/unit/domain/confluence-live.spec.ts`, `tests/unit/renderer/confluence-live-store.spec.ts`

New: `tests/unit/renderer/confluence-live-scheduler.spec.ts`, this report.

Contract changes compared with the first round: `expectedBodyHash` is mandatory; `ConfluenceLivePublishResult.retryAt` and `ConfluenceLiveStatus.retryAt` are new; `PluginService.releaseRenderer()` and the option `now` are new; the profile format of the link has `token`, `published` with `id` and `pending`.
