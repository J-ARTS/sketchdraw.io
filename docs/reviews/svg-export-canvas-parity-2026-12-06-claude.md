# SVG export pixel-identical to the canvas: contract change and concerns

Status: 06.12.2026. Reference: [#316](https://github.com/J-ARTS/de.sketchdraw.io/issues/316). Author and executing tool: Claude Code (model Claude Fable 5.2). Intended for review by Codex (architecture); the change touches the shared contract `docs/contracts-interop.md`.

## What changes

1. **New rendering `svg-v5`.** The export draws shapes, containers, lines, line ends and simple text with the same values as `ElementView.vue`. The calculation paths for text on connectors and for polygon outlines have been moved from `src/renderer/lib` into the domain for this purpose (`domain/connector-label.ts`, `domain/shapes.ts`); the previous names in the renderer remain and are passed through. `svg-v1` to `svg-v4` remain renderable for comparison.
2. **Font files in the SVG file.** `InteropExportOptions.fonts` and `svgFontNeeds` are new. If the caller passes font files, the export writes a `<style>` with `@font-face` rules. The export dialog has a preselected, deselectable option for this.
3. **Import.** A stylesheet that contains only such font rules does not count as the compared image and is passed over without diagnostics. The import continues not to load any fonts.

## Concerns

| No. | Concern | Failure case | Impact | Decision / alternative |
| --- | --- | --- | --- | --- |
| 1 | The contract excluded CSS stylesheets and silently embedded font files in the SVG. | A file now contains a `<style>`. | Programs that reject stylesheets in SVG could object to the file; the file grows by about 55–65 KB per font (Latin part). | Without the fonts the file is not pixel-identical: on a machine without Inter the text appears in Helvetica/Courier (measured: 13,253 and 26,294 deviating pixels in two sample files, with fonts 0). The embedding is therefore tied to a visible option and named in the contract as the only exception. Alternative: option off by default — then the default export is not pixel-identical. |
| 2 | A stylesheet could contain more than fonts and still count as its own file. | Someone adds `text{fill:red}` to the stylesheet. | The embedded document would override a changed image. | Only a stylesheet without attributes that consists entirely of rules of the form written by the export is passed over (`isEmbeddedFontSheet`, anchored expression without backtracking across rule boundaries). Anything else leads to `EMBEDDED_MODEL_STALE` (test present). |
| 3 | An exchanged font file can make characters look different without the comparison noticing. | Foreign font under the name `Inter Variable` in a passed-on file. | The image of the file shows text differently from what the document contains. On import the app shows the document with its own fonts; the file's font is never loaded. | Accepted: the comparison protects against an image edited in another program being overwritten by the embedded document; a font is not an edit of the content. |
| 4 | The baseline is rounded to whole pixels. | File is displayed at 150 % or in Firefox/Safari. | Text can sit one device pixel differently than on the canvas at the same zoom. | Measured and assured is equality in Chromium at 100 %. The alternative `dominant-baseline="text-before-edge"` would be the same in Chromium at every zoom, but is read incorrectly by programs without this property (text one line too high). |
| 5 | `-webkit-font-smoothing` on the root element is not a standard property. | Strict checkers report an unknown property. | No effect on the rendering outside macOS WebKit/Blink. | Without the specification, on macOS 9,330 pixels deviate slightly (sample file). It is set as a `style` attribute on the root element, not in a stylesheet. |
| 6 | Files embedded with fonts pass on font software. | Passing on the SVG file. | License obligations under OFL-1.1. | The partial files come unchanged from the bundled packages; copyright and license notices are in the font files themselves. No legal review. |
| 7 | Not all element types are pixel-identical. | Document with cards, frames, tables, annotations, BPMN or sequence parts. | These parts look similar as before, not identical. | Named in the contract and the ticket; not part of #316. |

## Evidence

- Measurement via the import and export dialog on the 150 sample files of the skill `drawio-design`: 0 deviating pixels in all files (13,138 elements), both with the app's fonts and as a standalone file.
- The copy of the canvas elements photographed for the measurement is byte-identical to a photo of the real canvas (two files checked).
- Tests: `tests/unit/interop/svg-canvas-picture.spec.ts`, `tests/unit/renderer/svg-fonts.spec.ts`, `tests/ui/interop.spec.ts` ("pixel for pixel").
