# ADR 0009 — Custom components as a saved selection in the editor

Status: accepted and implemented ([#188](https://github.com/J-ARTS/de.sketchdraw.io/issues/188)). User request of 14.11.2026.

## Decision

1. **A custom component is a saved selection.** It holds the marked elements in the checked clipboard format `sketchdraw.elements` (`src/renderer/state/element-clipboard.ts`): several elements, children of containers, connectors between the saved elements, images and required component sets. Inserting is a paste from the clipboard (`planElementPaste`): new IDs, active page, one step in the undo history. `ComponentDefinition` describes only a single symbol and remains reserved for the catalog sets.
2. **The library belongs to the device, not to the document.** It lies in `localStorage` under `sketchdraw.custom-components.v1` (`{ version: 1, components: [{ id, name, payload }] }`), like the shape bar, and is available in every document. Inserted components are ordinary elements; a document never depends on the library, and diagram code, P2P sessions and MCP remain unaffected.
3. **Stored text counts as foreign.** On loading, each entry is checked like clipboard text (`parseElementClipboard`); damaged, duplicate and nameless entries are dropped. On saving the same check runs, so that nothing is stored that a restart would discard.
4. **Limits:** at most 200 components, 512 KiB per component, 4 MiB for the library, names on one line with at most 60 characters. Exceedances and a rejected storage access are shown as an error message; the state then remains unchanged.
5. **Operation.** "Als Komponente speichern" (Save as component) is in the more menu of the selection bar (element actions). There is no name dialog: the component is created immediately with a derived name (label of a single element, otherwise "Komponente N" (Component N)), the library opens in the tab "Eigene" (Own), and the name is in edit mode. The tab shows preview tiles; click inserts in the middle, dragging inserts at the target location, the pen renames, the trash can deletes after confirmation in the tile.

## Concerns and consequences

- `localStorage` is not backed up and is not shared between devices; whoever deletes the app data loses the library. Export and import of the library are not implemented.
- Deletion does not run via the document history and cannot be reverted with Ctrl+Z. Hence the confirmation.
- Agents do not see the library. Whoever needs components for agents stores them in a document.
- Several windows share the library; one window reloads it via the `storage` event when another changes it. Two simultaneous changes can overwrite each other (last writer wins).

## Code

`src/renderer/lib/custom-components.ts` (storage, check, state), `src/renderer/components/CustomComponentsTab.vue` (tab), `ShapeLibraryPanel.vue` (tab bar), `SelectionToolbar.vue` (action), `WhiteboardCanvas.vue` (drop), store actions `saveSelectionAsComponent` and `insertCustomComponent`.
