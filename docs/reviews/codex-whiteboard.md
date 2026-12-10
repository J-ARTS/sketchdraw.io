# Codex: whiteboard, agent access, format exchange and guest store

As of: 17.10.2026. [#10](https://github.com/J-ARTS/de.sketchdraw.io/issues/10), cross-cutting [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15), session/agent access [#13](https://github.com/J-ARTS/de.sketchdraw.io/issues/13). P2P [#14](https://github.com/J-ARTS/de.sketchdraw.io/issues/14), interop [#12](https://github.com/J-ARTS/de.sketchdraw.io/issues/12). Run: `codex-whiteboard-takeover-001`.

## Brief and actual tool

Implementation by OpenAI Codex after the temporary takeover approval documented by the coordinator from the user. This is not a Claude Code or Antigravity contribution. The existing Claude partial state (toolbar, title bar, icons, design tokens, font integration, pure viewport/shortcut/status functions) was retained and connected. Title drafts, export menu and a narrow layout supplement existing components. Shared domain, session, platform, codec and catalog implementations are used via public entry points. No Git/GitHub/Graphify write by this subagent; the coordinator maintains these records.

## Implemented

- Vue entry point, app composition and shared store with German operation; a real document instead of a UI mock. Rectangle, ellipse, diamond, freehand, text, image, connection, container and catalog component are displayed and editable.
- Drawing, single/multiple selection, selection frame, moving, resizing, rotation, pan/zoom, keyboard movement, grouping/ungrouping, ordering, duplicating, connecting and actor-related undo/redo. Container movement delegates descendant handling to the domain.
- Properties, object list, theme, native text editing/IME, conflict preservation, safe local image selection and accessible toolbar, dialogs and keyboard help. All image bytes remain embedded. Catalog icons are generated exclusively from the checked safe SVG tree; no `v-html`.
- New, open, save/save as and native JSON copy via the real DesktopBridge or the browser adapter. Browser download is explicitly labelled "Handed over as download"; only a confirmed native save sets savedRevision. With later changes a running save stays limited to its captured revision.
- Catalog area with pinned baseRevision, explicit adoption, diagnostic positions, preserved invalid/outdated drafts and explicitly confirmed discarding. Catalog search/provider filter, real component insertion, own JSON sets and metadata widgets.

- AgentAccessPanel with explicit read/write grants, list, revocation that takes effect locally first, explicitly displayed/copied client configuration and synchronous deletion of private UI data on document change. The actual main/preload/MCP implementation and the manager come from the separate coordinator task. Browser view explains the desktop requirement; guest documents grant no local MCP access.
- SVG/draw.io import with limited file selection, explicit selection for multiple pages, safe preview of the converted domain model, diagnostic report and the required loss acceptance before the dirty dialog. Cancel preserves the original document. Revision null of an import remains unsaved without a native file.
- SVG/draw.io export via real preparatory interop APIs and DesktopBridge. Embedding of the complete model is explicitly selectable and explains the included invisible metadata. Loss acceptance is bound to the preview; later document/draft changes lock the prepared export. The exchange download does not mark the native file as saved.
- GuestSession connection in the store, including role-/connection-dependent writer lock, guest undo/redo and code/component/image writes via the gateway delivered by the transport. The P2P surface and real transport acceptance are taken over by the coordinator or its separate subtask.

## Shared write and lifecycle boundary

A local or owner document owns exactly one DocumentAuthority. A guest owns exclusively the delivered GuestSession with read-only mirror, bound gateway and local LifecycleGate; no second controller is created for guest writes. Human, code and import bindings share the human actor ID, but have separate grants/gateways. Canonical writes, undo and redo use exclusively these gateways. Controller calls are limited to initial or new composition. Pure applyCommand is used only for a non-canonical gesture preview.

`getAuthority()` and `subscribeAuthority(listener)` are trusted local composition hooks for agent/peer adapters. On every document change the new authority, or `null` in a guest session, is reported synchronously; the previous one is terminated, even if the document ID stays the same. These hooks must not be passed directly to untrusted IPC.

Close/new/open/import/join/leave synchronously lock new gateway writes via the shared barrier and simultaneously lock operation. Cancel releases its own token. Saving from the dirty dialog releases the provisional barrier while the UI remains locked, adopts valid title/text/property/character/code drafts via the gateways, and then acquires a new final barrier. After asynchronous file selection/output, session, token, revision and draft generation are checked again. IME blocks adoption while composition is in progress. A cancelled or failed save/import preserves the document and unlocks a clear way to continue.

`joinGuestSession(guest)` and `leaveGuestSession()` return their boolean result only after actual takeover or dialog cancellation. Leave uses the frozen, confirmed mirror state as the new unsaved local copy. Unconfirmed requests are never counted in it. A late result of the old session can neither create a new draft nor block the new local write queue.

## Lifecycle self-check and handled findings

This is a Codex self-review, not an independent Claude/Antigravity proof. The coordinator carries out the independent integration check.

| Case | Result in store / regression |
| --- | --- |
| Close arrives during a new/import dirty dialog | Native request takes over the dialog; cancel answers explicitly with cancel. A running join/leave promise is thereby aborted. |
| Barrier occupied or invalid after an asynchronous step | UI unlocks its own transition; response path to main remains complete; no silent open close request. |
| Empty or non-normalised title draft | Empty title blocks save without loss; valid title is normalised after confirmed commit. |
| Unknown peer outcome | Original request ID and payload as well as the concrete draft are preserved; new writes and save are locked. "Check outcome" queries only the same ID, without automatic retry. |
| Owner committed before installed guest mirror | The result first confirms the owner revision. As long as this revision is missing locally, draft and write lock remain. The explicit check resolves only when the locally confirmed mirror is >= result revision. The transport implementer confirmed this separation as the expected API semantics. |
| Confirmation of a single action with further open drafts | Recovery removes only the exactly associated draft. A confirmed title change deletes no independent property draft. |
| Leave with a pending response | Dialog explains the unconfirmed outcome. Discarding keeps only the barrier snapshot as local copy; late responses do not change it. |
| Viewer, disconnect or revocation | Inputs and gateway writes are locked; existing drafts remain. View, selection, copy/leave remain possible. |

## Evidence

Environment: macOS 14.6.1 (23G93), arm64, Node v22.16.0, npm 10.9.2, Vue 3.5.44, Playwright 1.64.1/Chromium; local browser check against Vite. No disabled security flags. DesktopBridge is injected in a controlled way in unit tests; browser tests use the actual file/download adapter and domain/session/codec/catalog.

| Check | Actual result |
| --- | --- |
| `npm run build:renderer` | Passed; Vite production bundle including local fonts created. Warning: shared JS chunk approx. 646 kB minified; no performance acceptance derived from it. |
| `npx tsc -p tsconfig.node.json --noEmit` | Passed after correction of a separate interop test fixture by its editor. |
| `npx vue-tsc -p tsconfig.app.json --noEmit` | Passed. Earlier incomplete parallel collaboration files are no longer a current typecheck blocker. |
| `npx vitest run tests/unit/renderer` | 66/66 passed: 41 existing viewport, 18 whiteboard/lifecycle and 7 guest coordination cases. |
| `npx playwright test --project=ui tests/ui/whiteboard.spec.ts tests/ui/agent-access.spec.ts tests/ui/interop.spec.ts --output=/tmp/sketchdraw-renderer-ui-results` | 14/14 passed; last complete browser run 11.7 s. |
| Axe on empty canvas, property selection and export panel | No violations of the activated wcag2a/wcag2aa/wcag21aa rules. This does not replace a manual assistive-technology test. |

New unit cases check real gateway/controller interaction: gesture history, default size, container movement exactly once, IME/close abort, save revision with later changes, honest browser handoff semantics, invalid/outdated code, foreign text/gesture change, close barrier against agent writes, new authority with the same document ID, defective opened file, aborted save, title/text/property drafts on close, nudge preservation and close while a dirty dialog is already open.

The seven whiteboard browser cases check resize/rotation/undo/redo/zoom, eight primitive element types including real PNG embedding, native JSON download/open round trip, dirty abort, the ninth element type from the real catalog, code adoption/error preservation, native text undo isolation, keyboard help/theme, axe as well as reachable file/tool/code operation at 480 px. Visually checked were the starting state and selected rectangle at 1280 px as well as narrow views. Run artefacts are in `test-results/whiteboard-properties.png`, `whiteboard-code.png` and `whiteboard-compact.png`; they are local artefacts that later test runs can overwrite.

Three further agent browser cases use a controlled native bridge and the real renderer manager/handler/authority: read/write enforcement, explicit display/copy, revocation, new session and deletion on document change. They prove no native IPC/MCP process start. Four interop cases check real SVG download/own metadata round trip, outdated export preview, warning import with consent and abort, multi-page selection, rejection of an unsafe XML source and axe.

Seven guest unit cases replace only the transport boundary with a fixture; canonical writes, actor history and local lifecycle checks use the real session authority. They check join abort, exclusive guest gateway, viewer/disconnect, confirmed local copy, unknown outcome/no automatic retry, late responses, save/leave, separate draft recovery and the response-before-mirror race. They are no WebRTC/internet connection proof.

Integration errors fixed in the course of the work: Vue markRaw added `__v_skip` to the strictly validated document (now a frozen detached snapshot); history display lacked a reactive revision dependency; dispose after a completed close barrier threw SESSION_CHANGED; keyboard nudges lost their preview on conflict; a native close request inside another dirty dialog had no clear response path; still-focused property fields had no captured draft. The respectively affected checks were repeated afterwards.

## Checked file state

Local changes not yet published by this run. Hashes are a narrow snapshot before subsequent integration by the coordinator; later changes require renewed checks.

| File | SHA256 |
| --- | --- |
| `src/renderer/state/whiteboard.ts` | `d491d23daf7608a173a6f58d07d19d772872b59d92fcc29c4775dbc4f7161fab` |
| `src/renderer/state/contract.ts` | `54d9c5e71fa9aaa6bdd0a8a378758ba7621a61463fb9b2e913d2b2d24ad260f2` |
| `src/renderer/components/AgentAccessPanel.vue` | `4b5df2c8e53204f3911ad5e2537e50c2efb4bcf870ab9f97d9c883eae6b97dcb` |
| `src/renderer/components/InteropPanel.vue` | `17712f850046957d6c583d4450067f6086f814c03876ea7007c4fe53d65193ca` |
| `tests/unit/renderer/whiteboard.spec.ts` | `322b86542fa99139426b59beee417c95b5b1711f69f8acb23d940c7430dae133` |
| `tests/unit/renderer/guest-store.spec.ts` | `87b5795f7bb20514ef50c50b295deb2d5ee06df8195f0f9432bcf757bc28b3a2` |
| `tests/ui/whiteboard.spec.ts` | `86d9c84117eff1efb965b09fc6d7c403fd0bb425d278ed6d9a1a15dc55e18fc8` |
| `tests/ui/agent-access.spec.ts` | `ef84ebf5a76616957045729e80db751f13e5b699a0c02fb2c63a55b2babe5233` |
| `tests/ui/interop.spec.ts` | `e04e0c23d3a7652a9f15d37903f87940397e18514225f69a7535582f40a7853b` |

## Open integration and limits of the claims

- The P2P panel, actual two-app connection and native MCP product check are separate evidence of the coordinator or the transport worker. This report does not report them as passed. App.vue is then taken further by the coordinator for the P2P integration; the hashes above limit this store/panel evidence.
- This report contains no packaging, signature, Windows/Linux or general internet P2P evidence. The earlier minimal Electron backend fixture evidence in `electron-backend-validation.md` remains separate.
- Peer reconnect is handled by transport/panel. If the outcome of a request remains unknown, the store offers a query and an explicitly confirmed leave with confirmed local copy; it creates no new request ID for the same unclear action. Guest MCP remains blocked.
- Native draw.io/SVG compatibility is a supported subset with diagnostic/loss display, not a claim of full equality with foreign products. Own unchanged metadata round trips are additionally checked.
- No complete accessibility certification, no large 10,000-element performance acceptance and no pixel-identical text layout proof. SVG text rendering wraps deterministically using explicit bounds and is cut off therein; text data remains completely preserved in the model.
- Next step: independent store/lifecycle review and complete product check by the coordinator, then integration into the target branch. No ticket closure or publication by this subagent.
