# Conclusion of the Fable sparring and the live acceptance

Status: 16.11.2026, 12:39 UTC. Coordination and independent acceptance: OpenAI Codex. Actual external review partner and correction implementer: Claude Code CLI 2.1.323, `claude-fable-5-2`, effort high, session `5aa92638-1d2c-4ecc-b644-a106b55ff379`.

## Result and checked scope

All change hunks of the 33 code/test entries in the integration worktree and of the 22 entries in the original checkout were reconciled with Fable. Identical contents were assigned via hashes; these are not 55 mutually independent files. In the integration state 17 files were read completely and 16 by their change hunks. Unchanged areas of these 16 files are not stated as checked. The older original checkout remained unchanged and does not contain the new corrections.

Fable's closing report corrects earlier overly broad statements about full reading and the translation proof. The AST comparison of the 64 existing translations comes from Codex; Fable subsequently read all comparison entries and the affected source section. See `fable-final-review.md`, `source-manifest-final.json` and `original-translations-comparison.json`.

Six findings are fixed and re-checked in the integration worktree:

- B1: Configuration changes retain the currently stored live-link history.
- B2: Stored links go through the same validation as read links; publication takes into account the capacity for confirmed and pending uploads. No automatic history deletion.
- B4: Unsafe or oversized Confluence page contents are rejected before the upload; later conflict checks remain.
- B5: Changes during a failed publication do not bypass the error hold time. Explicit synchronization may bypass this hold time, but never Retry-After.
- B7: PNGs over 10 MiB receive a concrete localized error message with page name and limit.
- B8: Persisted link states are separated from mutable upload states. An already confirmed first upload remains confirmed on disk if the second upload fails.

The independent B8 probe failed before the correction and passed afterward. A truly unclear second upload remains protected. Evidence: `codex-correction-review.md`, `b8-independent-before/`, `b8-independent-after/` and Fable's correction reports.

## Checks

- Fable: 139 of 139 focused unit tests in seven files passed; two new B8 regressions were red before the correction.
- Codex Root: independent type check and build each exit 0 at the final state.
- Native Electron check: overall run 5 of 6 passed. The first test was interrupted during initial drawing by a pointer-capture loss before Confluence/Git was set up. Its targeted repetition passed completely, without source/test change or weakened check. All six scenarios therefore have a passed proof across 5+1 runs; there was no single error-free 6/6 overall run at the final state.
- All 447 recorded source/test files remained unchanged during the Root checks.
- Final local macOS arm64 package successfully built and opened. No release or Windows/Linux acceptance.

Evidence: `root-final-verification.json`, `root-final-native-summary.json`, `root-final-native-repeat-run.json`, `root-final-source-before.json`, `root-final-source-after.json` and `final-package-result.json`.

## Actual live acceptance

The target was exclusively the existing Confluence Live Doc [Architektur, page 164037](https://j-art.atlassian.net/wiki/spaces/~5b63fda9e288ee2d9b4bc60a/pages/164037/Architektur), served via SketchDraw's Atlassian plugin. The AWS Bedrock/AgentCore reference has two diagram pages. No AWS deployment and no substitute page were created.

Earlier evidence confirms automatic local changes and automatic takeover of the local Git test commit `6aa1e14df8f67115e9fe577ca0613f5cde676fa7` with changed images of both pages in the open Live Doc. No public Git push was executed.

In the packaged #218 build, ASAR `de7f5688991f3c058bd01464ba1731ef4411cc13709ad892ab59142f74fc9998`, the link remained after restart. A new official MCP read/write access was unambiguously assigned to this process via process/socket metadata. The title change appeared automatically in the existing Live Doc and is documented in a browser image. Afterward Cmd+S and Cmd+Q worked; process 33132 ended without signal or force quit. See `docs/reviews/218-native-quit/tenant-restart-edit.json`, `tenant-restart-live-observation.json`, `tenant-restart-live-page1.png` and `tenant-normal-quit.json`.

The final build including the six corrections is open: `/private/tmp/sketchdraw-210-fable-final-build/mac-arm64/Sketchdraw.app`, observed process 55685, ASAR `11fd4f322bbcc02cfd802c70b8e8967cfe01ae402425addc6f4ec247ef7f372c`. The title was reset to "AWS Bedrock & AgentCore · Live-Architektur" and saved. The actual plugin UI shows the existing link and successful automatic transfer at 13:30 CET, without re-linking or manual synchronization. The Chrome recording of this last step was white; for this final build no additional browser image or actual quit acceptance is claimed. Evidence: `final-live-observation.json`.

## Open limits and continuation

- Changes are local, uncommitted and not integrated into the target branch: branch `codex/210-confluence-integration`, basis `c572671f1ba17adf957fe4eff1e53457a4c20fc6`. Final `electron/plugin-service.ts` SHA256: `91b4310efad6c074dcc9cd29565395005eb5fe169f20ae60b356ff360a59a2c4`.
- #208: the special layout content and the controlled external live doc/two-device conflict are not live-accepted. The residual window before the page PUT is not a proven atomic conflict lock.
- #217: general visibility and safe recovery of injected registration errors remain open.
- #219: explicit recovery surface; #220: closing on renderer crash; #221: concurrent general plugin setting changes. These separate follow-up tasks are not implemented. #220/#221 are initially static findings, not claimed native reproductions.
- Removing Jira removes the live links according to the explicit configuration contract; the remaining UX question is named in the Fable report.
- The protected Graphify source refresh was run exactly once more and refused 222 dropped non-ledger nodes. The previous graph remained byte-identical; no force and no further attempt. The ledger links are updated and checked separately; the source graph is not reported as freshly regenerated.

GitHub remains authoritative. #208/#210/#218 are open with `status: review`; #217 remains open with `status: in-progress`. The next integration step is the transfer of the checked local state into the target branch; missing acceptance/functional points remain in their issues. Without met closure conditions no tickets were closed.

Confirmed closing comments: [#208](https://github.com/J-ARTS/de.sketchdraw.io/issues/208#issuecomment-6916612671), [#210](https://github.com/J-ARTS/de.sketchdraw.io/issues/210#issuecomment-6916613185), [#217](https://github.com/J-ARTS/de.sketchdraw.io/issues/217#issuecomment-6916613603), [#218](https://github.com/J-ARTS/de.sketchdraw.io/issues/218#issuecomment-6916613998).
