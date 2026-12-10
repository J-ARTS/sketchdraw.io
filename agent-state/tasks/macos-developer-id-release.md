# Sign macOS releases with Developer ID

## Current work status

- Status 06.12.2026, starting revision 21cf813. GitHub runs the matching revision under J-ARTS/sketchdraw.io. [Ticket #317](https://github.com/J-ARTS/sketchdraw.io/issues/317) is open. The deviating name in the project specifications has been submitted to the owner for clarification.
- Responsibility for the pipeline lies with Antigravity; implementation and acceptance with OpenAI Codex. Scope is the local macOS app and future macOS downloads in the release workflow.
- Acceptance criteria are a locally verified Developer ID signature, mandatory signing for app and DMG, no publication if the signature is missing or invalid, and a traceable setup of the CI credentials.
- Partial assignments to Codex subagents: (1) secure macOS packaging and publication in scripts/release.mjs as well as tests/unit/release.test.mjs; (2) signature check on the delivered image and its app in the installer smoke test and its tests; (3) set up the GitHub workflow for isolated Apple secrets and matching notarization. Coordination, local entry point, documentation and acceptance by Codex.
- The local keychain reports 0 valid signing identities. Access to the Developer ID identity and checking a really signed build are outstanding.

## Implementation and checks

- The local entry point `npm run sign:mac` builds and checks the arm64 app. The release uses Developer ID Application for app and DMG. Both receive a notarization ticket. The smoke test checks the actual app copied from the DMG and the matching teams. Publication requires the evidence belonging to the delivered bytes. Setup in `docs/release.md`.
- macOS 14.6.1 arm64, Node 22.16.0. `npm run build` successful. `node --test tests/unit/release*.test.mjs`: 50 passed, including native rejection of an ad-hoc signature. The positive Apple responses in the unit tests are simulated. The workflow is readable as YAML.
- `npm run sign:mac` stops before packaging, because this session finds no valid identity. A locally Developer-ID-signed product, a real Apple notarization process and a release run in GitHub Actions are still open. The next step is the setup of the identity and of the CI secrets for `release-macos`.
- In an isolated tag probe the workflow pre-run accepts the current signing contract and blocks the previous release version. Source graph update aborted, because 236 existing nodes would be missing. The helper `cleanSmokeEnvironment` merged in the course of the signing rebuild remains re-exported from its previous module. Further missing nodes originate among other things from the earlier renderer. The ledger projection was updated, `python3 tools/graphify-links.py --check` was successful.
