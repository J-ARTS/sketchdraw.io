# Lizenzierung von Sketchdraw

Sketchdraw steht, soweit einzelne Bestandteile nicht anders gekennzeichnet sind, unter der **Apache License, Version 2.0** (SPDX-Kennung `Apache-2.0`). Maßgeblich ist der englische Text in [LICENSE](../../LICENSE); diese Seite fasst ihn nur zusammen. `LICENSE` enthält den unveränderten Lizenztext. Der Urheberhinweis und die Hinweise zu mitgelieferten Werken Dritter stehen in [NOTICE](../../NOTICE).

Sketchdraw ist damit **Open Source**: Die Apache License 2.0 ist von der Open Source Initiative anerkannt. In `package.json` steht deshalb `Apache-2.0`.

Rechteinhaber und Lizenzgeber ist Jeremy Teichmann (J-ARTS).

## Was erlaubt ist

- **Nutzen:** Sketchdraw kostenlos benutzen – privat, bei der Arbeit und kommerziell.
- **Eigene Inhalte:** Diagramme, Dokumente und Exporte gehören denen, die sie erstellen, und dürfen beliebig verwendet werden.
- **Lesen, ändern, ableiten:** Den Quellcode lesen, daraus bauen, ändern und abgeleitete Werke erstellen, auch als Teil eigener Produkte.
- **Weitergeben und verkaufen:** Kopien, Änderungen und abgeleitete Werke weitergeben, kostenlos oder gegen Entgelt, auch als gehosteten Dienst und auch unter anderen Lizenzbedingungen für die eigenen Änderungen. Die Lizenz verbietet den Verkauf nicht.
- **Patente:** Jeder Beitragende gewährt eine Patentlizenz für seine Beiträge (Abschnitt 3).

## Was verlangt wird

Wer Sketchdraw oder ein abgeleitetes Werk weitergibt (Abschnitt 4 der Lizenz),

1. gibt eine Kopie der Lizenz mit,
2. kennzeichnet geänderte Dateien deutlich als geändert,
3. erhält alle Urheber-, Patent-, Marken- und Herkunftshinweise im Quelltext,
4. gibt die Hinweise aus der Datei `NOTICE` lesbar mit.

## Was die Lizenz nicht gibt

- **Marken:** Kein Recht an Namen, Marken und Logo „Sketchdraw", außer soweit es zur üblichen Angabe der Herkunft nötig ist (Abschnitt 6). Wer eine eigene Fassung anbietet, braucht dafür einen eigenen Namen oder eine Erlaubnis.
- **Patentklagen:** Wer wegen Sketchdraw eine Patentklage erhebt, verliert die Patentlizenz aus Abschnitt 3.
- **Gewährleistung und Haftung:** Die Software wird ohne Gewährleistung überlassen, die Haftung ist ausgeschlossen (Abschnitte 7 und 8). Ob und wie weit dieser Ausschluss nach deutschem Recht wirksam ist, ist nicht geprüft.

## Beiträge

Wer einen Beitrag einreicht, stellt ihn nach Abschnitt 5 der Lizenz unter dieselben Bedingungen, sofern nichts anderes ausdrücklich vereinbart ist.

## Grenzen, die man kennen sollte

- **Frühere Versionen und Stände:**
  - Alle bis einschließlich v0.1.6 veröffentlichten Versionen standen unter der **PolyForm Noncommercial License 1.0.0**.
  - Die Versionen **0.1.7 bis 0.1.10** standen unter dem **Sketchdraw End User License Agreement, Version 1.0** (20. November 2026).
  - Die Stände des Repositorys vom **24. November 2026 bis zur Umstellung auf die Apache License** trugen die **Functional Source License, Version 1.1, ALv2 Future License** (`FSL-1.1-ALv2`). Unter ihr wurde kein Release veröffentlicht.
  - Für Kopien dieser Versionen und Stände gelten die Bedingungen, unter denen sie veröffentlicht wurden, weiter.
  - Die Apache License gilt ab **v0.1.11** und für jeden Stand des Repositorys, dessen `LICENSE` sie enthält.
- **Nicht rücknehmbar:** Die Apache License ist unbefristet und unwiderruflich. Ein einmal unter ihr veröffentlichter Stand bleibt unter ihr nutzbar, auch wenn spätere Versionen andere Bedingungen bekommen.
- **Keine Rechtsberatung:** Diese Zusammenfassung ersetzt keine anwaltliche Prüfung.

## Drittanbieter und Schriften

Drittanbieterkomponenten behalten ihre jeweiligen Lizenzen; die Sketchdraw-Lizenz ersetzt diese nicht und schränkt die Rechte daraus nicht ein. Die Hinweise zum mitgelieferten Bildmaterial (Git-Logo, Jira-Icon, Lucide-Icons) stehen in [NOTICE](../../NOTICE), die Herkunft der Icon-Sätze in [THIRD_PARTY_ICONS.md](../../THIRD_PARTY_ICONS.md). Die direkt verwendeten Kollaborationspakete und ihre festgeschriebenen Versionen stehen in den [Third-party software notices](../../THIRD_PARTY_NOTICES.md). Insbesondere werden **Inter** und **JetBrains Mono** unter der **SIL Open Font License 1.1 (OFL-1.1)** bereitgestellt. Beide vollständigen Schriftlizenzen samt Urheberhinweisen stehen in [public/FONT_LICENSES.txt](../../public/FONT_LICENSES.txt).

Die Schriften bleiben unter der OFL. Bei ihrer Weitergabe müssen die jeweiligen Urheberhinweise und Lizenzbedingungen erhalten bleiben. Die OFL erlaubt die Bündelung mit Software unter ihren Bedingungen; sie gilt nicht automatisch für Dokumente, die mit den Schriften erstellt werden. Siehe den [offiziellen OFL-Text](https://openfontlicense.org/open-font-license-official-text/).

## Bereits gebaute Installer und künftige Pakete

Die Installer für **v0.1.1** wurden aus Revision `c4bdfd6e38ac4f6db470ff7f8bf3f3788e78e1ee` gebaut und bleiben unverändert. Die nachträgliche Aufnahme einer Lizenzdatei in das Repository bedeutet nicht, dass die neue Datei `LICENSE` in bereits gebauten Installern enthalten ist. Versionsbezogene Lizenzhinweise werden gesondert in den Release Notes geführt.

Die [Paketkonfiguration](../../electron-builder.json) nimmt `LICENSE` und `NOTICE` für künftige Pakete ausdrücklich auf. Diese Konfigurationsänderung ist kein Nachweis eines neu gebauten Installers.

## Herkunft des Lizenztexts

- `LICENSE` ist der unveränderte Standardtext der Apache License 2.0 von <http://www.apache.org/licenses/LICENSE-2.0> ([#315](https://github.com/J-ARTS/de.sketchdraw.io/issues/315)). Sketchdraw steht in keiner Verbindung zur Apache Software Foundation.
- Bis zum 20. November 2026 enthielt `LICENSE` den unveränderten Text der [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0); danach bis einschließlich v0.1.10 das Sketchdraw End User License Agreement 1.0; vom 24. November 2026 bis zur Umstellung die FSL-1.1-ALv2 (offizieller Text von <https://fsl.software>). Alle drei stehen in der Git-Historie.
