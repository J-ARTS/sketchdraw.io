# Release-Pipeline und Desktop-Packaging (Issue #24)

Die Pipeline baut Windows-, macOS- und Linux-Installer aus derselben bestätigten Git-Revision. Veröffentlichung setzt erfolgreiche Produkt-, Installer- und MCP-Prüfungen voraus. Für v0.1.1 an `c4bdfd6` sind die gesamte Produkt-CI und alle drei nativen Installerprüfungen einschließlich tatsächlichem GUI-/MCP-Start bestanden. Veröffentlichungsstand, konkrete Artefakte und historische Korrekturen stehen im [konsolidierten Nachweis](reviews/release-validation.md).

## Veröffentlichtes Release

[Version 0.1.1](https://github.com/J-ARTS/de.sketchdraw.io/releases/tag/v0.1.1) wurde am 17. Oktober 2026 um 16:27:58 UTC aus den unveränderten CI-Artefakten von `c4bdfd6` veröffentlicht. Genau drei öffentliche Downloads wurden erneut heruntergeladen und gegen die nativen Smoke-Berichte, Größen und GitHub-Digests geprüft: [maschinenlesbarer Nachweis](reviews/release-v0.1.1-verification.json).

Der erste Publish-Versuch in GitHub Actions scheiterte an der Draft-Suche (#28). Codex nahm das vorhandene Bot-Draft mit dem korrigierten Publisher lokal wieder auf. Anschließend bestand derselbe Actions-Lauf mit `already-published-idempotent`; dies bestätigt das vorhandene Release, ohne es erneut zu verändern. Der ursprüngliche Fehlschlag bleibt im Verlauf erhalten. Produktrevision und Tags wurden für diese Recovery nicht verschoben.

## Zielartefakte

| Plattform | Architektur | Runner | Installer |
| --- | --- | --- | --- |
| Windows | x64 | `windows-2025` | `Sketchdraw-<version>-windows-x64.exe` (NSIS) |
| macOS | arm64 | `macos-15` | `Sketchdraw-<version>-macos-arm64.dmg` |
| Linux | x64 / amd64 | `ubuntu-24.04` | `Sketchdraw-<version>-linux-x64.deb` |

Genau diese drei Installer werden als Release-Assets veröffentlicht. Manifeste und Smoke-Berichte bleiben Actions-Prüfarbelege. Blockmaps, Updater-Dateien, Debug-Dateien und zusätzliche Archive werden beim Staging und beim Sammeln abgewiesen. Die von GitHub selbst angebotenen Quellcode-Downloads zählen nicht zu den drei Assets.

Die App aktualisiert sich aus genau diesen drei Dateien (#237): Sie fragt `releases/latest` ab, erwartet die Namen `Sketchdraw-<version>-windows-x64.exe`, `…-macos-arm64.dmg` und `…-linux-x64.deb` unter `releases/download/v<version>/` und vergleicht Größe und SHA-256 mit dem `digest`, den GitHub je Datei nennt. Ein anderer Dateiname, ein Tag ohne `v<major>.<minor>.<patch>` oder eine fehlende Prüfsumme führt dazu, dass installierte Apps das Release nur noch als Hinweis mit Link zur Release-Seite anbieten. `latest*.yml`, Blockmaps und andere Updater-Dateien werden dafür nicht gebraucht.

## Prüfungen vor der Veröffentlichung

`.github/workflows/release.yml` startet durch ein Versions-Tag oder die manuelle Wiederaufnahme eines bereits vorhandenen Tags. `preflight` gleicht Tag, `package.json` und ausgecheckte Commit-Revision ab. Tags werden durch die Skripte weder erstellt noch verschoben. Der wiederverwendbare CI-Workflow und alle Packaging-Jobs checken die ermittelte Commit-SHA aus.

**Die Prüfsuite läuft nur noch beim Release (#304):** `.github/workflows/ci.yml` startet seit dem 23.11.2026 nicht mehr bei Push oder Pull Request, sondern als Teil des Release-Workflows und auf Wunsch von Hand (Actions → CI → „Run workflow“, optional mit Commit-SHA). Ein Fehler auf `main` fällt damit erst beim nächsten Release oder bei einem Handstart auf; vor dem Taggen lohnt sich deshalb ein Handstart oder der lokale Lauf der Prüfungen.

CI und Packaging behalten die vorhandenen Graphify-, TypeScript-, Node-, Vitest-, Browser- und Electron-Prüfungen bei. `npm run build` erzeugt Renderer, Electron Main/Preload und den MCP-Adapter. Die drei Packaging-Jobs prüfen ihr tatsächliches Betriebssystem und ihre CPU-Architektur. Release-Parameter werden direkt über `process.env` gelesen; Windows hängt damit nicht von Bash-Variablensyntax in PowerShell ab. Der Linux-Paketierungsschritt startet unter Xvfb.

`scripts/release.mjs package` verlangt diese Dateien vor dem Packaging:

- `dist/index.html`
- `dist-electron/main.cjs`
- `dist-electron/preload.cjs`
- `dist-mcp/server.cjs`

`electron-builder.json` nimmt alle drei Ausgabeordner in die Anwendung auf. Electron Builder erhält `--publish never` und keine GitHub-Zugangsdaten. Ein alter Installer mit dem erwarteten Namen wird vor dem Build entfernt. Binärheader und Architekturprüfung bleiben schnelle Vorprüfungen; für die Freigabe reicht ein passender Header nicht aus.

## Tatsächlicher Installer- und Starttest

`scripts/release-installer-smoke.mjs` verarbeitet genau den erzeugten Installer in einem eigenen temporären Verzeichnis, dessen Pfad Leerzeichen enthält:

- macOS: DMG mit `hdiutil verify` prüfen, nur lesbar einhängen, die einzige App mit `ditto` kopieren und das Volume wieder aushängen.
- Windows: NSIS mit dem auf dem Runner vorhandenen 7-Zip prüfen und extrahieren; genau ein eingebettetes `app-64.7z` oder `app-64.zip` prüfen und entpacken.
- Linux: DEB-Metadaten und `amd64` prüfen, mit `dpkg-deb` extrahieren und genau eine App mit zugehörigem `resources/app.asar` finden.

Gestartet wird anschließend die aus diesem Installer extrahierte ausführbare Datei. Das prüft weder eine separate Build-Kopie noch ein Backend-Fixture an ihrer Stelle. Ein erster Lauf im Electron-Node-Modus liest das echte ASAR: Paketversion, Prozessarchitektur und SHA-256 der vier erforderlichen Bundles müssen dem gerade gebauten Stand entsprechen.

Playwright startet dieselbe Datei mit isoliertem Nutzerverzeichnis und `chromiumSandbox: true`. Geprüft werden der sichtbare Renderer unter `app://sketchdraw/index.html`, ein befülltes `#app`, die echte Preload-Bridge, `app.isPackaged`, Version, Architektur, ausführbare Datei und ASAR-Pfad sowie Sandbox, Context Isolation und deaktivierte Node-Integration. Es wird kein `--no-sandbox` gesetzt. Der Testdriver beendet nur seinen eigenen gestarteten Prozess mit begrenzten Fristen; Produktcode wird dafür nicht ersetzt.

Der MCP-Test startet ebenfalls diese ausgelieferte Electron-Datei mit `ELECTRON_RUN_AS_NODE=1` und dem absoluten ASAR-Pfad `dist-mcp/server.cjs`, aus einem fremden Arbeitsverzeichnis. Der offizielle MCP-SDK-Client prüft Initialize und die vollständige Sechs-Tool-Liste. Diese öffentlichen Metadaten benötigen laut Adaptervertrag keine Dokumentfreigabe. Ein anschließender `sketchdraw_read_document`-Aufruf mit `documentId: 'smoke'` muss ohne konfigurierte Freigabe mit `ACCESS_DENIED` antworten und darf keinen Dokumentinhalt liefern. Alle geerbten Sketchdraw-Konfigurationen werden dafür entfernt. Es gibt keinen bedingten Erfolgs-Skip. Der gewählte Auslieferungsweg setzt voraus, dass der Electron-`runAsNode`-Fuse aktiviert bleibt.

Nur ein vollständig bestandener Smoke erzeugt freigabefähige Evidenz. Der Bericht bindet Version, Commit, Plattform, Architektur, Installer-Hash und Bundle-Hashes an das Ergebnis. Das Packaging prüft ihn, prüft den unveränderten Installer-Hash erneut und legt danach Installer plus Manifest in `release/staged/<platform>/` ab. Fehler verhindern das Staging. Beim Sammeln werden exakt drei zusammengehörige Installer/Manifest-Paare einschließlich Smoke-Evidenz verlangt. Das Manifest ist ein Prüfdatensatz, keine kryptografische Signatur.

## Wiederaufnahme und Schutz vorhandener Releases

Nur der Publish-Job erhält `contents: write`. Vor jeder Mutation wird das entfernte Git-Tag bis zum Commit aufgelöst und mit der bestätigten Revision verglichen. Bereits vorhandene Releases benötigen eine positive Release-ID, das exakte Tag, den unveränderlichen Autor `github-actions[bot]` vom Typ `Bot` und genau einen passenden `sketchdraw-release-v1`-Marker. Dieser bindet Repository, Tag, Commit und die drei Dateinamen, Größen und SHA-256-Werte.

Der Tag-Endpunkt kann für ein vorhandenes Draft mit HTTP 404 antworten. Nur dann durchsucht der Publisher die vollständige paginierte Releases-Liste nach dem exakten Tag. Mehrdeutige Treffer, fehlerhafte Antworten und API-Fehler brechen ab. Die anschließend ausgeführten Identitäts- und Inhaltsprüfungen gelten unverändert. Große Installer-Uploads dürfen bis zu zehn Minuten dauern; Metadatenabfragen behalten das Zeitlimit von zwei Minuten. Ein Timeout löst keine automatische Wiederholung aus.

Jedes bereits vorhandene Asset muss einen erwarteten, eindeutigen Namen, die exakte Größe, Zustand `uploaded` und die richtigen Bytes haben. Falls GitHub einen gültigen SHA-256-Digest liefert, wird er verglichen. Andernfalls wird das echte Asset über seine ID in eine eigene temporäre Datei heruntergeladen und gehasht. Release-Notes oder Dateigröße ersetzen diesen Inhaltsnachweis nicht.

- Kein Release: neues Draft mit Marker am verifizierten vorhandenen Tag anlegen und zurücklesen. GitHub listet ein eben angelegtes Draft nicht immer sofort; der Publisher wartet darauf bis zu zehn Leseversuche im Abstand von drei Sekunden, ebenso bei späteren Lesezugriffen desselben Laufs (#173). Bleibt das Draft unsichtbar, bricht er mit genau diesem Hinweis ab; „Re-run failed jobs“ setzt dann mit dem vorhandenen Draft fort.
- Eigenes passendes Draft: bereits identische Assets erhalten; ausschließlich fehlende Assets hochladen. Vor jedem Upload Zustand, Release-ID, Tag und vorhandene Bytes erneut prüfen.
- Bereits öffentliches identisches Release: ohne Schreibzugriff erfolgreich beenden.
- Fremder Autor, fehlender Marker, abweichende Revision, zusätzliche Datei oder abweichender Inhalt: vor Änderungen abbrechen.

Uploads und Veröffentlichung adressieren die geprüfte Release-ID. Es gibt kein `--clobber`, kein Löschen von Assets und kein Umschreiben fremder Beschreibungen. Ein konkurrierender Upload desselben Namens schlägt fehl. Nach einem verlorenen Upload-Ergebnis liest der nächste Lauf den tatsächlichen Zustand und setzt erst nach erneuter Prüfung fort. Ein persönliches Token wird nicht als alternative Freigabe zur Übernahme menschlich erstellter Drafts interpretiert.

Nach drei bestätigten Assets wird genau dieses Draft veröffentlicht und erneut gelesen. GitHub bietet hierfür keine Transaktion über Tag und Release; parallele manuelle Änderungen können weiterhin einen fehlgeschlagenen Lauf auslösen. Abweichungen werden nicht durch Überschreiben „repariert“.

## Signierung

### Lokale macOS-App

Im Schlüsselbund „Anmeldung“ muss eine gültige Identität **Developer ID Application** einschließlich des privaten Schlüssels vorliegen. Der Account Holder kann sie in Xcode unter **Settings → Accounts → Team → Manage Certificates → +** erstellen. Alternativ eine passwortgeschützte `.p12` mit der vorhandenen Identität in den Schlüsselbund importieren. [Apple – Developer ID certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)

```bash
security find-identity -v -p codesigning
npm run sign:mac
```

Der Befehl baut die Apple-Silicon-App aus dem aktuellen Quellstand und prüft Signatur und Hardened Runtime. Das Ergebnis liegt unter `release/local-signed/mac-arm64/Sketchdraw.app`. Bei mehreren Identitäten wählt `CSC_NAME` den SHA-1-Fingerabdruck aus der ersten Ausgabe. Für einen privaten lokalen Build genügt das Zertifikat. Zur Verteilung dient der nachfolgende Release-Weg mit Apple-Notarisierung.

### Lokales Paket ohne Developer ID (nur für den eigenen Rechner)

Ohne Developer-ID-Zertifikat lässt sich ein Paket bauen, das nur auf dem Rechner läuft, auf dem es gebaut wurde. Es ist ad hoc signiert, nicht notarisiert und nicht zur Weitergabe gedacht. Es genügt, damit macOS die Endung `.sketchdraw` kennt (#322): Die Verknüpfung und das Dokument-Icon wirken erst, wenn ein Paket mit diesen Einträgen installiert ist; die Entwickler-App (`npm run dev:electron`) meldet nichts beim System an.

```bash
npm run build
npx electron-builder --mac dir --arm64 --config electron-builder.json --publish never -c.mac.identity=- -c.mac.hardenedRuntime=false -c.mac.notarize=false -c.directories.output=release/local-adhoc
ditto release/local-adhoc/mac-arm64/Sketchdraw.app /Applications/Sketchdraw.app
```

Die Hardened Runtime ist dabei abgeschaltet, weil eine Ad-hoc-Signatur ohne Team die Bibliotheksprüfung der nativen Module nicht besteht. Nach dem Kopieren die App einmal öffnen; danach schlägt macOS sie für `.sketchdraw`-Dateien vor. Geprüft am 07.12.2026 auf macOS arm64: Standardprogramm `/Applications/Sketchdraw.app`, Typ `io.sketchdraw.document`, Art „Sketchdraw Document“.

### Release ohne Apple-Zertifikat (nur auf ausdrückliche Anforderung)

Fehlen Developer-ID-Zertifikat und Notarisierungsdaten in `release-macos`, bricht der Lauf wie beschrieben ab. Soll ein Release trotzdem entstehen, startet man den Workflow **von Hand** (Actions → Release → „Run workflow“) mit dem vorhandenen Tag und setzt `allow_unsigned_macos`. Die Freigabe gilt nur für diesen Lauf; es gibt keine dauerhafte Einstellung, und ein Tag-Push allein erzeugt nie ein ungesigniertes macOS-Paket.

- Der macOS-Installer trägt nur eine Ad-hoc-Signatur (Apple-Silicon-Macs starten nichts ohne Signatur), ist nicht notarisiert und nicht mit einer Developer ID signiert. Beim ersten Start fragt macOS nach Bestätigung (Rechtsklick → Öffnen, oder in den Systemeinstellungen unter „Datenschutz & Sicherheit“ freigeben).
- Der Smoke prüft statt der Developer-ID-Kette die unversehrte Ad-hoc-Signatur der App (`verifyAdHocMacRelease`), das Manifest hält `mode: unsigned-adhoc`, `signed: false`, `notarized: false` fest, und die Release-Notes führen es so in der Signaturspalte auf.
- Die Veröffentlichungsprüfung nimmt ein solches Manifest nur an, wenn derselbe Lauf mit `allow_unsigned_macos` gestartet wurde. Ohne die Anforderung bleibt ein Manifest ohne Developer-ID- und Notarisierungsnachweis ein Fehler. Liegt ein Zertifikat vor, gilt auch mit der Anforderung die strenge Prüfung samt Notarisierung.

### GitHub-Releases für macOS

In **Settings → Environments → release-macos** die folgenden Environment-Secrets anlegen. Zertifikat und Schlüssel ausschließlich dort hinterlegen. Eine Release-Version muss auf einer Revision mit diesem Workflow getaggt werden.

| Secret | Inhalt |
| --- | --- |
| `CSC_LINK` | Base64-kodierte PKCS#12-Datei mit Developer-ID-Application-Zertifikat und privatem Schlüssel |
| `CSC_KEY_PASSWORD` | Exportpasswort der PKCS#12-Datei |
| `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` | **Variante A.** Vollständiger PEM-Inhalt der `.p8` eines App-Store-Connect-Team-API-Schlüssels, Key-ID und Issuer-ID |
| `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID` | **Variante B.** Apple-Account, anwendungsspezifisches Passwort und zehnstellige Team-ID |

In der Schlüsselbundverwaltung unter „Meine Zertifikate“ die Signieridentität inklusive privatem Schlüssel exportieren. Das folgende Beispiel liest den Export über die Standardeingabe ein. Den Dateipfad anpassen, das Passwort in der anschließenden verdeckten Eingabe hinterlegen. Für die Notarisierung eine der beiden Varianten aus der Tabelle konfigurieren.

```bash
base64 -i "/Pfad/DeveloperID.p12" | gh secret set CSC_LINK --repo J-ARTS/sketchdraw.io --env release-macos
gh secret set CSC_KEY_PASSWORD --repo J-ARTS/sketchdraw.io --env release-macos
```

Der macOS-Job signiert die App mit Hardened Runtime, notarisiert sie und heftet das Ticket an. Anschließend wird das signierte DMG bei Apple eingereicht und mit seinem Ticket versehen. Der Installer-Smoke prüft die Signatur der aus dem DMG kopierten App, die gemeinsame Team-ID, beide Tickets und beide Gatekeeper-Bewertungen. Erst danach wird das am SHA-256 gebundene Artefakt zur Veröffentlichung freigegeben. Bei fehlenden Secrets oder einer abgelehnten Prüfung stoppt der Release. Die Einrichtung ist beim ersten gültigen Release anhand von `smoke-mac.json` und dem heruntergeladenen DMG nachzuweisen. [Apple – Notarizing macOS software before distribution](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution)

Windows verwendet bei eingerichteter Azure-Konfiguration Artifact Signing mit OIDC (#311). Eine unvollständige Azure-Konfiguration bricht den Lauf ab. Die plattformspezifischen Smoke-Prozesse starten ohne Signing- oder GitHub-Zugangsdaten. [Einrichtung für Windows](signing/azure-artifact-signing.md)

## Lokale Prüfungen und native Abnahme

```bash
node --test tests/unit/release*.test.mjs
node --check scripts/release.mjs
node --check scripts/release-installer-smoke.mjs
```

Die Node-Tests prüfen Staging, Revisionen, fremde Drafts, konkurrierende Release-Ersetzung, verlorene Upload-Antworten, Wiederaufnahme, Download-Hash-Prüfung und Fehlerpfade. Synthetische Fixture-Berichte dienen nur diesen Unit-Tests. Ein nativer Negativtest führt den echten Extraktor gegen einen unbrauchbaren Installer mit zuvor akzeptiertem Header aus. Diese Prüfungen ersetzen keinen positiven Start der Produktinstaller auf allen drei Betriebssystemen.

Die CLI unterstützt `preflight`, `verify-env`, `package`, `validate-artifacts` und `publish`; Parameter können explizit (`--tag`, `--commit`, `--platform`) oder über `RELEASE_TAG`, `RELEASE_COMMIT`, `TARGET_PLATFORM` übergeben werden. `--artifacts-dir` wählt das gesammelte Bundle. `publish` führt echte externe Schreibzugriffe aus; ein gestarteter Lauf zählt erst nach Rückprüfung des öffentlichen Releases als erfolgreich.

**Native Abnahme:** `runInstallerSmoke({ platformKey, installerPath, version, commitSha, outputPath })` führt den vollständigen beschriebenen Test aus. Der Installer-MCP-Smoke prüft Startfähigkeit, Protokolloberfläche und die verweigerte unberechtigte Anfrage. Er belegt keine autorisierten Dokumentänderungen; dafür sind getrennte Integrationstests mit dem wirklichen Host und Domain-Handlern erforderlich. Die vollständige Anwendung und alle drei nativen Installer einschließlich MCP sind für `c4bdfd6` im [Release-Lauf39046419226](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/39046419226) geprüft. R04 ist damit auf drei Plattformen abgenommen. Eine erfolgreiche Veröffentlichung und der Download-Abgleich werden separat nachgewiesen.

## Gezielte Linux-Sandbox-Voraussetzung in CI

Unter Ubuntu 24.04 benötigen nicht installierte Electron-Binaries eine gezielte Freigabe für User Namespaces. `scripts/linux-sandbox.mjs` lädt ausschließlich in GitHub Actions ein temporäres AppArmorprofil für den kanonischen, exakt gebundenen Executable-Pfad und entfernt dieses nach dem Prozessende. Checkout-Tests und der extrahierte Installer erhalten jeweils ihre eigene Bindung. Pfad-Metazeichen werden abgewiesen. Es gibt keine globalen Sysctl-Änderungen und keinen `--no-sandbox`-Start. Das entspricht der [Ubuntu-Empfehlung](https://documentation.ubuntu.com/release-notes/24.04/#unprivileged-user-namespace-restrictions); Chromium richtet seine eigene Sandbox ein. Das AppArmorprofil ist keine zusätzliche vollständige AppArmor-Einschränkung der App.

Der DEB-Installer bringt bereits das entsprechende Electron-Builder-Profil für den installierten `/opt/Sketchdraw`-Pfad mit und registriert es im Installationsskript. Die reine Testextraktion führt dieses Skript nicht aus; deshalb braucht der Smoke seinen temporären Pfad. Auf Entwicklerrechnern nimmt der CI-Helfer keine privilegierten Änderungen vor. Frühere Linux-Backend-/P2P-Läufe mit Playwrights Standardoption gelten ausdrücklich nicht als Sandboxnachweis; die korrigierten Tests verlangen `chromiumSandbox: true` und das Fehlen des Abschalters.

Profilnamen enthalten eine zufällige Run-ID; das Laden verwendet `--add` und überschreibt kein vorhandenes Profil. Der Testwrapper beendet bei SIGINT/SIGTERM seine eigene Prozessgruppe vor dem Entladen. SIGKILL oder ein zerstörter Runner können keinen JavaScript-Cleanup ausführen; die Pipeline verwendet deshalb wegwerfbare GitHub-hosted Runner.

## Microsoft-Store-Paket (#310)

Für den Microsoft Store wird Windows zusätzlich als AppX/MSIX-Paket gebaut. Der NSIS-Installer der GitHub-Releases bleibt unverändert; das Store-Paket gehört nicht zu den drei veröffentlichten Installern und wird von `validate-artifacts` nicht erfasst.

- **Konfiguration:** `electron-builder.store.json` erweitert `electron-builder.json` um den Abschnitt `appx`. Die Logos liegen in `build/appx/` (aus dem App-Icon abgeleitet). Das Store-Listing-Bild (1:1, 1080 px) liegt in `docs/store/`.
- **Identität:** Die drei Werte aus dem Partner Center (Produktidentität) stehen als Repository-Variablen, nicht als Secrets: `STORE_IDENTITY_NAME` (`Package/Identity/Name`), `STORE_PUBLISHER` (`Package/Identity/Publisher`, `CN=…`) und `STORE_PUBLISHER_DISPLAY_NAME`.
- **Signatur:** Keine. Der Store signiert das Paket nach der Zertifizierung selbst.
- **Workflow:** `.github/workflows/store-package.yml` ist manuell startbar (Branch, Tag oder Commit) und wird von `release.yml` aufgerufen, sobald `STORE_IDENTITY_NAME` gesetzt ist. Das Ergebnis ist das Artefakt `store-appx-win-x64` (30 Tage). Das Release wird davon nicht blockiert.
- **Einreichen:** Das `.appx` im Partner Center unter „Pakete" hochladen. Vorher lokal mit dem Windows App Certification Kit prüfen; das läuft nicht in der Pipeline.
- **Version:** Der Store verlangt eine vierteilige Version mit letzter Stelle 0 (`0.1.11` wird `0.1.11.0`) und bei jeder Einreichung eine höhere als die vorherige.
