# macOS-Releases mit Developer ID signieren

## Aktueller Arbeitsstand

- Stand 06.12.2026, Ausgangsrevision 21cf813. GitHub führt die übereinstimmende Revision unter J-ARTS/sketchdraw.io. [Ticket #317](https://github.com/J-ARTS/sketchdraw.io/issues/317) ist offen. Der abweichende Name in den Projektvorgaben ist dem Eigentümer zur Klärung vorgelegt.
- Verantwortung für die Pipeline liegt bei Antigravity, Umsetzung und Abnahme bei OpenAI Codex. Umfang sind die lokale macOS-App und zukünftige macOS-Downloads im Release-Workflow.
- Akzeptanzkriterien sind eine lokal überprüfte Developer-ID-Signatur, verpflichtende Signatur für App und DMG, kein Publish bei fehlender oder ungültiger Signatur und nachvollziehbare Einrichtung der CI-Zugangsdaten.
- Teilaufträge an Codex-Subagenten: (1) macOS-Paketierung und Veröffentlichung in scripts/release.mjs sowie tests/unit/release.test.mjs absichern; (2) Signaturprüfung am ausgelieferten Image und seiner App im Installer-Smoke und dessen Tests; (3) GitHub-Workflow für isolierte Apple-Secrets und passende Notarisierung einrichten. Koordination, lokaler Einstieg, Dokumentation und Abnahme durch Codex.
- Lokaler Schlüsselbund meldet 0 gültige Signieridentitäten. Zugang zur Developer-ID-Identität und Prüfung eines real signierten Builds stehen aus.

## Umsetzung und Prüfung

- Der lokale Einstieg `npm run sign:mac` baut und prüft die arm64-App. Das Release verwendet Developer ID Application für App und DMG. Beide erhalten ein Notarisierungsticket. Der Smoke prüft die tatsächliche, aus dem DMG kopierte App und die Übereinstimmung der Teams. Die Veröffentlichung verlangt die zu den ausgelieferten Bytes gehörenden Nachweise. Einrichtung in `docs/release.md`.
- macOS 14.6.1 arm64, Node 22.16.0. `npm run build` erfolgreich. `node --test tests/unit/release*.test.mjs`: 50 bestanden, einschließlich nativer Ablehnung einer Ad-hoc-Signatur. Die positiven Apple-Antworten in den Unit-Tests sind simuliert. Der Workflow ist als YAML lesbar.
- `npm run sign:mac` stoppt vor der Paketierung, da diese Sitzung keine gültige Identität findet. Ein lokal Developer-ID-signiertes Produkt, ein echter Apple-Notarisierungsvorgang und ein Release-Lauf in GitHub Actions sind noch offen. Nächster Schritt ist die Einrichtung der Identität und der CI-Secrets für `release-macos`.
- In einer isolierten Tag-Probe akzeptiert der Workflow-Vorlauf den aktuellen Signiervertrag und blockiert die bisherige Release-Version. Quellgraph-Aktualisierung abgebrochen, weil 236 bestehende Knoten fehlen würden. Der im Zuge des Signierumbaus zusammengeführte Helper `cleanSmokeEnvironment` bleibt aus seinem bisherigen Modul reexportiert. Weitere fehlende Knoten stammen unter anderem aus dem früheren Renderer. Die Ledgerprojektion wurde nachgeführt, `python3 tools/graphify-links.py --check` war erfolgreich.
