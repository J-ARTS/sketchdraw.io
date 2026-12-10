# Independent desktop review and repair order

Tickets #8/#15, bugs #17/#22/#23. macOS arm64, Node 22.16.0, Vitest 5.0.5. The first Antigravity run is complete; root built Main/Preload successfully and checked TypeScript. No GUI approval.

- #17: Node's WHATWG URL returns the origin `null` for app://sketchdraw/index.html. That is why our own IPC page fails. Use an explicit check of scheme/hostname/port/authority; do not allow all opaque origins with `null`. `tests/unit/desktop-security.spec.ts`: 1/2 passed.
- #22: Save-as/export do not pass an expected version; the writer then skips the version check. After the dialog and before writing, capture the existing content or the explicit absence, and check again before the rename. On save-as: conflict; on export: error/EXPORT_CONFLICT. Never overwrite a competing file.
- #23: `path.resolve` is not a canonical file identity. Directory symlink aliases need a shared lock; a document opened via a file symlink should save to its real target and keep the link. Resolve existing targets with `realpath`; for new targets use the real parent plus the leaf name; document the secure target binding and race boundaries.

`tests/unit/desktop-review.spec.ts`: 4 failed, 3 control cases passed. Real temp files and deterministic race hooks; an ordinary save protects against external changes, and browser cancel and download errors clean up correctly. Do not modify the independent tests.

After the repair: `npx vitest run tests/unit/desktop-security.spec.ts tests/unit/desktop-review.spec.ts tests/unit/platform/`; `npx tsc -p tsconfig.electron.json --noEmit`; `npm run build:electron`. The shell run is performed by Codex. Native dialogs, renderer and Windows/Linux remain separate evidence.
