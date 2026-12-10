# Visual check of the draw.io export (#260)

22.11.2026, state `2a37bb0`. Opened was `tests/fixtures/interop/drawio-export/cards-reference.drawio` in the draw.io web editor (`app.diagrams.net`, interface "min", zoom 100 %) via the raw file of the commit.

![Reference export in draw.io](cards-reference-in-drawio.jpg)

Finding:

- The EC2 card, the Kubernetes pod and the resource card appear as cards with icon, provider or description and link bar, as the canvas shows them. The name is draw.io's label at the place where the canvas shows it, and it is editable there.
- The isometric icon carries its text below it; the generic component has its symbol at the top center and its text in the lower half.
- The sticky note is the image of its paper with the author; its text is an editable label.
- The table is the image of the table (not editable; its content is stored as a hidden value in the file).
- The arrow is attached to the image cells and carries its text.

History: on first opening (`41dc689`) the text of the generic component stood above its symbol (fixed with `1fd1e8d`); with `2a37bb0`, the editable labels, sticky note and table were added.

Limits of this check: web editor instead of the installed draw.io app; the font is the browser's substitute font (Inter is not loaded in draw.io).
