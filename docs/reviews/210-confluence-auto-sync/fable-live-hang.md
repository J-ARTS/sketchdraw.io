# #210: Investigation of the Supposed Live Hang (aborted)

- Ticket: J-ARTS/de.sketchdraw.io#210
- Worktree: `/Users/jeremyteichmann/.codex/worktrees/210-confluence-integration/de.sketchdraw.io`
- Tool / model: Claude Code, Claude Fable 5.2 (`claude-fable-5-2`)
- Date: 16.11.2026
- Time, tokens, cost: not measured, unknown (the run was interrupted by Root via SIGINT)

## Result

There is no reproduced hang and no correction. According to Root, the display "Diagramm wird nach Confluence übertragen …" (Diagram is being transferred to Confluence …) was an outdated screenshot or accessibility state; the first publication had already been confirmed at 08:43 local time. I therefore do not attribute anything to the renderer, a timeout or the tenant.

In this run I did **not change any product, test or configuration file in the worktree**. The only new file in the worktree is this report. The states of the five examined runs are untouched.

## What I actually did

**Read (without changes):**

- `src/renderer/lib/confluence-live-image.ts`, `src/renderer/state/confluence-live-sync.ts`, `src/domain/confluence-live.ts`
- `electron/plugin-service.ts` (lines 392–890 and 1020–1340), diff of `electron/main.ts` and `electron/preload.ts`
- `docs/reviews/210-confluence-auto-sync/live-git-fixture.json`, `integrated-live-build.json`, `docs/reviews/208-confluence-live/result.json`, beginning of the reference SVG and the reference drawing

**One isolated run in the browser** (headless Chromium via Playwright, the worktree's own dev server on port 5184, an invented desktop bridge, no Electron, no profile, no outbound network):

```
npm run test:ui -- --config /tmp/sketchdraw-210-fable-pw/hang.config.mts
```

Result: 2 of 2 passed (7.0 s). The exact AWS reference drawing was opened via the real store path, linked, rendered and handed to the invented bridge.

| Measurement point (ms after page start) | Page 1 `page:architecture` | Page 2 `page:live-doc` |
| --- | --- | --- |
| SVG set as image | 3533 (32,924 characters) | 3596 (9,620 characters) |
| Image loaded | 3566 | 3848 |
| PNG finished | 3596 | 3874 |
| Size in CSS pixels | 1601 × 1304 | 1281 × 1803 |
| PNG in device pixels | 3202 × 2608 | 2562 × 3606 |
| PNG bytes | 571,969 | 774,755 |

Handover to the bridge at 3874 ms, response at 3908 ms. Both PNGs could be decoded in the browser; status afterwards "Diagramm in Confluence aktualisiert." (Diagram updated in Confluence.), no page errors. Rendering both pages together took about 0.35 s.

**Fixture, as measured by the run:** `docs/reviews/208-confluence-live/aws-bedrock-agentcore.sketchdraw.json`, SHA-256 `bdf3038570b04d6b0141faa0bf2405238f2d24ff3923c0754eef1c10f62cc888`, 53,000 bytes, document `document:aws-bedrock-agentcore-live-doc-208`. Page 1 has 60 elements (13 rectangles, 14 connectors, 33 texts), page 2 has 2 (1 text, 1 annotation); no assets. The file was only read.

## What this run does not prove

- It ran in headless Chromium, not in Electron and not in the packaged build.
- I did not reproduce a hidden or concealed window.
- The main process, real HTTP and the tenant were not involved.
- The script contains two switches for artificially swallowing the image or `toBlob` callback (`dropImageEvents`, `dropToBlob`). They were never executed; there is no result for them.

## Observations from reading (no reproduced errors, no change)

These points confirm the independent reading finding. I did not observe any of them as misbehavior.

1. **No deadline in the rasterizer:** `rasterizeSvgToPng` waits without time limit for `image.onload`/`onerror` and for the `canvas.toBlob` callback. If one of them never arrives, the run stays in "syncing", and "Jetzt synchronisieren" (Synchronize now) is disabled in this state.
2. **One status for two phases:** The scheduler sets "syncing" before rendering and keeps it until the response from the main process. The interface does not show which phase is running.
3. **No overall deadline in the main process:** Each request is individually limited (20 s, uploads 60 s, via `AbortSignal` on the `fetch`). The total of a run with two new images can take several minutes.
4. **No unlimited wait point found** in `publishConfluenceLive`/`runLivePublish`, in the `liveQueue` or in the IPC path; every path read ends with a result. This is a statement from reading, not a test proof.

Whether a change should follow from this is Root's decision.

## Files

**New in the worktree:** only `docs/reviews/210-confluence-auto-sync/fable-live-hang.md` (this report).

`git status --short` showed the same file list before writing this report as at the start of the run. I did not touch any of these files in content.

**Outside the repo, under `/tmp/sketchdraw-210-fable-pw/`:**

| File | Purpose |
| --- | --- |
| `hang.config.mts` | Playwright configuration: port 5184, specs and results under `/tmp` |
| `hang/render-repro.spec.cjs` | Reproduction script with invented bridge and phase measurement |
| `hang-out/fixture-facts.json` | measured facts of the fixture |
| `hang-out/render-repro.json` | measurement log of the run |
| `hang-out/render-repro.png` | screenshot of the dialog after the run (not viewed) |
| `results-hang/` | Playwright output folder |

**Hashes:** Apart from the fixture hash above, I cannot provide any. `shasum` and `git hash-object` were rejected by the permission mode, and further test runs (from which I could have computed hashes) are prohibited. Root would have to compute the file hashes itself if needed.

## Rejected commands in this run

`node -e …` (fixture evaluation), `shasum -a 256`, `git hash-object`, a chained `grep | sort | uniq` line. `graphify` had already been blocked in earlier runs and was not tried again; I read the sources directly.

## Open items for Root

- Pixel check of the two images in the opened LiveDoc and the rest of the tenant acceptance.
- Decision whether observations 1 to 3 get their own follow-up ticket.
- Cleanup of the `/tmp` files, if desired.

No statement about success or failure on the tenant follows from this run.
