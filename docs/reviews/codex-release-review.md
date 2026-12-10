# Independent review of the release pipeline: issue #24

Status: 17.10.2026. Reviewer: internal Codex subagent `setup_integration`; implementation: actual Antigravity run, see [implementation report](antigravity-release-pipeline.md). **Not yet approved for publication.** Product files, workflows and tests were not changed by this review; no release, tag, upload or signing was performed.

The files, the current `package.json` build including `build:mcp`, and the Electron tests that actually exist were checked. The Graphify entry point supplied only general dependency context; the findings come from the files and the local counter-checks described below. In the local checkout there is no resolvable `HEAD`; the checked state is therefore recorded through file hashes.

## R-01 — P1: Windows job passes empty release arguments

**Locations:** `.github/workflows/release.yml:108` and `:158`.

The Windows matrix has neither `defaults.run.shell` nor a `shell` on the respective step. GitHub uses PowerShell there. The calls, however, read `"$TARGET_PLATFORM"`, `"$RELEASE_TAG"` and `"$RELEASE_COMMIT"` like Bash variables. The values are set exclusively via `env:`; PowerShell requires `$env:TARGET_PLATFORM` etc. for this. The plain PowerShell variables are unset. As a result, `verify-env` already receives empty arguments and stops before the Windows installer; the staging path of the packaging step is also wrong. [GitHub: default shells](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax), [Microsoft: environment variables](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_environment_variables).

**Repair:** For these steps explicitly use the same available shell, or read the variables from `process.env` without shell expansion. A Windows-specific PowerShell call is also possible. Correct all three arguments and the staging path together.

**Acceptance:** Run the actual `windows-2025` step with an assigned shell; `verify-env` must report `win32`, `x64`, the correct tag and the same commit SHA. Locally `pwsh` is not installed; this finding is proven by the workflow and the official shell semantics, not by an asserted Windows run.

## R-02 — P1: The current MCP build is not shipped

**Locations:** `electron-builder.json:10`, `scripts/release.mjs:326`, `docs/release.md:151`.

`npm run build` now produces `dist-mcp/server.cjs`. The explicit packaging file list contains only `dist/**/*`, `dist-electron/**/*` and `package.json`. `dist-mcp` is likewise missing in `verifyBuildPrerequisites`. The release documentation instead describes an MCP adapter that is assumed to be in the future under `dist-electron/`. As a result the build succeeds, but the required adapter is missing from the shipped package. A local counter-check without any `dist-mcp` was accepted by `verifyBuildPrerequisites`.

**Repair:** Include the adapter path actually agreed upon and check it before and after packaging. Its execution from the installed package must be aligned with the MCP start contract; mere presence within `app.asar` does not prove a working external Node/stdio start.

**Acceptance:** Check the package contents for the adapter and test the intended adapter start from exactly this package, including a foreign working directory and a path with spaces. Update the documentation to the real build path.

## R-03 — P1: A foreign draft with expected file names is overwritten

**Locations:** `scripts/release.mjs:1409–1441` and `:1461–1472`.

The resume path only checks whether existing asset names appear in the expected name list. It checks neither its own release assignment nor revision nor existing asset digests before the first mutation. It then replaces title and description and uploads all files with `--clobber`. A manually created draft on the same day with the same file names but different content is thereby changed and subsequently published.

**Executed counter-check:** A fully mocked GitHub adapter first delivered a draft with a foreign description, deviating SHA, expected file names, size `99` and deviating digests. `publishGitHubRelease` ran `release edit`, an upload with `--clobber` and finally `--draft=false`; result `published`. All API calls were local stubs; there was no GitHub write access.

**Repair:** Reject a foreign draft, or one not unambiguously assigned to this pipeline run/release, before any mutation. For an own interrupted upload, continue only after a checked revision and asset identity; reuse identical files. Differing existing content must not be overwritten merely because the names match.

**Acceptance:** A foreign draft with same-named assets and a wrong revision/hash must abort with **zero mutations**. An own partial draft and an already completely published identical state must be resumable in a controlled way, or remain unchanged and idempotent.

## R-04 — P1: The release gates do not start a built package and do not check real installer content

**Locations:** `.github/workflows/release.yml:130–165`, `scripts/release.mjs:634–720` and `:799–861`; cross-check `tests/electron/desktop.spec.ts:19`.

The Electron tests start the local application before packaging via `electron.launch({ args: ['.'] })`. The additional backend test explicitly starts an unpackaged fixture. After packaging only the separately unpacked executable, a few header/trailer bytes of the installer, size and hash are checked. There is no start of the generated app bundle and no installation/extraction of the concrete installer with subsequent start. The architecture of the separate `*-unpacked` file does not prove the content of the attached installer. Errors due to missing package files, ASAR paths or signing thus remain undetected.

**Executed counter-check:** Three files of exactly 1,048,576 bytes each, otherwise filled with null bytes, with minimal PE, `koly` and `ar` markers respectively, were accepted together with matching minimal executable markers by `packagePlatformInstaller` and `validateCollectedReleaseArtifacts` as a complete triple. The production minimum value was not lowered. These files are not runnable installers; the counter-check shows the limited statement of the existing header check.

**Repair:** Before staging/upload, check the actual installer on each target runner with the respective platform tool, or install/extract it in isolation and start the application derived from it. Minimum proof: correct architecture/version, product window and real preload, packaged state, required bundles included, including MCP. Existing tests remain in addition. No security flags or global Gatekeeper disabling as a substitute.

**Acceptance:** A faulty or non-extractable installer as well as a missing package file must block the release. The start proof must identify exactly the installer artifact subsequently hashed. Until then the actual Windows/macOS/Linux installers and their start acceptance remain unconfirmed.

## R-05 — P2: Missing remote digest is treated as a passed content check

**Location:** `scripts/release.mjs:1296–1321`.

The remote SHA comparison only takes place if `remoteAsset.digest` begins with `sha256:`. If this field is missing or has another format, size and the local checksums appearing in the release description are accepted. However, the description is not a hash of the actually stored asset. Other bytes of the same size can thus count as `already-published-idempotent`; after an upload the same check suffices for publication.

**Executed counter-check:** Three remote asset records without `digest`, but with expected names/sizes and a description containing the local hashes, were accepted as `true` by `verifyRemoteReleaseAssets(... requireCommitInBody: true)`. No remote content was read.

**Repair:** Require a valid SHA-256 digest, or download the concrete asset and hash it yourself. If neither is available, abort the verification. Description text remains documentation, not a substitute for a content check.

**Acceptance:** A missing, incorrectly formatted or wrong digest must not produce a successful identity check without an actual byte comparison; explicitly test same-size deviating bytes.

## Confirmed parts and checks actually run

- Tag/version check, checkout of the verified commit SHA, three explicit platform targets, strict staging of three installers and three internal manifests, as well as the downstream publish job are present. All existing test gates remain configured. A configured gate is not a proven successful CI run.
- The runner `macos-15` is listed as `arm64` in the current official GitHub table; this is **not** a finding here. In addition the code checks `process.arch`. [GitHub runner reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
- `node --test tests/unit/release.test.mjs`: **10 passed, 0 failed**, macOS arm64, Node `22.16.0`. The tests use synthetic files and mocked GitHub calls.
- `node --test 'tests/unit/release*.test.mjs'`: likewise **10 passed**. The literally passed glob is resolved with this Node version; no Windows glob error was asserted for it.
- Local counter-checks for R-02 to R-05: the error cases above were confirmed; only temporary directories were used, removed afterwards. The successful acceptance of unsafe cases is a reproduced error, not a passed security acceptance.
- Not run: real packaging/signing, installer installation/start, the complete release workflow, a GitHub release and Windows PowerShell. This review changed only this report and published nothing.
- Antigravity's final report was cross-read after its completed run. The runtime checks it describes as not run were not retroactively presented as Antigravity results. The term "signed build manifest" in the report is not proven by the implementation: what is generated is ordinary JSON with hash fields.

## Checked final file state

All six files were compared again after the end of the Antigravity run; the above locations were still present.

| File | SHA-256 |
| --- | --- |
| `.github/workflows/ci.yml` | `ff1e80ee24cd5557cc6a04947822277afdd0d2d417efd44c9586c3b20b7b1530` |
| `.github/workflows/release.yml` | `a9bdbefe4ec8f4ee77fd3c8365b9bf64c28e8bb2b051afc0b822fd574b7f51c0` |
| `scripts/release.mjs` | `7fba9070726734c07c7d8939bc76c99d0cd9b798a1ce81b72a59423807c52e4b` |
| `electron-builder.json` | `56f31631bb1a70530e7c225db9a6e6465da70b6652937320d8007f521e115144` |
| `tests/unit/release.test.mjs` | `7c4b6e9b3444a268c2ac3821cebfdcf4a3f2fc35ef931f10c4eec4d2686d73e2` |
| `docs/release.md` | `3a2df8bff3d3cf5e3a268c778693f60b831825dfbbc157a2ee917f015edc6871` |

Next step for the coordinating instance: carry R-01 to R-05 in issue #24 as open integration, clarify the responsible implementation, and after repair check the named negative cases as well as the three real package starts. No ticket closure or release based on the ten passed unit tests alone.
