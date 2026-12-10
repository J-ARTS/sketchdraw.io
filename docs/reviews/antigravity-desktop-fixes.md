# Repair report (Antigravity) on the desktop findings #17, #22 and #23 (issues #8 / #15)

- **Responsible agent / role:** Google Antigravity (`logic`, `interface`, `iam`, `devops`)
- **Model:** Gemini 4 Argon (High)
- **Reference:** Issues [#8](https://github.com/J-ARTS/de.sketchdraw.io/issues/8), [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15), bugs [#17](https://github.com/J-ARTS/de.sketchdraw.io/issues/17), [#22](https://github.com/J-ARTS/de.sketchdraw.io/issues/22), [#23](https://github.com/J-ARTS/de.sketchdraw.io/issues/23), review findings in [docs/reviews/codex-desktop-findings.md](./codex-desktop-findings.md)
- **Tool use and scope adherence:** Exclusively file tools (`view_file`, `write_to_file`, `replace_file_content`). No shell/terminal commands (`run_command`), no permission changes. Independent regression tests ([tests/unit/desktop-review.spec.ts](../../tests/unit/desktop-review.spec.ts), [tests/unit/desktop-security.spec.ts](../../tests/unit/desktop-security.spec.ts)) as well as domain, renderer, configuration, ledger and graph files remained untouched.

---

## 1. Repaired findings

### Bug #17 — Recognize the trusted `app://sketchdraw` page safely despite WHATWG `origin === 'null'` ([electron/security.ts](../../electron/security.ts))

- **Cause:** The WHATWG URL parser in Node.js returns the property `parsed.origin === 'null'` for non-special custom schemes such as `app://sketchdraw/index.html`. A direct comparison `parsed.origin !== allowedOrigin` therefore rejected the bundled main page `app://sketchdraw/index.html` or `app://sketchdraw/`.
- **Fix:** In [`matchesAllowedOrigin`](../../electron/security.ts#L158-L228) and [`isAllowedRendererUrl`](../../electron/security.ts#L230-L249) `allowedOrigin` is parsed structurally and admitted exclusively for two categories:
  1. The privileged app scheme (`protocol === 'app:'`, `hostname === 'sketchdraw'`, `port === ''`, `host === 'sketchdraw'`), or
  2. An explicit tuple origin with `expected.origin !== 'null'` (e.g. `http://127.0.0.1:5173` in unpackaged dev mode).
- **Security boundaries:**
  - For the URL to be checked, `protocol`, `hostname`, `port`, `host`, empty credentials (`username === ''`, `password === ''`), the exact raw authority after `<scheme>//` (this also rejects empty credential or port separators such as `app://sketchdraw@/index.html` or `app://sketchdraw:/index.html`) and the permitted entry paths (`/` or `/index.html`) are checked.
  - Other opaque origins (`file:///index.html`, `data:text/html,app`, `blob:...`), deviating hosts/ports/authorities (`app://attacker/index.html`, `app://sketchdraw.evil/index.html`, `app://user@sketchdraw/index.html`, `app://sketchdraw:123/index.html`), other paths (`app://sketchdraw/other.html`) and subframes (`senderFrame.parent !== null`) continue to be rejected strictly.

### Bug #22 — Target-state guard for `save-as` and `exportFile` after dialog confirmation and before `rename` ([electron/persistence.ts](../../electron/persistence.ts))

- **Cause:** For `save-as` and `exportFile`, `writeBufferAtomically` was called without an expected target state, so between the return of the native save dialog and `fs.rename(tempPath, targetPath)` a file changed or newly created externally could be overwritten.
- **Fix:**
  - Immediately after the native dialog and the path canonicalization, the confirmed target state on disk is captured as `ExpectedTargetState` via [`readDiskVersionToken`](../../electron/persistence.ts#L604-L641):
    - If the target file already exists, `{ kind: 'version', versionToken }` is stored as the guard.
    - If the target file does not yet exist (`ENOENT`), `{ kind: 'missing' }` is stored as an explicit absence guard.
  - [`writeBufferAtomically`](../../electron/persistence.ts#L728-L814) checks via [`verifyTargetState`](../../electron/persistence.ts#L643-L726), both **before** the exclusive temporary file is created (`wx`, `0o600`) and **after** `writeFile` + `sync` + `close` immediately **before** `rename`, that:
    - for `{ kind: 'version' }` the target file still exists and has the same SHA-256 `versionToken`, or
    - for `{ kind: 'missing' }` no file has meanwhile been created at the target path.
  - On deviation `rename` is not executed, the temporary sibling file is guaranteed to be deleted via `unlink` in the `finally` block, and `{ status: 'conflict' }` is returned for `save-as`, or `{ status: 'error', code: 'EXPORT_CONFLICT' }` for `exportFile`.

### Bug #23 — Canonical file identity (`realpath`), shared lock across directory symlinks and preservation of file symlinks ([electron/persistence.ts](../../electron/persistence.ts))

- **Cause:** `path.resolve` resolves neither directory symlinks nor file symlinks. As a result, two paths to the same real file received separate locks via a directory alias, and a `rename` onto an open file symlink replaced the symlink with a regular file instead of updating the real target.
- **Fix:**
  - Existing targets are canonicalized via [`resolveCanonicalExistingPath`](../../electron/persistence.ts#L525-L527) using `realpath`; potentially new targets in `save-as` and `exportFile` are resolved via [`resolveCanonicalTargetPath`](../../electron/persistence.ts#L529-L541) first through `realpath(resolved)` and, on `ENOENT`, through `path.join(await realpath(path.dirname(resolved)), path.basename(resolved))`. `PersistenceFsAdapter.realpath` is optional and falls back to `fs.realpath` by default, so existing adapter mocks without a `realpath` method remain fully compatible.
  - `HandleRecord` binds `handleId`, `selectedPath`, `canonicalPath` and `versionToken` together. The in-process lock queue (`fileLocks`) and the canonical version state (`canonicalVersionByPath`, synchronized via [`syncCanonicalVersion`](../../electron/persistence.ts#L569-L579)) operate exclusively on `canonicalPath`.
  - Parallel `save` calls to the same real file via different directory aliases therefore share the same lock; after the first write has completed, the second call detects the changed version state and aborts deterministically with `{ status: 'conflict' }`.
  - If a document is opened and saved via a file symlink, the atomic write and `rename` target the resolved real target file (`canonicalPath`), while the file symlink under `selectedPath` remains unchanged as a symbolic link.
  - In addition, [`verifyTargetState`](../../electron/persistence.ts#L643-L726) checks before writing and immediately before `rename` that `selectedPath` still points to the same `targetPath` (`canonicalPath`); an external redirection of a symlink between opening/dialog and `rename` leads to `{ status: 'conflict' }` (or `EXPORT_CONFLICT`).

---

## 2. Documented operating-system residual limit and integration evidence

- **OS residual limit for the atomic `rename`:** Within the process, concurrent accesses to the same real target file are fully serialized via `runWithFileLock(canonicalPath)`. Relative to uncoordinated external operating-system processes, the two-stage check (before temporary file creation as well as immediately after `fsync`/`close` before `rename`) minimizes the conflict window to the smallest possible userspace interval. Since POSIX and Windows kernels provide no cross-platform atomic `rename-if-content-hash-equals` syscall, a fundamental operating-system residual limit remains in the sub-millisecond range between the second check and the `rename` syscall, as well as in the case of external symlink redirections, exactly within this micro-window, without cooperative/mandatory kernel locks.
- **Persisting integration evidence from the first run (`AG-D01` to `AG-D03`):**
  - `AG-D01`: All `electron/` and `src/platform/` modules use explicit relative imports without any `@/` alias dependency.
  - `AG-D02`: `electron/preload.ts` and `electron/ipc-contract.ts` require no Node built-ins whatsoever (`node:*`), so the preload script remains operable under `sandbox: true`, `contextIsolation: true` and `nodeIntegration: false`.
  - `AG-D03`: During the close handshake after "Save and close", the renderer may answer with `respondToClose(requestId, 'close')` only for `{ status: 'saved' }`, and must abort closing with `'cancel'` for `'conflict'`, `'cancelled'`, `'error'` or `'download-initiated'`. A finished GUI is explicitly **not** claimed in this desktop backend report.

---

## 3. Changed files

- [electron/security.ts](../../electron/security.ts) — `matchesAllowedOrigin` and `isAllowedRendererUrl` for `app://sketchdraw` (`origin === 'null'`) and strict authority/path/subframe defense (#17).
- [electron/persistence.ts](../../electron/persistence.ts) — `ExpectedTargetState` guards for `save-as` and `exportFile` (#22) as well as `realpath` canonicalization for existing targets/parent directories, shared canonical locks/versions and preservation of file symlinks (#23).
- [src/platform/browser-bridge.ts](../../src/platform/browser-bridge.ts) — Type cleanup of the error return value in `triggerBlobDownload` without behavior change.
- [tests/unit/platform/security-and-ipc.spec.ts](../../tests/unit/platform/security-and-ipc.spec.ts) — Added unit assertions for `isAllowedRendererUrl` with `app://sketchdraw` and opaque origins/authorities to be rejected (#17).
- [tests/unit/platform/persistence.spec.ts](../../tests/unit/platform/persistence.spec.ts) — Added unit tests for the `save-as`/`exportFile` pre-rename guards (#22) as well as directory symlink locks and file symlink preservation (#23).

---

## 4. Checks (to be run by Codex in the shell)

As instructed, no shell commands (`run_command`) were executed in this run. The following checks are to be run by Codex on the unchanged test suite:

1. `npx vitest run tests/unit/desktop-security.spec.ts tests/unit/desktop-review.spec.ts tests/unit/platform/` — *not run (the assignment prohibited shell access in this run; to be run by Codex).*
2. `npx tsc -p tsconfig.electron.json --noEmit` — *not run (no shell access in this run; to be run by Codex).*
3. `npm run build:electron` — *not run (no shell access in this run; to be run by Codex).*
4. `npm run test:electron` — *not run (no shell access; requires a built renderer and a real Electron runtime check by Codex).*
