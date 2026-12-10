In Sketchdraw (the document is open in the desktop app; use the MCP server `sketchdraw` and the skill `sketchdraw-desktop`), draw a deployment diagram. Create it on a new page named "Deployment"; the existing page stays unchanged.

Content:

- Header: a small overline "DEPLOYMENT · DIAGRAM DESIGN", below it the large title "Checkout service, production".
- Light background (#f5f5f5) behind the whole diagram; dark text colour (#2d3142), secondary text muted (#4f5d75).
- Three zones side by side, each a dashed-outline area with a small label at the top left: "EDGE", "PROD / EU-WEST-1", "DATA".
- Zone EDGE: a node "Cloudflare" with a small tag "CDN" and a software line "edge-cache" with version "v1.2" on the right.
- Zone PROD: at the top a node "ingress" (tag "POD") with software line "nginx-ingress" / "v1.11"; below it a node "app" (tag "POD", plus a small badge "x3" at the top right) with two software lines "checkout-api" / "v2.4.1" and "sidecar-otel" / "v0.9".
- Zone DATA: at the top "rds-primary" (tag "MANAGED", outlined in the accent colour #bf4520 as the most important node) with "postgres" / "16.2"; below it "rds-standby" (tag "MANAGED") with "postgres" / "16.2".
- Labelled connections: Cloudflare → ingress "HTTPS:443" (blue #2e5aa8), ingress → app "HTTP:8080" (grey #4f5d75), app → rds-primary "TLS:5432" (blue #2e5aa8), rds-primary → rds-standby "WAL STREAM" (accent colour, dashed).
- Legend at the bottom across the full width: colour swatches "Focal / primary", "Infra node", "Store / standby", "Managed / CDN" and line patterns "Cross-zone", "Replication", "In-zone call".

Requirements: nothing overlaps, all texts are fully readable and lie within their nodes, the nodes lie within their zones, connections are attached to the nodes. At the end, check the result by reading it back and correct whatever is wrong. Finally, report briefly what you created and where you were unsure or where the tools or the skill did not help you.
