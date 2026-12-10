# #217: MCP access after automatic Git takeover

Status: 2026-11-16T08:37:05.479993+00:00. Actual reviewer: OpenAI Codex, subagent `live_correction_review`. Read-only diagnosis before start registered in #210 comment 6911345713; archiving/coordination in comment 6911436582. No Fable contribution to this diagnosis. The separate [error #217](https://github.com/J-ARTS/de.sketchdraw.io/issues/217) was checked read-only against GitHub: open/planned, no product correction.

## Confirmed observations

- Before the Git takeover the MCP title change succeeded on 2026-11-16T07:54:31.253Z. After automatic takeover of the same document ID onto fixture commit `6aa1e14df8f67115e9fe577ca0613f5cde676fa7`, the same official stdio adapter reported around 08:20 and again at 08:23:57 UTC `ACCESS_DENIED: Sketchdraw Desktop has no open local document`. The second answer is archived in `tenant-after-git-mcp-read.json`; the first time comes from Root's observation.
- Root used the official client/StdioTransport with Node, `args: ['dist-mcp/server.cjs']`, cwd of the integration worktree and `stderr: 'pipe'`; no explicit runtime path or endpoint was passed.
- Only `lstat` confirmed at **2026-11-16T08:31:17.877783Z**: default file `/Users/jeremyteichmann/Library/Application Support/io.sketchdraw.de/agent-runtime/active-v1.json` does not exist (`ENOENT`). No runtime contents, credentials or process environments were read. Root confirmed no restart until then and the still running process PID 99302 (process evidence 08:30:51 UTC). The later file metadata does not prove the current process identity beyond a possible subsequent restart.
- The Git/Confluence live test is independently successful: Root pushed at 08:19:24.631840Z exclusively to the local bare remote; the app took over the commit automatically and cleanly. Both changed diagram images and the readable decision blocks appeared in the original LiveDoc tab without reload, manual app pull or Confluence sync. Plugin status: last transferred 09:20 local time. Evidence: `tenant-git-push.json`, `tenant-git-pull-confirmed.json`, `tenant-git-update-page1.png`, `tenant-git-update-page2.png`, `tenant-git-readable-decisions.png`, current `tenant-live-checkpoint.json`.

## Proven source chain and remaining uncertainty

1. `src/mcp/client.ts:27–30`: The concrete error message arises when the runtime document is missing, without endpoint fallback, **before** socket authentication and document request. It does not prove that the app has not opened a document. `electron/agent-access/runtime-access.ts:59–70` delivers the decisive missing value only on ENOENT; invalid/private files yield other error texts.
2. `src/renderer/state/whiteboard.ts:2197–2200`: `acceptExternalDocument` calls `install`. `install` replaces the authority and notifies the authority listeners (`:910–935`).
3. `src/renderer/design-system/pages/WorkspacePage.vue:88–101`: The old agent session is ended, a new one created with the new authority. A rejection of `session.ready` is handled silently by clearing the reference. No automatic retry or visible diagnostic state is implemented there.
4. `src/agent-access/renderer-session.ts:13–45`: per attach a new session epoch; control/request listeners are set before registration. On registration failure the new session is disposed and deregistered.
5. `electron/agent-access/electron-bridge.ts:69–101`: Main serializes register/unregister, removes the existing runtime file before the new session/grant handshake and writes the new file only afterward. An error between removal and successful writing is a **plausible** explanation for a permanently missing discovery file. Which step actually failed here is not proven without the registration-error/lifecycle event. The existing serialization and epoch check prove no deregistration race; such a race is not claimed as cause.
6. `electron/agent-access/runtime-access.ts:37–50`: path depends on an explicit override or the user directory, not on Electron userData, Git project folder or plugin profile. The profile path in `electron/main.ts:623` concerns `plugins.json`; plugin profile switches do not change the MCP path selection.

**Result:** Actually missing local discovery file with repeatedly failed access; no proven merely temporary state. The connection to the preceding Git takeover is a confirmed observation sequence, not a deterministically proven cause. Error diagnosis and safe recovery remain #217. The general annotation wrapping remains separate in #215.

## Regression recommendation (not executed)

- Supplement the existing native Git auto-pull test with real official MCP read/write access before and after the automatic takeover of **the same document ID**. The new authority/connection must be reachable, old permissions must become invalid; no manual reopening as a hidden prerequisite.
- Inject the registration/grant/runtime write error in a targeted way, check the secret-free diagnosis and safe re-login. A delayed deregistration of an old session may not remove a current runtime file; no recovery for P2P guests/foreign documents.
- Coverage limit: `tests/unit/mcp/renderer-session.spec.ts:15–58` uses a substitute bridge and a domain controller; the native product agent test checks a new document identifier and restart, but no Git change of the same ID. `tests/electron/confluence-live.spec.ts:261–285` confirms real pull and image transfer, but does not query MCP afterward. Existing PASS results are not retroactively changed by this.

## Checked source state

Managed worktree `codex/210-confluence-integration`, basis `c572671f1ba17adf957fe4eff1e53457a4c20fc6`, still local uncommitted changes. The four agent/runtime source files below have no changes compared to HEAD. Hashes of the read-only checked files:

| File | SHA256 |
| --- | --- |
| `src/agent-access/renderer-session.ts` | `1b9f18add79f28467d7cfa5e3bec57334219f45175c9f4093547b0f76fcd76db` |
| `electron/agent-access/electron-bridge.ts` | `789e26240025e47049fae2eb2d045d4637d323daef2fb4bf6d45d26141ba7590` |
| `electron/agent-access/runtime-access.ts` | `a986460893c11d3230a509a40e39c579078773f6336e4ec54d55ce35f4bb57d1` |
| `src/mcp/client.ts` | `248944b157cba3d55bef867ca239beb2e20a85c16b25d23e6537ef23a6088c1b` |
| `src/renderer/design-system/pages/WorkspacePage.vue` | `cfdfb294fbdec5e8b3b70a22121e39d22d3f30be7e414d71c47609caa3825d60` |
| `src/renderer/state/whiteboard.ts` | `4dbba88658312bd9257fbc26a8dfa3da5fece3fe40776f21b47a4acc9f05b19a` |

No new automated tests, no product, UI, tenant, GitHub, commit/push/merge action in this delegation. Archiving writes only this report, the copied error evidence, ledger/task and serial ledger-graph projections. No restart yet: CUA quit attempts ineffective, afterward `noWindowsAvailable`; Root's user question about regular quitting is open. After confirmed quitting, continue with Root restart check including MCP login. Tenant conflict check and target-branch integration remain open. Time/token/cost measurements of this Codex diagnosis are unknown and remain zero.

Supplementary Root process evidence 08:36:34 UTC: PID 99302 and helpers 99303/99304/99305 still active; no restart yet and no user answer on regular quitting. This later evidence does not change the metadata observation already collected.
