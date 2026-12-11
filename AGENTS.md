# de.sketchdraw.io

Project for sketchdraw.io (German version).

## Vision and project goal

This vision is the binding target picture for product, architecture and implementation decisions. It describes the intended capabilities, not the functionality already implemented.

An open, cross-platform visual workspace in which humans and autonomous AI agents jointly design, visualize, discuss and continuously further develop ideas, software architectures and cloud infrastructures – as intuitive as Excalidraw, as structured as code, and collaborative via decentralized P2P connections.

Guiding idea: *Everything you can draw, an agent can understand. Everything an agent can create, a human can edit.*

### What we are building

A desktop application for Windows, Linux and macOS based on **Electron, Vue 3 and TypeScript**. Six core capabilities:

1. **Infinite whiteboard** – free drawing, text, images, shapes, connections and containers; intuitive operation similar to Excalidraw.
2. **Architecture & cloud diagrams** – structured architecture diagrams with AWS, Azure, GCP and generic components. Own component sets, widgets, metadata and documentation links are extensible.
3. **Diagram as code** – every diagram has a human-readable, editable syntax similar to Mermaid. Canvas and source text are bidirectionally synchronized and Git-friendly.
4. **Agent-native integration** – external agents such as Claude Code, OpenAI Codex and Google Antigravity can understand, create, analyze, change and maintain diagrams via MCP and skills.
5. **Strict P2P collaboration (with optional zero-knowledge relay)** – shared real-time editing via end-to-end encrypted peer-to-peer connections without central document storage. Direct internet connections are not guaranteed in all networks; per [ADR 0010](docs/decisions/0010-session-route-cloudflare-relay.md), an optional, stateless, end-to-end encrypted Cloudflare Worker relay route (self-hostable or default publisher Worker) can be selected explicitly by the host when direct P2P cannot traverse restrictive networks.
6. **Open interoperability** – import and export of draw.io diagrams, SVG and other open formats, with conversion that is as lossless as possible.

For local desktop documents, agent access is an automatically managed product capability: there is no share tab. A locally set-up MCP client receives read and write access to the currently open local document; document changes and restarts rotate the private connection automatically. Browser and P2P guest documents receive no local MCP access without their own document authority.

Decisions and implementations must be measured against this vision (e.g. no central document storage or plaintext servers; optional relay routes remain strictly end-to-end encrypted and stateless per ADR 0010; diagrams always also readable and editable as text).

## Project status

- Architecture, sprints, shared contracts, build / test configuration and installable dependencies are in place. The six product areas and the three native installers are implemented and verified on the target platforms. Release v0.1.1 is published with three verified installers; concrete evidence and the task status are maintained in GitHub. The currently confirmed state is in GitHub and `agent-state/work-ledger.json`.
- Stack: Electron, Vue 3, TypeScript. Existing scripts: `npm run dev:browser`, `npm run dev:electron`, `npm run typecheck`, `npm run test:unit`, `npm run test:ui`, `npm run test:electron`, `npm run build`, `npm run package`. Before running, check prerequisites / file entry points; a missing implementation remains a named integration gap.
- Build lifecycle checks run separately via `node --test tests/unit/*.test.mjs`; Python Graphify checks via `python3 -m unittest discover -s tools/tests -v`. An existing test command is not a passed test.

## Conventions

- Answers and communication in German; code, identifiers and commit messages in English.
- Keep the existing code style and naming.
- **Localization:** every new or changed user-visible text is written in German (the source language and the key of `t('…')`) and translated in the same change into all other supported languages: English (`src/renderer/i18n/en.ts`), Spanish (`es.ts`), French (`fr.ts`) and Portuguese (`pt.ts`, Brazil); texts of the native layer (menus, dialogs) go into the dictionaries in `electron/i18n.ts`. Keep `{placeholders}` unchanged, and never leave a language out or fall back to English. `tests/unit/renderer/i18n-coverage.spec.ts` must pass.
- Limit changes to the respective task and preserve the user's existing changes.
- For code changes run the matching existing checks and name checks that cannot be run as open items.

## Responsibilities and Scrum collaboration

### Design system: binding use and maintenance

All UI components of the renderer are located in the design system under `src/renderer/design-system/`, ordered according to Atomic Design. The detailed guide is in `docs/design-system/README.md`, the directory of all components with props, events, slots and methods in `docs/design-system/manifest.md` (generated, do not edit by hand).

| Level | Folder | Content | May use |
| --- | --- | --- | --- |
| Atoms | `atoms/` | Smallest building blocks from HTML and tokens: `AppButton`, `AppIconButton`, `AppTextField`, `AppTextarea`, `AppFieldLabel`, `AppKbd`, `AppSwitch`, `AppIcon`, `ConnectorMarkerIcon` | Tokens, other atoms |
| Molecules | `molecules/` | A few atoms with one task, without application state: `AppSelect`, `AppDatePicker`, `ColorPicker`, `ColorPalette`, `TaskCard`, canvas parts | Atoms |
| Organisms | `organisms/` | Self-contained sections of the interface with access to the store: bars, menus, panels, dialogs, drawing surface | Atoms, molecules, other organisms |
| Templates | `templates/` | Arrangement of organisms without own content: `WorkspaceLayout`, `WorkspacePanels` | everything below |
| Pages | `pages/` | Template with real application state: `WorkspacePage` | everything below |

- **Always look first before any UI work:** read `docs/design-system/manifest.md` or start Storybook (`npm run storybook`, port 6006). Use and extend existing components; no second button, no second input field, no second dialog next to the existing ones.
- **Base building blocks instead of raw HTML:** text buttons with `AppButton` (`intent`: `neutral`, `primary`, `danger`), icon buttons with `AppIconButton` (`icon`, `label` as the accessible name), single-line inputs with `AppTextField`, multi-line with `AppTextarea`, labels with `AppFieldLabel`, keyboard hints with `AppKbd`, immediately effective on/off settings with `AppSwitch`. Hand-written `class="sd-btn"`, `sd-icon-btn`, `sd-input` and `sd-textarea` elements are legacy: their number is fixed in a test and may only decrease.
- **Create a new component:** choose the level according to the table; file `<Name>.vue` in the folder of the level; first line `<!-- @component One to two sentences: what it is and when to use it. -->`; describe props, events and slots with `/** … */`; register in `src/renderer/design-system/index.ts`; `<Name>.stories.ts` next to it with the important states; run `npm run design-system:manifest` and check in the result.
- **Typed variants:** appearance variants of an atom are in a `cva` table in a `*.variants.ts` next to it (example `atoms/button.variants.ts`) and are typed as a prop. No freely composed class names, no new individual classes for another color or size.
- **Tokens instead of fixed values:** colors, spacing, radii, typography and heights come from `src/renderer/styles/tokens.css`; shared classes from `src/renderer/styles/base.css`. A missing value is added as a token, not hard-coded in the component.
- **Dependency direction:** a level imports only from the levels above it. Atoms and molecules do not read the store (`use-whiteboard`, `@/renderer/state/…`); whoever needs the store is an organism. Imports via the alias, e.g. `@/renderer/design-system/atoms/AppButton.vue`.
- **Check:** `tests/unit/renderer/design-system.spec.ts` checks levels, index, description, dependency direction, stories, the current manifest and the legacy stock of raw base elements. If the test fails, the component is adapted, not the rule. `npm run build:storybook` must run through.
- **Changes to existing components:** adjust story and manifest in the same commit. If a component is moved or renamed, maintain the paths in this file, in `CLAUDE.md` and in `docs/design-system/README.md`.

### Binding reuse of UI components

- **Selection dropdowns always as a custom component:** for new and changed selection fields use `src/renderer/design-system/molecules/AppSelect.vue`. No native `<select>` or `<datalist>` menus in the renderer and no second select implementation. Existing custom action menus with `menu`/`menuitem` remain action menus; they are not a form selection.
- **AppSelect contract:** `modelValue` is a string; `options` contains `{ value, label, disabled? }`, `label` is the accessible field label. Handle changes via `update:modelValue`. Placeholders with `placeholder`, compact property fields with `compact`; free text input with suggestions via `editable` and, if needed, `maxlength`. Convert numbers, `null` and domain types explicitly at the caller. Model value and displayed text must not be confused.
- **Shared popover positioning:** use `src/renderer/design-system/composables/use-anchored-popover.ts`. Dropdowns must remain visible and operable in the active light / dark theme, in scrolling side bars and inside modal dialogs. Check keyboard (arrows, Enter, Escape, Tab), focus, disabled options and small viewports on changes. No hidden native selection fields as a test workaround; browser tests click the combobox and option.
- **Shared app dialogs:** `src/renderer/design-system/organisms/AppDialog.vue` is included once in `src/renderer/design-system/pages/WorkspacePage.vue` and controlled via `store.state.dialog`. Reuse or extend help, unsaved changes and save conflicts there; do not implement a parallel dialog copy. The state contract is in `src/renderer/state/contract.ts`, the actions in `src/renderer/state/whiteboard.ts`.
- **Specialized form dialogs:** settings are in `src/renderer/design-system/organisms/SettingsDialog.vue`, management of plugin profiles in `src/renderer/design-system/organisms/ProfileDialog.vue`, web embeddings in `src/renderer/design-system/organisms/WebEmbedDialog.vue`, resource cards in `src/renderer/design-system/organisms/ResourceCardEditor.vue`, task forms in `src/renderer/design-system/organisms/TaskBoard.vue`. Use these existing components for their respective purpose. `AppDialog.vue` is not a general slot wrapper for arbitrary forms. Modal dialogs keep `<dialog>.showModal()`, a labeled heading, focus management and focus return; also use `src/renderer/lib/focus.ts` for this.
- **Further shared inputs:** colors with `src/renderer/design-system/molecules/ColorPicker.vue`, calendar with `src/renderer/design-system/molecules/AppDatePicker.vue`, symbols with `src/renderer/design-system/atoms/AppIcon.vue`. Styling via the tokens in `src/renderer/styles/tokens.css` and shared classes in `src/renderer/styles/base.css`; no copied one-off solutions or permanently dark menus in the light theme.

The collaboration of Claude Code, Google Antigravity and OpenAI Codex follows this binding division of roles:

| Agent | Area of responsibility | Associated specialist labels |
| --- | --- | --- |
| **OpenAI Codex** | Architecture, Scrum coordination of the collaboration of all three agents and overall responsibility for testing | `architecture`, `testing` |
| **Claude Code** | Frontend design and frontend implementation: UI / UX, Vue components, styling, interactions, accessibility and associated frontend tests according to `CLAUDE.md` | `ui` |
| **Google Antigravity** | Design and implementation of business and application logic, APIs and integration interfaces, identity and access management as well as infrastructure, CI / CD and deployment within the agreed architecture | `logic`, `interface`, `iam`, `devops` |

### Responsibility of Codex

- **Architecture:** own the system structure, module boundaries, cross-cutting technical decisions and architecture reviews. Coordinate interface contracts jointly with Antigravity and Claude Code; the implementation of the interfaces lies with Antigravity, their frontend connection with Claude Code. Document decisions and effects on the product vision in the issue.
- **Scrum coordination:** organize the collaboration of Claude Code, Antigravity and Codex. Based on the user goals and priorities, structure the backlog, plan sprint goals and work packages, clarify responsibilities and dependencies, track progress and blockers, and coordinate reviews and retrospectives. Record acceptance criteria and the definition of done in the respective issue.
- **Testing:** own the test strategy, adequate test coverage, integration tests, end-to-end tests and regression tests. Coordinate the area-specific tests of the implementing agents and check their evidence. Document test results, remaining test gaps and the checked state in GitHub; the closing of the ticket follows the closing conditions defined below.

### Coordination and handovers

- Codex coordinates the overall status; every task receives in the issue a responsible agent, a delimited scope, acceptance criteria and matching specialist labels. Split cross-area tasks into linked subtasks with clear responsibility.
- Claude Code and Antigravity implement their areas and deliver the associated tests and test evidence. Codex carries the overall responsibility for testing; this does not release the implementing agents from checking their own changes.
- Claude Code makes UI / UX and design decisions independently within the agreed architecture and documents them in the issue; effects on shared contracts or architecture boundaries are coordinated with Codex and the affected agents.
- Before changes to shared files, interfaces or architecture boundaries, coordinate responsibility and effects in the issue. Limit parallel work to separate areas and preserve foreign changes.
- On handovers, comment in the issue on completed changes, file / branch / commit / PR references, test results, open items, blockers and the next concrete step. The taking-over agent reads the current state before continuing.
- Codex reconciles the results, checks architecture conformance and the test evidence against the acceptance criteria and keeps the overall status current. Open findings are returned to the responsible agent as a linked task.
- For the ongoing implementation, on 17.10.2026 the user expressly authorized Codex to temporarily take over open implementation and release corrections, as long as external quotas limit the other agents. The regular division of roles remains in place. The responsible agent and the tool actually executing are recorded separately in the issue and work ledger. At the user's additional request, Claude models were also used via Antigravity; renewed limits are documented as such.

### Concerns and architecture research

- Claude Code and Antigravity should critically review architecture drafts and their tasks and voice concrete concerns early: requirement concerned, error case, impact, alternative and proposed check. A missing objection is not a confirmed approval.
- Codex takes every material objection with source / ticket reference into `docs/concerns.md`, examines it in architecture research and documents decision, rationale, responsible party and the required test evidence. Open or rejected objections remain traceable.
- Before parallel implementation, reconcile shared contracts. Reference external reports in `docs/reviews/`; do not present internal Codex reviews as contributions of Claude Code or Antigravity. Record the actually used tool, model and mode.

## Binding GitHub issue workflow

Repository: `J-ARTS/de.sketchdraw.io`

Tickets: https://github.com/J-ARTS/de.sketchdraw.io/issues

- Every task and every bug must be recorded as a GitHub issue. Before starting implementation, search for a matching existing issue and continue it; otherwise create an issue. Individual work steps of the same task belong in its checklist and comments.
- Bugs discovered outside the current scope are recorded as their own issues linked to the originating ticket. Recording them does not automatically extend the implementation scope.
- An issue contains goal or bug description, scope, verifiable acceptance criteria and matching labels. Additionally document bugs with reproduction steps, expected and actual behavior, and relevant environment.
- Comment on the issue at work start, significant progress, decisions, blockers, test results, handovers and closure. Comments should contain concrete results and next steps.
- Associate branches, commits and pull requests with the issue. For new branches use the pattern `codex/<issue-number>-<short-description>`; include issue references in commit messages and PR descriptions.
- If GitHub is temporarily unreachable, record missing issue creations and updates locally and report the synchronization as pending. After restoration, first search for already created entries, then add the missing ones; do not blindly repeat an unconfirmed write.

### Specialist labels

Every ticket receives at least one of the following labels; with several affected areas, assign several. Reuse existing labels and create missing ones. Keep independent labels of other participants.

| Label | Use |
| --- | --- |
| `ui` | Visual design, layout, components and user interaction |
| `architecture` | System structure, module boundaries and basic technical decisions |
| `logic` | Business logic, calculations and application behavior |
| `interface` | APIs, data contracts and integration interfaces |
| `devops` | Infrastructure, configuration, CI / CD and deployment |
| `testing` | Tests, test infrastructure, coverage and quality assurance |
| `iam` | Identity and access management: sign-in, identities, roles and permissions |

For bugs additionally use `bug`, for new features `enhancement` and for documentation tasks `documentation`. `testing` describes an affected task area; the obligation to check and document results applies to all tickets.

### Maintaining the current work status

GitHub is the authoritative, lasting source for the task status. Chat history or the local agent memory alone are not sufficient.

- In the issue text maintain a section `Aktueller Arbeitsstand` (Current work status): status, responsible agent or editor, last confirmed result, open checklist, blockers and dependencies, relevant file / branch / commit / PR / artifact references and a concrete next step. Explicitly mark local, not yet published changes.
- With every significant change, update this overview and also leave a new comment for the history. Do not retroactively rewrite earlier results; document corrections in a traceable way.
- Before resuming or handing over, read the issue text, status, labels, current comments and linked changes. Reconcile the actual file and Git state before building on earlier results.
- Before updating the issue text, read the latest state and preserve the contributions of other participants. On conflicting state, reconcile first; do not overwrite with an older snapshot.
- In parallel work, document responsibilities, affected resources and subtasks in the issue. Record delegated work before starting with role, limited scope and expected result; distinguish active, blocked and completed subtasks. Accept results as confirmed only after checking.
- A responsible instance coordinates the overall status and the closing of the issue. Subagents report their subtasks back and do not close the shared ticket on their own.
- Before ending a session or a handover, the issue must be continuable without the previous chat. Open work, pending synchronization, failed checks and the next step must not exist only in the chat.

| Work status | GitHub state and status label |
| --- | --- |
| Planned | Open, without an active status label |
| In progress | Open, `status: in-progress` |
| Blocked | Open, `status: blocked`; document cause and condition for continuation |
| Review / integration pending | Open, `status: review` |
| Done | Closed as completed; remove active status labels |

At most one of the three status labels may be set at a time. On status changes, remove only the previous status labels, not the specialist labels. A blockage or the end of a session is not a closure. Close an issue only when the acceptance criteria are met, the required checks are documented and repository changes are integrated into the target branch. This closing condition does not by itself grant permission to commit, push or merge. On regressions, reopen or record a linked follow-up error. Close discarded tasks or duplicates with a reason, without presenting them as successfully implemented.

### Closing ready tickets directly in GitHub

- After significant progress, confirmed checks and integration, and before the end of a session, actively check the open GitHub issues of the processed project scope for closing readiness.
- If the acceptance criteria are met, the required checks are documented and changes are integrated into the target branch, **close the ticket directly in GitHub as completed** without further request (`state: closed`, `state_reason: completed` or `gh issue close --reason completed`). The actual GitHub state is authoritative; a local marker or chat message does not replace the closure.
- Before closing, read the latest issue state, update the section `Aktueller Arbeitsstand`, and leave a closing comment with result, test evidence and commit / PR / artifact references. Remove active status labels, keep specialist labels, and carry the confirmed closure into the work ledger and Graphify. Codex coordinates shared tickets; subagents report their acceptance back.
- If closing conditions are missing, keep the ticket open and document the concrete missing evidence, blocker or next step. Correct outdated status information after reconciliation.

### Progress and test results as comments

Every test report names the checked change or revision, the check or the executed command, the relevant environment, the actual result and available evidence. Report passed, failed and not executed checks separately. Document not executed checks with the reason and the remaining test gap; a started or planned test is not a passed test. After relevant changes, re-run the affected checks; earlier results apply only to their checked state. For pure documentation changes, record the matching content and format checks.

The following comment structure is to be used as a template; mark non-applicable points briefly:

```markdown
## Update
- Status:
- Progress / decisions:
- Affected changes / references:

## Checks
- Checked state and environment:
- Check / command:
- Result: passed | failed | not executed (reason)
- Evidence / artifact:

## Continuation
- Open items / blockers:
- Next concrete step:
```

Do not include credentials or confidential content in issues, comments or test output. Clearly separate unverified assumptions from confirmed results.

## EvoCodeGraph Skill Routing

Use the global EvoCodeGraph skills automatically when a task matches their scope:

- Use `evo-codegraph` for self-improving multimodal knowledge graphs, GraphRAG/codebase graph architecture, and graph-based coding-assistant benchmarks.
- Use `evo-agent-state-management` for agent run state, subagent run state, resource state, result artifacts, resume cursors, official-score guards, and memory promotion policy.
- Use `evo-subgraph-maintenance` for graph-of-graphs design, subgraph namespaces, cross-graph edges, context packets, and promotion/validation rules.
- Use `evo-self-evolving-skills` for governed skill, workflow, retrieval, memory-policy, or benchmark-harness evolution from trajectories, failures, verifier feedback, or research evidence.

Keep official benchmark claims guarded unless official prediction artifacts and official harness results exist.

## graphify

The following rules apply when a knowledge graph under `graphify-out/` exists. Commands require an available `graphify` CLI.

- If `graphify-out/graph.json` exists, use `graphify query "<question>"` first for questions about the codebase.
- For relationships use `graphify path "<A>" "<B>"` and for individual concepts `graphify explain "<concept>"`.
- If `graphify-out/wiki/index.md` exists, use this file for cross-cutting navigation.
- Read `graphify-out/GRAPH_REPORT.md` only for cross-cutting architecture reviews or when the targeted queries do not provide enough context.
- After code changes, if Graphify is set up, run `python3 tools/graphify-update.py`. The wrapper runs `graphify update` in isolation, separates the ledger projection and prevents unchecked loss of foreign nodes. No blanket `--force`; document actually deleted source symbols before a targeted inventory reconciliation (see `docs/graphify-traceability.md`).
- If the graph or the CLI is missing, examine the relevant project files directly and name the limitation where needed.

### Linking tickets, tools and work effort

- `agent-state/work-ledger.json` contains the traceable assignment of GitHub tickets to responsible tools / agents, concrete runs, results, concerns and effort. GitHub remains the authoritative source for the task status; reconcile the local state with the confirmed ticket changes.
- Keep planned story points and observed actual effort separately. Take times, tokens and costs only from actual measurements; unknown values remain `null`. A run affecting several tickets is counted only once in total, not fully attributed to each ticket.
- After changes to the ledger and after `python3 tools/graphify-update.py`, restore the links with `python3 tools/graphify-links.py` and check them with `python3 tools/graphify-links.py --check`. Run graph write operations one after another.
- Handovers must connect ticket, run ID, tool / model, status, artifacts, test results and next step. Never report a planned or started run as successfully completed. Details and queries: `docs/graphify-traceability.md`.
