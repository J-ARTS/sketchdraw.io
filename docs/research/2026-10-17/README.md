# UI research: evidence index, 17.10.2026

Issue [#5](https://github.com/J-ARTS/de.sketchdraw.io/issues/5), run `codex-research-001`. Recorded by: internal Codex support. Evaluation: [design research](../../design-research.md).

The JPEGs are unchanged screenshots of our own public browser tabs in the Codex in-app browser on macOS, each **1280 × 720 pixels**. They show the UI actually visible in this session and not reconstructed mockups. Date: 17.10.2026, recording period roughly 14:15–14:18 Europe/Berlin according to local file timestamps. No account sign-in, no user diagrams, no sharing, no file storage in a third-party product. Foreign product design serves exclusively as research evidence.

## Recordings and flows

| File | Source | Visible state / flow |
| --- | --- | --- |
| [excalidraw-start.jpg](excalidraw-start.jpg) | [Excalidraw](https://excalidraw.com/) | Empty start view; toolbar, save hint and canvas actions. |
| [excalidraw-rectangle-tool.jpg](excalidraw-rectangle-tool.jpg) | Excalidraw | Click on rectangle; left properties visible; no shape created. |
| [excalidraw-library.jpg](excalidraw-library.jpg) | Excalidraw | Library opened; empty state and close/leave open. |
| [excalidraw-collaboration.jpg](excalidraw-collaboration.jpg) | Excalidraw | Collaboration dialog opened; no session started or link exported. Escape closes and returns focus to the trigger. |
| [azure-start.jpg](azure-start.jpg) | [Azure Diagrams](https://azurediagrams.com/) | Entry with examples and empty work area. |
| [azure-canvas.jpg](azure-canvas.jpg) | Azure Diagrams | New empty work area; permanent left service catalog. |
| [azure-search.jpg](azure-search.jpg) | Azure Diagrams | Search for `storage`; one service entry with main label and subtitle. Click on the text showed no visible change. |
| [azure-search-empty.jpg](azure-search-empty.jpg) | Azure Diagrams | Search for `sketchdraw-nomatch-001`; empty results area without explanatory text. |
| [diagrams-start.jpg](diagrams-start.jpg) | [diagrams.net](https://app.diagrams.net/) | Empty untitled document with library on the left and format area on the right. |
| [diagrams-libraries.jpg](diagrams-libraries.jpg) | diagrams.net | More-shapes dialog; subsequently cancelled, no selection saved. |
| [diagrams-mermaid.jpg](diagrams-mermaid.jpg) | diagrams.net | Arrange → Insert → Mermaid; default text, diagram/image and preview. |
| [diagrams-mermaid-error.jpg](diagrams-mermaid-error.jpg) | diagrams.net | Preview with `not-a-diagram`: error dialog; draft remains preserved afterwards. Nothing inserted into the diagram. |
| [diagrams-mermaid-close-confirm.jpg](diagrams-mermaid-close-confirm.jpg) | diagrams.net | Attempt to close the modified code draft triggers a confirmation prompt; prompt cancelled. |

Additional observation without a separate image: the Mermaid preview for `graph TD` followed by `A -->` showed A as a single shape and no error. This does not prove strict parser validation. After confirming the error about the unknown diagram type, the entered text remained visible. The confirmation to discard was not executed.

## Sources and limits

All source accesses: 17.10.2026. Live observations are limited by the images above and the described sequence. Accessibility trees were used to operate and check the visible names; they are not a complete screen-reader/WCAG proof. No build numbers, transport details, rendering performance or completeness of the foreign products checked.

- [draw.io: Editor themes](https://www.drawio.com/docs/manual/editor/appearance/) supplements the live-observed default view with documented alternative layouts; none of them was switched live.
- [draw.io: Mermaid](https://www.drawio.com/docs/manual/mermaid/) and [Insert Mermaid code](https://www.drawio.com/docs/manual/insert/insert-mermaid/) describe re-editing of code inconsistently. No complete round trip of the reference was carried out; no blanket claim on this.
- W3C foundations for the proposed test matrix: [Keyboard](https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html), [Dragging Movements](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), [Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html), [Focus Not Obscured](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html).

## Integrity

The associated file [screenshots.sha256](screenshots.sha256) contains SHA-256 checksums of all 13 JPEGs. The files remain local and uncommitted until the coordinator performs the repository integration. The index proves research, not a completed Sketchdraw implementation.
