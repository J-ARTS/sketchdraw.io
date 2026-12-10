# P2P recovery: reachable actions with visible messages

Ticket: [#14](https://github.com/J-ARTS/de.sketchdraw.io/issues/14), test coordination [#15](https://github.com/J-ARTS/de.sketchdraw.io/issues/15). Review and correction by a Codex subagent on 17.10.2026; no contribution from a foreign model. Starting revision `654a416e2f7c66112b751fc1107bae8c4892951a`; the subsequent correction is still local at the time of writing this report.

## Confirmed cause

The second Linux CI transferred the guest ellipse into both confirmed document views. The subsequent normal click on "Ausgang prüfen" (Check exit), however, could not resolve the held draft. Three local repetitions of the unchanged product test reproduced the same error under macOS/Chromium.

The Playwright trace shows the concrete reason: a `span` inside `.notices` intercepts the pointer events. Messages lay with `bottom:72px; z-index:30` above the action bar with `bottom:76px; z-index:15`. The result query was therefore never triggered. The limited UI diagnostics contained only the original synchronization message, still the visible check button and the held draft; there were no page errors or external HTTP requests.

Local error evidence: `/tmp/sketchdraw-p2p-product-hit-test/native-two-complete-app-pa-a4a88-pendent-local-copy-on-leave/trace.zip`. The complete trace can contain temporary pairing texts and is not intended for unchecked publication; for reports the restricted UI diagnostics and the pointer interception described above suffice.

## Correction and regression

`src/renderer/App.vue` arranges messages and draft/recovery actions in a shared vertical layout. Normal layout spacing prevents their overlap, even with wrapped text. The action areas remain reachable by mouse; the shared area is inactive during a modal document transition, like the rest of the work surface. Store, gateway, outcome check, mirror condition and P2P timeouts remain unchanged.

`tests/ui/feedback.spec.ts` produces an invalid width change via the real domain. The test requires a visible error message and a held draft, checks their geometric separation and operates "Verwerfen" (Discard) and "Meldung schließen" (Close message) without a forced click. It checks both 1280 × 900 and 480 × 720 pixels. The stored views were checked visually.

## Checks executed

Environment: macOS, ARM64, Node `v22.16.0`, local Playwright/Chromium from the project.

- `npx playwright test --config tests/p2p/playwright.config.ts --grep 'two complete app pages' --output=/tmp/sketchdraw-p2p-product-fixed`: **1/1 passed**, case 2.8 s, whole run 4.8 s. The previously failing test continues to check normal UI coupling, confirmed ellipse on both sides, result query without forced click, removed draft, leaving with confirmed local copy and one further independent edit.
- `npx playwright test --project=ui tests/ui/feedback.spec.ts --output=/tmp/sketchdraw-feedback-ui-results`: **2/2 passed**, last run 1.8 s. Screenshots `draft-feedback.png` in the two test subdirectories.
- `npx playwright test --project=ui tests/ui/whiteboard.spec.ts --grep 'keyboard and screen reader structure' --output=/tmp/sketchdraw-feedback-a11y-results`: **1/1 passed**, 2.0 s; no automated accessibility findings in this test scope.
- `npx vue-tsc -p tsconfig.app.json --noEmit`: **passed**.
- `git diff --check -- src/renderer/App.vue tests/ui/feedback.spec.ts`: **passed**.

SHA-256 of the checked correction state:

- `src/renderer/App.vue`: `1fb89d9e0ec28b13c462a02bc8797eaacdad7ca09004912de1f2ee5b0bbea735`
- `tests/ui/feedback.spec.ts`: `28f1ddd596331ba5b37f3dd0974dc315b508e0402e434992978ceafe607d8c23`

Limits: The targeted product test uses two complete browser app pages with real local WebRTC. This report claims no new Electron, Linux, Windows, installer or internet proof. The complete native P2P suite and the next CI run are coordinated separately. GitHub status and graphify links are maintained by the superordinate Codex instance.
