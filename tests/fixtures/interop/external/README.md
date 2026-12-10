# Real external-program check, 17.10.2026

All contents are our own synthetic test data without private information. `generate-external.mjs` generates the source documents with the actual Sketchdraw export functions. The raw files from `app.diagrams.net` were exported through its visible interface and copied from Downloads here unchanged.

| File | Origin |
| --- | --- |
| `synthetic.sketchdraw.json` | Synthetic schema-1 source document. |
| `sketchdraw-export.svg`, `sketchdraw-export.drawio` | Current real adapter outputs; draw.io contains the corrected visible container projection. |
| `sketchdraw-export-before-container-fix.drawio` | Actual first adapter output with invisible `group` container, retained as pre-evidence. |
| `diagrams-net-edited.drawio` | Real compressed XML download from diagrams.net 32.5.4 after visible change "Input label only" → "Edited in diagrams.net", still before the container correction. |
| `diagrams-net-container-fixed.drawio` | Second real compressed download after loading the corrected export. |
| `diagrams-net-loaded.jpg`, `diagrams-net-edited.jpg` | Previous display and real text editing. |
| `diagrams-net-container-fixed.jpg` | Re-checked container with frame, fill and label at the top. |
| `chromium-svg.jpg` | Direct SVG display in Google Chrome 155.0.8059.82. |

The import into diagrams.net took place via **Extras → Edit Diagram** (Extras → Diagramm bearbeiten), with the unchanged `mxGraphModel` from the exported `.drawio` file. The browser upload path **File → Open from → Device** (Datei → Öffnen von → Gerät) provided no usable file selection dialog. The download event observation also ran into a timeout; the downloads actually generated were present locally and were checked by the chosen name. This is a real format/display/editability check, not evidence of a passed browser file selection dialog.

Details and check commands: `docs/reviews/codex-interop-external-acceptance.md`. These subfolder fixtures are to be distinguished from the explicitly handwritten references in the parent folder.
