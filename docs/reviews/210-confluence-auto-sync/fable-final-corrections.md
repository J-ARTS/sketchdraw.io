# #210 Confluence Live Sync – final corrections (Claude Code)

- Ticket: #210; response to `codex-correction-review.md`, `correction-backend-probes.json`, `correction-fingerprint-probes.json`.
- Executing tool / model: Claude Code (Claude Agent SDK), `claude-fable-5-2`. No subagents. Run ID: not assigned to me.
- State: locally on `codex/210-confluence-live-sync`, not committed. Time / tokens / costs: not measured.
- Status: both findings fixed and checked locally with unit tests. No tenant, no Electron, no operation of the user's app. Earlier corrections remain unchanged.

## CF-210-10 (P1): aborted job deleted the stored state

**Cause confirmed.** `runLivePublish` began with empty `published`/`pending`, checked the authority and only then took over the stored state. If the first check failed (waiting, outdated job), `remember()` in the `catch` wrote the empty maps into the still existing link.

**Correction** (`electron/plugin-service.ts`, `runLivePublish`): A job knows its state only once it has taken over the stored state of the link (`started`). Before that `remember()` writes nothing – the check sits in `remember()` itself, not only in the `catch`, so that no path can save a state that was not loaded.

What the review explicitly required is retained: a job that has really started and then loses its authority continues to store what it knows for certain (confirmed uploads) and what was sent but not answered. There is no premature `return` that would lose a real upload note.

Regressions in `tests/unit/confluence-live-service.spec.ts`, group "the stored record of a link when publications are cancelled", all against a profile file on disk:

| Test | What it records |
| --- | --- |
| keeps the known attachments … | The sequence from the review: known attachment, running + waiting job, settings saved again, both `cancelled`, no write request, entry on disk unchanged. Then 19 foreign versions with a recognized Sketchdraw note: next attempt is a conflict, **0 POST**, here and after restart; the foreign version remains the last. |
| keeps the note about an unconfirmed upload … | The same with a note about an unconfirmed upload, for three kinds of loss of authority (settings saved, window gone and recreated, A→B→A). `published` and `pending` unchanged; afterwards still visible pause, 0 POST, also after restart. |
| records what a publication really did … | Job uploads image 1 (confirmed), loses the authority while upload 2 is in transit. Stored: image 1 as known, image 2 as sent. The next run clarifies image 2 against Confluence and uploads nothing twice. |
| writes nothing for a publication that is cancelled before it starts … | Four waiting jobs, window goes away: all `cancelled`, profile file byte-identical. |

Counter-check: with the check temporarily switched off, exactly these four tests fail (`published: undefined` on disk); afterwards reverted and green again.

## CF-210-11 (P2): visible changes without automatic publication

**Cause confirmed.** The fingerprint in `whiteboard.ts` contained only title, pages, elements, and of images only ID, type and length. Icon definitions of the component sets and the content of equally long images were missing.

**Correction** (`src/renderer/state/whiteboard.ts`): The whole document now counts except tasks and comments – so also component sets with their icons and the document metadata. The exclusion list is deliberately the short side: a future field is tracked until it is explicitly excluded. Embedded images count by their content; they are compared directly with the last seen state instead of being copied into a text.

Regressions in `tests/unit/renderer/confluence-live-store.spec.ts`, real store, real code parser, real SVG export; bridge and rasterization are stubs:

| Test | What it records |
| --- | --- |
| publishes on its own when only the icon of a used component changes through the code view | Linked and transferred; valid code replacement in which only `iconSvg` changes from red to blue (elements identical). Without `syncConfluenceLive()` a further publication follows with a different hash; the rendered image contains blue, not red. |
| publishes on its own when a used image is replaced by another one of exactly the same size | Two real 1×1 PNGs of equal data-URL length; code replacement swaps only the data. Second publication automatic, different hash, new image in the export. |
| still does not publish when a code replacement changes only tasks and comments | Code replacement adds only a task and a comment: no publication, no new rasterization. The existing task test remains in addition. |

Counter-check: with the old fingerprint, the first two tests fail (counter stays put), the third passes; afterwards reverted.

As in the review: this demonstrates the missing automatic publication after a local replacement. I do not derive a Git-specific statement from it; the Git path triggers a publication anyway via reloading.

## Checks

Environment: macOS (Darwin 23.6), Node 22.16, Vitest 5.0.5, Playwright 1.64.1.

| Check | Command | Result |
| --- | --- | --- |
| Type check (4 projects) | `npm run typecheck` | passed |
| Entire unit suite | `npx vitest run --config vitest.config.ts` | passed: 119 files, 1232 tests |
| The five files for #210 | `npx vitest run tests/unit/domain/confluence-live.spec.ts tests/unit/confluence-live-service.spec.ts tests/unit/renderer/confluence-live-image.spec.ts tests/unit/renderer/confluence-live-store.spec.ts tests/unit/renderer/confluence-live-scheduler.spec.ts` | passed: 81 tests (14 + 39 + 3 + 21 + 4) |
| Counter-check CF-210-10 | check in `remember()` temporarily switched off | 4 new tests red; reverted, green |
| Counter-check CF-210-11 | old fingerprint temporarily reinstated | 2 new tests red; reverted, green |
| UI, focused | `npm run test:ui -- tests/ui/confluence-live.spec.ts` | passed: 1 test |

I did not repeat the complete UI suite: this round changes no component, only the store fingerprint and the service. The focused UI test ran because it runs the changed store in the browser.

Not run: Electron (`tests/electron/confluence-live.spec.ts` and `confluence-fixture.ts` belong to Root and are untouched), tenant, `node --test tests/unit/*.test.mjs`, Python/Graphify checks.

## Limits that remain

1. **Overhead of the fingerprint.** Per document snapshot with an active link: one `JSON.stringify` of the document without image data, tasks and comments, plus a content comparison of the images. Large imported component sets are included in the text. I have not measured this.
2. **Unused data triggers a rendering.** A changed but nowhere used icon or image and changed document metadata start a rendering. Publication nevertheless occurs only if an image hash changes.
3. **Notes about never-sent uploads.** If a job loses the authority between saving the notes and the first upload, notes remain for uploads that never left. The next run sees the unchanged version and clears them; in the meantime a note stands in the profile that corresponds to nothing sent.
4. All limits from `fable-corrections.md` continue to apply, in particular: no atomic protection on attachments, ownership without a local entry via the version comment, permanent pause on unclear upload without a readable note.

## Open acceptance (with Root)

Unchanged relative to `fable-corrections.md`: independent probes against the final state, native run with the synthetic HTTP fixture, real Git chain, tenant acceptance on page 164037, and the question whether an open Live Doc shows a new attachment version without a page change. The native fixture does not prove the latter.

## Not possible in this session

`gh` and `graphify` were blocked: issue #210 not read, nothing commented, graph not queried. Ledger, `docs/concerns.md`, `graphify-out/`, the Codex review files and the two native test files are untouched. No commits.

## Changed files of this round

- `electron/plugin-service.ts` – `runLivePublish`: `started`, check in `remember()`.
- `src/renderer/state/whiteboard.ts` – fingerprint (`liveSee`, `liveLooksDifferent`) replaces `liveFingerprintOf`.
- `tests/unit/confluence-live-service.spec.ts` – 4 new tests.
- `tests/unit/renderer/confluence-live-store.spec.ts` – 3 new tests.
- this report.
