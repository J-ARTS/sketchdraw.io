# B8 – correction of the Codex finding

B8 is fixed and proven by a regression that fails against the uncorrected state. The finding comes from the independent Codex review (`/tmp/sketchdraw-210-b8-alias-probe/result.json`); I found it neither in the initial review nor in the correction run. Typecheck and build have not run after this correction (blocked in the harness) and remain with Root.

**Identity:** Model according to system context `claude-fable-5-2` (Claude Agent SDK), same session. CLI version and effort level are not visible to me.

## Cause
`remember()` passed the job-owned maps `published` and `pending` by reference into `updateLiveLinks`. The copy built there by `parseConfluenceLinks` was used only for checking and discarded. The stored profile state in memory was therefore the same object as the working copy of the run.

The upload loop thus also changed the supposedly stored state after the pre-journal. The `remember()` in the `catch` then found no difference and wrote nothing. The prerequisite is an already non-empty `published` map; that is why the error did not show with first-time publications.

The aliasing already existed before my correction run. My B2 change had introduced the check, but did not adopt its result.

## Correction
`updateLiveLinks` (`electron/plugin-service.ts:752-755`) now stores the freshly built, checked copy of the parser instead of the passed objects. Persisted state and working maps are thereby separated.

Unchanged:
- token, profile and authority checks,
- the history of ownership proofs,
- atomic writing,
- the pre-journal before the first upload,
- the protection for unconfirmed uploads,
- the errors from the `update` callback (e.g. too many links), which continue to be passed through unaltered.

## Regression
New block in `tests/unit/confluence-live-service.spec.ts:927`, without a simultaneous settings change, with two previously successfully published pages and a Confluence fake without digest.

**Upload 2 is rejected before application (`:949`):**
- Upload 1 is confirmed, upload 2 gets a synthetic 403.
- Afterwards the disk holds image 1 as version 2 with a new hash, image 2 as version 1, and only image 2 is marked as sent.
- The same instance in the next run attempts only image 2; the record remains unchanged.
- After restart without a remote digest there is no blockade because of image 1 and no renewed upload of image 1.
- As soon as Confluence accepts, exactly image 2 is sent. Its earlier upload demonstrably never arrived (version unchanged), so resending is in line with the contract.
- Final state: both images version 2, no mark remaining.

**Response to upload 2 is lost (`:985`):**
- The upload arrives, the response does not. The record is the same as above.
- The run continues to stop with "bestätigt seinen Inhalt nicht" (Confluence does not confirm its content), but exclusively for the file of image 2.
- No further upload follows, also not after restart. The protection is therefore not loosened.

## Test runs

| Command | State | Result |
|---|---|---|
| `npx vitest run --config vitest.config.ts tests/unit/confluence-live-service.spec.ts -t "stops between two uploads"` | before the correction | 2 of 2 failed |
| `npx vitest run --config vitest.config.ts` with service, `plugin-service`, scheduler, image, store, domain and `i18n-coverage` specs | after the correction | 7 files, 139/139 passed |

The failure before the correction shows on disk `published` v1/v1 and `pending` for both images, with the same file names and hashes as in `result.json`.

Not executed:
- `npm run typecheck` and `npm run build` after this correction,
- hash calculation (`shasum` blocked),
- native tests, browser, tenant.

Vitest does not check types. The new assignment in the `try` with a throwing `catch` and the test code are type-checked only by review.

## Changed files
- `electron/plugin-service.ts`: only `updateLiveLinks` and the comment above it.
- `tests/unit/confluence-live-service.spec.ts`: a new `describe` block with two tests.

Otherwise nothing has been touched. The coverage of the other files from the previous run continues to apply.

## Remaining limits
- **Stored form:** The stored link state is now always the normalized form of the parser. A record without an attachment ID, which the loading path discards anyway, is therefore no longer carried along at the next write. This corresponds to the previous loading behavior.
- **Other aliasing points:** I found no further ones. `saveConfig` and `configOf` still share the link array by reference, but it is nowhere modified in place. `runLivePublish` copies the maps at the start and replaces entries only in its own copy.
- **B3/#219, B6/#220 and the #217 registration observation** remain unchanged and open.
- **Acceptance:** Native acceptance, tenant check and target-branch integration have not taken place and are not claimed.
