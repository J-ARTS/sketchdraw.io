# Release pipeline and desktop packaging (issue #24)

The pipeline builds Windows, macOS and Linux installers from the same confirmed Git revision. Publication requires successful product, installer and MCP checks. For v0.1.1 at `c4bdfd6`, the complete product CI and all three native installer checks, including an actual GUI/MCP start, have passed. Release status, concrete artifacts and historical corrections are in the [consolidated evidence](reviews/release-validation.md).

## Published release

[Version 0.1.1](https://github.com/J-ARTS/de.sketchdraw.io/releases/tag/v0.1.1) was published on 17 October 2026 at 16:27:58 UTC from the unchanged CI artifacts of `c4bdfd6`. Exactly three public downloads were downloaded again and checked against the native smoke reports, sizes and GitHub digests: [machine-readable evidence](reviews/release-v0.1.1-verification.json).

The first publish attempt in GitHub Actions failed at the draft search (#28). Codex took up the existing bot draft locally with the corrected publisher. Afterwards the same Actions run passed with `already-published-idempotent`; this confirms the existing release without changing it again. The original failure remains in the history. The product revision and tags were not moved for this recovery.

## Target artifacts

| Platform | Architecture | Runner | Installer |
| --- | --- | --- | --- |
| Windows | x64 | `windows-2025` | `Sketchdraw-<version>-windows-x64.exe` (NSIS) |
| macOS | arm64 | `macos-15` | `Sketchdraw-<version>-macos-arm64.dmg` |
| Linux | x64 / amd64 | `ubuntu-24.04` | `Sketchdraw-<version>-linux-x64.deb` |

Exactly these three installers are published as release assets. Manifests and smoke reports remain Actions verification records. Blockmaps, updater files, debug files and additional archives are rejected during staging and collection. The source code downloads that GitHub itself offers do not count as the three assets.

The app updates itself from exactly these three files (#237): it queries `releases/latest`, expects the names `Sketchdraw-<version>-windows-x64.exe`, `…-macos-arm64.dmg` and `…-linux-x64.deb` under `releases/download/v<version>/`, and compares size and SHA-256 with the `digest` that GitHub gives for each file. A different file name, a tag without `v<major>.<minor>.<patch>` or a missing checksum leads to installed apps offering the release only as a notice with a link to the release page. `latest*.yml`, blockmaps and other updater files are not needed for this.

## Checks before publication

`.github/workflows/release.yml` starts through a version tag or the manual resumption of an already existing tag. `preflight` reconciles tag, `package.json` and the checked-out commit revision. Tags are neither created nor moved by the scripts. The reusable CI workflow and all packaging jobs check out the determined commit SHA.

**The test suite now runs only during release (#304):** since 23.11.2026, `.github/workflows/ci.yml` no longer starts on push or pull request, but as part of the release workflow and on manual request (Actions → CI → "Run workflow", optionally with a commit SHA). A failure on `main` therefore only surfaces at the next release or a manual start; before tagging, a manual start or a local run of the checks is therefore worthwhile.

CI and packaging retain the existing Graphify, TypeScript, Node, Vitest, browser and Electron checks. `npm run build` generates the renderer, Electron main/preload and the MCP adapter. The three packaging jobs check their actual operating system and CPU architecture. Release parameters are read directly via `process.env`; Windows therefore does not depend on Bash variable syntax in PowerShell. The Linux packaging step runs under Xvfb.

`scripts/release.mjs package` requires these files before packaging:

- `dist/index.html`
- `dist-electron/main.cjs`
- `dist-electron/preload.cjs`
- `dist-mcp/server.cjs`

`electron-builder.json` includes all three output folders in the application. Electron Builder receives `--publish never` and no GitHub credentials. An old installer with the expected name is removed before the build. Binary header and architecture checks remain quick preliminary checks; a matching header is not sufficient for release approval.

## Actual installer and start test

`scripts/release-installer-smoke.mjs` processes exactly the generated installer in its own temporary directory whose path contains spaces:

- macOS: verify the DMG with `hdiutil verify`, mount it read-only, copy the only app with `ditto` and unmount the volume again.
- Windows: check the NSIS with the 7-Zip present on the runner and extract it; check and unpack exactly one embedded `app-64.7z` or `app-64.zip`.
- Linux: check DEB metadata and `amd64`, extract with `dpkg-deb`, and find exactly one app with the associated `resources/app.asar`.

The executable extracted from this installer is then started. This checks neither a separate build copy nor a backend fixture in its place. A first run in Electron Node mode reads the real ASAR: package version, process architecture and SHA-256 of the four required bundles must match the just-built state.

Playwright starts the same file with an isolated user directory and `chromiumSandbox: true`. Checked are the visible renderer at `app://sketchdraw/index.html`, a populated `#app`, the real preload bridge, `app.isPackaged`, version, architecture, executable file and ASAR path, as well as sandbox, context isolation and disabled node integration. `--no-sandbox` is not set. The test driver ends only its own started process with bounded deadlines; product code is not replaced for this.

The MCP test likewise starts this shipped Electron file with `ELECTRON_RUN_AS_NODE=1` and the absolute ASAR path `dist-mcp/server.cjs`, from a foreign working directory. The official MCP SDK client checks initialize and the complete six-tool list. These public metadata require no document grant according to the adapter contract. A subsequent `sketchdraw_read_document` call with `documentId: 'smoke'` must answer with `ACCESS_DENIED` without a configured grant and must not deliver document content. All inherited Sketchdraw configurations are removed for this. There is no conditional success skip. The chosen delivery path presupposes that the Electron `runAsNode` fuse remains enabled.

Only a fully passed smoke produces releasable evidence. The report binds version, commit, platform, architecture, installer hash and bundle hashes to the result. Packaging checks it, checks the unchanged installer hash again, and then places installer plus manifest in `release/staged/<platform>/`. Errors prevent staging. During collection, exactly three associated installer/manifest pairs including smoke evidence are required. The manifest is a verification record, not a cryptographic signature.

## Resumption and protection of existing releases

Only the publish job receives `contents: write`. Before every mutation, the remote Git tag is resolved to the commit and compared with the confirmed revision. Already existing releases require a positive release ID, the exact tag, the immutable author `github-actions[bot]` of type `Bot`, and exactly one matching `sketchdraw-release-v1` marker. This binds repository, tag, commit and the three file names, sizes and SHA-256 values.

The tag endpoint can answer with HTTP 404 for an existing draft. Only then does the publisher search the complete paginated release list for the exact tag. Ambiguous hits, faulty responses and API errors abort. The identity and content checks executed afterwards apply unchanged. Large installer uploads may take up to ten minutes; metadata queries keep the two-minute time limit. A timeout triggers no automatic retry.

Every already existing asset must have an expected, unique name, the exact size, state `uploaded`, and the correct bytes. If GitHub supplies a valid SHA-256 digest, it is compared. Otherwise the real asset is downloaded via its ID into its own temporary file and hashed. Release notes or file size do not replace this content evidence.

- No release: create a new draft with a marker on the verified existing tag and read it back. GitHub does not always list a just-created draft immediately; the publisher waits up to ten read attempts at intervals of three seconds, likewise for later reads within the same run (#173). If the draft remains invisible, it aborts with exactly this note; "Re-run failed jobs" then continues with the existing draft.
- Own matching draft: keep identical assets already present; upload only missing assets. Before every upload, check state, release ID, tag and existing bytes again.
- Already public identical release: finish successfully without write access.
- Foreign author, missing marker, deviating revision, additional file or deviating content: abort before changes.

Uploads and publication address the checked release ID. There is no `--clobber`, no deletion of assets and no rewriting of foreign descriptions. A competing upload of the same name fails. After a lost upload result, the next run reads the actual state and continues only after renewed checks. A personal token is not interpreted as an alternative release to take over human-created drafts.

After three confirmed assets, exactly this draft is published and read again. GitHub offers no transaction across tag and release; parallel manual changes can still trigger a failed run. Deviations are not "repaired" by overwriting.

## Signing

### Local macOS app

The "login" keychain must contain a valid **Developer ID Application** identity including the private key. The account holder can create it in Xcode under **Settings → Accounts → Team → Manage Certificates → +**. Alternatively, import a password-protected `.p12` with the existing identity into the keychain. [Apple – Developer ID certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)

```bash
security find-identity -v -p codesigning
npm run sign:mac
```

The command builds the Apple Silicon app from the current source state and checks signature and Hardened Runtime. The result lies under `release/local-signed/mac-arm64/Sketchdraw.app`. With several identities, `CSC_NAME` selects the SHA-1 fingerprint from the first output. For a private local build the certificate suffices. For distribution, the following release path with Apple notarization is used.

### Local package without Developer ID (only for one's own machine)

Without a Developer ID certificate a package can be built that runs only on the machine on which it was built. It is ad hoc signed, not notarized and not intended for distribution. It suffices for macOS to know the `.sketchdraw` extension (#322): the association and document icon take effect only once a package with these entries is installed; the developer app (`npm run dev:electron`) registers nothing with the system.

```bash
npm run build
npx electron-builder --mac dir --arm64 --config electron-builder.json --publish never -c.mac.identity=- -c.mac.hardenedRuntime=false -c.mac.notarize=false -c.directories.output=release/local-adhoc
ditto release/local-adhoc/mac-arm64/Sketchdraw.app /Applications/Sketchdraw.app
```

The Hardened Runtime is switched off here because an ad hoc signature without a team does not pass the library check of the native modules. After copying, open the app once; afterwards macOS suggests it for `.sketchdraw` files. Checked on 07.12.2026 on macOS arm64: standard program `/Applications/Sketchdraw.app`, type `io.sketchdraw.document`, kind "Sketchdraw Document".

### Release without Apple certificate (only on explicit request)

If Developer ID certificate and notarization data are missing in `release-macos`, the run aborts as described. If a release should nevertheless be created, the workflow is started **manually** (Actions → Release → "Run workflow") with the existing tag and `allow_unsigned_macos` set. The approval applies only to this run; there is no permanent setting, and a tag push alone never produces an unsigned macOS package.

- The macOS installer carries only an ad hoc signature (Apple Silicon Macs start nothing without a signature), is not notarized and not signed with a Developer ID. On first start, macOS asks for confirmation (right-click → Open, or release it under "Privacy & Security" in System Settings).
- Instead of the Developer ID chain, the smoke checks the intact ad hoc signature of the app (`verifyAdHocMacRelease`); the manifest records `mode: unsigned-adhoc`, `signed: false`, `notarized: false`, and the release notes list it that way in the signature column.
- The publication check accepts such a manifest only if the same run was started with `allow_unsigned_macos`. Without the request, a manifest without Developer ID and notarization evidence remains an error. If a certificate is present, the strict check including notarization applies even with the request.

### GitHub releases for macOS

Create the following environment secrets under **Settings → Environments → release-macos**. Store certificate and key exclusively there. A release version must be tagged on a revision with this workflow.

| Secret | Content |
| --- | --- |
| `CSC_LINK` | Base64-encoded PKCS#12 file with Developer ID Application certificate and private key |
| `CSC_KEY_PASSWORD` | Export password of the PKCS#12 file |
| `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` | **Variant A.** Complete PEM content of the `.p8` of an App Store Connect team API key, key ID and issuer ID |
| `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | **Variant B.** Apple account, app-specific password and ten-digit team ID |

In Keychain Access under "My Certificates", export the signing identity including the private key. The following example reads the export via standard input. Adjust the file path, and enter the password in the subsequent hidden prompt. For notarization, configure one of the two variants from the table.

```bash
base64 -i "/Pfad/DeveloperID.p12" | gh secret set CSC_LINK --repo J-ARTS/sketchdraw.io --env release-macos
gh secret set CSC_KEY_PASSWORD --repo J-ARTS/sketchdraw.io --env release-macos
```

The macOS job signs the app with Hardened Runtime, notarizes it and staples the ticket. Afterwards the signed DMG is submitted to Apple and provided with its ticket. The installer smoke checks the signature of the app copied from the DMG, the common team ID, both tickets and both Gatekeeper assessments. Only afterwards is the artifact, bound by SHA-256, released for publication. With missing secrets or a rejected check the release stops. The setup is to be proven at the first valid release by means of `smoke-mac.json` and the downloaded DMG. [Apple – Notarizing macOS software before distribution](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)

Windows uses Artifact Signing with OIDC when the Azure configuration is set up (#311). An incomplete Azure configuration aborts the run. The platform-specific smoke processes start without signing or GitHub credentials. [Setup for Windows](signing/azure-artifact-signing.md)

## Local checks and native acceptance

```bash
node --test tests/unit/release*.test.mjs
node --check scripts/release.mjs
node --check scripts/release-installer-smoke.mjs
```

The Node tests check staging, revisions, foreign drafts, competing release replacement, lost upload responses, resumption, download hash verification and error paths. Synthetic fixture reports serve only these unit tests. A native negative test runs the real extractor against an unusable installer with a previously accepted header. These checks do not replace a positive start of the product installers on all three operating systems.

The CLI supports `preflight`, `verify-env`, `package`, `validate-artifacts` and `publish`; parameters can be passed explicitly (`--tag`, `--commit`, `--platform`) or via `RELEASE_TAG`, `RELEASE_COMMIT`, `TARGET_PLATFORM`. `--artifacts-dir` selects the collected bundle. `publish` performs real external write accesses; a started run counts as successful only after the public release has been checked again.

**Native acceptance:** `runInstallerSmoke({ platformKey, installerPath, version, commitSha, outputPath })` runs the complete test described above. The installer MCP smoke checks start capability, the protocol surface and the refused unauthorized request. It proves no authorized document changes; for that, separate integration tests with the real host and domain handlers are required. The complete application and all three native installers including MCP are checked for `c4bdfd6` in the [release run 39046419226](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39046419226). R04 is thereby accepted on three platforms. A successful publication and the download check are proven separately.

## Targeted Linux sandbox prerequisite in CI

On Ubuntu 24.04, Electron binaries that are not installed require a targeted release for user namespaces. `scripts/linux-sandbox.mjs` loads, exclusively in GitHub Actions, a temporary AppArmor profile for the canonical, exactly bound executable path and removes it after the process ends. Checkout tests and the extracted installer each receive their own binding. Path metacharacters are rejected. There are no global sysctl changes and no `--no-sandbox` start. This corresponds to the [Ubuntu recommendation](https://documentation.ubuntu.com/release-notes/24.04/#unprivileged-user-namespace-restrictions); Chromium sets up its own sandbox. The AppArmor profile is not an additional complete AppArmor restriction of the app.

The DEB installer already carries the corresponding Electron Builder profile for the installed `/opt/Sketchdraw` path and registers it in the installation script. The pure test extraction does not run this script; therefore the smoke needs its temporary path. On developer machines the CI helper makes no privileged changes. Earlier Linux backend/P2P runs with Playwright's standard option are expressly not considered sandbox evidence; the corrected tests require `chromiumSandbox: true` and the absence of the switch-off.

Profile names contain a random run ID; loading uses `--add` and overwrites no existing profile. The test wrapper terminates its own process group on SIGINT/SIGTERM before unloading. SIGKILL or a destroyed runner cannot run any JavaScript cleanup; the pipeline therefore uses disposable GitHub-hosted runners.

## Microsoft Store package (#310)

For the Microsoft Store, Windows is additionally built as an AppX/MSIX package. The NSIS installer of the GitHub releases remains unchanged; the Store package does not belong to the three published installers and is not captured by `validate-artifacts`.

- **Configuration:** `electron-builder.store.json` extends `electron-builder.json` by the `appx` section. The logos lie in `build/appx/` (derived from the app icon). The store listing image (1:1, 1080 px) lies in `docs/store/`.
- **Identity:** The three values from Partner Center (product identity) are stored as repository variables, not secrets: `STORE_IDENTITY_NAME` (`Package/Identity/Name`), `STORE_PUBLISHER` (`Package/Identity/Publisher`, `CN=…`) and `STORE_PUBLISHER_DISPLAY_NAME`.
- **Signature:** None. The Store signs the package itself after certification.
- **Workflow:** `.github/workflows/store-package.yml` can be started manually (branch, tag or commit) and is called by `release.yml` as soon as `STORE_IDENTITY_NAME` is set. The result is the artifact `store-appx-win-x64` (30 days). The release is not blocked by it.
- **Submission:** Upload the `.appx` under "Packages" in Partner Center. Beforehand, check it locally with the Windows App Certification Kit; this does not run in the pipeline.
- **Version:** The Store requires a four-part version with last digit 0 (`0.1.11` becomes `0.1.11.0`) and a higher one than the previous version for each submission.
