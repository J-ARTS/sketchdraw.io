# Dateiendung `.sketchdraw` und Öffnen per Betriebssystem: Vertragsänderung und Bedenken

Stand: 07.12.2026. Bezug: [#322](https://github.com/J-ARTS/de.sketchdraw.io/issues/322). Verfasser und ausführendes Werkzeug: Claude Code (Modell Claude Fable 5.2). Zur Prüfung durch Codex (Architektur) und Antigravity (Schnittstellen, DevOps) vorgesehen; die Änderung berührt die Desktop-Brücke und die Installer-Konfiguration.

## Was sich ändert

1. **Endung.** Ein neues Dokument wird als `<Titel>.sketchdraw` vorgeschlagen (`FILE_EXTENSION` in `src/renderer/lib/savestate.ts`), bisher `<Titel>.sketchdraw.json`. Der Inhalt ist unverändert JSON. `.sketchdraw.json` und `.json` werden weiter geöffnet; eine geöffnete Datei behält beim Speichern ihren Namen.
2. **Verknüpfung.** `electron-builder.json` enthält `fileAssociations` für `sketchdraw` (MIME-Typ `application/vnd.sketchdraw+json`, Rolle Editor). Die App ist Eigentümerin der Endung (`rank: Owner`), damit das System sie von sich aus vorschlägt; Dateien tragen das Dokument-Icon `build/document.icns` bzw. `document.ico` (erzeugt von `tools/build-document-icons.mjs`). Für macOS ist die Endung zusätzlich als eigener Typ `io.sketchdraw.document` erklärt, der `public.json` entspricht (`mac.extendInfo.UTExportedTypeDeclarations`).
3. **Übergabe einer Datei.** `electron/launch-file.ts` erkennt einen Dokumentpfad unter den Startargumenten; `open-file` (macOS) und die Argumente (Windows, Linux) führen zu `deliverOpenFile`. Der Hauptprozess merkt sich nur den Pfad. Der Renderer holt das Dokument über `DesktopBridge.onOpenFile?` ab (Kanäle `OPEN_FILE_EVENT` ohne Nutzlast und `OPEN_FILE_TAKE`); die Antwort hat die Form von `OpenDocumentResult` und entsteht in `DocumentPersistenceService.openDocumentAtPath` auf demselben Weg wie nach dem Dialog (Größengrenze, Validierung, Handle).
4. **Renderer.** Die Zeichenfläche ersetzt das offene Dokument über denselben Übergang wie „Öffnen“; ungespeicherte Änderungen werden vorher abgefragt, ein Abbruch verwirft die übergebene Datei.

## Bedenken

| Nr. | Bedenken | Fehlerfall | Auswirkung | Entscheidung / Alternative |
| --- | --- | --- | --- | --- |
| 1 | Ein Doppelklick öffnet Dateien fremder Herkunft ohne den Umweg über den Dialog. | Jemand erhält ein Archiv mit `plan.sketchdraw`, einer `.sketchdraw-plugins.json` und einem `.git` daneben. | Der Audit-Befund H-01 (#319: stille Übernahme der Projektkonfiguration, Codeausführung über einen mitgebrachten Git-Hook) ist mit einem Doppelklick erreichbar. | Nicht in #322 behoben. Vor einem Release mit Dateiverknüpfung sollte H-01 behoben sein (Übernahme nur nach Zustimmung). |
| 2 | Der Renderer könnte einen beliebigen Pfad lesen lassen. | Kompromittierter Renderer ruft den Abholkanal auf. | Keine: Der Kanal nimmt keinen Pfad an und gibt nur heraus, was der Hauptprozess selbst vom Betriebssystem bekommen hat, und nur einmal. | Durch den Electron-Test belegt (`tests/electron/open-file.spec.ts`). |
| 3 | `.json` wird als Dokumentpfad angenommen. | Start mit einer beliebigen JSON-Datei als Argument. | Die Datei wird gelesen und als Dokument geprüft; ist sie keines, erscheint eine Fehlermeldung. Größer als die Dokumentgrenze wird sie nicht gelesen. | Hingenommen, damit „Öffnen mit“ für bestehende `.sketchdraw.json`-Dateien funktioniert. Verknüpft wird nur `.sketchdraw`. |
| 4 | Die Verknüpfung selbst ist nicht auf den Zielplattformen geprüft. | Installer registriert die Endung nicht oder das Symbol fehlt. | Doppelklick öffnet die App nicht. | Geprüft ist die Konfiguration, der Start der gebauten App mit Dateiargument sowie `open-file` und, an einem unsignierten macOS-Paket, dass `Info.plist` den Dokumenttyp mit `LSHandlerRank = Owner`, das Dokument-Icon und den erklärten Typ enthält. Auf dem Entwicklungsrechner lag am 07.12.2026 nur ein Paket vom 13.11.2026 ohne diese Einträge, deshalb schlug macOS die App dort nicht vor. Die Prüfung im installierten Paket (macOS, Windows, Linux) steht aus und gehört zum nächsten Release-Lauf. |
| 5 | Unter Windows und Linux startet jede Datei einen eigenen Prozess. | Zwei Dateien nacheinander doppelt angeklickt. | Zwei Fenster in zwei Prozessen, wie schon bei Sitzungslinks. | Unverändert zur bestehenden Entscheidung (mehrere Instanzen erlaubt). |
| 6 | Andere Werkzeuge erwarten `.sketchdraw.json`. | Skripte oder Agenten suchen Dokumente über die alte Endung. | Neue Dateien werden nicht gefunden. | In `src/` und `electron/` hängt nichts an der alten Endung; der Skill und externe Skripte sind nicht geprüft. |

## Nachweis

- `tests/unit/platform/launch-file.spec.ts`, `tests/unit/renderer/open-file.spec.ts`, `tests/electron/open-file.spec.ts`.
- Die Liste der Brückenfunktionen in `tests/electron/desktop.spec.ts` und `tests/electron/backend-shell.spec.ts` enthält `onOpenFile`.
