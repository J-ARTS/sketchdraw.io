# S2 integration findings

Issue #11/#15. The first Antigravity run ended after 1803.032 s with an empty response and no final report. The existing files are a partial delivery, not a confirmed completion.

Codex execution on 17.10.2026, 15:36 Europe/Berlin, Node 22.16 / Vitest 5.0.5:

`npx vitest run tests/unit/codec-catalog-acceptance.spec.ts tests/unit/codec/ tests/unit/catalog/`: 36 passed, 13 failed, across three files. All 15 independent acceptance tests passed; 13 of the 14 own catalog tests are not aligned with the contract/API state.

Concrete test problems: they wrongly expect `set.id:` instead of the provider dot namespace; they use incomplete domain fixtures without metadata/assets/componentSets/rotation; they call the search function with the wrong argument order; they expect a boolean instead of the checked widget string; they expect `issue.code` instead of `code`, and wrong tree fields/error codes. The SVG described as allowed contains root width/height, a transparent color, stroke-dasharray and clip-rule, which the contract forbids. These assumptions must be corrected, not the security rules relaxed. Isolate the intended error scenarios through otherwise valid fixtures.

`npx tsc -p tsconfig.app.json --noEmit`: failed. builtin.ts:31 readonly array vs. mutable export; icon.ts:1000/1018–1022 callback narrowing to `never`; index.ts:34 unused FORBIDDEN_KEYS import. Compiler options and independent tests remain unchanged.

Next step: a limited Antigravity completion/repair; keep the public API from docs/contracts-s2.md and observe the confirmed icon addition noted there. Root re-checks afterwards.
