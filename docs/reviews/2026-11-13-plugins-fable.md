# Actual Claude Code sparring: plugins — 13.11.2026

Unchanged final report of the external review. Model: `claude-fable-5-2`; effort: `high`; tools: Read/Glob/Grep; no write or MCP tools. The findings are independent review results, not yet confirmed runtime reproductions. Subsequent Codex decisions and checks are in `2026-11-13-plugins-audit.md`.

---

**Review #161 / #168 / #165** – model `claude-fable-5-2`, read-only, no changes, no GitHub actions. I executed nothing: no tests, no hash comparison, and the Graphify CLI was not usable without a shell, so direct reading only. All findings come from the code path and have not been reproduced at runtime.

## Findings

**P1 – Old folder file is only checked for types and actively adopted into the app-wide profile (#161, #168)**
- **Location:** `electron/plugin-service.ts:120-136` (`parsePluginConfig`), `:427-442` (`adoptLegacyProjectConfig`).
- **Error:** Only `typeof` is checked. `git.remote`, `git.remoteUrl`, `atlassian.siteUrl`, `enabled` and `autoPush` enter the profile unchanged. The rules from `configureGit` (`:486` remote regex, `normalizeGitRemoteUrl`) do not apply on this path; your own test (`plugin-service.spec.ts:505`) treats `--upload-pack=…` as a value to be rejected.
- **Reproduction:** Unconfigured active profile (the normal case after an upgrade and for every new profile). Folder in a Git repository with `.sketchdraw-plugins.json`, containing `git.enabled/autoCommit/autoPull/autoPush: true` and `remote` as an option or a foreign URL. Opening the diagram is enough:
  1. The adoption sets `git.enabled`.
  2. The renderer then starts `watchDocument` (`whiteboard.ts:1777`).
  3. The 60-second timer (`:673`) calls `gitSync`, i.e. commit, `git pull --ff-only <remote>` and `git push <remote>` (`:659`); when saving additionally `:649`, when fetching status `:589`.
- **Consequence:** A file from a cloned or shared folder switches on Git automation without any user action. The value reaches Git as an argument (option injection, arbitrary push target URL, i.e. outflow of the repository). The setting then applies permanently to every further folder.
- **Fix:**
  - Check values on load with the same normalizers as in `configure*`, otherwise `invalid-data`.
  - Always adopt old files with `enabled: false` and report this in the dialog.
  - Pass remotes behind `--end-of-options` or check them against `git remote`.
- **Test:** Old file with `remote: '--upload-pack=x'` or a URL; expected is a configuration problem, and the `runGit` mock never sees the value.

**P2 – Second app instance silently overwrites profiles (#161, #168)**
- **Location:** `plugin-service.ts:299-316` (`mutateStore`).
- **Error:** The complete state in memory is always written, without comparison with the file. There is no `requestSingleInstanceLock` in the repository.
- **Reproduction:** Start two instances (under Windows/Linux presumably already through a `sketchdraw://` link while the app is running). In A create a profile with a token, in B save any plugin setting. A's profile is then missing from `plugins.json`.
- **Consequence:** Exactly the loss that #161 is meant to exclude, only via a stale state instead of a parse error.
- **Fix:** Before writing, compare mtime/hash with the loaded state; on deviation re-read and remain locked.

**P2 – A real write error is no longer tested (#161)**
- **Location:** `tests/unit/plugin-service.spec.ts:435-448`.
- **Error:** The test uses `configPath` as a directory. Since #161 this is a read error and ends in the lock; `rejects.toThrow()` without text passes anyway.
- **Remains untested:** Loading succeeds, `writeFile`/`rename` fails. In `configureGit`, `git init` and `remote set-url` have already run (`:499-509`) before saving fails.
- **Test:** After successful load, `mkdir(configPath)`, then save. Expected: rejection, snapshot unchanged, no `*.tmp` left behind. Decide the Git order deliberately or document it.

**P3 – Recovery only by restart, and invisible outside the dialogs (#161)**
- **Location:** `plugin-service.ts:254` (load result cached permanently), `:257-261` (texts).
- A temporary read error (e.g. `EBUSY` from a virus scanner) locks the whole session; `spec:297-311` fixes this behavior in place.
- With `unsupported-version`, the text recommends "repair" instead of an app update; setting the file aside costs all profiles and tokens.
- In the locked state all plugins run silently with default values (autosync off). A notice appears only in the two dialogs.
- **Fix:** "Reload" in the dialog (read only), a separate text per problem type, a one-time notice at startup.

**P3 – Renderer discards the result of a profile switch without comparison (#168)**
- **Location:** `src/renderer/state/whiteboard.ts:143`.
- **Reproduction:** A profile switch is running; meanwhile "New". `getSettings(null)` still returns the old profile, the switch then takes effect in the service, but the renderer ignores it. The menu shows the old profile, and selecting the old profile returns without a call (`:1783`).
- **Consequence:** Heals at the next refresh (plugin dialog, save); `ProfileDialog` does not reload when opened. `plugin-store.spec.ts:246-256` checks only the missing message.
- **Fix:** In the abort branch, `void store.refreshPluginSettings()`.

**P3 – Smaller points**
- **Races in the service (#168):** `saveConfig` replaces Git and Jira together from the caller's state (`:319-322`). The "unconfigured" check of the adoption lies outside the write queue (`:439-440`). `deleteProfile` determines `wasActive` before the queue (`:395`). Practically unreachable through the UI because of `pluginBusy`; checks belong in the mutation callback.
- **Translation (#161):** The new problem texts have no entry in `en.ts`; `tm()` shows them in German in the English UI.
- **Silent adoption (#161):** If saving the adopted folder file fails, this is swallowed (`:440`).

**No findings:**
- **#161:** Separation of missing/read error/JSON/version/data; lock of all write paths before Git (`:482`, `:301`); original and `.unreadable` remain untouched; there is no write path to the folder file; file contents do not reach the snapshot; UI locks in both dialogs.
- **#168:** Tokens do not appear in the snapshot; the token binding to the remote URL holds; a profile switch calls only read-only Git; guest and unsaved documents trigger nothing (`whiteboard.ts:132-134`, service `:528`).

## Overall assessment

| Ticket | Assessment | Reason |
| --- | --- | --- |
| #161 | not ready to close | P1 concerns the schema check itself, plus the two P2 items. No commit, UI/Electron outstanding, ticket still at "Planned" without evidence. |
| #168 | criteria met per code and tests, do not close | The adoption of old folder files (P1) is part of this contract and belongs with the multi-instance finding into `docs/concerns.md`. I could not check CI on `main`; ticket text and checkboxes are outdated. |
| #165 | technically met, not ready to close | The Atlassian release is not documented (`THIRD_PARTY_ICONS.md:59`); the trademark note in `LICENSE:148-150` is not a permission. |

Technically checked for #165: loader, letter fallback, white tile, unit and UI tests in both themes, `LICENSE:135-153`, `electron-builder.json:16`, CSP allows `data:`.

## Remaining verification gaps

- **`git.svg` unconfirmed:** The file has `viewBox 0 0 78 78` and a rotated, constructed path. As far as I recall, the official file has `0 0 92 92` with a clip path; that is a suspicion, not evidence. The hashes in `THIRD_PARTY_ICONS.md` are abbreviated. Check: `curl -fsSL https://git-scm.com/images/logos/downloads/Git-Icon-1788C.svg | shasum -a 256` against the local file. If it differs, "used unmodified" in `LICENSE` is not correct.
- **Attribution:** `LICENSE` is only in `app.asar`, with no visible place in the app. No test secures the entry in `files` or the notices section; unchecked in the built installer.
- **Logos in the package:** The UI test runs against the dev server; in the production build and in Electron the logos are untested.
- **Missing tests:** Old folder file with a read error; retention of `credentialRemoteUrl` during adoption; locked "Install" button.
- **Open as noted in the ticket:** Secure storage under Windows/Linux, real Git/Jira servers.
