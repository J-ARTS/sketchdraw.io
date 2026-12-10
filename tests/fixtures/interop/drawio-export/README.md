# Reference export for draw.io

`cards-reference.drawio` is the draw.io export (without an embedded document) of a page with an EC2 card, a resource card with two links, a Kubernetes pod, an isometric icon, a generic component and an arrow between two cards. `tests/unit/interop/drawio-components.spec.ts` checks that the exporter writes exactly this file.

The file is the template for the comparison in the draw.io editor (#260): components appear there as an image of their card, as the canvas shows it. After a deliberate change of the export, rewrite it with `UPDATE_FIXTURES=1 npx vitest run --config vitest.config.ts tests/unit/interop/drawio-components.spec.ts` and reopen it in draw.io, e.g. via `https://app.diagrams.net/?splash=0#U<URL of the raw file>`.
