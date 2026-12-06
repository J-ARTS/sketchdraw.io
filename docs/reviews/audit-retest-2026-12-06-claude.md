# Audit vom 06.12.2026: Bewertung und Nachtest der Befunde

Stand: 06.12.2026. Bezug: [#319](https://github.com/J-ARTS/de.sketchdraw.io/issues/319). Verfasser und ausführendes Werkzeug: Claude Code (Modell Claude Fable 5.2), mit sechs Unteragenten desselben Modells für die Teilsysteme. Run-ID `claude-2026-12-06-audit-retest`.

Gegenstand ist das „Code-, Implementierungs- & Bug-Audit" zum Stand `main` @ 21cf813 (18 High, 26 Medium, mehrere Low, dazu Test- und Repo-Befunde). Jeder Befund wurde am Quelltext geprüft und, wo möglich, mit einem Test ausgelöst. Am Quelltext wurde nichts geändert; behoben ist nichts.

## Wie geprüft wurde

- **Arbeitsbaum:** 21cf813 plus die nicht eingecheckten Änderungen zu #316 (SVG-Export) und zur macOS-Signierung. Für die Befunde ist das ohne Belang: Die betroffenen Stellen sind gegenüber 21cf813 unverändert, außer H-13, M-13 und M-16 (gemessen mit SVG-Bild 5, Mechanismus identisch) sowie H-02 und H-17 (Dateien geändert, die betroffenen Zeilen nicht).
- **Nachtests:** 150 Tests in 41 Dateien außerhalb des Repositorys (in einem gemeinsamen Lauf alle grün), dazu sieben Playwright-Skripte gegen den laufenden Dev-Server und zwei eigene Tests zur Testbasis. Ein Test ist grün, wenn er das behauptete Verhalten nachweist. Die Dateien liegen nicht im Repository (Sitzungsordner); als Regressionstests müssten sie bei der Behebung umgedreht und übernommen werden.
- **Urteile:** *bestätigt* = Mechanismus steht im Code und wurde ausgelöst; *teilweise* = Mechanismus stimmt, aber Auslöser, Reichweite oder Wirkung sind anders als beschrieben; *nicht bestätigt* = trifft nicht zu; *nur statisch* = am Code belegt, nicht ausgeführt.
- **Nicht geprüft:** Verhalten im laufenden Electron nach einem echten Renderer-Absturz (M-02), beim Beenden (M-06a) und bei Weiterleitungen in Web-Einbettungen (Low); echte Netzwerkangriffe auf Relay und DHT (H-04) wurden nicht nachgestellt.

## 1. Test- und Build-Basis

| Prüfung | Audit | Nachtest |
| --- | --- | --- |
| `npm run typecheck` | bestanden | bestanden |
| `npm run design-system:check` | bestanden | bestanden |
| `python3 tools/graphify-links.py --check` | bestanden | bestanden |
| `python3 -m unittest discover -s tools/tests` | 30/30 | 30/30 |
| `npx vitest run` | 3 von 1.714 fehlgeschlagen | 3 von 1.735 fehlgeschlagen, dieselben drei |
| `node --test tests/unit/*.test.mjs` | 76/77, Port-Fehler | 4 Läufe, je 84/84; Port-Fehler nicht aufgetreten |
| `npm run test:ui` | nicht ausgeführt | 321/321 bestanden (9,2 min) |
| `npm run test:electron` | nicht ausgeführt | 17/17 bestanden (2,4 min) |

- **`automatic-signaling.spec.ts`: bestätigt, Ursache im Audit falsch.** Die drei Tests scheitern mit `ENOTFOUND mqtt.example.test`. Vitest 5.0.5 ist aber seit dem ersten Commit im Einsatz, und der letzte CI-Lauf (23.11.) war grün. Lokal ist `node_modules` gemischt mit pnpm und npm installiert: `mqtt` liegt zweimal vor (`node_modules/mqtt` und `node_modules/.pnpm/mqtt@5.16.1/…`). `vi.mock('mqtt')` ersetzt die erste Kopie, `@trystero-p2p/mqtt` lädt die zweite (mit einem eigenen Test belegt). Abhilfe: sauber mit npm installieren und `pnpm-lock.yaml` entfernen, oder den Test von der Auflösung unabhängig machen.
- **Port-Flake in `dev-electron.test.mjs`: plausibel, nicht reproduziert.** `assertPortReleased` bindet einen gerade freigegebenen Port erneut; parallel laufende Testdateien können ihn dazwischen belegen.
- **CI-Auslöser: bestätigt, laut Kommentar in `ci.yml` gewollt (#304).** Die Suite läuft nur noch beim Release oder von Hand.
- **Repo-Hygiene: bestätigt.** `package-lock.json` und `pnpm-lock.yaml` sind beide eingecheckt, ebenso `test.json` und `referenzdiagramme.*` im Wurzelverzeichnis. Das zweite Lockfile ist die wahrscheinliche Quelle der gemischten Installation.

## 2. Gesamtbild

| | Audit | Nachtest |
| --- | --- | --- |
| High | 18 | 6 bleiben High, 9 sind Medium, 3 sind Low oder in der ausgelieferten App nicht erreichbar |
| Medium | 26 | siehe Abschnitt 4 |

Alle 18 High-Mechanismen stehen so im Code; keiner ist erfunden. Herabgestuft wird aus drei Gründen:

- **Nicht verdrahteter Code.** Ausgeliefert wird nur der Weg über HyperDHT und Relay (`HdhtSession.vue`). `automatic.ts` (H-05, H-06), die Yjs-Awareness (H-07), `createPersistedCrdtController` (M-19) und Mesh-Räume (M-21) haben keinen Aufrufer in der App; ADR 0007 hält das für den automatischen Transport ausdrücklich fest. Das Audit hat die Erreichbarkeit nicht geprüft.
- **Überzeichnete Wirkung.** Auto-Push an ein fremdes Remote (H-01), „für immer" (H-09, H-15), „unbegrenzt" (M-24), „Absturz" (H-17), Stack-Überlauf als DoS (M-11).
- **Vorgelagerter Schutz.** Sandbox, CSP und Absenderprüfung vor H-03; Grenzen des eigenen Adapters vor M-04.

Dem stehen drei Verschärfungen gegenüber: H-01 erlaubt über ein mitgebrachtes `.git` Codeausführung, M-18 verändert die Reihenfolge schon im Einzelbetrieb, und M-14 verliert still ganze Seiten.

## 3. High-Befunde

| Nr. | Urteil | Einstufung | Kern des Nachtests |
| --- | --- | --- | --- |
| H-01 | bestätigt, Kette anders | **High** | Stille Übernahme von `.sketchdraw-plugins.json` ins globale Profil, `git init` und `remote add` beim Öffnen, automatische Commits danach: reproduziert. Auto-Push an das fremde Remote scheitert mit Standard-git („no upstream branch"), `ext::` sperrt git selbst. Schwerer als beschrieben: Bringt der Ordner ein eigenes `.git` mit, laufen dessen `pre-commit`-Hook und `core.fsmonitor` beim ersten automatischen Commit – Codeausführung ohne Zustimmung. |
| H-02 | bestätigt | **High** (untere Grenze) | Schon die Auswahl der Datei im Importdialog lädt das `iframe`: lokaler Listener erhielt bei SVG, draw.io und Mermaid `GET` mit `sec-fetch-dest: iframe`, das Skript der Seite lief. Gilt nur für Dateien mit eingebettetem Sketchdraw-Dokument; eine solche Datei kann jeder erzeugen. Verwandt mit #309. |
| H-03 | bestätigt | Medium | `reveal-credential` prüft nur den Absender, keine Geste; Tokens aller Profile über `select-profile` lesbar. Ausnutzbar erst mit Skriptausführung im Hauptframe (CSP, Sandbox, Kontextisolation stehen davor). Der Vergleich im Audit hinkt: Auch `OPEN_EXTERNAL` prüft die Geste nur im Preload. |
| H-04 | teilweise | Medium | Der Beweis bindet das Relay nicht ein, jede Challenge wird signiert: reproduziert. Das beschriebene Kapern der Cloud-Registrierung ist über die Oberfläche nicht erreichbar (Route `cloud` läuft ohne Helfer, Route `p2p` ohne WSS-Registrierung). Erreichbar ist Helfer gegen Helfer: wiederholbare Störung der Helfer-Route, nicht dauerhaft; Inhalte bleiben geschützt. |
| H-05 | bestätigt, nicht erreichbar | Low (latent) | Replay unter neuer Peer-ID verschafft Lesezugriff und sperrt den echten Peer aus: reproduziert. Nur solange der echte Peer getrennt ist, höchstens 5 Minuten, ohne Schreibrecht. `automatic.ts` hat keinen Aufrufer in der App. |
| H-06 | bestätigt, nicht erreichbar | Low (latent) | Beide Rennen reproduziert (doppelte Zustellung, Rückfall der Sequenz, verworfenes N). Das Empfangsrennen kann nur der Absender selbst auslösen; Dokument-Updates sind durch die Warteschlange je Peer in `crdt.ts` gedeckt. Kein Aufrufer in der App. |
| H-07 | teilweise | Low (latent) | Mechanismus reproduziert (Viewer entfernt Editor dauerhaft aus der Awareness). In der App ist die Awareness aber nicht verdrahtet: `bindCrdtTransport` wird an beiden Stellen ohne Awareness aufgerufen, Präsenz läuft über `presence.ts`. |
| H-08 | bestätigt | **High** | Importzeit wächst je Verschachtelungsebene um Faktor 10 (8 → 57 → 477 ms); die Datei des Audits (17 Defs × 10 Verweise, 1,6 KB) lief bis zum Abbruch nach 10 s. `importDrawio` läuft synchron im Renderer, das Fenster hängt. |
| H-09 | bestätigt, nicht dauerhaft | Medium | Fremde Top-Level-Strukturen und unbekannte Schlüssel werden von einem Editor angenommen; 17 × 3,9 MiB ergeben 66,3 MiB und beenden die Sitzung. „Für immer" stimmt nicht: Die gespeicherte Datei bleibt sauber, ein neuer Controller hat 1 KB. |
| H-10 | bestätigt | **High** | Tabellen: Zeile einfügen gegen Spalte einfügen trennt zwei Peers dauerhaft und ohne Meldung, auch nach erneutem Verbinden. Bilder/Komponenten: Die Reparatur löscht Pflichtfelder und erzeugt immer ein ungültiges Dokument (seltener, braucht Undo gegen Duplizieren). |
| H-11 | bestätigt, mit Einschränkung | Medium bis High | Überschrittenes Sendebudget beendet die Sitzung für alle statt nur für den Peer. Eine Verbindung reicht nicht (eine offene Antwort je Peer); nötig sind mehrere gleichzeitige Beitritte bei großem Dokument – das kann auch ohne Angreifer eintreten. |
| H-12 | bestätigt | **High** | Undo nach Änderung von Routing oder Pfeilspitzen verbraucht den Eintrag, der Wert bleibt; kein `HISTORY_CONFLICT`. Routing und Punkte zusammen ergeben einen Mischzustand. |
| H-13 | bestätigt | **High** | Zwei gleiche Azure- oder Isometrie-Komponenten: Export ohne Warnung, eigener Reimport scheitert mit `DUPLICATE_SOURCE_ID`. 36 von 67 eingebauten Icons tragen IDs. Die `.sketchdraw`-Datei und der draw.io-Export sind nicht betroffen. |
| H-14 | bestätigt, latent | Medium bis Low | Snapshot und Eingabedokument teilen `task.external` mit dem Controller; `extractPage` gibt Referenzen heraus. Kein Code in `src/` verändert diese Objekte an Ort und Stelle. |
| H-15 | bestätigt, BUSY-Teil überzogen | Medium | Nach 15 s `OUTCOME_UNKNOWN` beantwortet der Host jede Wiederholung derselben `commandId` aus dem Zwischenspeicher, obwohl der Renderer inzwischen geschrieben hat. Kein Datenverlust, keine Doppelausführung; der dokumentierte Erholungsweg ist bis zum Dokumentwechsel tot. |
| H-16 | bestätigt (alle drei Teile) | Medium | Zwei parallele `watchDocument` hinterlassen einen nie geschlossenen Watcher und Timer; `afterDocumentSaved` scheitert an `index.lock`, während der Git-Dialog committet; der automatische Commit nimmt vorher gestagte Dateien mit (`secret.env` im Test). Die Glob-Wirkung ist enger als beschrieben. |
| H-17 | bestätigt | Medium | Verbindung an einer Frame-Kontur lässt sich in der Oberfläche anlegen; der PPTX-Export meldet danach „Die Folien konnten nicht exportiert werden". Kein Absturz, kein Datenverlust, Ursache wird nicht genannt. |
| H-18 | teilweise | Medium | (a) `&` im Label: eigener Code wird als fehlerhaft abgelehnt, das Code-Panel übernimmt nichts mehr – bestätigt. (b) Kürzel hinter der Präsentation: Undo, Redo, Alles auswählen, Duplizieren verändern das Dokument – bestätigt; die fehlende Tab-Falle nicht (`inert`). (c) Aufräumen in `install()`: Kommentar-Composer des alten Dokuments bleibt offen – bestätigt; der Gast-Pfad ist nicht verdrahtet. |

## 4. Medium-Befunde

| Nr. | Urteil | Einstufung | Kern des Nachtests |
| --- | --- | --- | --- |
| M-01 | bestätigt | Medium | Jira an, Confluence aus oder deinstalliert: `updateConfluencePage` sendet `GET, PUT, GET`. |
| M-02 | bestätigt, nur statisch | Medium | Kein `isCrashed()`, kein Timeout; bereits als #220 offen, nicht umgesetzt. |
| M-03 | teilweise | Low | Der Installer bleibt nach abgebrochenem Beenden scharf. Das verzögerte Installieren ist aber angekündigt („startet neu, sobald offene Änderungen gesichert sind"); es fehlt nur das Zurücknehmen. |
| M-04 | bestätigt | Low bis Medium | Überzähliger Auftrag schließt die Verbindung ohne Antwort. Der eigene Adapter begrenzt sich selbst auf zwei Aufträge; erreichbar im Millisekundenfenster oder mit fremden Clients. |
| M-05 | bestätigt, enger | Medium bis Low | Nur Aufrufe, die die *neue* `documentId` nennen, erhalten `DOCUMENT_MISMATCH`; ein Aufruf ohne ID verbindet neu. Der Fake in `tests/unit/mcp/tooling.spec.ts` prüft in umgekehrter Reihenfolge und sichert ein Verhalten zu, das der Adapter nicht hat. |
| M-06 | teilweise | Low | (a) Aufräumen beim Beenden: nur statisch; auf diesem Rechner liegt eine verwaiste `active-v1.json`. (b) Fehlgeschlagener Host-Start bleibt gespeichert – bestätigt. (c) 15-s-Hänger bei zu großer Antwort – bestätigt, wegen der Dokumentgrenze kaum erreichbar. |
| M-07 | teilweise | Low | Fehlformen enden in rohem `TypeError`, kein fehlerhafter Schreibzugriff. Ein Backslash macht die JQL kaputt, eine Klausel lässt sich nicht anhängen. |
| M-08 | bestätigt | Medium | Kommentar an gelöschtem Element von Seite 2 erscheint auf Seite 1; `elementId: 'ghost'` wird akzeptiert. |
| M-09 | bestätigt, anders verortet | Medium bis Low | `&constructor;` wird zu `function Object() { [native code] }`; `endArrow=constructor` und `shape: constructor` brechen den Import ab. Style-Schlüssel und Mermaid-Entities sind bereits geschützt. |
| M-10 | bestätigt, nicht generell | Low bis Medium | Knickpunkte wachsen nur unter bestimmten Bewegungsmustern (108 nach 1.000 Zügen); übliche Routen bleiben stabil. Drehung fließt nicht ein. |
| M-11 | **nicht bestätigt** | Low | 200.000 Zeilenumbrüche: Import endet in 33 bzw. 127 ms mit `INVALID_DOCUMENT`, der Prozess lebt. Nur der Fehlercode ist unspezifisch. |
| M-12 | teilweise | Low (latent) | Der 17. lokale Bind scheitert mit `BUSY`. In der App entstehen je Dokument höchstens 4–5 Bindungen an einer neuen Authority. |
| M-13 | bestätigt, begrenzt | Low bis Medium | Grenzfall 10.000 Elemente mit 5.000 Containern: Export 3,1 s, Reimport 8,7 s. Sekunden, kein Hänger. |
| M-14 | bestätigt | Medium, eher höher | v1-Datei: Ein einziges ungültiges Element auf Seite 2 lässt alle weiteren Seiten still verschwinden. Betrifft nur alte v1-Dateien. |
| M-15 | bestätigt | Medium | Zeile verschieben erzeugt überlappende Verbünde; der zweite verschwindet beim Lesen. |
| M-16 | bestätigt | Low | Breite unter 32 ergibt `<rect width="-1">`; das Rechteck wird nicht gezeichnet, der Reimport bleibt intakt. |
| M-17 | bestätigt | Low | Fünf Stilfelder fallen weg; kein eingebautes Set nutzt sie. |
| M-18 | bestätigt | **High** für betroffene Sprachen | `localeCompare` ohne feste Locale: Unter Litauisch ab 35, Estnisch ab 36, Dänisch ab 371, Tschechisch ab 450 Elementen ändert sich die Reihenfolge schon beim Schreiben und Lesen eines einzelnen Controllers. Die Beispiele des Audits (sv, de, tr) zeigen keinen Unterschied. |
| M-19 | teilweise | Low (latent) | Beide Mechanismen reproduziert; `createPersistedCrdtController` hat aber keinen Aufrufer. |
| M-20 | bestätigt | Medium | Unter globalem Pufferdruck wird der Empfänger des aktuellen Schreibvorgangs getrennt, nicht der Verursacher (sechs fremde Gäste verdrängen eine saubere Sitzung). Gilt für Node-Relay und Desktop-Helfer, nicht für Cloudflare. Fehlendes Limit im Worker: statisch, im README als bekannt genannt. |
| M-21 | teilweise | Low | 2 Peers × 33 MiB brechen den Beitritt ab; in der App hat ein Gast genau einen Peer. |
| M-22 | teilweise | Medium (nur `shift()`) | `shift()` je Chunk: Laufzeit vervierfacht sich je Verdopplung (200.000 Ein-Byte-Chunks: 3,1 s im Hauptprozess); auslösbar für jeden Inhaber des Links und jeden Helfer. `handshakeHash` und `timingSafeEqual` sind reine Härtung, von außen nicht auslösbar. |
| M-23 | bestätigt | Medium | `openComment` und `focusElement` wechseln die Seite nicht, melden aber Erfolg. Die Race in `selectPage` nur statisch. |
| M-24 | teilweise | Medium | Je Neuzeichnung bleibt ein Asset zurück; nicht „unbegrenzt": Bei 20 MiB werden Neuzeichnen und Bildimport dauerhaft abgewiesen. |
| M-25 | bestätigt | Medium | Annotation: Text neben einer verschachtelten Liste geht still verloren (mit `execCommand` wie im Editor ausgelöst). Links: überlappende Bereiche, der zweite Link verschwindet. |
| M-26 | gemischt | Low bis Medium | Bestätigt: Entwürfe des Code-Panels unsichtbar für `hasDraft`, Panel verdeckt 56 % der Minimap, `pointerMove` während `finishGesture` (statisch), fehlende Lesesperren (nur UX). Teilweise: Datei-Menü bleibt nur beim Wechsel Englisch → Deutsch englisch. **Nicht bestätigt:** Tab-Falle und `showModal`-Race in `AppDialog`, hängender Host in `HdhtSession`, veraltetes `editingId`. |

## 5. Low-Hinweise

| Hinweis | Urteil |
| --- | --- |
| `azure.wikiLinks` wird beim Kopieren eines Profils nicht entfernt | bestätigt |
| `will-redirect` ohne `isMainFrame` | teilweise, nur statisch |
| `reloadDocument()` liest vor der Größenprüfung | bestätigt (5 MB gelesen bei Limit 64 Byte) |
| `chmod` vor `lstat` in `runtime-access.ts` | bestätigt (Ziel eines Symlinks erhält Modus 700) |
| `isSafeIconSvg` als schwache Sperrliste | bestätigt; zur Laufzeit greift das Fallback-Icon |
| `parseTransform("   ")` | bestätigt (`INVALID_GEOMETRY`) |
| Leaks in `relay-wire.ts` und `link.ts` | bestätigt; `link.ts` hat keinen Aufrufer in der App |
| `#comment=<id>` wird nirgends ausgewertet | bestätigt |
| Roving-Tabindex, doppeltes Label, unübersetzte Reste, rohes `<kbd>` | bestätigt (statisch) |

## 6. Was das Audit nicht nennt

- **H-01:** Codeausführung über ein mitgebrachtes `.git` (Hook, `core.fsmonitor`) nach der stillen Übernahme.
- **M-18:** Die Reihenfolge ändert sich schon im Einzelbetrieb, nicht erst zwischen Peers.
- **IndexedDB-Cache:** wächst je Öffnen um eine volle Dokumentkopie (13,5 → 67,5 KB nach fünf Sitzungen) und wird nirgends geleert.
- **M-13:** Auch der Import eigener draw.io-Dateien bezahlt die Schleife, weil das Bild zum Abgleich neu gezeichnet wird.
- **M-05:** Der Test-Fake widerspricht dem echten Adapter.
- **`relay-wire.ts`:** Ein spätes `ready` auf einem bereits verlassenen Socket schaltet den Zustand trotzdem auf `ready`.
- **`automatic.ts`, `link.ts`:** nicht verdrahteter Code mit bestätigten Schwächen; vor einer Wiederverwendung beheben oder entfernen.

## 7. Vorschlag für die Reihenfolge

1. **Zuerst (Sicherheit, Hänger, stiller Datenverlust):** H-01 einschließlich des `.git`-Falls, H-02, H-08, H-10, H-12, H-13, M-18, M-14.
2. **Danach (Sitzungsabbrüche, kaputte Funktionen):** H-11, H-09, H-15, H-16, H-17, H-18 (a und b), M-22 (`shift()`), M-20, M-25, M-08, M-15, M-23, M-05, H-03, M-01, M-02 (#220).
3. **Testbasis:** `pnpm-lock.yaml` entfernen und sauber mit npm installieren; danach sollte `automatic-signaling.spec.ts` wieder bestehen. Den Fake in `tests/unit/mcp/tooling.spec.ts` an die echte Reihenfolge anpassen.
4. **Nicht verdrahteter Code:** H-05, H-06, H-07, M-19, M-21, M-12 – beheben, bevor der Code benutzt wird, oder den Code entfernen.
5. **Rest:** die übrigen Medium- und Low-Punkte nach Teilsystem.

Folgetickets sind nicht angelegt; das geschieht erst nach Abstimmung (Akzeptanzkriterium in #319).
