# Code, UI and UX audit of 22 November 2026

The GitHub target branch `main` at `ddde566aee5775b90fcc4b9b0aec2f7ca9de2e8e` was checked on macOS 14.6.1 arm64 with Node.js 22.16.0. The package version is 0.1.8. The release tag `v0.1.8` points to the earlier commit `d6bec6c`. For the SVG comparison both revisions were run. The audit and the independent repetition of the partial checks were carried out by OpenAI Codex. [Audit #267](https://github.com/J-ARTS/de.sketchdraw.io/issues/267)

Twelve product defects are traceable at the checked state. Seven received new tickets, four were already open, and one ticket was reopened. In addition there is a defect in the local test infrastructure. Priority goes to processes in which Sketchdraw makes a change appear as saved, changes foreign state before confirmation, or loses structured data on import.

## Findings with high priority

| Process | Observation and impact | Remedy and acceptance |
| --- | --- | --- |
| Save Jira task | Change title and description, save and synchronize again. The new texts appear at first. The Jira request contains neither field. After the next successful fetch the old texts are back on the board. The regular polling interval is five seconds. | Transfer editable fields to Jira and check the response. If the fields are writable only in Jira, indicate this already when the form is opened. Test saving and renewed fetching together. [#270](https://github.com/J-ARTS/de.sketchdraw.io/issues/270) |
| Cancel task form | Select a new status and choose "Cancel". The card remains in the other column. For the linked task, the status change had already arrived at the simulated Jira bridge before the cancellation. | Keep the status together with title and description in the form draft. On cancel and Escape the local column and Jira status must be preserved. [#273](https://github.com/J-ARTS/de.sketchdraw.io/issues/273) |
| Link and close sticky note | In a saved note, set only a text link and leave the still open editor via the native close path. The renderer reported "Saved", confirmed the closing and left a file without the new link. | Base the detection of open drafts and the saving on the same text properties. Check saving, cancelling and discarding a pure link change. [#268](https://github.com/J-ARTS/de.sketchdraw.io/issues/268) |
| Reopen SVG from release | The same unchanged file yields in the release an editable EC2 card including the document attribute `owner`. The current import warns of outdated embedded data and, on acceptance, yields ten graphic objects, no component and no document metadata. A currently exported control file remains lossless. The original SVG remains intact. | Take earlier versions of the generated SVG representation into account in the comparison. Check the attached release file and an externally edited counterexample. [Test file](ec2-v0.1.8.svg) · [#272](https://github.com/J-ARTS/de.sketchdraw.io/issues/272) |
| Cancel quit on macOS | The first quit attempt discarded the plugin and update service. After cancelling, the window remained open. After a later release, the event test lacked the continuation of `app.quit()`. The earlier native success evidence in the ticket belongs to a separate integration state. | Tear down services only at the final quit. Check with a native window "Cancel → continue working → Cmd+Q". For the current commit the premature teardown in the main handler is confirmed; the process completion remains to be checked natively. [#218](https://github.com/J-ARTS/de.sketchdraw.io/issues/218) |

## Further confirmed product defects

| Process | Observation | Recommended check |
| --- | --- | --- |
| Copy page with library component | A page with `aws.compute.instance` cannot be pasted even in the same document. The clipboard contains the component; the app reports "The clipboard contains no page content." | Take over required definitions as with the element clipboard. Check in the same and in a new document. [#269](https://github.com/J-ARTS/de.sketchdraw.io/issues/269) |
| Switch document while "Insert page" runs | A read action started in A inserted the page into document B, which had meanwhile been opened. The probe deliberately delayed the clipboard response until after the switch. | Check the identity of the target document again after the asynchronous response. [#274](https://github.com/J-ARTS/de.sketchdraw.io/issues/274) |
| Rename slide by keyboard | The name button opens the editor only on double click. In English the opened field "Slide name" receives no focus, because the component searches for "Folienname". | Visible action "Rename", normal keyboard invocation and focus handover via the field reference. Check Enter, Escape and focus return in DE and EN. [#275](https://github.com/J-ARTS/de.sketchdraw.io/issues/275) |
| Edit icon text | For a 64 px wide Lucide icon at 100 % zoom, the text center and the editor center were 28 px apart. The coordinates used by the renderer were measured. | Center the editor on the visible label. Compare small icons in the browser at several zoom levels. [#263](https://github.com/J-ARTS/de.sketchdraw.io/issues/263) |
| Move connected shape | After a vertical move by 120 px, the arrow end was at (80, 120), the selection frame still measured 80 × 0. | Calculate the selection frame from the current route and include bent and curved arrows. [#264](https://github.com/J-ARTS/de.sketchdraw.io/issues/264) |
| Export EC2 card portably to draw.io | In the XML a single rectangle with text and without icon remained. The portable reimport likewise yielded a rectangle. | Preserve the visible card shape in the target system and compare with a reference export opened in the draw.io editor. [#260](https://github.com/J-ARTS/de.sketchdraw.io/issues/260) |
| Export sequence diagram to Mermaid | From a `sequenceDiagram` with two participants, request and response, `flowchart LR` with two groups and three empty auxiliary nodes was produced. The message labels remained legible; the diagram type was lost. | Preserve the diagram type and check message types and order in the generated file. [#261](https://github.com/J-ARTS/de.sketchdraw.io/issues/261) |

## UX improvements

1. **Show export losses clearly before saving.** For the EC2 card the preview can concretely report "1 AWS card will be exported as a rectangle". A preview of the generated representation or of the Mermaid source text makes the decision verifiable. [Export panel](../../../src/renderer/design-system/organisms/InteropPanel.vue)
2. **Bundle the slide actions at a visible location.** Include "Rename" in the planned slide menu and keep the double click as a quick second access. Anyone working with the keyboard can use the same menu item. [#266](https://github.com/J-ARTS/de.sketchdraw.io/issues/266)
3. **Distinguish empty and filtered results on the task board.** Currently "No tasks" appears in both cases. With an active search, "0 of 12 tasks" together with "Reset search" shows that the cards are still present. [Task board](../../../src/renderer/design-system/organisms/TaskBoard.vue)

## Checks and limits

| Check | Result |
| --- | --- |
| `npm run typecheck`, `npm run build`, `npm run design-system:check`, `npm run build:storybook` | All four commands successful. |
| `npm run test:unit` | 1,398 of 1,462 tests passed, 64 failed. Affected were, among others, local HTTP/IPC/UDP connections and the creation of a macOS disk image. The Confluence HTTP tests reached the time limit; their listeners reported `EPERM`. |
| Targeted Vitest run for `tests/unit/renderer`, `tests/unit/domain` and `tests/unit/interop` | 699 of 699 tests passed in 59 files. The run repeats a subset of the unit suite. The additional audit probes show which processes are missing from it so far. |
| `node --test tests/unit/*.test.mjs` | 66 of 75 lifecycle tests passed. Eight failures concerned local listeners. The ninth also occurred individually. After a regular developer start the local Electron bundle is already called "Sketchdraw", the branding test presupposes "Electron". [#271](https://github.com/J-ARTS/de.sketchdraw.io/issues/271) |
| `python3 -m unittest discover -s tools/tests -v` | 30 of 30 tests passed. |
| `npm run test:ui` and `npm run test:electron -- --max-failures=1` | The UI run reached no test because of `listen EPERM` at the Vite port. The Electron run failed when starting the process in the first case; the remaining twelve cases did not run. |
| Additional audit probes | Productive document store with simulated desktop bridge and clipboard, productive Vue components on a test renderer, Jira bridge with controlled fetch, Electron main handler in the event model, and production converters on the release and main branch state. The reported faulty states were reproducible on repetition. |

The browser could not display the private local build in this environment. A current pixel check, native keyboard and screen reader acceptance, a Windows/Linux visual check, and the display in external diagram editors remain open. The Jira probes used simulated responses. For the SVG case the attached file originates from synthetic test data. Its SHA-256 is `4d4422e12eeeca2bbbe57d46e1cf60be4dd0e1cc68e2f8777f3987f16fb5f630`.
