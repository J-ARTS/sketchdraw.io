# B8 – confirmed upload is lost in the persisted journal

Independent Codex probe, registered scope #210 comment 6916090034. Checked on 2026-11-16 at 12:20:39 UTC, after-hashes 12:20:57 UTC. No product or repository test file changed; no app, no tenant, no real network connection. The synthetic profile lay exclusively under `/tmp` and was removed after evaluation. No parallel writes to the settings.

## Result: material finding confirmed (P2)

1. Two images successfully published, both with confirmed attachment version 1; `published` contains both, `pending` is empty.
2. Both images changed. The first upload is applied server-side and answered with version 2. The second upload synthetically returns HTTP 403 **before** an application.
3. Result of the service: `failed`, `uploaded: 1`. The simulated server contains image 1 v2 and image 2 v1.
4. **File:** `published` remains v1/v1, `pending` contains both images with base version 1. **Memory:** `published` is correctly v2/v1, `pending` contains only image 2.
5. Service instance terminated and restarted from exactly this file; remote responses deliberately return no digest. The retry already fails at image 1 with "Confluence bestätigt seinen Inhalt nicht" (Confluence does not confirm its content), although its previous upload was successfully confirmed. No further upload is triggered. The outdated file content is preserved.

The successful reproduction (process exit 0) is **not a passed product regression test**. `findingReproduced: true`, `productRegressionPass: false` in `result.json`.

## Cause and smallest correction contract

Source: `electron/plugin-service.ts`, snapshot SHA256 `87caa6ee618fa3cfcd8d0e215d9a96474d5f2fb161a57e9e2da05d0699f686dc`.

- `remember()` passes the mutable working maps directly to the profile state (1255–1264).
- `updateLiveLinks()` checks with `parseConfluenceLinks`, but discards the freshly created objects of that and stores the original references (742–750).
- `mutateStore()` serializes these references and then takes them over into `this.profiles` (532–549).
- After the intent backup (1326–1327), the confirmed uploads mutate the same maps (1334–1335). On error, `remember()` therefore compares aliased, identical memory maps and skips the necessary file backup (1259, error path from 1369).
- After restart, the journal resolution re-evaluates the first upload as unconfirmed (1295–1300) and correctly stays cautious when the digest is missing, here however because of a wrong journal.

Minimal fix: the persisted profile state and the mutable run maps must be independent objects. For example, in `updateLiveLinks` **store the return value of `parseConfluenceLinks()`**, including its `undefined` case for empty links; this parser rebuilds maps and entries. Alternatively, copy the maps completely when they transition into the profile state. Ownership proofs, historical attachments, pending intents and the cautious handling of truly unknown upload outcomes must be retained. No blanket removal of pending entries and no acceptance of unknown remote versions.

Required regression after the fix: the same case with an existing successful two-image publication, without additional settings writes. After a partial failure, the file must contain `published` v2/v1 and `pending` only image 2; after restart without a remote digest, exclusively image 2 is transferred, image 1 remains v2, then `synced` and empty pending. The previous partial-upload check with initially empty `published` and parallel configuration writing does not reliably cover this alias case.

## Execution and status limit

Working tree: `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`.

Actually executed, both exit 0:

```text
node /tmp/sketchdraw-210-b8-alias-probe/build.mjs
node /tmp/sketchdraw-210-b8-alias-probe/probe.mjs
```

The harness uses the real `PluginService`/domain functions and an in-memory Confluence transport oriented to the existing service tests. The helper functions were read once from the test prefix; Vitest was replaced by a functionally identical simple `vi.fn` wrapper. PNG and request contracts correspond to the existing fixture. No Vitest/native/build script of the repository was run; esbuild bundled exclusively to `/tmp`.

All 22 actually bundled product sources were archived as exact snapshot files under `source/` at bundle creation. Their hashes were unchanged after bundle creation and after the probe. The service test file read as a helper template also remained unchanged. Complete values: `manifest.json`; bundle dependencies: `metafile.json`.

- Harness `probe.ts`: `b21e04d1407733f70fc39b4297cf741884d0e55311e76a573f6ed49ab826ecf3`
- Executed bundle `probe.mjs`: `4f1be27eb32581d7687a54c78ea1ef489ea71963a86fbf17ae48ec189bda3e00`
- Result `result.json`: `7dea191ee3aa9944b348b842789fb7408ec2a08f641d2c2fff25c7588cea09e8`

The probe proves the service/file-state error and its effect on restart with a missing remote digest. It is not a real Confluence, GUI or Electron restart proof. No correction implemented or accepted yet.
