# Interop fixtures

`native.drawio` and `native.svg` are independent foreign-format references, handwritten by Codex on 17.10.2026. They were not created with the Sketchdraw exporter and not exported from a draw.io or browser interface. The compressed variant is formed in the test directly from the independent mxGraphModel with raw DEFLATE.

The tests fix geometry, Unicode, container/port coordinates, connector anchors, transform order, local use expansion and curves. This origin is not evidence of a passed foreign-program acceptance. Files actually opened and changed in diagrams.net, and an independent browser rendering, still need to be added during the overall integration.

`external/drawio-library-icons.drawio` was rebuilt by hand by Claude Code on 22.11.2026 (#280): cells in draw.io's notation, the icons of the draw.io libraries referenced only by name (Azure `img/lib/azure2/…`, Kubernetes `mxgraph.kubernetes.icon2` with `prIcon`), plus an unknown Azure icon, a clipart, an image from a web address and two connections. The file does not originate from draw.io and contains no content from a file of the owner.
