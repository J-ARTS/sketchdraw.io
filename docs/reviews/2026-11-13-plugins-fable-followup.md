# Limited Fable follow-up review: plugins — 13.11.2026

Unchanged original report, actual model `claude-fable-5-2`, `high`, read-only. The two findings were subsequently corrected; resolution in the audit report.

---

Follow-up review only read, nothing executed. I could not invoke graphify with the Read tool. One P1 and one P2 remain, both in the corrections themselves.

## Remaining findings

**P1 – The loader is stricter than the writer: a store written by the app itself locks all profiles after restart** (`electron/plugin-service.ts:141` against `:548`)

- **Cause:** `configureGit` takes over `credentialRemoteUrl` unchecked from `git remote get-url` (line 548). On loading, the same value passes through `normalizeGitRemoteUrl` (line 141).
- **Failure case:** Token mode, no remote URL field, existing repository with `https://user@bitbucket.org/team/repo.git` (Bitbucket's standard clone URL) or `http://gitlab.intern/...`. Saving succeeds; the variant with user name even works at runtime.
- **Impact:** At the next start the loader throws, the entire store counts as `invalid-data`, and all profiles appear as default and are locked until someone repairs the JSON by hand. This also affects stores that already exist with such values.
- **Correction:** Check the detected URL in line 548 with the same function and, on violation, do not bind it or reject it before saving. In line 141, check `credentialRemoteUrl` only as a bounded string, since it is a pure comparison key.
- **Regression test:** `runGit` returns `https://user@host/repo.git`, configure, new service instance loads without `configurationIssue`.

**P2 – The pre-check in `configureGit` runs outside the `storeQueue` and can trigger a wrong, sticky `external-change` lock** (`:527`, `:295-304`)

- **Failure case:** The pre-check reads the file while its own `mutateStore` is running (legacy takeover when opening a document, profile switch, double trigger). It reads the old content before the rename and compares only after line 353 with the new `storeRevision`.
- **Impact:** The instance reports "changed outside this app instance" and stays locked until restart, although only it wrote. The window is small (milliseconds), there is no data loss.
- **Correction:** Queue the pre-check as its own step in the queue and reassign `this.storeQueue` in the process. A mere `.then` on the current end is not enough, because a subsequent mutator would otherwise start in parallel.

**Two notes below P2:**
- Every temporary read error in `assertStoreCurrent` (`:300`, e.g. EBUSY/EPERM under Windows) is permanently reported as `read-error` with the advice "repair the file".
- If a published version wrote a store with a different version number at the same path, this now leads to a lock instead of the previous silent replacement. Root should compare this with v0.1.1; I have not researched it.

## Acceptance per corrected finding

- **Limits on loading (v2/v3):** accepted, except for P1. Options remote, URL as remote name and unsafe Atlassian URLs are rejected. All other fields are identical to `configureGit`/`configureAtlassian`, also after uninstallation, so I see no further self-lock there.
- **No overwriting of defective or future stores (#161):** accepted. The `.unreadable` copy is dropped, ENOENT and read errors are separated, `activeProfileId` is checked strictly, the lock applies before Git side effects. `selectProfile`/`deleteProfile` throw before `adoptActiveProfile`, so no divergence arises in memory.
- **Legacy message (#168):** accepted. `legacyIssue` is set only after the generation check, cleared on project and profile changes, and does not block. The automatic takeover of valid files remains unchanged according to the decision and was not re-evaluated.
- **Optimistic comparison (#181) in `mutateStore`:** accepted. The check happens before the mutation and before the rename; the revision is advanced only after a successful rename; the temporary file is removed in all paths. The residual race between check and rename is accepted as a documented limit.
- **Tests for #181 and rename errors:** logically consistent. The rename error now really occurs after successful loading; temporary cleanup and missing target file are checked. The P2 case is not covered.
- **English message:** accepted. All five reasons and four recovery texts match the keys in `en.ts` character for character. Only the combination `unsupported-version` is tested end to end.
- **Renderer test:** internally plausible (last call `getSettings(null)`, empty `projectFolder`). The fix itself is not in the diff and is therefore not accepted.
