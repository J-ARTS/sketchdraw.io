# Search and replace in the code field (#245)

Status: 2026-11-20 · Author: Claude (frontend) · Ticket: #245

## Decision

- The code field remains an ordinary `<textarea>`. The search lies in three layers: rules as pure functions (`src/renderer/lib/text-search.ts`), state and field access (`composables/use-text-search.ts`), display (`molecules/FindReplaceBar.vue`). This allows the same bar to be attached to further multi-line fields.
- Matches are highlighted in a layer above the text (transparent font, same font metrics, scrolled along via `transform`). This presupposes that the field does not wrap (`wrap="off"`) and has a fixed line height.
- Replacements run via `document.execCommand('insertText')` in the field. Thus the change reaches the owner as a normal `input` event (canvas synchronization unchanged) and the field's undo history is preserved. Where the command changes nothing, the text is set directly and an `input` event is triggered.

## Concerns

1. **Regular expressions can block the renderer.**
   Failure case: an expression with catastrophic backtracking (`(a+)+$`) on long code.
   Impact: the interface stands still until the search finishes; no data is lost, because the search writes nothing.
   Alternative: search in a worker with a time limit. Not implemented for the short texts of a diagram; required if extended to large texts.
2. **`execCommand` is marked as deprecated.**
   Impact: if the command disappears in a future Chromium version, the direct path applies; then only the field's undo history for replacements is lost, not the function.
3. **Highlight layer and wrapping.**
   Failure case: the bar is attached to a wrapping field.
   Impact: highlights no longer sit on the text. For such fields the layer must take over the width of the field and wrap in the same way.

## Not implemented (compared with the IDE template)

Search history, multi-line input (line breaks go through `\n` in regex mode), filters ("only in selection", comments) and "exclude" individual matches.

## Check

- Unit: `tests/unit/renderer/text-search.spec.ts` (search, whole words, regex, groups, capitalization, upper limit).
- UI: `tests/ui/code-search.spec.ts` (Ctrl+F, Ctrl+R, options, replace/replace all, canvas follows, undo, dark/EN, axe).
