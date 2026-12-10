# Mermaid diagrams via the Mermaid renderer (#279)

Status 23.11.2026. Implementation: Claude Code.

## What is implemented

- **Import:** Flowcharts (`flowchart`, `graph`) and sequence diagrams (`sequenceDiagram`) are converted into shapes as before. Every other diagram type is drawn by Mermaid itself (`src/renderer/lib/mermaid-render.ts`). The result is an image (PNG) on the drawing surface that carries its code (metadata `mermaid:code`).
- **Code panel:** Such an image shows its code. Changed code is applied with "Neu zeichnen" (redraw) or Ctrl/⌘+Enter; the image keeps its place and width. If Mermaid cannot read the code, the image remains unchanged and the panel shows what Mermaid reported. Drawing takes place on request, not on every keystroke: each drawing places a new image in the document.
- **Export:** SVG and draw.io contain the image (like every image). The Mermaid export offers the image as its own diagram and writes its code; an unchanged own export comes back as the whole document.

## Result with the examples from mermaid.js.org

The page https://mermaid.js.org/syntax/all-examples.html shows 81 examples in 34 diagram types (package `@mermaid-js/examples` 2.1.0). All 81 lie under `tests/fixtures/mermaid-examples/all/`.

| | Count | Result |
| --- | --- | --- |
| Flowchart, sequence diagram | 7 | editable shapes |
| all other types | 74 | drawn by Mermaid, as an image with code |
| not importable | 0 | |

ZenUML is not among the examples; Mermaid draws it only with an additional package, which is not bundled. Such code reports the reason Mermaid gives.

## Layout: ELK is not included

Mermaid 12 uses the layout ELK (`elkjs`) as default. `elkjs` is licensed under **EPL-2.0 or GPL-3.0-or-later**. Whether such a library should be shipped in the Sketchdraw installers (own end-user license) is a decision of the owner, not a technical one. Until then:

- The build replaces `elkjs` with a placeholder (`src/renderer/lib/stubs/elk.ts`, alias in `vite.config.ts`); in the built program there is no ELK code.
- Mermaid draws with its own layout (`layout: 'dagre'`), the layout of the versions before 12. All 74 examples are thereby drawn.
- Code that explicitly requests ELK (`layout: elk`) is not drawn, and it says so.

Consequence: the surface and edge routing of class, state and ER diagrams correspond to classic Mermaid, not to the new standard of mermaid.live. If ELK is to be shipped, it suffices to remove the alias and the layout setting and to add the license notices.

## Security

- Mermaid runs in the renderer (sandbox, no Node integration) with `securityLevel: 'strict'`: HTML in labels is treated as text, click actions are disabled.
- The drawing is loaded as an image (`<img>` with data address) and rasterized onto a drawing surface. No scripts run in an image and nothing is reloaded; only pixels enter the document.
- **Content Security Policy:** unchanged (`script-src 'self'`, `style-src 'self' 'unsafe-inline'`, `img-src 'self' data: blob:`). Mermaid needs no `eval`; the style information in the drawing falls under the already permitted inline styles. The browser test draws all 74 examples under this policy and checks that nothing was blocked; the Electron test does the same in the built program with a class diagram.
- Limits: code up to 50,000 characters (Mermaid's own limit), image up to 8 MB (limit for images in the document). Above that nothing is imported and the reason is named.
- `npm audit --omit=dev`: 0 vulnerabilities (23.11.2026).

## Package size

Measured on the built renderer (`dist/assets`, uncompressed):

| | Code | Source maps |
| --- | --- | --- |
| before #279 | 8.4 MB | 13.3 MB |
| with Mermaid, without further measures | 13.6 MB | 31.4 MB |
| with Mermaid, as shipped | 12.2 MB | 13.5 MB |

The installers pack `dist` completely. Therefore the build no longer ships source maps for pure library parts (Mermaid and what it loads) (`dropLibrarySourceMaps` in `vite.config.ts`); the maps of our own code remain. Increase therefore about 4 MB uncompressed instead of 23 MB. Mermaid is loaded only when such a diagram is imported or redrawn; the start of the app does not load it. The size of the installers themselves is not measured here (no installer build in this environment).

## Licenses

`THIRD_PARTY_NOTICES.md` names `mermaid` 12.3.0 (MIT) and the licenses of the 116 packages it brings along (MIT, ISC, BSD-3-Clause, Apache-2.0, MPL-2.0 OR Apache-2.0, Unlicense), and that `elkjs` is not shipped.

## Limits and open points

1. **One image, no shapes.** Parts of the diagram cannot be moved or connected individually. Real shapes for individual types (class, state, ER diagram) would be separate tickets.
2. **White background.** The image has a white background and Mermaid's light color scheme, also in the dark mode of the app.
3. **Font.** A rasterized image cannot load the fonts of the app; Mermaid draws with Helvetica/Arial or the system font. The font can differ slightly between operating systems.
4. **Old images remain in the document.** Each redraw adds an image; the previous one remains for "Undo" and is not removed (this applies to all images in the document, not only these).
5. **P2P and MCP.** Guests and agents see image and code. If an agent changes the code via MCP, the image is not redrawn; that happens only when someone chooses "Neu zeichnen" in the app.
6. **Flowcharts that the own reader does not understand** continue to report their error and do not fall back to Mermaid.

## Correction 23.11.2026: package size (#306)

The statement "increase about 4 MB" in this report applied only to the renderer bundle and was wrong for the installers. `mermaid` was listed under `dependencies`; electron-builder packs such entries with their entire tree (115 packages, roughly 200 MB) additionally as `node_modules` into the app archive. The installers of v0.1.10 were therefore 24 MB (Windows), 36 MB (Linux) and 45 MB (macOS) larger than those of v0.1.8.

Fixed: `mermaid` is now under `devDependencies` (the renderer bundle still contains it). Measured locally (Linux, `electron-builder --dir`): `app.asar` 257.7 MB → 90.2 MB; the packaged app still draws Mermaid. The installers will only become smaller with the next release; the sizes of the three platforms are not measured until then.
