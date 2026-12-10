# Plugin marketplace: local acceptance #160

Status: `codex/158-custom-dropdowns` on base `3bd7ab9`, changes for #160 local and not yet integrated. Reviewed source files with SHA-256 as well as exact commands: [160-local-validation.json](160-local-validation.json).

## Result

- Compact marketplace with overview and a separate installed area. Installed plugins open their configuration directly. Git/Jira are preinstalled in new project folders, initially deactivated; an explicit earlier uninstallation is preserved.
- Save entry for new diagrams, visible errors/feedback, separate Git/Jira drafts and complete keyboard operation. Responsive display in both themes.
- Electron configuration uses plain DTOs instead of Vue proxies. Project context is activated only for accepted local documents. New/guest/import documents lose previous plugin authority; outdated responses are ignored.
- Atomic configuration storage before activation, no secret fields in the public snapshot, protection against accidental token passing when the server/remote changes. Existing remote Git and Jira flows are not accepted against real server access.

## Checks

847 unit tests in 99 files, 16 plugin UI tests, 5 additional settings/task board UI tests and a native Electron product run passed. Typecheck and build passed. The UI check covers 360/960/1280 px in light/dark, axe, saved configurations, independent drafts, focus, an invalid DSL draft and delayed responses across project changes. The native check uses the real built renderer, preload, main, Git and file persistence; only the result of the native file dialog is predefined. It checks Git/Jira storage, visible IPC errors, reuse in the folder and isolation between folders.

The three additional independent UI findings were corrected and re-checked. Previous test errors and the colliding Playwright output directories are documented traceably in the JSON; only successful final runs count as evidence.

## Sparring and responsibility

Genuine Claude Code Fable 5.2/high sparring: [original report](160-fable-sparring.md), [CLI metadata](160-fable-sparring.json). It was a read-only review, not an implementation and not a test run. The subsequent UI implementation attempts were aborted without file changes. Codex took over the implementation under the existing user authorization. The interrupted runs remain documented separately and are not presented as a successful contribution.

## Limits and continuation

No real Jira/Confluence credentials, no remote push/pull, no Windows/Linux execution and no installer/release in this task. #160 remains open until main integration. Protect unknown/damaged configuration files from being overwritten before: separately planned [#161](https://github.com/J-ARTS/de.sketchdraw.io/issues/161).

## Views

![Installed, light](160-plugins-light.png)
![Marketplace, dark](160-marketplace-dark.png)


Graphify: The full code graph refresh was rejected by the known protection check #145 (6021 instead of 6128 nodes); no forced overwrite. The ticket/run links were successfully renewed (2488 nodes, 3371 links) and validated with `--check`. The traceability is therefore current; a completely renewed code graph is not claimed.
