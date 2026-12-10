# Actual Claude Code Fable 5.2 / high review

Session: `2a9cc72f-5168-475f-a7ef-15c121774535`. Read-only review; no tests or implementation by this run. Repository changed during reading, as disclosed in the original response. Two graphify Bash calls were denied by the run's Read/Grep/Glob-only tool permission; direct source review completed. This is a tool-scope restriction, not a user approval request.

# Sparring #160 (follow-up to #144) – plugin marketplace, read-only

Nothing edited, no tests, no Git/GitHub. The `graphify` call was not approved in this session; I read directly. The main cause (H1) is a hypothesis that only a real Electron run can confirm.

**Caution, moving target:** During the review, `electron/plugin-service.ts`, `main.ts`, `preload.ts`, `src/domain/plugins.ts`, `whiteboard.ts` and two test files were changed in parallel (mtime 22:10–22:12). Lines in these files are snapshots. `PluginSettings.vue` and `App.vue` were unchanged; their line references are stable.

## 1. Why plugins cannot be configured

**High**

- **H1 (hypothesis, strongest candidate):** `PluginSettings.vue:180` and `:195` pass the Vue drafts `git`/`atlassian` (reactive proxies) directly to the store. The store forwards them unchanged to `bridge.plugins.configureGit/configureAtlassian` (`whiteboard.ts` ~1702/1708, `preload.ts:257-258`). Under `contextIsolation` + `sandbox` (`main.ts:425-426`, Electron 44.9), `contextBridge` rejects proxies, to my recollection, with "An object could not be cloned".
  - Installing works because only a string is passed there. That matches exactly "installed, but not configurable".
  - No test covers it: `tests/ui/plugins.spec.ts:35-53` uses a fake bridge and never clicks "save"; `tests/electron/desktop.spec.ts:74` only checks the keys of the bridge.
  - Repro: real app, saved document, Plugins → Git → "Git speichern" (save Git). Or in the DevTools: `await window.sketchdraw.plugins.configureGit(new Proxy({}, {}))`.
- **H2 (confirmed):** Every feedback is invisible. `notice()/fail()` (`whiteboard.ts:337-341`) render into `.feedback-stack` (`App.vue:107-108`, z-index 30) and into the live region `App.vue:114`. The plugin dialog is a `showModal()` dialog with a scrim (`PluginSettings.vue:79`, `:213`), so it lies above that and makes the rest inert. Errors such as H1, "E-mail is invalid." or missing Git look like "nothing happened". Please measure the exact overlap in the browser.
- **H3 (confirmed in the initial state, largely fixed in progress):** There was no deactivation of the project. After "New" the old folder remained active; configuration and token ended up in the old project and "disappeared" at the first save. The renderer state was not updated after opening/saving.
  - Remaining gap in the current state: mutations carry no document identity. `main.ts:262` and `:283` activate the folder before the renderer accepts the result. If the renderer discards it (e.g. an agent/peer write during the native dialog), the surface shows project A and the main process writes to B.

**Medium**

- **M1 keyboard (confirmed):** The tabs have a moving `tabindex` (`:109-111`), but no arrow-key handler. The inactive tab is not reachable by keyboard. Also missing are `tabpanel`/`aria-controls`; `:144` is a pseudo tab list with one tab, `:132` a nested `<main>`. After installing/uninstalling/"Configure" the focused button disappears (`:141-142`, `:165`), and focus is lost.
- **M2 drafts (confirmed):** The watcher `:44-67` overwrites the drafts with every new snapshot. This happens after "Verbindung testen" (Test connection) and, in the current state, after every document save (`whiteboard.ts` ~698). A typed URL and token are then gone.
  - The selection is corrected only on a tab change (`:69-72`). After a project change the list can show an installed plugin while the right side says "Plugin nicht installiert" (plugin not installed) (`:205`).
- **M3 no folder (confirmed):** `:117` is text only, `:141` only a disabled button; there is no action.
  - In the current state `pluginSettings` is temporarily `null`; then `:116` shows on the desktop the note "nur in der Electron-App" (only in the Electron app).
  - The store actions return `false` silently without a project (~1694/1700/1706).
- **M4 Git side effects despite "inactive" (confirmed):** `configureGit` runs `git init` and `remote add/set-url` independently of `enabled` (~258-261). Without a Git binary it is not even possible to save a deactivated configuration.
- **M5 security, triggered directly by editing (confirmed):** The stored token remains when `siteUrl` or `remoteUrl` is changed (~253, ~280). The placeholders `:176`/`:188` encourage this. A typo in the domain sends the real token via Basic auth to a foreign host. In addition, `http.extraHeader` is set globally, not restricted to the remote host.
- **M6 (confirmed):** "Verbindung testen" (Test connection) is active with a stored token (`:195`), but the service throws as long as the plugin is inactive. Activating in turn requires complete data.
- **M7 (confirmed):** The configuration is changed in memory before `persist()`. If writing fails (read-only folder), `afterDocumentSaved` works with a `enabled` that was never saved.

**Low**

- **L1:** `remote` is neither checked for a leading `-` on saving nor on loading, and lands as an argument in `git push/pull`. Loaded fields are not type-checked.
- **L2:** `configure*` sets `installed: true` firmly, so it silently reinstalls.
- **L3:** `refreshRuntime` (~204) discards repository/branch/status on every foreign change, e.g. when saving Jira.
- **L4 (hypothesis):** `.config-actions` and `.section-title` have no `flex-wrap`; presumably overflow at 360 px.
- **L5:** `crypto.randomUUID()` (~221) without import; please check in the typecheck.
- **L6 (hypothesis):** IPC errors appear with the prefix "Error invoking remote method …", because `tm()` matches only exactly (`i18n/index.ts:47-55`).

Also confirmed in the initial state and apparently fixed in the current state: the encrypted Git token reached the renderer via spread into the snapshot, and runtime values of project A remained in project B. Both should be recorded by a test.

## 2. Semantics "bundled installed"

Recommendation: keep version 2, no migration.

- **Default:** If the file or the section is missing, `installed: true, enabled: false` applies.
- **Stored value wins:** An old `installed: false` is indistinguishable from "never installed" and is respected as an uninstall. The price: in old projects the second plugin needs a click on "Installieren" (Install).
- **Uninstall:** explicitly writes `{...DEFAULT, installed: false}`, i.e. deletes configuration and token.
- **Konfigurieren** (Configure): rejects if `installed === false` (L2).
- **Activation:** never writes and starts neither Git nor network.
- **Loading:** take `enabled` only for strict `true`.

The alternative (version 3, old `false` as "undetermined") would knowingly bring deliberately uninstalled plugins back once. That contradicts your preference.

## 3. Leaks and security

- **Folder leak:** see H3. The reuse for sibling diagrams is correct: same folder, no reloading. The app does not copy credentials between folders.
- **Mandatory:** close the remaining gap from H3 and fix M5.
- **Guest documents:** `currentPluginHandle` returns `null` for guest/room in the current state. That is correct.

## 4. Minimal contract and tests

**Contract**

1. `install/uninstall/configureGit/configureAtlassian` receive the `handleId`. The main process checks `dirname(handle) === projectFolder` and otherwise aborts. Activation in the open handler can then be dropped; `getSettings(handle|null)` from the renderer is the only switching point.
2. The store builds a pure object by field selection (H1).
3. `configureGit`: repository operations only with `enabled`; `ENOENT` as a clear message; assignment only after successful writing (M7).
4. With a changed host and no new token: discard the token and reject if `enabled`. The header is limited to the remote origin; `remote` is checked by regex.
5. Interface:
   - Both tabs remain; "Installiert" (Installed) is the default.
   - Feedback appears in a status line in the dialog.
   - Without a folder there is a note with the main action "Dokument speichern…" (Save document…); the forms remain visible but locked.
   - Drafts are reset only on project change or after successful saving.
   - Tabs get arrow keys/Home/End; focus jumps to the detail heading.

**Focused tests**

- **Service:**
  - Without a file both plugins are installed and inactive; there is no file and no Git call.
  - Old `installed: false` remains; uninstalling survives a renewed activation.
  - The snapshot contains no `encrypted*`.
  - A mutation with a foreign `handleId` writes nothing.
  - Deactivated saving calls no `git init`.
  - A host change discards the token.
- **Store:**
  - The argument of `configure*` survives `structuredClone` (catches H1).
  - "New" leads to `getSettings(null)`; a stale response is discarded.
- **Interface:**
  - Arrow keys switch the tabs.
  - The save step without a folder is operable.
  - An error is visible in the dialog; the drafts survive "Verbindung testen" (Test connection).
  - 360 px and light/dark remain without overflow.
- **Electron:** a real run Save → configure Git.

## Residual risks

- Jira/Confluence calls remain bound to the renderer comparison without a `handleId`.
- The secret text is not bound to folder or host. A copied or manipulated `.sketchdraw-plugins.json` continues to work on the same machine.
- A foreign project folder with `.git` and `enabled: true` triggers Git including hooks when saving.
- An unreadable or newer configuration file is overwritten on the next save.

## Codex disposition

- H1: independently reproduced with actual Electron 44.9 sandbox/contextIsolation: a plain object crosses contextBridge, a Proxy throws "An object could not be cloned." Evidence: 160-electron-proxy-probe.json. Plain DTO fix and full native product save regression required.
- H2/H3/M1–M3/M6/M7: independently confirmed configuration/feedback/context/draft problems; fixes and tests in #160.
- M5/L1: evaluate credential endpoint changes and Git remote option validation in bounded configuration fixes.
- M4: explicit Git configuration historically initializes the requested project folder; user authorized that behavior. Keep this, while default installation/reading performs no initialization or network access.
- L2: UI never configures an uninstalled plugin; reject direct service requests as a small invariant where feasible.
- L3: resetting status metadata is accepted until fresh status lookup; cross-project metadata must not persist.
- L4/L6: require UI/runtime evidence; not confirmed by static review alone.
- L5: global crypto is supported by the current Node target; typecheck decides, no speculative import change.
- Existing version2 installed:false stays false; no forced reinstall migration.
- Restrisks about untrusted repository hooks and unreadable/newer configuration files are not new regressions; track separately if not resolved here.

## Final Codex disposition (local acceptance)

The actual read-only Fable review above is preserved verbatim. Implementation was performed by Codex root and delegated Codex agents after two additional Claude UI attempts were interrupted without source edits. Those attempts are not successful implementations: `160-ui-fable-interrupted.json`, `160-ui-resume-interrupted.json`. The resume requested Sonnet5.5/high but emitted no new model output and retained only cumulative Fable usage, so no Sonnet implementation or independent token cost is claimed.

- H1/H2: real Electron product test now saves both Git and Jira via the isolated preload bridge; an invalid HTTP Atlassian URL produces a visible error inside the dialog and leaves the draft editable. The earlier standalone Proxy probe establishes the underlying serialization failure.
- H3: Main no longer changes plugin authority during a speculative Open/Save. The renderer explicitly activates only an accepted local file, clears authority for new/import/guest documents, and ignores old responses. Native folder-reuse/folder-isolation and service/store regressions pass.
- M1/M2/M3/M6: installed-first navigation, keyboard tabs and focus, separate drafts, save-document CTA, and disabled test/sync actions until configuration is persisted and active are covered by UI tests.
- M5/L1/L2/M7: endpoint-bound credentials, URL-scoped Git headers with redirects disabled, remote validation, explicit installed state, and assignment only after atomic configuration persistence are implemented and unit-tested. Independent EISDIR reproduction confirms zero remote requests after a failed configuration save.
- L3: an explicit status refresh can refill transient Git metadata; no cross-project stale status is retained.
- L4: Chromium UI and axe checks pass at 360/960/1280 px in both themes. Screenshots reviewed independently and by root.
- L5: an explicit `node:crypto` import is present; full typecheck passes.
- L6: actual IPC failures are visible in the dialog. Electron's technical prefix may remain in the supplied error text; no complete error-localization redesign is claimed.
- Three further independent UI findings were fixed and regression-tested: inherited fieldset disability in focus traversal; a prior project's pending request blocking a new project or clearing its newer pending request; and invalid DSL drafts being reported as cancelled file dialogs.
- Existing explicit `installed:false` stays false. New/no-config project folders start with both plugins installed and disabled. Explicit Git configuration still initializes the folder as authorized by the original user requirement.
- Unknown or corrupt configuration recovery remains a separate planned issue #161. The static code path is confirmed; no runtime recovery or fix is claimed here. Existing untrusted-repository hooks and manually copied same-machine ciphertext are outside this configuration/UI task.

Final commands, outcomes, source hashes and remaining integration limits: `160-local-validation.json` and `160-plugin-marketplace-review.md`. This is local acceptance, not a release or a live Jira/Git remote acceptance test.
