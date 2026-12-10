# Independent final review of the Fable corrections

Codex, 2026-11-16. Scope: B1/B2/B4/B5/B7 of the Fable overall review, final B8 correction and documented review/check coverage. Working tree `codex/210-confluence-integration`; no product changes by this review. The original desktop working tree was not updated here.

**Result:** The six delimited findings are correctly fixed in the checked source state. No further material finding in the narrow correction diff. B8 was independently reproduced before the correction and then successfully re-checked afterward with the same isolated case sequence. This is not a native, tenant or target-branch integration acceptance.

## Sources and regressions

| Finding | Independent assessment at the final state |
|---|---|
| B1 | `electron/plugin-service.ts:563`: `saveConfig` takes links from the current profile only inside the serialized mutation; the settings snapshot created in advance no longer carries them back. Runtime configuration is read from the stored active profile. Jira uninstall explicitly removes links, Git uninstall retains them (`:772`). The tests read from service spec `:1028` onward hold the actual file renaming, let four settings operations compete, and check file, next publication and restart. Pending phase checked separately. |
| B2 | Shared parser in `updateLiveLinks` (`:746`), path check before Confluence access (`:1104`), capacity reservation before any remote request (`:1285`). Historical ownership evidence is retained. Tests from `:1125` check 400/401, unchanged file and zero requests on rejection, readability after restart, returning page with a foreign follow-up version, and problematic paths. No uncontrolled truncation of the history. |
| B4 | Page plan and size check take place before attachment queries and uploads (`:1291`); re-reading and conflict check directly before the page PUT remain. Tests `:1228`/`:1250` check unsafe markup and size overrun without upload and successful continuation after repair. |
| B5 | `src/renderer/state/confluence-live-sync.ts:189`: even a change that arrived during the running attempt afterward takes `holdUntil` into account. Only the explicitly requested follow-up run may bypass this local error hold time; `schedule()` still enforces the server pause. Fake-clock tests from scheduler spec `:103` check hold time, newest content, manual follow-up run, normal success case and Retry-After. No further material finding. |
| B7 | Size rejection before queue/remote access names the affected page and 10 MiB (`plugin-service.ts:1163`). Control characters are cleaned, missing name is replaced by page position. Test `:1265` checks limit+1, no requests even for matching other images, and success exactly at the limit. The three new translations in `en.ts:882` match the existing dynamic `tm` contract. |
| B8 | `updateLiveLinks` stores the newly built parser objects; job maps and stored state are separated. Callback errors remain outside the parser catch. New tests from `:927` cover both the rejected second upload and an actually applied upload with lost response. Own final probe: after a partial failure file = memory v2/v1, pending only image 2; restart without remote digest transmits only image 2, afterward v2/v2 and pending empty. |

B1/B2/B4/B7 were first checked on the frozen pre-B8 service `87caa6ee…`. The final diff against `91b4310…` changes exclusively `updateLiveLinks` and the explanatory comment; the other corrections remain. The B8 re-check closes the alias gap found in the process, without loosening the ownership/uncertainty barriers.

## Checks actually evidenced

From the tool results, not only from Fable's closing claim:

- `correction-events.jsonl:360`: 57/57 targeted tests.
- `:370`: 8 expected failures / 49 successes under temporary mutations; among them the new B1/B5 regressions.
- `:391`: after reversal 137/137 in seven specs, 6.19 s.
- `:404`: successful non-chained production build with completed renderer, Electron and MCP steps.
- `:395`: typecheck call without error output. However, the command piped to `tail` without a separately preserved typecheck exit code; this old evidence alone is not stated here as an independently confirmed typecheck exit 0. Root re-runs the check on the final state.
- `b8-events.jsonl:62`: the two new B8 tests failed before the fix; `:81`: final 139/139 in seven specs, 6.19 s.
- Own isolated B8 probe before/after fix: historical defect reproduction and final health expectation, each with exact source/harness hashes. No further test suite run by this reviewer.

B8 artifacts are archived under `b8-independent-before/` and `b8-independent-after/`: each only harness, result, manifest and review. Third-party libraries, bundle and temporary profile/test data were not added to the repository. The historical reproduction was not overwritten.

## Review coverage and necessary clarification

Starting manifest: 33 changed source/test files in the integration working tree, 22 in the original. Fable's remaining reading and comparisons supplement the initial review. Across both event streams there is a successful read/diff proof for all 33 integration files. **No concretely unread change hunks identified; a full reading of every unchanged line of all files is not claimed.**

Two previously unclear areas were clarified by actual successful tool outputs:

- `events.jsonl:183`: complete outsourced diff output (488/488 lines), contains all four persistence hunks.
- `events.jsonl:272`: complete outsourced UI diff output (348/348 lines), also contains the PluginSettings hunks at 325–346 and 358–365 including the complete live CSS line. The first short Bash previews were not the only reading.

Thus no change review is missing for these two areas. The wording in the Fable correction report "read completely as a file" is nevertheless too strong for `persistence.ts` and `PluginSettings.vue`: unchanged remaining lines are not fully covered by the read proofs.

The claimed complete machine comparison of all 64 original `en.ts` additions is **not evidenced**: comparison commands in `correction-events.jsonl:446/453` were rejected (`:448/455`), and the later successful search proof (`:473`) comprises seven hits. It follows that no evidenced lost translation entry exists; but the completeness claim must be made more precise or supplemented with a successful complete comparison. This comparison is to be distinguished from the evidenced reading of the current change hunks.

The 16 hash-identical original/integration files apply only to the starting manifest. Of these, four were changed in the correction run (service, scheduler, both associated specs); `en.ts` was already different beforehand. The historical number must not be stated as today's equality. Changes in the original do not yet contain the corrections.

## Status and limits

Final hashes:

- Service: `91b4310efad6c074dcc9cd29565395005eb5fe169f20ae60b356ff360a59a2c4`
- Scheduler: `d8ff6e0ecf8f8d5c14eba576583134d3f22ee7cdef8ca83435fea443ed8a3688`
- `en.ts`: `f7f690b6be8ebb8482b83684fcfb9d035d39fc6a38cc9d54305d399b47e000ef`
- Service spec: `98c92a13c4e8a22397fba5063b78486baf7c04bfbd3c13c1d95c4e787c9ff6b4`
- Scheduler spec: `dcdbfd35b82c1f25421e3c2a0db11648c3c7218df51565cb2da23ce3807e0655`

The own B8 probe had 22 bundled product sources; all before/after hashes are equal. Authoritative details: `b8-independent-after/manifest.json` and `review.md`.

No complete unit/UI/Storybook/native suite by this reviewer; no tenant use, no integration or publication. Root's new native check runs separately and is not anticipated here. B3/#219 and B6/#220 remain open outside this correction; the separate #217 registration observation is likewise not resolved by this review. Complete reading of changes is neither freedom from errors nor an end-to-end acceptance.
