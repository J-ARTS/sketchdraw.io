In Sketchdraw (Desktop-App, MCP-Server `sketchdraw`, Skill `sketchdraw-desktop`) ist ein Dokument geöffnet. Auf der Seite „Deployment“ liegt ein fertiges Deployment-Diagramm. Passe das bestehende Diagramm und die Seiten an. Zeichne nichts neu, was schon da ist, und behalte alle IDs.

Am Diagramm auf „Deployment“:

1. Der Knoten „app“ heißt künftig „checkout“ und bekommt eine dritte Software-Zeile „envoy“ mit Version „v1.31“. Der Knoten wird dafür höher; danach darf nichts überlappen oder aus seiner Zone ragen.
2. Die Verbindung „HTTP:8080“ wird gestrichelt und heißt „HTTP:8080 (mTLS)“.
3. In der Zone DATA kommt unter „rds-standby“ ein Cache „redis“ dazu – als fertiges Symbol aus der Bibliothek (isometrisches Cache-Symbol), nicht als selbst gezeichnete Form. Vergrößere die Zone, wenn der Platz nicht reicht, und verschiebe die Legende entsprechend. Verbinde „checkout“ → „redis“ mit der Beschriftung „RESP:6379“ in Grau (#4f5d75).
4. Der Legendeneintrag „Store / standby“ entfällt samt Farbfeld.

An den Seiten:

5. „Deployment“ heißt künftig „Deployment EU“.
6. Neue Seite „Ablauf“ mit einem kleinen Flussdiagramm: Start „New workflow“ → Schritt „Do it manually once“ → Entscheidung „Will you repeat it >3 times?“; von dort „YES“ zu „Write a skill“ und „NO“ zu „One-off“. Start und Ende abgerundet, Schritt als Rechteck, Entscheidung als Raute.
7. Neue Seite „Cloud“ mit drei AWS-Symbolen aus der Bibliothek in einer Reihe: API Gateway → Lambda → DynamoDB, mit Pfeilen verbunden und mit den Beschriftungen „Orders API“, „Place order“ und „Orders table“.
8. Reihenfolge der Seiten am Ende: „Ablauf“, „Cloud“, „Deployment EU“, danach alle übrigen Seiten.

Nichts wird gespeichert; es gibt kein automatisches Speichern. Prüfe das Ergebnis durch Zurücklesen. Berichte am Schluss kurz, was du geändert hast, und nenne konkret jede Stelle, an der der Skill oder die Werkzeuge unklar waren, etwas gefehlt hat oder ein Aufruf abgelehnt wurde (mit der Fehlermeldung).

Hinweis für diesen Lauf: Es sitzt niemand am Prompt. Frage nicht nach; triff bei Unklarheiten eine begründete Entscheidung.
