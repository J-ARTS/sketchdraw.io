# Session icon in the bar: follow people and end the session

Issue #223, Claude Code (Fable 5.2), 17.11.2026. Assignment: show an icon in the bar while a session runs; use it to select people to follow and to end the session.

## Decisions

| Question | Decision | Reason |
| --- | --- | --- |
| What is shared? | The visible section as a rectangle in document coordinates including the page. | Movement and zoom level fit only with the same window size. The rectangle can be fitted into every window; whoever follows sees at least everything the person sees. |
| By which route? | As the mouse pointers (#222): guest → host → everyone, on the channel `awareness`. | Guests reach only the host; no additional server, no new connection. |
| What happens when two follow each other? | Whoever follows reports no own section. | Each fits the other's rectangle and thereby shows slightly more; mutually this would zoom out to the smallest zoom level. |
| When does following end? | On own navigation (move, zoom, page change, fit), with Esc, via "Nicht mehr folgen" (No longer follow), by selecting the person again or when they are no longer connected (with a message). | Following must never hold on; the first own movement is the clearest intention. |
| Where is the control? | The store knows the running session (`session`, `endSession`) and whom is being followed (`following`, `followParticipant`). | Bar and canvas need both; the "Zusammenarbeiten" area still owns the life cycle and only reports it. |
| Confirmation when ending? | Only for the host and only if others are connected; in the menu, without a dialog. | A click in a small menu would otherwise end the session for everyone. |

## Design

- The icon stands next to Help and Git, has their size (`--chrome-control`) and shows the number of connected people. It stays in the bar even in narrow windows, because it is the only display of the running session when the area is closed.
- The menu hangs at the right end of the bar instead of at the icon, so that it does not leave a narrow window.
- When following: frame around the work area in the person's color and at the bottom a bar with badge, name and "Nicht mehr folgen" (height `--chrome-height`). The same color as in the list and mouse pointer.
- The movement of the view is smoothed over a few frames (sections arrive ten times per second); with reduced motion it jumps.

## Concerns and limits

| No. | Failure case | Impact | Handling |
| --- | --- | --- | --- |
| 1 | A follows B, C follows A. | C sees the last own section of A, not that of B. | Consequence of the rule against mutual zooming out. Open; solvable by having a follower pass on the section of the followed person. |
| 2 | The followed person is on a page the follower has not yet reached. | The view stays still until the page is there. | The next reported section tries again. |
| 3 | A guest whose session was ended by the host continues to see the icon. | They must still leave the session to keep their copy. | Intended: the menu then offers "Session verlassen" (Leave session). |
| 4 | Open side areas cover part of the canvas. | The fitted section lies partly under the area. | Not considered; the reported section is the whole canvas. |
| 5 | Whoever follows does not see who follows them. | No display "… folgt dir" (… follows you). | Not part of the assignment. |

## Check

See issue #223. Not checked: the built Electron app on a real device and connections via real relay helpers.
