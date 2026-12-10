# Codex corrections to the release pipeline – Issue #24

Status: 2026-10-17, local working tree without a published revision. Actually executing tool: OpenAI Codex, subagent `setup_integration`. This is the temporary takeover of the DevOps corrections, expressly approved by the user. The original implementation and the report by Google Antigravity remain attributed to that tool. The historical [Codex review](codex-release-review.md) remains unchanged.

## Result after findings

| Finding | Implementation | Evidence / remaining acceptance |
| --- | --- | --- |
| R01 – Windows variables | Release CLI reads `RELEASE_TAG`, `RELEASE_COMMIT`, `TARGET_PLATFORM` directly from the process environment. The runner branching during packaging explicitly uses Bash. | Workflow content check and YAML parse passed; actual Windows Actions run still open. |
| R02 – missing MCP bundle | `dist-mcp/**/*` is shipped; build check and smoke require `dist-mcp/server.cjs`. | Negative test for missing bundle and configuration check passed. |
| R03 – foreign drafts / clobber | Before changes: bot author, positive release ID, exact tag, own marker with revision and three asset identities, check existing bytes and removed tag revision. Upload only missing files via release ID; no deletion, no clobber, no description update. Re-read state before every further step. | Foreign draft, wrong revision, same-named deviating bytes, additional assets, tag move and release replacement lead to zero mutations in the test. Lost upload response continues without re-uploading existing bytes; public repeat run is read-only. |
| R04 – no real installer starts | New native test driver extracts the actual NSIS/DMG/DEB installer, checks ASAR content with the extracted binary, starts the same app with sandbox and checks the real UI/preload bridge. The same delivered Electron process starts the MCP adapter via ASAR; official SDK client checks initialize, six tools and `ACCESS_DENIED` without grant. Packaging and collection require bound smoke evidence. | Implemented, but positive product installers on all three operating systems not yet run. Local real `hdiutil` negative test rejects the previously accepted header fixture. Other extraction paths are tested here with injected processes. Failed smokes prevent staging. |
| R05 – missing remote digest | If a usable SHA-256 digest is missing, real asset bytes are downloaded into a separate file via ID binding and hashed. Notes and size do not suffice. | Tests with downloaded bytes, equally large corruption and download error passed. GitHub network/publish mutation was not executed. |

## Technical limits and decisions

The installer smoke is connected as mandatory in the three packaging jobs; under Linux it runs under Xvfb. There is no "file missing, skip check" path. `chromiumSandbox: true` prevents Playwright's Linux default without sandbox. App version, architecture, executable path, `app.isPackaged`, ASAR path, sandbox, context isolation, disabled Node integration and preload bridge are read from the actually started process. The four delivered bundle hashes must match the local build outputs. The installer hash is compared before and after the smoke.

MCP discovery without grant is permitted under the adapter contract delivered in the meantime and contains exclusively public tool metadata. Therefore the packaging smoke is deliberately a start/protocol/access-denial test; it does not claim authorized document editing. The previously planned test-host connection is not needed for this. Authorized SDK/socket/domain integration is checked separately by the coordinator. All inherited `SKETCHDRAW_*` values are removed from the smoke process. A document access must deliver `ACCESS_DENIED` with exclusively a structured error instead of document content.

The ownership policy accepts only releases created by `github-actions[bot]` with an exactly matching marker. Existing human or earlier unmarked drafts are not taken over. Release-ID-bound uploads prevent editing a release ID that was meanwhile replaced; name collisions lead to abort. GitHub offers no atomic transaction across tag, release and assets. No deviation is corrected by overwriting.

The actual native sandbox support on Ubuntu, the real NSIS extraction on Windows and the complete macOS app start remain runner acceptance points. Global security configurations are not changed. No `--no-sandbox` was added. A successful backend fixture on macOS would not be a product installer proof and is not stated as such here.

## Checks executed

Environment: Node.js `v22.16.0`, Darwin `arm64`, local working tree. No revision is invented; the repository had no integrated commit at the time of the check.

- `node --check scripts/release.mjs`: passed.
- `node --check scripts/release-installer-smoke.mjs`: passed.
- `node --test tests/unit/release*.test.mjs`: **21 passed, 0 failed, 0 skipped** in the last run after the MCP deny gate and platform-neutral path correction.
- Both workflows parsed with the installed `js-yaml` and existing jobs checked: passed.
- The native extraction negative test runs real `hdiutil verify` on this machine against a 1 MiB header fixture: expected rejection passed.
- Additional actual SDK test after provision of the MCP build: `node --input-type=module` calls `smokeMcpCli` with `require('electron')`, absolute `dist-mcp/server.cjs` and its own foreign working directory with spaces. **Passed:** `initialized: true`, exactly six tools, `deniedWithoutGrant: true`, `stderrBytes: 0`, exit 0. This is the real local Electron/CLI start; it is not yet an ASAR or installer proof.

An earlier intermediate run had 20 tests, 19 passed and one error: macOS resolves `/var` to `/private/var`. The ownership check compared the canonical candidate with the non-canonical temp directory. Both sides are now canonicalized; the error was fixed and the affected tests passed again. Synthetic smoke evidence in staging unit tests is explicitly only test fixture and not a native success proof.

Not executed: complete positive installer smokes on Windows/macOS/Linux, real GitHub release write accesses, signing/notarization with production certificates, overall product final acceptance. At the last file comparison the renderer entry points `src/App.vue` and `src/main.ts` were not yet present. The MCP build was then actually provided and checked locally as described above. These limits prevent an honest release-complete claim.

## Handover

Changed resources: `.github/workflows/ci.yml` (build step label only), `.github/workflows/release.yml`, `electron-builder.json`, `scripts/release.mjs`, new `scripts/release-installer-smoke.mjs`, `tests/unit/release.test.mjs`, new `tests/unit/release-smoke.test.mjs`, `docs/release.md`, this report. No package/lock, product code, ledger, Graphify or GitHub change by this correction run. No tags, releases, commits or pushes created.

Next step: independent Codex review of this package; after completed product integration, run the actual builds and native installer smokes on all three runner types. Test results and remaining findings in issue #24 are updated by the coordinator. Until then the ticket remains open; implementation and acceptance are reported separately.
