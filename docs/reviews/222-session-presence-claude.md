# Session: participant list, mouse pointers, removal and reconnecting

Issue #222, Claude Code (Fable 5.2), 17.11.2026. Assignment: list participants under "Zusammenarbeiten" (Collaborate), show the others' mouse pointers with initials and color, allow removing people, notification when removing and when ending, five-minute time window for reconnecting.

## Decisions

| Question | Decision | Reason |
| --- | --- | --- |
| How do guests learn about each other? | The host writes the list and forwards pointers (`src/collaboration/presence.ts`). | Guests reach only the host. The Yjs awareness binding lets a peer speak only for itself; the host could not pass on foreign states. |
| How does the host recognize a returning guest? | Via a secret that the guest rolls for each participation and discloses only to the host. | Guests have no permanent identity; `peerId` and key binding change with every connection. |
| What does "timeout five minutes" mean? | Time window for reconnecting (question answered). | Previously the guest gave up after eight attempts, i.e. after about 50 seconds. |
| Where is the name entered? | Field "Dein Name" (Your name) in the Collaborate area, stored on the device. | There is no user profile setting for a name. Without an entry: "Gast 1", "Gast 2", … (Guest 1, Guest 2, …). |
| When does an additional notification appear above the canvas? | Only while the "Zusammenarbeiten" area is closed (joined, removed, session ended, connection lost). | When the area is open, it is already shown there. The notifications sit bottom right above the area and in the first version covered "Session beenden" (End session) (Windows CI, native window). |
| How is someone removed? | A button per row, one confirmation within the row, no separate dialog. | The action is consequential but quickly repeatable; a dialog would be too heavy for a list. |

## Design

- Eight participant colors as tokens (`--presence-1` … `--presence-8`, `--presence-ink`) with their own values for light and dark; contrast of text on color at least 5.0 (light) or 8.1 (dark).
- One character per person: badge with a square corner (`AppAvatar`). The same shape hangs on the canvas at the pointer, so the list and the pointer are readable as the same person.
- Pointers stand in document coordinates and keep their size when zooming; movement is smoothed over 90 ms, not with reduced motion.
- Interrupted entries: badge only as outline, second line "Verbindung unterbrochen" (Connection interrupted).

## Concerns and limits

| No. | Failure case | Impact | Handling |
| --- | --- | --- | --- |
| 1 | A removed person rejoins with link and PIN. | Removal only takes effect until they try again. | The interface says so after removal and refers to "Neue PIN" (New PIN). A real block needs a permanent guest identity — an architecture question for Codex. |
| 2 | "Neue PIN" (New PIN) while guests are connected. | If a connection breaks afterwards, the automatic reconnection of these guests fails with `PIN_INVALID`. | Existing behavior, now more visible because of the longer window. Open. |
| 3 | Guest is in the state "unterbrochen" (interrupted) for up to five minutes. | During this time read-only; local inputs are not possible. | Note in the Collaborate area. Previously the state ended after about 50 seconds with an error. |
| 4 | Many participants via relay helpers. | Pointer data: up to 12 bundles per second and guest. | Bundled, limited per sender, discarded on backlog. Not measured under real load. |
| 5 | Pointers on an empty canvas. | The start hint in the middle lies above the canvas and can cover a pointer. | Disappears with the first element; not changed. |
| 6 | Laser pointer gesture. | While dragging with the laser, the surface reports no pointer position; the shared pointer stays still. | Open, minor. |
| 7 | A failed send (including of a pointer position) ends the encrypted channel; the guest reconnects. | If a guest loses the connection in the middle of a drag, the begun shape is discarded (existing behavior, `pointerUp` without write right). With shared pointers there are more send operations. | Considered in the UI test for send errors; unchanged in the product. Open. |

## Check

See issue #222 (commands and results as comment). Not checked: the built Electron app on a real device and connections via real relay helpers.
