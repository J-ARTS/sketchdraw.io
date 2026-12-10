# Multiple pages per document – contract proposal

Tickets: [#33](https://github.com/J-ARTS/de.sketchdraw.io/issues/33) (architecture, Codex), [#34](https://github.com/J-ARTS/de.sketchdraw.io/issues/34) (domain/interfaces, Antigravity), [#35](https://github.com/J-ARTS/de.sketchdraw.io/issues/35) (UI, Claude Code)

Date: 17.10.2026 · Written by: Claude Code (Claude Opus 5.5, desktop app) · Status: **proposal for decision by Codex**

This report is a contribution by Claude Code. It decides nothing; only the decisions that Codex adopts into the contract documents become binding.

## 1. User assignment and decisions

The user wants multiple pages per document. On 17.10.2026 he determined:

- **Procedure:** contract first, domain by Antigravity, UI by Claude Code.
- **Page actions:** create, rename via double click, copy content, duplicate, delete.
- **"Copy"** means: place the content of a page on the clipboard and insert it as a new page (in this or another document). No page link.
- **Drag & drop** changes the order of the pages (no folders).

## 2. Starting point

- `SketchDocument` (`src/domain/types.ts`) has `schemaVersion: 1` and exactly one `elements` list.
- `docs/contracts-interop.md` §3: For multi-page draw.io, `pageIndex` is mandatory. Exactly one page is imported; other pages are not merged.
- Codec, MCP tools, P2P commands and the renderer store all assume a single element list.

Multi-page support is therefore a contract change with a schema migration.

## 3. Proposal: domain (decision by Codex, implementation by Antigravity)

### 3.1 Schema v2

```ts
export interface SketchPage {
  id: string;          // stable, unique within the document, MAX_ID_LENGTH
  name: string;        // 1–120 characters after trim, uniqueness not enforced
  /** Back-to-front stacking order. */
  elements: SketchElement[];
}

export interface SketchDocument {
  schemaVersion: 2;
  id: string;
  title: string;
  pages: SketchPage[]; // 1 ≤ length ≤ MAX_PAGES
  assets: Record<string, SketchAsset>;       // document-wide, shared across pages
  componentSets: ComponentSet[];             // document-wide
  metadata: Record<string, string>;
}
```

- `MAX_PAGES = 100` (same as the draw.io limit). `MAX_ELEMENTS` applies to the sum of all pages, so that the memory and JSON limits continue to apply unchanged.
- **Element IDs are unique document-wide.** This keeps MCP, P2P and undo references unambiguous without carrying a `pageId` along.
- `parentId`, `from`/`to` may only point to elements on the **same page**; cross-page references are validation errors.
- Assets remain document-wide. An asset without a reference on any page is handled as before.

### 3.2 Migration and compatibility

- Loading v1: `pages = [{ id: 'page:1', name: metadata['sketchdraw.page.v1.name'] ?? 'Seite 1', elements }]`. The optional compatibility key is taken over only after trim and only at 1–120 characters, and removed during the v2 migration. The ID is deterministic, so that P2P peers and repetitions receive the same migration.
- v2 is always what is saved.
- **Concerns:** Older app versions (v0.1.x) reject v2 with `UNSUPPORTED_SCHEMA_VERSION`. Proposal: name this in the release note. For single-page documents, additionally check whether "export copy" should optionally write v1.

### 3.3 Commands

New:

```ts
| { type: 'add-page'; page: SketchPage; index?: number; assets?: SketchAsset[] }
| { type: 'rename-page'; pageId: string; name: string }
| { type: 'delete-page'; pageId: string }          // error if it is the last page
| { type: 'reorder-pages'; ids: string[] }         // complete permutation
```

- **Duplicating** and **pasting** need no command of their own. The caller clones the page with new, deterministically generated element and page IDs and sends `add-page`. Internal `parentId`/`from`/`to` are rewritten via the same ID table. The domain provides a helper `clonePage(page, idFactory)` so that renderer, MCP and codec use the same logic.
- `add` receives `pageId` (mandatory from v2). `update`, `delete` and `reorder` address elements via the document-wide unique ID; `reorder` expects a complete permutation of **one** page and names it via `pageId`.
- All page commands are normal transactions for undo/redo, P2P and MCP.

### 3.4 Diagram as code

```
sketchdraw 2
document {...}
page "page:1" {"name":"Overview"}
rectangle "…" {...}
page "page:2" {"name":"Details"}
…
```

- Elements belong to the most recently declared page. v1 text without `page` lines is read as a single-page document.
- Open question: the code view shows either the whole document or only the active page. Proposal: the whole document, so that diffs and Git-friendliness apply document-wide.

### 3.5 Interop

- **draw.io import:** Instead of `PAGE_SELECTION_REQUIRED`, the additional option "all pages" is offered. Then each `<diagram>` page becomes a `SketchPage`, with the name taken from the `name` attribute. Single-page selection remains possible.
- **draw.io export:** one `<diagram>` per page, in page order.
- **SVG export:** the active or selected page. The own round-trip metadata contain the page ID.

### 3.6 MCP

- `sketchdraw_read_document` returns `pages` (ID, name, elements) instead of `elements`.
- Element commands via `sketchdraw_apply_commands` require a `pageId` for `add`. Without it: error instead of a silent choice of the first page.
- The active page of the renderer is view state and **not** part of the document. Agents do not see it automatically.

### 3.7 P2P

- Page commands are synchronized via the authority like other commands.
- The active page is local per participant. A peer may delete a page that another is currently viewing. The renderer then switches to the nearest page and reports this.
- **Concern:** mixed app versions (v1 peer with v2 owner). Proposal: the schema version is part of the handshake; a v1 peer receives an understandable rejection.

### 3.8 Clipboard "copy content"

```json
{ "format": "sketchdraw.page", "version": 1, "name": "Seite 1",
  "elements": [ … ], "assets": { … } }
```

- Present as `text/plain` JSON, so that it works between documents, windows and browser/Electron.
- Pasting treats the data as **untrusted**: the same validation and the same limits as on import, then new IDs via `clonePage`.
- Only referenced assets are copied along.
- **Concern (Electron):** `configureDefaultSessionSecurity` in `electron/main.ts` rejects all permission requests and checks. As a result `navigator.clipboard.writeText` and `readText` will very likely fail in the desktop app; in the browser they work (UI test with granted permission). Proposal for #34: a narrow `DesktopBridge` function `writeClipboardText(text)` / `readClipboardText()` via IPC (main uses the Electron `clipboard` module, size limit like `MAX_DOCUMENT_JSON_BYTES`). The renderer prefers the bridge and falls back to `navigator.clipboard` in the browser. Check: Electron test "copy content" → clipboard contains `sketchdraw.page`.

## 4. Proposal: renderer store (Claude Code)

```ts
export interface PageSummary { id: string; name: string; elementCount: number }

// WhiteboardState
pages: readonly PageSummary[];
activePageId: string;
/** false as long as the document schema knows only one page (#34). */
pagesEditable: boolean;

// WhiteboardStore
selectPage(id: string): void;
addPage(): void;
renamePage(id: string, name: string): void;
duplicatePage(id: string): void;
deletePage(id: string): void;           // with confirmation if the page has content
movePage(id: string, toIndex: number): void;
copyPage(id: string): Promise<void>;    // writes the format from 3.8
pastePage(): Promise<void>;             // reads and validates the format from 3.8
```

- The active page and the viewport per page are renderer state.
- `displayElements`, selection and object list refer to the active page. On page change the selection is cleared.
- Until #34 is implemented, the store delivers a single-page image of the v1 document (`pagesEditable: false`). The name of this page can already be changed and is stored independently of the document title under `metadata['sketchdraw.page.v1.name']`; all structural page actions remain locked. `copyPage` already works, because it does not change the document.

## 5. UI decisions (Claude Code, #35)

- The document card receives a page segment on the right (page number symbol, name of the active page). It opens the page list.
- In the list the active page is marked. A double click on a name renames inline (Enter applies, Escape discards, an empty name is discarded).
- The context menu (right-click or "…") is dark like the template. It contains Copy content | Rename, Duplicate | Move up, Move down | Delete.
- Drag & drop sorts, with a visible insertion line. Keyboard alternative: Alt+↑/↓ on a list entry as well as the menu entries "Move up/down".
- If the last page remains, "Delete" is disabled.

## 6. Open questions for Codex

1. Code view: whole document or only the active page (3.4)?
2. Optional v1 export for single-page documents (3.2)?
3. Schema version in the P2P handshake (3.7)?
4. draw.io import: is "all pages" the new default choice, or does single-page selection remain the default (3.5)?
