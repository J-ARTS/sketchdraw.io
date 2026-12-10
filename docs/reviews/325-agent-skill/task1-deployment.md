Zeichne in Sketchdraw (das Dokument ist in der Desktop-App geöffnet, nutze den MCP-Server `sketchdraw` und den Skill `sketchdraw-desktop`) ein Deployment-Diagramm. Lege es auf einer neuen Seite mit dem Namen „Deployment“ an; die vorhandene Seite bleibt unverändert.

Inhalt:

- Kopf: kleine Überzeile „DEPLOYMENT · DIAGRAM DESIGN“, darunter groß der Titel „Checkout service, production“.
- Heller Hintergrund (#f5f5f5) hinter dem ganzen Diagramm; Textfarbe dunkel (#2d3142), Nebentexte gedämpft (#4f5d75).
- Drei Zonen nebeneinander, jeweils als gestrichelt umrandeter Bereich mit kleinem Label oben links: „EDGE“, „PROD / EU-WEST-1“, „DATA“.
- Zone EDGE: ein Knoten „Cloudflare“ mit kleinem Tag „CDN“ und einer Software-Zeile „edge-cache“ mit Version „v1.2“ rechts.
- Zone PROD: oben ein Knoten „ingress“ (Tag „POD“) mit Software-Zeile „nginx-ingress“ / „v1.11“; darunter ein Knoten „app“ (Tag „POD“, zusätzlich kleines Kennzeichen „x3“ oben rechts) mit zwei Software-Zeilen „checkout-api“ / „v2.4.1“ und „sidecar-otel“ / „v0.9“.
- Zone DATA: oben „rds-primary“ (Tag „MANAGED“, als wichtigster Knoten in der Akzentfarbe #bf4520 umrandet) mit „postgres“ / „16.2“; darunter „rds-standby“ (Tag „MANAGED“) mit „postgres“ / „16.2“.
- Verbindungen mit Beschriftung: Cloudflare → ingress „HTTPS:443“ (blau #2e5aa8), ingress → app „HTTP:8080“ (grau #4f5d75), app → rds-primary „TLS:5432“ (blau #2e5aa8), rds-primary → rds-standby „WAL STREAM“ (Akzentfarbe, gestrichelt).
- Legende unten über die ganze Breite: Farbfelder „Focal / primary“, „Infra node“, „Store / standby“, „Managed / CDN“ und Linienmuster „Cross-zone“, „Replication“, „In-zone call“.

Anforderungen: nichts überlappt, alle Texte sind vollständig lesbar und liegen innerhalb ihrer Knoten, die Knoten liegen innerhalb ihrer Zonen, Verbindungen hängen an den Knoten. Prüfe das Ergebnis am Ende durch Zurücklesen und korrigiere, was nicht stimmt. Berichte am Schluss kurz, was du angelegt hast und wo du unsicher warst oder die Werkzeuge bzw. der Skill dir nicht weitergeholfen haben.

