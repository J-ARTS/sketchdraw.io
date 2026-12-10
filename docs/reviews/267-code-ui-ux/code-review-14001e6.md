# Second code review of Sketchdraw

**22 November 2026 · main at `14001e6` · 11 findings.** This evaluation follows user actions through the product code to the saved, transmitted or exported result. Examined were tables, slides, image import, clipboard, tasks and Jira as well as the import and export paths for Mermaid, SVG and draw.io. The statements are derived from the source code. There was no test run, no operating check and no change to the product code. [Examined commit](https://github.com/J-ARTS/de.sketchdraw.io/commit/14001e675fa9c4122c0b3a9c969266a261399e45) · [Audit #267](https://github.com/J-ARTS/de.sketchdraw.io/issues/267)

## Priority

First the table deletion and the Jira assignment should be corrected. In both cases a regular action can change a different object than the selected one. Before sharing exported tables it is relevant that a cell text hidden in the canvas reappears in the visible file. For the recovery of one's own documents, the asynchronous Mermaid arrow and the unchanging SVG/draw.io version numbers are the most important findings.

## Reconciliation with the first audit

On `ddde566a` the Jira save path did not transmit changed titles and descriptions. The current code passes both fields on. The task status now remains in the form draft until saving. The detection of pure link changes in sticky notes also uses now the same comparison as the adoption of the text. The new Jira finding concerns, however, the identity of tickets across sites. The error with hidden table contents was already documented as a limitation in #197. [Jira and draft changes](https://github.com/J-ARTS/de.sketchdraw.io/commit/41dc689698fadb7ee14c3ce48839799021693147) · [Earlier table decision](https://github.com/J-ARTS/de.sketchdraw.io/issues/197)

## Errors in detail

### Table: deleting after moving hits the wrong row or column

A table has the rows A and B. Select A, move it below B and choose "Delete row" without selecting again.

A remains marked via the cell IDs. The delete command accesses the index 0 stored at the time of selection. There is now B. The same sequence affects columns.

**Correction.** Use the row or column ID for the structure action, or determine its current position from the selected cells. Deleting must hit the visibly marked row or column.

Priority high. [#285](https://github.com/J-ARTS/de.sketchdraw.io/issues/285) · [whiteboard.ts L748](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L748) · [whiteboard.ts L2008](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2008) · [whiteboard.ts L2032](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2032) · [whiteboard.ts L2040](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2040) · [table.ts L137](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/domain/table.ts#L137)

### Jira: identical ticket keys from different sites overwrite the same task card

Keep a card for TEAM-7 from site A in the document and switch to a configured profile for site B. There too a TEAM-7 exists. Trigger a successful retrieval.

The matching searches for TEAM-7 alone. Title, status, remote ID and URL of the existing card are overwritten with the process of B. A write request also addresses the key on the active site.

**Correction.** Store and compare the site together with a stable ticket ID. A card from another site may neither be overwritten nor written back to the active site.

Priority high. [#286](https://github.com/J-ARTS/de.sketchdraw.io/issues/286) · [whiteboard.ts L103](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L103) · [whiteboard.ts L227](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L227) · [whiteboard.ts L2433](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2433) · [plugin-service.ts L1678](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/electron/plugin-service.ts#L1678)

### Export of merged table cells draws hidden cell texts visibly again

Enter "Freigabe" in A1 and "Interner Entwurf" in B1. Merge both cells and export as SVG or as a draw.io table image. The visible output is affected even without an embedded document.

The canvas draws only the anchor cell. The exporter goes over every original cell and writes both texts and the inner cell boundary into the graphic.  This limitation was already described in #197.

**Correction.** For the visible output use the same layout of the merged cells as on the canvas. When embedding is deactivated, B1 should remain invisible in the graphic.

Priority high. [#287](https://github.com/J-ARTS/de.sketchdraw.io/issues/287) · [table-merge.ts L4](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/table-merge.ts#L4) · [TableContent.vue L23](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/design-system/molecules/TableContent.vue#L23) · [export.ts L89](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/export.ts#L89) · [export.ts L457](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/export.ts#L457)

### Mermaid: asynchronous sequence arrow prevents the restoration of the embedded document

Export a document with a second page and a sequence with exactly one asynchronous message A-)B. Embed the complete model and import the unchanged export again.

The scanner counts the closing bracket of the arrow and recognizes the following model line only at bracket level zero. The sequence import builds a new single-page document. In an otherwise valid example, a note about the lost second page and the document tasks is missing.

**Correction.** Recognize the metadata of a sequence according to its own syntax. Unchanged own exports must return pages, tasks and metadata.

Priority high. [#288](https://github.com/J-ARTS/de.sketchdraw.io/issues/288) · [sequence-code.ts L34](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/sequence-code.ts#L34) · [mermaid-export.ts L111](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/mermaid-export.ts#L111) · [mermaid.ts L467](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/mermaid.ts#L467) · [mermaid.ts L483](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/mermaid.ts#L483) · [mermaid-import.ts L78](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/mermaid-import.ts#L78)

### Sorting or deleting slides resets the stored order of other pages

On page A reorder two slides. On a second page B also change the order and then present A again.

A document-wide key for the order is replaced by the IDs of the active page. A loses the set order. When reading, missing slides are appended in the original element order.

**Correction.** When sorting and deleting, change only the entries of the affected page. The presentation order of every other page must be retained.

Priority medium. [#289](https://github.com/J-ARTS/de.sketchdraw.io/issues/289) · [whiteboard.ts L456](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L456) · [whiteboard.ts L674](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L674) · [whiteboard.ts L2481](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2481) · [frames.ts L23](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/domain/frames.ts#L23)

### SVG/draw.io: already written export representations share a version number with an incompatible representation

Export a sticky note and a document task as draw.io with an embedded model in build 41dc689 and import the file on 14001e6. In the case of SVG the correspondingly changed generic component symbols are affected.

41dc689 and 14001e6 use draw.io v3 and SVG v2 respectively. The old native sticky note differs from the new image of the same version identifier. The importer classifies the unchanged model as outdated. If the simplified version is adopted, e.g. the document task is missing. The source file remains untouched.

**Correction.** Recognize the already generated representations as compatible and version every subsequent change of the visible representation. Externally edited files must continue to be recognized.

Priority high for affected intermediate states. [#290](https://github.com/J-ARTS/de.sketchdraw.io/issues/290) · [common.ts L162](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/common.ts#L162) · [drawio.ts L200](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/drawio.ts#L200) · [export.ts L457](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/export.ts#L457) · [svg.ts L34](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/svg.ts#L34) · [export.ts L305](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/export.ts#L305)

### Free-placed comment on page B blocks the embedded SVG export of page A

In a two-page document comment on a free spot of page B. On A prepare the SVG export with the preset model embedding.

The partial model contains only page A, but takes over the free comment with target B unchanged. During serialization for the embedding the invalid page reference is rejected with `MISSING_PAGE_REFERENCE`.

**Correction.** When creating the partial model, consistently assign comments and associated references to the exported page. A free comment on B must not prevent the export of A.

Priority medium. [#291](https://github.com/J-ARTS/de.sketchdraw.io/issues/291) · [whiteboard.ts L2056](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2056) · [pages.ts L24](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/domain/pages.ts#L24) · [pages.ts L32](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/domain/pages.ts#L32) · [export.ts L228](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/export.ts#L228) · [validation.ts L2003](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/domain/validation.ts#L2003)

### Mermaid process export loses the second arrowhead of a bidirectional connection

Import a Mermaid flowchart with exactly two rectangles and `A <--> B` and export it again portably as Mermaid.

The import recognizes both arrow ends. On the renewed export this diagram is recognized as one process. Its edge model reads only the end marker and writes `A --> B`. Thus the factual statement in the output code changes.

**Correction.** Consider the start and end marker in the process model and in the output. The bidirectional connection must be retained in the portable Mermaid code.

Priority medium. [#292](https://github.com/J-ARTS/de.sketchdraw.io/issues/292) · [mermaid.ts L439](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/interop/mermaid.ts#L439) · [mermaid-export.ts L66](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/mermaid-export.ts#L66) · [flow-model.ts L63](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/flow-model.ts#L63) · [flow-code.ts L67](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/lib/flow-code.ts#L67)

### Task form can create the same task a second time during a Jira creation

Submit a new task with an active Jira link. Press save or Enter again after the local card has been created and while the first Jira request is still running.

The form remains in creation mode and its submit button stays active. The second submission creates a further task ID and a further Jira creation order. If both orders succeed, two cards and two tickets arise.

**Correction.** For a running submission ignore further submit events, display the running process and after an error offer a unique repetition.

Priority medium. [#293](https://github.com/J-ARTS/de.sketchdraw.io/issues/293) · [TaskBoard.vue L46](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/design-system/organisms/TaskBoard.vue#L46) · [TaskBoard.vue L268](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/design-system/organisms/TaskBoard.vue#L268) · [whiteboard.ts L2151](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2151) · [whiteboard.ts L2165](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2165) · [plugin-service.ts L1651](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/electron/plugin-service.ts#L1651)

### Copied resource card loses its selected library symbol in the target document

In a resource card select the subsequently loaded symbol Kubernetes → API Server and insert the card or its page into a different empty document.

During copying, card and symbol definition are packed. During insertion, definitions are adopted only on the basis of the card type. If the selected symbol is missing in the target document and in the built-in short catalog, the renderer shows the default symbol of the card.

**Correction.** Determine the dependencies for packing and inserting with the same logic. Card type and separately selected symbol must be available in the new document.

Priority medium. [#294](https://github.com/J-ARTS/de.sketchdraw.io/issues/294) · [element-clipboard.ts L105](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/element-clipboard.ts#L105) · [element-clipboard.ts L119](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/element-clipboard.ts#L119) · [whiteboard.ts L2642](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2642) · [ElementView.vue L68](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/design-system/organisms/ElementView.vue#L68)

### Image import inserts the image on the currently active page after a page change

In a document with two existing pages insert an image on A and switch to B while the image is still being read or decoded. The page change alone does not change the document revision.

The import remembers session and revision, but no target page. After decoding, the dispatcher writes the image to the then active page B.

**Correction.** Record the target page and insertion position at the start. On a page change, cancel specifically or insert on the originally selected page, without changing the new selection.

Priority medium. [#295](https://github.com/J-ARTS/de.sketchdraw.io/issues/295) · [whiteboard.ts L2511](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2511) · [whiteboard.ts L2515](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2515) · [whiteboard.ts L653](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L653) · [whiteboard.ts L2574](https://github.com/J-ARTS/de.sketchdraw.io/blob/14001e675fa9c4122c0b3a9c969266a261399e45/src/renderer/state/whiteboard.ts#L2574)
