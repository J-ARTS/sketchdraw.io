# Claude Code review of comments and tasks (#59)

Date: 18.10.2026  
Type: genuine local Claude Code run, limited to reading  
Actual tool: Claude Code 2.1.185, Claude Sonnet 5.5, high thinking mode  
Implementation and acceptance: Codex in the representation mode authorized by the user

Claude Code examined the v1 document model, commands, history, P2P relay, diagram-as-code, canvas and table interaction as well as the existing panel structure. The run changed no files. Antigravity could not take on a task in parallel: the visible application reported "Baseline model quota reached" on 18.10.2026 with renewal on 24.10.2026 at 15:49:54; the send button was disabled.

## Recommended architecture

- Comment threads and tasks live as document-wide, structured data alongside the elements. A thread has a normalized element target, optionally a stable table cell ID and an absolute fallback point.
- IDs and ISO timestamps are supplied by the caller in commands; the domain reads neither clock nor randomness.
- Unread is local UI state and not shared replicated document content.
- Pins are fixed screen targets above the canvas. Hover and keyboard focus show the same preview; a click opens thread and sidebar.
- The task board is its own workspace view, not a document page brought forward. A thread creates at most one task; task status and the thread's resolution status remain separate.
- `K` is the comment shortcut, because `C` already activates the container.
- Rich text or HTML does not belong in comments. Plain text prevents executable content and keeps codec, P2P and export manageable.

## Material concerns

| ID | Concern | Adopted handling |
| --- | --- | --- |
| CL-CMT-01 | A code path not extended can lose comments when applying diagram-as-code. | Comments and tasks are part of the `document` declaration and are tested in the round trip. |
| CL-CMT-02 | The existing local display name is not a reliable identity. | `authorId` and display name are stored separately; cryptographic identity is not claimed. |
| CL-CMT-03 | Peers and agents can circumvent UI rules for editing their own contributions. | UI restricts editing to the own `authorId`; the document model is still not an IAM proof. |
| CL-CMT-04 | Viewers must not be able to write through the comment path. | All comment and task writes run through the same `canWrite` and authority boundary. |
| CL-CMT-05 | Deleting an element or cell can leave anchors orphaned. | Element deletion removes the binding, keeps the absolute fallback point and thread; cell loss falls back to the element anchor. |
| CL-CMT-06 | Unclear undo semantics produce surprising partial states. | Completed thread and task writes are regular history transactions. |
| CL-CMT-07 | Comment changes can create unnecessary conflicts with an open code draft. | The code draft remains bound to a revision; the atomic v1 collaboration collection is documented. |
| CL-CMT-08 | Exports can carry private discussions in the Sketchdraw envelope. | Exact Sketchdraw round trips contain collaboration data; visible SVG/draw.io projections show no pins. Privacy notice remains follow-up work. |
| CL-CMT-09 | Copying or duplicating an element must not multiply threads unnoticed. | The element clipboard still contains only elements and assets. |
| CL-CMT-10 | Copying a link can fail in Electron or the browser. | The existing abstracted clipboard is used; errors remain visible. |
| CL-CMT-11 | Unlimited threads, posts and tasks endanger document size and rendering. | Fixed quantity and text limits plus the existing 32 MiB document budget. |
| CL-CMT-12 | HTML in comments opens XSS and codec problems. | Only plain text is stored and rendered as text. |
| CL-CMT-13 | Parallel thread changes can collide at the v1 command level. | Owner-sequenced commands and CAS apply; fine-grained thread CRDTs are not claimed. |
| CL-CMT-14 | Thousands of pins can burden the canvas and minimap. | Pins lie outside the SVG projection and the minimap; spatial filtering remains open if measured need arises. |
| CL-CMT-15 | A task board as a page would anticipate the open multi-page schema #33–#35. | The board is an app-wide workspace view in the page control. |

## Accessibility notes

Pins, menus and cards must be real buttons with accessible names. Hover preview is also reachable via focus. Escape closes local layers, focus targets should be preserved, status must not be conveyed by color alone, and every drag operation needs named buttons as an alternative. Reduced motion and forced colors remain part of the UI acceptance.
