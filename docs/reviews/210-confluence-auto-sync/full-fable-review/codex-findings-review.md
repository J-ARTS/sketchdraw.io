# Independent assessment of the Fable overall review

Checked by Codex Root and Codex live_correction_review; no additional Fable contribution. Static check of plugin-service.ts SHA 8b509dd9b25839f682eb52af14413f91f50061ad851737cf16abee80afad3380. No new tests executed here.

- **B1 confirmed (P2):** updateLiveLinks/remember waits during file I/O; settings clone this.config before completion. The following serial saveConfig mutation replaces the links newly saved in the meantime with the old snapshot. The fix must keep links within the queue from the current profile and still let an intentional Jira uninstallation remove them.
- **B2 confirmed (P2):** parseConfluenceLinks limits published/pending to 400 each and rejects control characters in the document path; the writer has not checked this equivalently so far. Valid file paths with a line break and cumulatively 401 page IDs can block the next profile load.
- **B2 alternative rejected:** Trimming historical entries to current images only loses known attachment ID/version and thus the stricter conflict branch. Instead: equivalent write validation and capacity check before the remote POST/PUT; no silent deletion of ownership/pending proofs.
- **B4 confirmed:** runLivePublish uploads attachments before planManagedImages checks unsafe. An already read body allows pre-checking before remote writes; fresh-read/conflict protection remains necessary.
- **B5 confirmed:** finally plans only debounceMs when dirty, although failed previously set holdUntil. Document changes outside running attempts already respect the hold time. The regression must change during a blocked publish and allow no follow-up call until the hold period has elapsed.
- **B7 confirmed:** a PNG above CONFLUENCE_LIVE_MAX_IMAGE_BYTES ends in a generic message together with schema errors. A small specific validated/localized message with page and limit is appropriate; no new raster pipeline draft.
- **B3 open, #219:** #71 promised productive recovery; the new cache/authority separation must not be presented as complete recovery. File/Git has priority; controlled recovery needs its own product contract. No cache/CRDT edit in this correction run.
- **B6 open, #220:** pre-existing crash/close path recorded separately; no native crash reproduction or fix claimed. No main/handshake edit in this correction run.

## Scope / evidence

33 changed/new code and test files in the integration worktree, 22 in the original, 35 unique paths, 16 byte-identical. The original still had the old cache/quit state. Until the start of the Fable correction, product code was unchanged since Root 6/6; the only additional change backend-shell.spec.ts was checked separately 4/4.

The first Fable run ended successfully as a tool run, but with findings and explicitly partial file coverage. This is not an overall approval. A follow-up run must fully process corrections and previously unread sections; Root then re-checks the source state, tests and coverage.
