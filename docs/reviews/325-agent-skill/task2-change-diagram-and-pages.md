In Sketchdraw (desktop app, MCP server `sketchdraw`, skill `sketchdraw-desktop`) a document is open. The page "Deployment" holds a finished deployment diagram. Adapt the existing diagram and the pages. Do not redraw anything that is already there, and keep all IDs.

On the diagram on "Deployment":

1. The node "app" is renamed "checkout" and gets a third software line "envoy" with version "v1.31". The node becomes taller for this; afterwards nothing may overlap or protrude from its zone.
2. The connection "HTTP:8080" becomes dashed and is renamed "HTTP:8080 (mTLS)".
3. In the zone DATA, a cache "redis" is added below "rds-standby" – as a ready-made symbol from the library (isometric cache symbol), not as a self-drawn shape. Enlarge the zone if the space is not enough, and move the legend accordingly. Connect "checkout" → "redis" with the label "RESP:6379" in grey (#4f5d75).
4. The legend entry "Store / standby" is removed together with its colour swatch.

On the pages:

5. "Deployment" is renamed "Deployment EU".
6. New page "Flow" with a small flowchart: start "New workflow" → step "Do it manually once" → decision "Will you repeat it >3 times?"; from there "YES" to "Write a skill" and "NO" to "One-off". Start and end are rounded, the step is a rectangle, the decision is a diamond.
7. New page "Cloud" with three AWS symbols from the library in a row: API Gateway → Lambda → DynamoDB, connected by arrows and labelled "Orders API", "Place order" and "Orders table".
8. Final page order: "Flow", "Cloud", "Deployment EU", then all other pages.

Nothing is saved; there is no automatic saving. Check the result by reading it back. Finally, report briefly what you changed, and name specifically every place where the skill or the tools were unclear, something was missing, or a call was rejected (with the error message).

Note for this run: nobody is at the prompt. Do not ask questions; where something is unclear, make a reasoned decision.
