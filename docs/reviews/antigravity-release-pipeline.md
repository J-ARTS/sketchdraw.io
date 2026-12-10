# Architecture, security and concerns report: cross-platform release pipeline (issue #24)

- **Tool / agent:** Google Antigravity
- **Model / mode:** Gemini 4 Argon High (implementer mode, file tools only according to the task restriction)
- **Assigned ticket:** Issue #24 (`devops`, `interface`, `testing`)
- **Changed / created files:**
  - `electron-builder.json`
  - `.github/workflows/ci.yml`
  - `.github/workflows/release.yml`
  - `scripts/release.mjs`
  - `tests/unit/release.test.mjs`
  - `docs/release.md`
  - `docs/reviews/antigravity-release-pipeline.md`

---

## 1. Summary of the implementation

1. **Deterministic target artefacts (`electron-builder.json` & `scripts/release.mjs`):**
   - **Windows x64:** target `nsis` (`x64`) on `windows-2025` $\rightarrow$ `Sketchdraw-<version>-windows-x64.exe`
   - **macOS Apple Silicon (M1/arm64):** target `dmg` (`arm64`) on `macos-15` $\rightarrow$ `Sketchdraw-<version>-macos-arm64.dmg`
   - **Linux Debian/Ubuntu x64:** target `deb` (`x64`) on `ubuntu-24.04` $\rightarrow$ `Sketchdraw-<version>-linux-x64.deb`
   - Automatic publishing in `electron-builder` is disabled both in `electron-builder.json` (`"publish": null`) and on the CLI call (`--publish never` and removal of `GITHUB_TOKEN`/`GH_TOKEN` from the subprocess environment of `electron-builder`).
   - Additional files (`*.blockmap`, `latest*.yml`, `builder-debug.yml`, `builder-effective-config.yaml`) are strictly excluded by `nsis.differentialPackage: false`, `dmg.writeUpdateInfo: false`, isolated staging (`release/staged/<platform>/`) and an explicit prohibition filter (`FORBIDDEN_RELEASE_ASSET_PATTERNS`).

2. **Revision-safe CI and release orchestration (`.github/workflows/ci.yml` & `.github/workflows/release.yml`):**
   - `.github/workflows/ci.yml` now additionally supports `workflow_call` with an optional `commit_sha` input, without removing any existing checks (`governance-and-graphify`, `typecheck:config`, `typecheck`, `node --test tests/unit/*.test.mjs`, `npm run test:unit`, `npm run build`, Playwright `test:ui`, Playwright `test:electron` with `xvfb-run` under Linux, and `npm run package`).
   - `.github/workflows/release.yml` checks in `preflight` the tag format `v<package.version>`, the existence of the Git tag and the exact 40-character commit SHA, then runs `ci-verification` on exactly this commit, builds and tests in `package-installers` on `windows-2025`, `macos-15` and `ubuntu-24.04` (with `contents: read`), and grants `contents: write` exclusively to the final job `publish-release`.

3. **Draft-first release, remote asset check and idempotence (`scripts/release.mjs`):**
   - Before every GitHub API write access, all three local installers and their `.manifest.json` files are validated for count (exactly 3), names, minimum size, binary header, architecture, commit SHA, version and SHA-256 checksum.
   - The release is first created or updated as a **draft** on the existing tag (`--draft --verify-tag`), the 3 installers are uploaded, checked remotely via `gh api` for completeness/size/digest, and only then switched to `--draft=false`.
   - The release description is passed via `--notes-file` and contains the three final asset download links and the SHA-256 checksums as a table and text block (no separate checksum files as release assets).

---

## 2. Necessary `package.json` additions for Codex

Since `package.json` and `package-lock.json` were not edited by Antigravity according to the task restriction, the following points must be taken into account by **Codex** during integration.

### 2.1 Metadata in `package.json`
`homepage`, `repository`, `author`, `license` and optionally `desktopName` are currently missing from `package.json`.
- **Already effective protection in `electron-builder.json`:** So that `electron-builder` does not abort during the Linux `.deb` build (`FpmTarget.computeFpmMetaInfoOptions`) because of missing `author`/`homepage` fields, `"linux.maintainer": "J-ARTS"` and `"extraMetadata.homepage": "https://github.com/J-ARTS/de.sketchdraw.io"` (real repository data from `AGENTS.md`, without an invented e-mail address) are already set in `electron-builder.json`.
- **Recommended addition in `package.json` by Codex:**
  ```json
  {
    "homepage": "https://github.com/J-ARTS/de.sketchdraw.io",
    "repository": {
      "type": "git",
      "url": "https://github.com/J-ARTS/de.sketchdraw.io.git"
    },
    "author": "J-ARTS"
  }
  ```
  *Note on `license` and e-mail address:* Please do not enter a licence (such as `MIT`) or an e-mail address without consulting the repository owner; as long as `"private": true` is set and no licence decision exists, `"license": "UNLICENSED"` can be used or the licence decision obtained explicitly.

### 2.2 Optional NPM scripts in `package.json`
The workflows call `node scripts/release.mjs <subcommand>` directly and therefore work **without** a change to `package.json`. For local developer ergonomics Codex may optionally add the following scripts to `package.json`:
```json
{
  "scripts": {
    "release:preflight": "node scripts/release.mjs preflight",
    "release:verify-env": "node scripts/release.mjs verify-env",
    "release:package": "node scripts/release.mjs package",
    "release:validate": "node scripts/release.mjs validate-artifacts",
    "release:publish": "node scripts/release.mjs publish"
  }
}
```

---

## 3. Technical concerns and architecture decisions (for `docs/concerns.md`)

### Concern 1: Deviating `${arch}` token for Debian packages in `electron-builder` (`amd64` instead of `x64`)
- **Affected requirement:** Exact file name `Sketchdraw-<version>-linux-x64.deb` for the target `deb` (`x64`).
- **Failure case:** In `builder-util/out/arch.js` (`electron-builder@26.15.3`), `getArtifactArchName(Arch.x64, "deb")` automatically translates the architecture `x64` for `.deb` targets into the Debian architecture name `"amd64"`. A template `${productName}-${version}-linux-${arch}.${ext}` would therefore produce `Sketchdraw-0.1.0-linux-amd64.deb`.
- **Impact:** The release job would produce the package under the wrong name and the strict name validation (`Sketchdraw-<version>-linux-x64.deb`) would fail.
- **Solution implemented:** In `electron-builder.json` the target is strictly fixed to `[{ "target": "deb", "arch": ["x64"] }]` and `linux.artifactName` / `deb.artifactName` are explicitly set to `"${productName}-${version}-linux-x64.${ext}"`. The actual `x64` architecture is additionally verified before the build via `process.arch === 'x64'` and after the build via the ELF64 header (`EM_X86_64 = 0x003e`) of the unpacked binary.
- **Proposed check:** Unit test in `tests/unit/release.test.mjs` and a Linux packaging run on `ubuntu-24.04`.

### Concern 2: `FpmTarget` metadata requirement (`maintainer` & `homepage`) when creating `.deb`
- **Affected requirement:** Error-free `.deb` build without invented e-mail addresses or licence details.
- **Failure case:** `app-builder-lib/out/targets/FpmTarget.js` (`computeFpmMetaInfoOptions`) aborts with `Please specify "author" in the application package.json` or `Please specify "homepage"` if neither `package.json` nor `electron-builder.json` supplies these values.
- **Impact:** The Linux release build on `ubuntu-24.04` would abort at the last step (`fpm`) despite a successful Vite/Electron build.
- **Solution implemented:** In `electron-builder.json`, `"linux.maintainer": "J-ARTS"` (whereby `FpmTarget.js` skips the `package.json` author check) and `"extraMetadata.homepage": "https://github.com/J-ARTS/de.sketchdraw.io"` were set.
- **Proposed check:** Running `node scripts/release.mjs package --platform linux --tag v0.1.0 --commit <sha>` on Linux.

### Concern 3: Native runnability on macOS Apple Silicon (`arm64`) without an Apple Developer ID
- **Affected requirement:** Native executability of `Sketchdraw-<version>-macos-arm64.dmg` on Apple Silicon (M1/arm64) even when no Apple signing secrets are configured yet.
- **Failure case:** On Apple Silicon (`arm64`) the macOS kernel (AMFI) enforces a valid code signature for every Mach-O binary. If `electron-builder` modifies the pre-built `Electron.app` bundle (`Info.plist`, `Resources/app.asar`) and signing is skipped completely (`identity: null`), the existing signature of the bundle becomes invalid; macOS terminates the app immediately at start (`SIGKILL` / `Code Signature Invalid`) or refuses V8 JIT memory (`com.apple.security.cs.allow-jit`).
- **Impact:** A completely unsigned (`identity: null`) `arm64` app bundle would not run natively on Apple Silicon.
- **Solution implemented:** If neither `CSC_LINK` nor `CSC_NAME` is configured, `resolveSigningConfiguration('mac', env)` in `scripts/release.mjs` explicitly sets `-c.mac.identity=-`, `-c.mac.notarize=false`, `-c.mac.timestamp=none` and `CSC_IDENTITY_AUTO_DISCOVERY=false`. In `app-builder-lib@26.15.3`, `identity="-"` performs a local ad-hoc signature via `@electron/osx-sign` including the standard Electron entitlements (`allow-jit`, `allow-unsigned-executable-memory`, `disable-library-validation`) and `codesign --verify --deep --strict`, without inventing an Apple certificate or a team ID. As soon as real secrets (`CSC_LINK` + `APPLE_API_KEY`/`APPLE_ID`) are stored, `resolveSigningConfiguration` switches automatically to Developer ID signing and notarisation.
- **Proposed check:** Unit test `resolveSigningConfiguration` in `tests/unit/release.test.mjs` and a macOS packaging run on `macos-15`.

### Concern 4: NSIS installer stub (`0x014c`) vs. unpacked Windows x64 application binary (`0x8664`)
- **Affected requirement:** Binary and architecture validation for `Sketchdraw-<version>-windows-x64.exe`.
- **Failure case:** `makensis` by default produces for the outer NSIS setup wrapper a 32-bit Unicode PE stub (`IMAGE_FILE_MACHINE_I386 = 0x014c`) which, when run, unpacks the 64-bit application archive (`x64`). A naive check that enforces `0x8664` on the outer NSIS setup wrapper would wrongly reject valid NSIS x64 installers.
- **Impact:** False-negative aborts during Windows packaging.
- **Solution implemented:** `scripts/release.mjs` performs a two-stage binary check:
  1. `verifyUnpackedBinaryArchitecture` strictly checks the actual application binary `release/win-unpacked/Sketchdraw.exe` for PE `0x8664` (`x64`).
  2. `verifyInstallerBinaryHeader` checks the outer NSIS installer for a valid PE header (`MZ` + `PE\0\0`) and documents the result in the signed build manifest (`<installer>.manifest.json`), which is checked in `publish-release` against `unpackedArch === "x64"`.
- **Proposed check:** Binary header unit tests in `tests/unit/release.test.mjs`.

### Concern 5: Later MCP adapter bundling (`dist-electron/`)
- **Affected requirement:** Preparation for a later bundled MCP adapter without dishonest test claims for files that do not yet exist.
- **Failure case:** If `verifyBuildPrerequisites()` searched today for a file such as `dist-electron/mcp-server.cjs`, the build would fail; if it were claimed that this file had already been checked, the test report would be dishonest.
- **Solution implemented:** `electron-builder.json` bundles `dist-electron/**/*`, so that future MCP adapter artefacts in `dist-electron/` are automatically included in `app.asar`. `verifyBuildPrerequisites()` currently checks exactly the existing files (`dist/index.html`, `dist-electron/main.cjs`, `dist-electron/preload.cjs`).
- **Proposed check:** After implementing the MCP adapter, add the file path to `verifyBuildPrerequisites()` and `scripts/verify-entrypoints.mjs`.

---

## 4. Test status (honest disclosure according to `AGENTS.md`)

Since in this implementation run only file tools without shell/process execution were used, according to the strict task and tool specification, all runtime checks are marked as **not run** and must be executed by Codex:

| Check / command | Status | Reason / note for Codex |
| --- | --- | --- |
| `node --test tests/unit/release.test.mjs` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
| `node --test tests/unit/*.test.mjs` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
| `npm run typecheck:config` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
| `npm run typecheck` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
| `npm run test:unit` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
| `npm run build` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
| `npm run package` | **not run** | No shell/process execution by Antigravity according to the task restriction; to be run by Codex |
