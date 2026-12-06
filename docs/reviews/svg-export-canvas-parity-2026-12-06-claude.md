# SVG-Export pixelgleich mit der Zeichenfläche: Vertragsänderung und Bedenken

Stand: 06.12.2026. Bezug: [#316](https://github.com/J-ARTS/de.sketchdraw.io/issues/316). Verfasser und ausführendes Werkzeug: Claude Code (Modell Claude Fable 5.2). Zur Prüfung durch Codex (Architektur) vorgesehen; die Änderung berührt den gemeinsamen Vertrag `docs/contracts-interop.md`.

## Was sich ändert

1. **Neues Bild `svg-v5`.** Der Export zeichnet Formen, Container, Linien, Linienenden und einfachen Text mit denselben Werten wie `ElementView.vue`. Die Rechenwege für Text an Verbindungen und für Vieleck-Umrisse sind dafür aus `src/renderer/lib` in die Domäne gezogen (`domain/connector-label.ts`, `domain/shapes.ts`); die bisherigen Namen im Renderer bleiben bestehen und reichen durch. `svg-v1` bis `svg-v4` bleiben nachzeichenbar.
2. **Schriftdateien in der SVG-Datei.** `InteropExportOptions.fonts` und `svgFontNeeds` sind neu. Übergibt der Aufrufer Schriftdateien, schreibt der Export ein `<style>` mit `@font-face`-Regeln. Der Exportdialog hat dafür eine vorausgewählte, abwählbare Option.
3. **Import.** Ein Stylesheet, das nur solche Schriftregeln enthält, zählt nicht zum verglichenen Bild und wird ohne Diagnose übergangen. Der Import lädt weiterhin keine Schriften.

## Bedenken

| Nr. | Bedenken | Fehlerfall | Auswirkung | Entscheidung / Alternative |
| --- | --- | --- | --- | --- |
| 1 | Der Vertrag schloss CSS-Stylesheets und still eingebettete Schriftdateien im SVG aus. | Eine Datei enthält jetzt ein `<style>`. | Programme, die Stylesheets in SVG ablehnen, könnten die Datei beanstanden; die Datei wächst je Schrift um etwa 55–65 KB (lateinischer Teil). | Ohne die Schriften ist die Datei nicht pixelgleich: Auf einem Rechner ohne Inter erscheint der Text in Helvetica/Courier (gemessen: 13.253 bzw. 26.294 abweichende Pixel in zwei Probedateien, mit Schriften 0). Die Einbettung ist deshalb an eine sichtbare Option gebunden und im Vertrag als einzige Ausnahme benannt. Alternative: Option standardmäßig aus – dann ist der Standardexport nicht pixelgleich. |
| 2 | Ein Stylesheet könnte mehr enthalten als Schriften und trotzdem als eigene Datei gelten. | Jemand ergänzt `text{fill:red}` im Stylesheet. | Das eingebettete Dokument würde ein verändertes Bild überdecken. | Übergangen wird nur ein Stylesheet ohne Attribute, das vollständig aus Regeln der vom Export geschriebenen Form besteht (`isEmbeddedFontSheet`, verankerter Ausdruck ohne Rückverfolgung über Regelgrenzen). Alles andere führt zu `EMBEDDED_MODEL_STALE` (Test vorhanden). |
| 3 | Eine ausgetauschte Schriftdatei kann Zeichen anders aussehen lassen, ohne dass der Abgleich es merkt. | Fremde Schrift unter dem Namen `Inter Variable` in einer weitergegebenen Datei. | Das Bild der Datei zeigt Text anders, als das Dokument ihn enthält. Beim Import zeigt die App das Dokument mit ihren eigenen Schriften; die Schrift der Datei wird nie geladen. | Hingenommen: Der Abgleich schützt davor, dass ein in einem anderen Programm bearbeitetes Bild vom eingebetteten Dokument überschrieben wird; eine Schrift ist keine Bearbeitung des Inhalts. |
| 4 | Die Grundlinie ist auf ganze Pixel gerundet. | Datei wird mit 150 % oder in Firefox/Safari angezeigt. | Text kann um einen Gerätepixel anders stehen als auf der Zeichenfläche bei gleichem Zoom. | Gemessen und zugesichert ist die Gleichheit in Chromium bei 100 %. Alternative `dominant-baseline="text-before-edge"` wäre in Chromium bei jedem Zoom gleich, wird aber von Programmen ohne diese Eigenschaft falsch gelesen (Text eine Zeile zu hoch). |
| 5 | `-webkit-font-smoothing` am Wurzelelement ist keine Standardeigenschaft. | Strenge Prüfer melden eine unbekannte Eigenschaft. | Keine Wirkung auf die Darstellung außerhalb von macOS-WebKit/Blink. | Ohne die Angabe weichen auf macOS 9.330 Pixel leicht ab (Probedatei). Sie steht als `style`-Attribut am Wurzelelement, nicht in einem Stylesheet. |
| 6 | Mit Schriften eingebettete Dateien geben Schriftsoftware weiter. | Weitergabe der SVG-Datei. | Lizenzpflichten der OFL-1.1. | Die Teildateien stammen unverändert aus den gebündelten Paketen; Urheber- und Lizenzangaben stehen in den Schriftdateien selbst. Keine Rechtsprüfung. |
| 7 | Nicht alle Elementarten sind pixelgleich. | Dokument mit Karten, Frames, Tabellen, Annotationen, BPMN- oder Sequenzteilen. | Diese Teile sehen wie bisher ähnlich aus, nicht gleich. | Im Vertrag und im Ticket benannt; nicht Teil von #316. |

## Nachweis

- Messung über Import- und Exportdialog an den 150 Beispieldateien des Skills `drawio-design`: 0 abweichende Pixel in allen Dateien (13.138 Elemente), sowohl mit den Schriften der App als auch als eigenständige Datei.
- Die für die Messung fotografierte Kopie der Zeichenflächen-Elemente ist bytegleich mit einem Foto der echten Zeichenfläche (zwei Dateien geprüft).
- Tests: `tests/unit/interop/svg-canvas-picture.spec.ts`, `tests/unit/renderer/svg-fonts.spec.ts`, `tests/ui/interop.spec.ts` („pixel for pixel“).
