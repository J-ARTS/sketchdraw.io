# Audit of 06.12.2026: assessment and retest of the findings

Status: 06.12.2026. Reference: [#319](https://github.com/J-ARTS/de.sketchdraw.io/issues/319). Author and executing tool: Claude Code (model Claude Fable 5.2), with six subagents of the same model for the subsystems. Run ID `claude-2026-12-06-audit-retest`.

The subject is the "Code, implementation and bug audit" for the state `main` @ 21cf813 (18 High, 26 Medium, several Low, plus test and repository findings). Each finding was checked against the source code and, where possible, triggered with a test. Nothing in the source code was changed; nothing is fixed.

## How the check was done

- **Working tree:** 21cf813 plus the uncommitted changes for #316 (SVG export) and for macOS signing. For the findings this is immaterial: the affected places are unchanged compared with 21cf813, except H-13, M-13 and M-16 (measured with SVG image 5, mechanism identical) as well as H-02 and H-17 (files changed, the affected lines not).
- **Retests:** 150 tests in 41 files outside the repository (all green in a joint run), in addition seven Playwright scripts against the running dev server and two own tests on the test basis. A test is green if it proves the claimed behavior. The files are not in the repository (session folder); as regression tests they would have to be inverted and adopted when fixing.
- **Verdicts:** *confirmed* = mechanism is in the code and was triggered; *partly* = mechanism correct, but trigger, scope or effect differ from the description; *not confirmed* = does not apply; *static only* = proven on the code, not executed.
- **Not checked:** behavior in the running Electron after a real renderer crash (M-02), when quitting (M-06a) and when forwarding in web embeddings (Low); real network attacks on relay and DHT (H-04) were not reproduced.

## 1. Test and build basis

| Check | Audit | Retest |
| --- | --- | --- |
| `npm run typecheck` | passed | passed |
| `npm run design-system:check` | passed | passed |
| `python3 tools/graphify-links.py --check` | passed | passed |
| `python3 -m unittest discover -s tools/tests` | 30/30 | 30/30 |
| `npx vitest run` | 3 of 1,714 failed | 3 of 1,735 failed, the same three |
| `node --test tests/unit/*.test.mjs` | 76/77, port error | 4 runs, 84/84 each; port error did not occur |
| `npm run test:ui` | not executed | 321/321 passed (9.2 min) |
| `npm run test:electron` | not executed | 17/17 passed (2.4 min) |

- **`automatic-signaling.spec.ts`: confirmed, cause in the audit wrong.** The three tests fail with `ENOTFOUND mqtt.example.test`. Vitest 5.0.5, however, has been in use since the first commit, and the last CI run (23.11.) was green. Locally `node_modules` is mixed with pnpm and npm installed: `mqtt` lies twice (`node_modules/mqtt` and `node_modules/.pnpm/mqtt@5.16.1/…`). `vi.mock('mqtt')` replaces the first copy, `@trystero-p2p/mqtt` loads the second (proven with an own test). Remedy: install cleanly with npm and remove `pnpm-lock.yaml`, or make the test independent of the resolution.
- **Port flake in `dev-electron.test.mjs`: plausible, not reproduced.** `assertPortReleased` binds a port just released; test files running in parallel may occupy it in between.
- **CI trigger: confirmed, intended according to the comment in `ci.yml` (#304).** The suite now runs only on release or manually.
- **Repository hygiene: confirmed.** `package-lock.json` and `pnpm-lock.yaml` are both checked in, as are `test.json` and `referenzdiagramme.*` in the root directory. The second lockfile is the probable source of the mixed installation.

## 2. Overall picture

| | Audit | Retest |
| --- | --- | --- |
| High | 18 | 6 remain High, 9 are Medium, 3 are Low or not reachable in the shipped app |
| Medium | 26 | see section 4 |

All 18 High mechanisms are in the code as described; none is invented. Downgrading happens for three reasons:

- **Unwired code.** Only the path via HyperDHT and relay (`HdhtSession.vue`) is shipped. `automatic.ts` (H-05, H-06), the Yjs awareness (H-07), `createPersistedCrdtController` (M-19) and mesh rooms (M-21) have no caller in the app; ADR 0007 explicitly records this for the automatic transport. The audit did not check reachability.
- **Overstated effect.** Automatic push to a foreign remote (H-01), "forever" (H-09, H-15), "unbounded" (M-24), "crash" (H-17), stack overflow as DoS (M-11).
- **Upstream protection.** Sandbox, CSP and sender check before H-03; limits of the own adapter before M-04.

Three escalations stand against this: H-01 allows code execution via a carried-along `.git`, M-18 changes the order already in single operation, and M-14 silently loses whole pages.

## 3. High findings

| No. | Verdict | Classification | Core of the retest |
| --- | --- | --- | --- |
| H-01 | confirmed, chain different | **High** | Silent adoption of `.sketchdraw-plugins.json` into the global profile, `git init` and `remote add` on opening, automatic commits afterwards: reproduced. Auto-push to the foreign remote fails with standard git ("no upstream branch"); `ext::` is blocked by git itself. More serious than described: if the folder brings its own `.git`, its `pre-commit` hook and `core.fsmonitor` run at the first automatic commit – code execution without consent. |
| H-02 | confirmed | **High** (lower bound) | Merely selecting the file in the import dialog loads the `iframe`: a local listener received `GET` with `sec-fetch-dest: iframe` for SVG, draw.io and Mermaid, and the page's script ran. Applies only to files with an embedded Sketchdraw document; anyone can produce such a file. Related to #309. |
| H-03 | confirmed | Medium | `reveal-credential` checks only the sender, not a gesture; tokens of all profiles readable via `select-profile`. Exploitable only with script execution in the main frame (CSP, sandbox, context isolation stand in front). The comparison in the audit is flawed: `OPEN_EXTERNAL` too checks the gesture only in the preload. |
| H-04 | partly | Medium | The proof does not involve the relay; every challenge is signed: reproduced. The described hijacking of the cloud registration is not reachable via the interface (route `cloud` runs without helper, route `p2p` without WSS registration). Reachable is helper against helper: repeatable disruption of the helper route, not permanent; content remains protected. |
| H-05 | confirmed, not reachable | Low (latent) | Replay under a new peer ID grants read access and locks out the real peer: reproduced. Only as long as the real peer is disconnected, at most 5 minutes, without write right. `automatic.ts` has no caller in the app. |
| H-06 | confirmed, not reachable | Low (latent) | Both races reproduced (duplicate delivery, fallback of the sequence, discarded N). The receive race can be triggered only by the sender itself; document updates are covered by the queue per peer in `crdt.ts`. No caller in the app. |
| H-07 | partly | Low (latent) | Mechanism reproduced (viewer removes editor permanently from awareness). In the app, however, awareness is not wired: `bindCrdtTransport` is called in both places without awareness; presence runs through `presence.ts`. |
| H-08 | confirmed | **High** | Import time grows by a factor of 10 per nesting level (8 → 57 → 477 ms); the audit's file (17 defs × 10 references, 1.6 KB) ran until aborted after 10 s. `importDrawio` runs synchronously in the renderer; the window hangs. |
| H-09 | confirmed, not permanent | Medium | Foreign top-level structures and unknown keys are accepted by an editor; 17 × 3.9 MiB make 66.3 MiB and end the session. "Forever" is wrong: the saved file remains clean; a new controller has 1 KB. |
| H-10 | confirmed | **High** | Tables: inserting a row versus inserting a column separates two peers permanently and without a message, even after reconnecting. Images/components: the repair deletes mandatory fields and always produces an invalid document (rarer, requires undo against duplication). |
| H-11 | confirmed, with restriction | Medium to High | An exceeded send budget ends the session for everyone instead of only for the peer. One connection is not enough (one open response per peer); several simultaneous joins with a large document are needed – this can also occur without an attacker. |
| H-12 | confirmed | **High** | Undo after a change of routing or arrowheads consumes the entry, the value remains; no `HISTORY_CONFLICT`. Routing and points together yield a mixed state. |
| H-13 | confirmed | **High** | Two identical Azure or isometric components: export without warning, own reimport fails with `DUPLICATE_SOURCE_ID`. 36 of 67 built-in icons carry IDs. The `.sketchdraw` file and the draw.io export are not affected. |
| H-14 | confirmed, latent | Medium to Low | Snapshot and input document share `task.external` with the controller; `extractPage` hands out references. No code in `src/` modifies these objects in place. |
| H-15 | confirmed, BUSY part overstated | Medium | After 15 s `OUTCOME_UNKNOWN`, the host answers every repetition of the same `commandId` from the cache, although the renderer has meanwhile written. No data loss, no double execution; the documented recovery path is dead until the document change. |
| H-16 | confirmed (all three parts) | Medium | Two parallel `watchDocument` calls leave a never-closed watcher and timer; `afterDocumentSaved` fails on `index.lock` while the Git dialog commits; the automatic commit takes previously staged files along (`secret.env` in the test). The glob effect is narrower than described. |
| H-17 | confirmed | Medium | A connection on a frame outline can be created in the interface; the PPTX export then reports "Die Folien konnten nicht exportiert werden" (the slides could not be exported). No crash, no data loss; the cause is not named. |
| H-18 | partly | Medium | (a) `&` in the label: own code is rejected as faulty, the code panel no longer adopts anything – confirmed. (b) Shortcuts behind the presentation: undo, redo, select all, duplicate change the document – confirmed; the missing tab trap not (`inert`). (c) Cleanup in `install()`: the comment composer of the old document remains open – confirmed; the guest path is not wired. |

## 4. Medium findings

| No. | Verdict | Classification | Core of the retest |
| --- | --- | --- | --- |
| M-01 | confirmed | Medium | Jira on, Confluence off or uninstalled: `updateConfluencePage` sends `GET, PUT, GET`. |
| M-02 | confirmed, static only | Medium | No `isCrashed()`, no timeout; already open as #220, not implemented. |
| M-03 | partly | Low | The installer stays armed after an aborted quit. The deferred installation is, however, announced ("restarts as soon as open changes are saved"); only the withdrawal is missing. |
| M-04 | confirmed | Low to Medium | A surplus request closes the connection without a response. The own adapter limits itself to two requests; reachable in the millisecond window or with foreign clients. |
| M-05 | confirmed, narrower | Medium to Low | Only calls that name the *new* `documentId` receive `DOCUMENT_MISMATCH`; a call without ID reconnects. The fake in `tests/unit/mcp/tooling.spec.ts` checks in reverse order and asserts a behavior the adapter does not have. |
| M-06 | partly | Low | (a) Cleanup on quit: static only; on this machine an orphaned `active-v1.json` lies around. (b) Failed host start remains stored – confirmed. (c) 15 s hang with too large a response – confirmed, barely reachable because of the document limit. |
| M-07 | partly | Low | Malformed forms end in a raw `TypeError`, not in a faulty write access. A backslash breaks the JQL, a clause cannot be appended. |
| M-08 | confirmed | Medium | Comment on an element deleted from page 2 appears on page 1; `elementId: 'ghost'` is accepted. |
| M-09 | confirmed, located differently | Medium to Low | `&constructor;` becomes `function Object() { [native code] }`; `endArrow=constructor` and `shape: constructor` abort the import. Style keys and Mermaid entities are already protected. |
| M-10 | confirmed, not general | Low to Medium | Bend points grow only under certain movement patterns (108 after 1,000 moves); usual routes remain stable. Rotation is not included. |
| M-11 | **not confirmed** | Low | 200,000 line breaks: import ends after 33 or 127 ms with `INVALID_DOCUMENT`, the process lives. Only the error code is unspecific. |
| M-12 | partly | Low (latent) | The 17th local bind fails with `BUSY`. In the app at most 4–5 bindings arise per document at a new authority. |
| M-13 | confirmed, limited | Low to Medium | Edge case of 10,000 elements with 5,000 containers: export 3.1 s, reimport 8.7 s. Seconds, not a hang. |
| M-14 | confirmed | Medium, rather higher | v1 file: a single invalid element on page 2 silently makes all further pages disappear. Applies only to old v1 files. |
| M-15 | confirmed | Medium | Moving a row creates overlapping groups; the second disappears when reading. |
| M-16 | confirmed | Low | Width below 32 yields `<rect width="-1">`; the rectangle is not drawn, the reimport remains intact. |
| M-17 | confirmed | Low | Five style fields drop out; no built-in set uses them. |
| M-18 | confirmed | **High** for affected languages | `localeCompare` without a fixed locale: under Lithuanian from 35, Estonian from 36, Danish from 371, Czech from 450 elements the order changes already when writing and reading a single controller. The audit's examples (sv, de, tr) show no difference. |
| M-19 | partly | Low (latent) | Both mechanisms reproduced; `createPersistedCrdtController` however has no caller. |
| M-20 | confirmed | Medium | Under global buffer pressure the receiver of the current write is disconnected, not the originator (six foreign guests displace a clean session). Applies to the Node relay and desktop helpers, not to Cloudflare. Missing limit in the worker: static, named as known in the README. |
| M-21 | partly | Low | 2 peers × 33 MiB abort the join; in the app a guest has exactly one peer. |
| M-22 | partly | Medium (only `shift()`) | `shift()` per chunk: runtime quadruples with each doubling (200,000 one-byte chunks: 3.1 s in the main process); triggerable by every holder of the link and every helper. `handshakeHash` and `timingSafeEqual` are pure hardening, not triggerable from outside. |
| M-23 | confirmed | Medium | `openComment` and `focusElement` do not switch the page but report success. The race in `selectPage` only static. |
| M-24 | partly | Medium | Each redraw leaves behind an asset; not "unbounded": at 20 MiB, redrawing and image import are permanently rejected. |
| M-25 | confirmed | Medium | Annotation: text next to a nested list is silently lost (triggered with `execCommand` as in the editor). Links: overlapping areas, the second link disappears. |
| M-26 | mixed | Low to Medium | Confirmed: drafts of the code panel invisible for `hasDraft`, panel covers 56 % of the minimap, `pointerMove` during `finishGesture` (static), missing reading locks (UX only). Partly: file menu stays in English only when switching English → German. **Not confirmed:** tab trap and `showModal` race in `AppDialog`, hanging host in `HdhtSession`, stale `editingId`. |

## 5. Low notes

| Note | Verdict |
| --- | --- |
| `azure.wikiLinks` is not removed when copying a profile | confirmed |
| `will-redirect` without `isMainFrame` | partly, static only |
| `reloadDocument()` reads before the size check | confirmed (5 MB read at a limit of 64 bytes) |
| `chmod` before `lstat` in `runtime-access.ts` | confirmed (target of a symlink receives mode 700) |
| `isSafeIconSvg` as a weak blocklist | confirmed; at runtime the fallback icon takes effect |
| `parseTransform("   ")` | confirmed (`INVALID_GEOMETRY`) |
| Leaks in `relay-wire.ts` and `link.ts` | confirmed; `link.ts` has no caller in the app |
| `#comment=<id>` is evaluated nowhere | confirmed |
| Roving tabindex, duplicate label, untranslated remnants, raw `<kbd>` | confirmed (static) |

## 6. What the audit does not name

- **H-01:** code execution via a carried-along `.git` (hook, `core.fsmonitor`) after the silent adoption.
- **M-18:** the order changes already in single operation, not only between peers.
- **IndexedDB cache:** grows by a full document copy with each opening (13.5 → 67.5 KB after five sessions) and is cleared nowhere.
- **M-13:** the import of own draw.io files also pays for the loop, because the image is redrawn for comparison.
- **M-05:** the test fake contradicts the real adapter.
- **`relay-wire.ts`:** a late `ready` on an already abandoned socket nevertheless switches the state to `ready`.
- **`automatic.ts`, `link.ts`:** unwired code with confirmed weaknesses; fix or remove before reuse.

## 7. Proposal for the order

1. **First (security, hangs, silent data loss):** H-01 including the `.git` case, H-02, H-08, H-10, H-12, H-13, M-18, M-14.
2. **Then (session aborts, broken functions):** H-11, H-09, H-15, H-16, H-17, H-18 (a and b), M-22 (`shift()`), M-20, M-25, M-08, M-15, M-23, M-05, H-03, M-01, M-02 (#220).
3. **Test basis:** remove `pnpm-lock.yaml` and install cleanly with npm; afterwards `automatic-signaling.spec.ts` should pass again. Adapt the fake in `tests/unit/mcp/tooling.spec.ts` to the real order.
4. **Unwired code:** H-05, H-06, H-07, M-19, M-21, M-12 – fix before the code is used, or remove the code.
5. **Remainder:** the remaining Medium and Low points by subsystem.

Follow-up tickets are not created; that happens only after coordination (acceptance criterion in #319).
