# Update installer and app name: review before implementation

Tickets: #236 (app name and icon), #237 (update installer). Tool: Claude Code (cloud session), model Claude Fable 5.2. Measured values for time, tokens and cost are not available.

## Decisions

| Question | Decision | Reason |
| --- | --- | --- |
| Change `app.name` to "Sketchdraw"? | No. Visible texts are set individually. | `app.name` names the data folder (`…/de.sketchdraw.io`, re-measured on the published v0.1.6 package) and under macOS/Linux the keychain entry of `safeStorage`. A renaming would make `plugins.json`, recovery data and encrypted credentials unreadable for existing installations. |
| `electron-updater`? | No, own service against `releases/latest`. | Squirrel.Mac requires a real signature; the app is ad-hoc signed. The release process deliberately does not publish any `latest*.yml`. One mechanism for three platforms is smaller than two. |
| Install silently? | No, always after a prompt. | The installers are unsigned or ad-hoc signed; the user should know when the app is replaced. Unsaved work runs through the existing close dialog. |
| Automatic check | On, can be switched off. | The query goes only to GitHub and transmits nothing from documents. The vision excludes central servers for documents and signaling, not a switchable version query. |

## Concerns

1. **The trust anchor is the GitHub account.** Size and SHA-256 come from the same source as the file. That protects against damaged or swapped downloads, not against a taken-over account or release workflow. Failure case: an attacker with write access to releases publishes `v9.9.9` with their own installer; every app offers it. Impact: code execution after user confirmation. Alternative: signature with a key that is not stored at GitHub (Developer ID/Authenticode or a dedicated Ed25519 signature over the installer, whose public key is embedded in the app). Open; concerns `devops`/`iam`.
2. **macOS: swapping the bundle at the real Programme folder is unchecked.** Mounting, checking and copying run with the real tools in the macOS CI run, the swap in a test folder. Whether macOS (app management, from Ventura) permits the swap of an ad-hoc signed app in `/Applications` without a prompt is only shown by an installed app. Failure case: `mv` is refused. Impact: the old app starts again, the version is not offered again on start, a dialog refers to the release page — no data loss. Alternative if it fails: open the DMG and let the user drag.
3. **Windows: silent run of the installer is proven only via the template.** `/S --updated --force-run` are the switches that the NSIS template of electron-builder evaluates (`installSection.nsh`, `allowOnlyOneInstallerInstance.nsh`). A run on an installed app is missing. Failure case: installation for all users requires UAC; if the user declines, the old version remains and the app has already been quit.
4. **Linux: `dpkg -i` without dependency resolution.** If a release brings new package dependencies, the installation fails; the app reports this and refers to the release page. `pkexec` requires a running Polkit agent.
5. **End to end only verifiable with two releases.** The first version with an updater can only update to the one after next. Until then the following are proven: query, download (119 MB) and checksum against the real release v0.1.6; every step per platform with tools used, the macOS steps natively in CI.
6. **Rate limit.** `api.github.com` allows 60 anonymous requests per hour and address. Behind a shared address the check can fail; this stays silent at startup and is only reported on "Nach Updates suchen" (Check for updates).
7. **Linux window class.** The desktop file of the v0.1.6 package names `StartupWMClass=Sketchdraw`, the window reports `de.sketchdraw.io`. GNOME nevertheless maps via the file name of the desktop file; the entry is now aligned. The package could not be built in this environment (download of the Electron binaries fails at the proxy), so the generated desktop file is only visible in the next release run.

## Not implemented

- Package name, executable and data folder under Linux still are called `de.sketchdraw.io`: the MCP client set up once and existing data depend on these paths.
- The bold menu title during a development start under macOS remains "Electron"; macOS reads it from the Electron bundle.
