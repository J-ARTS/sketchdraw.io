# de.sketchdraw.io

Project for sketchdraw.io (German version). Architecture, shared contracts, Graphify as well as build and test configuration are in place. The six product areas and the three native installers are implemented and verified on the target platforms. Release v0.1.1 is published with three verified installers; concrete evidence and the task status are maintained in GitHub. Current evidence and open integration steps are in GitHub and in the work ledger.

## Vision and project goal

This vision is the binding target picture for product, architecture and implementation decisions. It describes the intended capabilities, not the functional scope already implemented.

An open, cross-platform visual workspace in which humans and autonomous AI agents together design, visualize, discuss and continuously further develop ideas, software architectures and cloud infrastructures – intuitive like Excalidraw, structured like code and collaborative via decentralized P2P connections.

Guiding principle: *Everything you can draw, an agent can understand. Everything an agent can create, a human can edit.*

### What we are building

A desktop application for Windows, Linux and macOS based on **Electron, Vue 3 and TypeScript**. Six core capabilities:

1. **Infinite whiteboard** – free drawing, texts, images, shapes, connections and containers; intuitive operation similar to Excalidraw.
2. **Architecture and cloud diagrams** – structured architecture diagrams with AWS, Azure, GCP and generic components. Custom component sets, widgets, metadata and documentation links are extensible.
3. **Diagram as code** – every diagram has a human-readable, editable syntax similar to Mermaid. Canvas and source text are bidirectionally synchronized and Git-friendly.
4. **Agent-native integration** – external agents such as Claude Code, OpenAI Codex and Google Antigravity can understand, create, analyze, change and maintain diagrams via MCP and skills.
5. **Strict P2P collaboration (with optional zero-knowledge relay)** – shared real-time editing via end-to-end encrypted peer-to-peer connections without central document storage. Direct internet connections are not guaranteed in all networks; per [ADR 0010](docs/decisions/0010-session-route-cloudflare-relay.md), an optional, stateless, end-to-end encrypted Cloudflare Worker relay route (self-hostable or default publisher Worker) can be selected explicitly by the host when direct P2P cannot traverse restrictive networks.
6. **Open interoperability** – import and export of draw.io diagrams, SVG and other open formats, with conversion that loses as little as possible.

For local desktop documents, agent access is an automatically managed product capability: there is no sharing tab. A local MCP client set up once receives read and write access to the currently open local document; document changes and restarts rotate the private connection automatically. Browser and P2P guest documents receive no local MCP access without their own document authority.

Decisions and implementations must be measured against this vision (e.g. no central document storage or plaintext servers; optional relay routes remain strictly end-to-end encrypted and stateless per ADR 0010; diagrams always also readable and editable as text).

## Conventions

- Responses and communication in German; code, identifiers and commit messages in English.
- Keep the existing code style and naming.
- **Localization:** every new or changed user-visible text is written in German (the source language and the key of `t('…')`) and translated in the same change into all other supported languages: English (`src/renderer/i18n/en.ts`), Spanish (`es.ts`), French (`fr.ts`) and Portuguese (`pt.ts`, Brazil); texts of the native layer (menus, dialogs) go into the dictionaries in `electron/i18n.ts`. Keep `{placeholders}` unchanged, and never leave a language out or fall back to English. `tests/unit/renderer/i18n-coverage.spec.ts` must pass.
- Observe the binding rules for UI reuse in `AGENTS.md`: selection fields use `src/renderer/design-system/molecules/AppSelect.vue` (including editable suggestions), no native select or datalist menus. Reuse the shared help, save and conflict dialogs in `src/renderer/design-system/organisms/AppDialog.vue`; specialized dialog paths and component contracts are also documented there.

## Design system

All UI components are in `src/renderer/design-system/` and follow atomic design: `atoms/` → `molecules/` → `organisms/` → `templates/` → `pages/`, plus `composables/`. The design system is the only source for UI building blocks; it is used and supplemented as needed, not bypassed.

- **Look first, then build:** `docs/design-system/manifest.md` (all components with props, events, slots) or Storybook (`npm run storybook`). Guide and rules: `docs/design-system/README.md` and the section "Design System" in `AGENTS.md`.
- **Use the basic building blocks:** `AppButton`, `AppIconButton`, `AppTextField`, `AppTextarea`, `AppFieldLabel`, `AppKbd`, `AppSwitch`, `AppIcon`, `AppSelect`, `AppDatePicker`, `ColorPicker`, `AppDialog`. No raw `<button class="sd-btn">`, no native `<select>`.
- **New component:** place it in the appropriate level, first line `<!-- @component … -->`, describe props/events/slots with `/** … */`, register it in `index.ts`, `*.stories.ts` next to it, then `npm run design-system:manifest`.
- **Respect the levels:** a level uses only the levels before it; atoms and molecules do not read the store. Variants as a `cva` table (`*.variants.ts`), values from the tokens.
- **After UI changes:** `npx vitest run --config vitest.config.ts tests/unit/renderer/design-system.spec.ts` and `npm run build:storybook`; view the affected story in the browser (light and dark).

## Responsibilities

- **Claude is responsible for frontend design and frontend implementation** (Vue 3, TypeScript, Electron renderer): UI/UX concept, layout, components, styling, interactions, accessibility, responsiveness and the associated frontend tests.
- Claude makes design decisions independently and justifies them in the associated ticket (label `ui`); design is deliberate and consistent, with no generic template defaults.
- The frontend code follows a uniform design system (tokens for colors, typography, spacing; light/dark theme).
- **Proportions of the interface stay intact:** All floating bars (document card, toolbar, workspace bar, zoom bar, context bar) have the same height `--chrome-height` (56 px); buttons and symbols within them use `--chrome-control` (40 px). New or changed bars adopt these tokens instead of their own heights or inner spacing, so that adjacent elements stay flush. After UI changes, measure the heights in the browser.
- **Colors follow the active theme:** Menus, popovers and bars are light and white in light mode (panel tokens) and switch to dark colors only when dark mode is activated; no permanently dark surfaces in light mode.
- The shared roles, completion conditions and status rules in `AGENTS.md` also apply to Claude Code. Codex coordinates architecture, Scrum and overall review; Antigravity is responsible for logic, interfaces, IAM and DevOps.

## Critical collaboration and traceability

- Critically review architecture and contracts before implementation. Concerns about UI complexity, data loss, canvas/text synchronization, accessibility, performance and testability are to be raised with a concrete failure case, impact and alternative in the ticket, plus a report under `docs/reviews/`.
- Codex takes over material concerns into `docs/concerns.md` and works on them in the architecture research. Agree on joint contract changes before parallel edits; do not report unresolved concerns as resolved.
- Assign work to the existing ticket and a run ID. Report the actual tool, model/mode, artifacts and check results back to Codex. Give measurements for time, tokens and costs only with documented provenance; unknown values remain unknown.
- Codex maintains `agent-state/work-ledger.json` and the Graphify projection according to `docs/graphify-traceability.md`. During a delegated task, do not overwrite the shared graph or the ledger at the same time.

## Ticket workflow (GitHub Issues)

Issue tracker: https://github.com/J-ARTS/de.sketchdraw.io/issues (repo `J-ARTS/de.sketchdraw.io`, access via `gh`).

- **Every task and every bug gets a GitHub issue** before work begins (`gh issue create`). If a matching issue already exists, use it instead of creating a new one.
- **Labels:** at least one domain label per ticket: `ui`, `architecture`, `logic`, `interface`, `devops`, `testing`, `iam`. In addition `bug` or `enhancement` for the type.
- **Maintain status in the ticket:** The state of the work is kept in the issue, not only locally.
  - Start of work: set label `status: in-progress`.
  - Blocked: set `status: blocked` and comment on the reason.
  - Ready for review: `status: review`.
  - Completed: close the issue (`gh issue close`) with a reference to commit/PR; remove status labels.
- **Updates as comments** (`gh issue comment`): document progress, decisions, changes to the approach and open points continuously in the issue.
- **Test results as comments:** After every test run, comment in the issue with the command, the result (passed/failed, count) and relevant error messages.
- Commits and PRs reference the issue (`Refs #123` / `Closes #123`).
- Ticket titles and descriptions in German, with a clear goal and acceptance criteria.

### Close ready tickets directly in GitHub

- After substantial progress, confirmed checks and integration, and before the end of a session, actively check the open GitHub issues of the processed project scope for readiness to close.
- If acceptance criteria are met, required checks are documented and changes are integrated into the target branch, **close the ticket directly in GitHub as completed** without further request (`state: closed`, `state_reason: completed` or `gh issue close --reason completed`). The actual GitHub state is authoritative; a local marker or chat message does not replace the closure.
- Before closing, read the latest issue state, update the section `Aktueller Arbeitsstand` (current work status), and leave a closing comment with result, test evidence and commit/PR/artifact references. Remove active status labels, keep domain labels, and update the confirmed closure in the work ledger and Graphify. Codex coordinates shared tickets; subagents report their acceptance back.
- If closing conditions are missing, keep the ticket open and document the concrete missing evidence, blocker or next step. Correct outdated status statements after reconciliation.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `python3 tools/graphify-update.py` to rebuild the AST graph in isolation and restore the owned ledger projection. The wrapper refuses unreviewed source-node loss; do not use a blanket force override. See `docs/graphify-traceability.md` for explicitly reviewed source deletions.
- Then run `python3 tools/graphify-links.py` and `python3 tools/graphify-links.py --check`; during parallel delegated work, Codex takes over this serial integration step.
