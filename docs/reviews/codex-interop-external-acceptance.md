# Real Interop Acceptance with External Programs — #12/#15

17.10.2026, Codex (`setup_integration`). Baseline revision `f8c55fb2d8250b236aa133609462894a402db40a` plus a targeted local container correction and test artifacts. No new commit, push or release by this agent. Environment: macOS/Darwin arm64, Node v22.16.0, installed Google Chrome **155.0.8059.82**, diagrams.net web app per the visible Help menu **v32.5.4**.

## Procedure and confirmed results

`node tests/fixtures/interop/generate-external.mjs` produced only our own synthetic test data: container, rectangle, ellipse, diamond, bound connector and text. Export used the real functions from `src/interop/`, including our own metadata. No user file was transmitted to any external service. The first generator run with Node bundling failed on a dynamic library import; browser-compatible bundling of the already browser-pure adapters resolved the generator problem. No product change was needed for that.

1. **SVG in real Chromium:** The unchanged `sketchdraw-export.svg` was opened via a short-lived local server bound only to `127.0.0.1`. Screenshot and DOM confirm six visible texts, two rectangles including the container frame, one ellipse, one polygon and one connector. `viewBox="23 23 714 434"`. Native labels are legible, including `label` without `text` and `text:''` with label fallback.
2. **Export into diagrams.net:** New dedicated test tab at `https://app.diagrams.net/`. Loaded the real `mxGraphModel` part of the exported file via **Extras → Edit Diagram → Apply**. Rectangle, ellipse, diamond, connector and all labels appear in the external program as native editable objects. The root user-object wrapper with `sketchdrawInterop` was accepted and preserved on the real re-export.
3. **Editing and the real file:** Double-clicked the rectangle label in the interface and changed it to `Edited in diagrams.net`. Then used **File → Export as → XML → Compressed → Export → Download**. The real 2,620-byte file `diagrams-net-edited.drawio` was taken unchanged from Downloads.
4. **Re-import:** The test `external.spec.ts` imports this actual external-program file. Six elements, the changed label and both bound connector anchors are preserved. The old text is not restored; embedded additional data is discarded with `EMBEDDED_MODEL_STALE` because the native projection changed.

## Rendering defect found and corrected

The first real diagrams.net rendering showed **no frame and no fill for the container**: the export used `group`, and mxGraph draws this group type invisibly. The pre-fix state is preserved in `diagrams-net-loaded.jpg` and `sketchdraw-export-before-container-fix.drawio`. Root explicitly approved the targeted correction.

`src/interop/export.ts` now uses the normal native rectangle shape with `container=1`; stroke, fill, bounds and parent relationships remain. `verticalAlign=top` keeps the container label above the child objects. The first control view without this additional alignment centered the title and overlapped a child; that was also corrected before the final proof.

The actually corrected export was loaded again via the visible XML dialog. **Frame, fill, title at top and unchanged child positions visually confirmed**. Then downloaded again from diagrams.net as a compressed file (`diagrams-net-container-fixed.drawio`, 2,640 bytes). The re-import checks container bounds `(40,40,680,320)`, fill `#f7f9fc`, stroke `#16243a` and rectangle position `(80,115)` with container parent. An additional regression produces the portable projection **without** our own metadata and checks native styles and local child coordinates `(40,75)`.

## Checks and evidence

- `./node_modules/.bin/vitest run tests/unit/interop`: **35/35 passed**, three files, last run 16:48:10, 353 ms; no skipped tests. Includes the three new external checks and the existing internal/root regressions.
- `./node_modules/.bin/tsc --ignoreConfig --noEmit --strict --noUnusedLocals --noUnusedParameters --noUncheckedIndexedAccess --skipLibCheck --target ES2022 --module ESNext --moduleResolution Bundler --lib ES2023,DOM --types node src/interop/*.ts tests/unit/interop/*.spec.ts`: **passed**, exit 0.
- Files and screenshots: `tests/fixtures/interop/external/`; provenance table there in `README.md`.
- SHA-256 of the real first download: `5c7f785c668c7f2d1e418cd3894931d67976a8f00b274225f80fff808069ded1`.
- SHA-256 of the real final download: `e677a05db4ddd75c1a090b5fe2fb06dfba4c2b93e07423dde21efb86fd198f94`.

![Corrected container in the actual diagrams.net](../../tests/fixtures/interop/external/diagrams-net-container-fixed.jpg)

![Unchanged SVG export in the actual Chromium](../../tests/fixtures/interop/external/chromium-svg.jpg)

## Exact limits

The available in-app browser was not usable; the existing real Chrome was checked via browser control. **File → Open from → Device** produced no usable file chooser event and no visible native file dialog. The XML editor was the verified import path. Therefore no passed file-dialog/upload test is claimed. Observation of the download event also ran into a timeout, although Chrome had actually saved the selected files to Downloads; this existence, content and hashes were checked independently afterwards.

This is a limited real acceptance of the six named element types and one edited external-program export. It does not replace the overall product acceptance of all images, provider icons, complex text layouts, multi-page files, all browser/OS combinations, or the Electron file dialogs. Font/label placement may deviate according to the export report; what was tested was visible data, basic geometry and editability, not pixel equality. No blanket lossless conversion of foreign formats is claimed.
