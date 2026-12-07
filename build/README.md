# App-Icon

- `icon-source.png` – Vorlage des Icons, wie geliefert (Icon-Körper auf dunklem Hintergrund). Nur diese Datei wird von Hand ersetzt.
- `icon.icns` (macOS), `icon.ico` (Windows), `icons/<n>x<n>.png` (Linux) – daraus erzeugte Installer-Icons; `electron-builder.json` verweist darauf.
- `../public/app-icon.png` – Fenster-Icon unter Windows/Linux und Icon im Browser-Tab.

Neu erzeugen nach einem Tausch der Vorlage (benötigt Python 3 mit Pillow):

```bash
python3 tools/build-app-icons.py
node --test tests/unit/app-icon.test.mjs
```

Das Skript stellt den Icon-Körper frei (transparenter Rand), setzt ihn für macOS auf das übliche Raster (824 von 1024 px mit weichem Schatten) und füllt für Windows und Linux die Fläche bis auf einen schmalen Rand. Die erzeugten Dateien werden eingecheckt; die Release-Pipeline erzeugt sie nicht selbst.

# Dokument-Icon

- `document.icns` (macOS), `document.ico` (Windows) – das Symbol einer `.sketchdraw`-Datei (#322): ein Blatt mit umgeknickter Ecke und dem Zeichen der App. `electron-builder.json` verweist in `fileAssociations` darauf.

Neu erzeugen nach einem Tausch des App-Icons (benötigt das Chromium der UI-Tests, `npx playwright install chromium`):

```bash
node tools/build-document-icons.mjs
node --test tests/unit/app-icon.test.mjs
```

Das Zeichen stammt aus `icons/1024x1024.png`; die weiße Kachel darum blendet das Skript aus. Die erzeugten Dateien werden eingecheckt.
