# Plugin audit: #161, #165, #168 and follow-up defect #181 — 13.11.2026

## Scope and origin

- Coordination and implementation: OpenAI Codex; regular responsibilities: Antigravity for logic/interfaces, Claude Code for the interface, Codex for architecture/testing. Takeover according to the user's brief.
- Base: `main` at `8df300656e28f6a7fb19ae9f6185ae236725fc9c`, plus the local correction #161. Existing foreign changes are preserved.
- GitHub ticket texts and comments were reconciled with the actual file and Git state. First `graphify query "Plugin-Konfiguration Profile unbekannte beschädigte Konfiguration Schreibschutz Gastmodus Plugin-Kacheln"`.
- Independent actual Claude Code sparring: `claude-fable-5-2`, effort `high`, read/glob/grep only, no MCP servers. Actual assistant model confirmed, `result.is_error=false`, 418,713 ms, measured CLI costs 4.8656558 USD. Unchanged original report and complete measured CLI usage values: `2026-11-13-plugins-fable.md` / `.json`. Limited follow-up reviews: `2026-11-13-plugins-fable-followup.*` and `2026-11-13-plugins-fable-final.*`; both likewise actual `claude-fable-5-2`, `high`, `is_error=false`.

## #161 — Damaged and unknown configurations

The defect was still present on the base revision: read errors were treated like a missing file. With JSON/schema errors, a backup under a fixed name was attempted, errors of this backup were ignored, and the next save could replace the original file.

Local correction:

- Missing file, read error, invalid JSON, unsupported version and invalid field types are separate loading results.
- With a problematic profile file, the original and existing backups remain unchanged. All write accesses in the central storage service are locked. Git configuration checks the lock already before `git init` or remote changes.
- `PluginSettingsSnapshot.configurationIssue` transports exclusively the error type, source, safe message and lock status. No configuration contents or tokens are output in it.
- The plugin and profile dialogs show the recovery path and disable changes. Recovery: quit the app, back up/repair the original or move it aside, and restart. The running instance does not lift the lock merely because the file has changed in the meantime.
- Problematic old v2 folder files remain unchanged; their failed adoption is made visible, while independent editor profiles remain editable. Valid v2 files and encrypted tokens continue to be adopted.
- ADR 0008 describes the corrected protection instead of the previous unsecured backup assumption.
- English translations cover reasons, recovery texts and the composed message. A test translates the message actually produced by the service completely, including the unchanged file path.
- After the Fable finding, loading both v2 and v3 files enforces the same remote/URL/field limits as explicit configuration. A remote name passed as a Git option or URL, as well as unsafe Atlassian URLs, is discarded as invalid data. The tests check that no Git call takes place in this case.
- With an unknown profile file version, the message recommends a suitable app version and a backup; it does not advise repairing a possibly valid future format.

Preliminary closing assessment: implemented locally and checked specifically; integration into `main`, independent review resolution and final integrated checks are still prerequisites for closing the ticket.

## Decisions on the actual Fable review

| Finding | Reconciliation and treatment |
| --- | --- |
| P1: semantic check on loading too weak | Confirmed and fixed in #161; shared normalisation prevents remote options/URLs as remote names and unsafe Atlassian URLs. |
| Proposal: deactivate every valid legacy configuration | Not adopted: the coordinating agent confirms on 13.11.2026 the existing #168 migration contract. Valid old settings remain active; a new product decision is not introduced silently. |
| P2: outdated second instance overwrites newer profiles | Recorded as its own follow-up defect #181 and fixed with an optimistic file revision comparison; limits see below. |
| P2: test no longer hits a real write error | Confirmed; after successful loading `fs.rename` is now simulated with EACCES. Rejection, unchanged snapshot, missing original file and complete temporary-file cleanup are checked. |
| P3: outdated profile change in the renderer | The coordinating agent adds the reconciliation in the discarded result branch. The reinforced regression test requires the actual new profile, an empty project context after "New" and no outdated success message. The test was red before the correction. |
| P3: missing translation | Confirmed in parallel by the overall check, corrected and checked with the real composed message. |
| P3: session-wide lock after read error | Deliberate small recovery solution: original preserved and restart required. No new mutating recovery IPC path. |
| Suspicion regarding the Git SVG | Refuted: after a failed direct retrieval (SVG content type/HTTP 403), the file was read from the official repository `git/git-scm.com`, `static/images/logos/downloads/Git-Icon-1788C.svg`, via the GitHub connector. Complete text comparison: both 858 bytes and identical. No logo file was replaced. |

The first follow-up review found two regressions introduced by the protection correction; both are fixed and confirmed in the final Fable follow-up review:

- Historically adopted `credentialRemoteUrl` comparison keys with user names are loaded as bounded text, so that previously self-saved profiles are not wrongly locked after a restart. Newly automatically detected bindings, however, are normalised; unsafe bindings are dropped. A test uses a real local Git remote, restart and a historical file.
- The file pre-comparison of `configureGit` also runs in the write queue. An own rename can therefore not simulate a false external change. A deterministic rename/read test checks this race. The document/profile context is captured before waiting and checked again afterwards.

The final Fable report formulated only a **conditional** P2 question, because the limited code excerpt did not contain `adoptActiveProfile`. The complete code reconciliation resolves it: `adoptActiveProfile()` increases `projectGeneration` synchronously before the change of `this.config`, and selecting/creating/deleting an active profile use this method. `assertGeneration` therefore explicitly also protects profile changes. No confirmed P1/P2 remains from this. The visible renderer result branch was likewise assessed without an obvious P1/P2.

Git initialisation and remote changes during the explicitly requested configuration save still take place before the atomic writing of the profile file. A real I/O error that occurs only afterwards cannot roll back these explicitly requested repository changes; the configuration snapshot remains unchanged. For damaged or externally changed files, by contrast, the process aborts before these Git side effects.

## #181 — Outdated profile file states

The service stores the SHA-256 of the loaded file content and checks it before every profile mutation and again after the temporary write, immediately before the rename. A different content, a file created/deleted in the meantime or a read error locks changes; the other file is not replaced. The notice recommends restarting the affected instance and loading the current state. Tests use two services against the same file, an external change before a Git configuration and a change slipped in between temp write and rename.

This meets the minimal optimistic protection specified by the coordinating agent. It is not an atomic multi-process comparison: an exactly overlapping change in the small window between the last check and the rename cannot be ruled out without a cross-process lock. This limit is explicitly not stated as checked or solved.

## #168 — Editor profiles

Implementation `39943a2` is an ancestor of `main`; the later user decision #169 is documented in ADR 0008: AppSelect in the workspace menu and separate profile management in `ProfileDialog.vue`. The original ticket text still names the earlier management in the plugin dialog and must take this confirmed change state into account.

The existing service and renderer checks confirm separate installation/configuration values, encrypted token copies without return in the snapshot, restart persistence, name/quantity/deletion rules, legacy adoption, absent repository configuration on profile change and rejection of document-bound actions for unsaved or guest documents. The interface covers creating, copying, renaming, switching, deleting, dropdown operation and theme variants.

The CI run `43255995048` originally started on `39943a2` ended with `failure`; it is not presented as a success. The current common state `8df3006` is successfully checked in all five jobs by [CI 43388981883](https://github.com/J-ARTS/de.sketchdraw.io/actions/runs/43388981883): Ubuntu, macOS, Windows, Direct P2P as well as governance/Graphify. This remote CI does not confirm the still local #161 correction.

Preliminary closing assessment: existing implementation integrated and technical acceptance confirmed; final assessment after independent sparring and the integrated Electron follow-up run.

## #165 — Plugin logos

The unchanged official files are present. SHA-256:

- Git: `1080a5430edb6278dc03e4b04efc16c8bed5b943408d648ad721a28836814220`
- Jira: `ad20a13973de9ff9b4ad7354881c84ba2207b9117b6aad9bfce68b611c6fb9a8`

Logo resolution with SVG priority and letter fallback is unit-checked; white tiles in light/dark are UI-checked. `LICENSE` contains since the integrated `6a5b4f6` the Git attribution and the Jira trademark notice. `electron-builder.json` includes `LICENSE` in the shipped files. The licence CI run `43250248612` originally started ended with `failure`; the later current CI run named above is successful.

Closing assessment: technical acceptance green. The project owner explicitly confirmed during this audit: "Nachweis liegt vor – ich ergänze ihn" ("evidence exists – I will add it"). Root has recorded this confirmation in the issue; the reference is added by the project owner. The content of the evidence was not itself checked by Codex and Fable. The previous review blockade is thereby resolved by an explicit user confirmation; the unchanged original review reports document their respective earlier state of knowledge. No renewed approval question and no external request.

## Checks run

Environment: macOS arm64, Node `v22.16.0`; base revision with the local correction described above.

| Check | Actual result |
| --- | --- |
| `npx vitest run tests/unit/plugin-service.spec.ts tests/unit/renderer/plugin-store.spec.ts tests/unit/renderer/plugin-logos.spec.ts` | 43/43 passed, 3 files |
| Integrated unit run of the coordinating agent | Initially 906/907; the i18n coverage found 7 missing translations of the new messages. This was corrected. |
| `npx vitest run tests/unit/renderer/i18n-coverage.spec.ts tests/unit/plugin-service.spec.ts tests/unit/renderer/plugin-store.spec.ts tests/unit/renderer/plugin-logos.spec.ts` | After the translation correction 49/49 passed, 4 files, including the actual English service message |
| Same focused run after the Fable corrections #161/#181 and the renderer race fix #168 | 56/56 passed, 4 files; beforehand the reinforced race test was specifically red, afterwards green |
| Same focused run after resolution of the two follow-up review findings | 58/58 passed, 4 files; historical credential comparison and deterministic own rename/read included |
| `npm run typecheck` after the follow-up corrections | Passed; the last small context-protection delta was subsequently covered by the focused tests. Integrated final check lies with the root. |
| `npm run typecheck` | Passed |
| `npx playwright test --project=ui tests/ui/plugins.spec.ts` | 21 passed; 4 failed at page load because the local Vite server was no longer reachable (`ERR_CONNECTION_REFUSED`) |
| `npx playwright test --project=ui tests/ui/plugins.spec.ts --last-failed` | The 4 missing scenarios passed; all 25 scenarios thereby confirmed |
| `git diff --check` in the plugin change scope | Passed |

Electron is checked by the coordinating agent after a shared build; no current local Electron success is claimed here. Real Jira/Git write actions belong to #178, not to these simulated service and UI checks. GitHub closure, ledger and Graphify write accesses remain with the coordinating agent.
