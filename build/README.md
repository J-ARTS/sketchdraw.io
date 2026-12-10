# App icon

- `icon-source.png` – template of the icon as delivered (icon body on a dark background). Only this file is replaced by hand.
- `icon.icns` (macOS), `icon.ico` (Windows), `icons/<n>x<n>.png` (Linux) – installer icons generated from it; `electron-builder.json` references them.
- `../public/app-icon.png` – window icon under Windows/Linux and icon in the browser tab.

Regenerate after replacing the template (requires Python 3 with Pillow):

```bash
python3 tools/build-app-icons.py
node --test tests/unit/app-icon.test.mjs
```

The script frees the icon body (transparent margin), sets it to the usual grid for macOS (824 of 1024 px with a soft shadow), and for Windows and Linux fills the area up to a narrow margin. The generated files are checked in; the release pipeline does not generate them itself.

# Document icon

- `document.icns` (macOS), `document.ico` (Windows) – the symbol of a `.sketchdraw` file (#322): a sheet with a folded corner and the app's mark. `electron-builder.json` references them in `fileAssociations`.

Regenerate after changing the app icon (requires the Chromium of the UI tests, `npx playwright install chromium`):

```bash
node tools/build-document-icons.mjs
node --test tests/unit/app-icon.test.mjs
```

The mark comes from `icons/1024x1024.png`; the script hides the white tile around it. The generated files are checked in.
