# ADR 0005 — Vite, Sucrase and VueUse

Status: accepted. The evaluation and its evidence are maintained in [#73](https://github.com/J-ARTS/de.sketchdraw.io/issues/73).

## Decision

1. **Vite remains the renderer build path.** Sketchdraw uses Vite 8 with the official Vue plugin for development, Vue SFC transformation and production bundles. The existing separation between fast transformation and `vue-tsc` type checking remains.
2. **Sucrase is not introduced.** For the renderer it would duplicate the existing Oxc/Rolldown pipeline. For Electron and MCP it would only replace esbuild as a TypeScript stripper, not its bundling. It also replaces neither `vue-tsc` nor `tsc`, and therefore cannot shorten the measured type-check time.
3. **VueUse is approved for targeted renderer composables and has been installed as a direct production dependency since [#74](https://github.com/J-ARTS/de.sketchdraw.io/issues/74).** For new or otherwise changed Vue components, direct imports from `@vueuse/core` should be preferred when they actually replace manual lifecycle side effects. A pure mass migration of working components is not justified.

## Current build path

| Area | Tool | Task |
| --- | --- | --- |
| Renderer development | Vite 8.3.4 and `@vitejs/plugin-vue` 6.0.10 | Dev server, Vue SFC transformation and HMR |
| Renderer production | Vite 8.3.4 | Rolldown bundle, Oxc transformation and minification |
| Renderer types | `vue-tsc` 3.3.13 | Project-wide Vue/TypeScript type checking |
| Electron | esbuild 0.28.2 | Main and preload bundle |
| MCP | esbuild 0.28.2 | Node bundle of the local MCP server |
| Configuration/Node types | TypeScript 6.0.3 | Project-wide static check without output |

Vite 8 replaced the earlier combination of esbuild in development mode and Rollup for production bundles with Rolldown and Oxc. Vite deliberately transpiles TypeScript without type checking; the separate type check is part of the speed model and must not be replaced by another transpiler.

Sources: [Vite 8 announcement](https://vite.dev/blog/announcing-vite8), [Vite TypeScript features](https://vite.dev/guide/features.html#typescript), [Sucrase README](https://github.com/alangpierce/sucrase), [Sucrase project vision](https://github.com/alangpierce/sucrase/blob/main/docs/PROJECT_VISION.md), [VueUse guide](https://vueuse.org/guide/), [VueUse best practices](https://vueuse.org/guide/best-practice).

## Baseline measurement

Checked state: `46c43d7`, macOS arm64, Node.js 22.16.0, npm 10.9.2. Each build ran in its own process. Vite cleared its output target; operating system and file system caches were not artificially discarded. The values are therefore a reproducible local process baseline and not a hardware-independent performance promise.

| Check | Runs in seconds | Median | Range |
| --- | --- | ---: | ---: |
| `npm run build:renderer` | 1.243 / 1.211 / 1.147 / 1.076 / 1.098 | 1.147 s | 1.076–1.243 s |
| `npm run build:electron` | 0.184 / 0.166 / 0.169 / 0.170 / 0.169 | 0.169 s | 0.166–0.184 s |
| `npm run build:mcp` | 0.183 / 0.179 / 0.180 / 0.181 / 0.181 | 0.181 s | 0.179–0.183 s |
| `npm run typecheck` | 8.153 / 8.266 / 8.266 | 8.266 s | 8.153–8.266 s |

The regular renderer chunk on the measurement setup is about 1.0 MiB uncompressed or 323.102 bytes gzip. The already separated automatic P2P file is about 394 KiB uncompressed or 122.142 bytes gzip. These sizes are a separate optimization area; Sucrase does not fundamentally change them.

## Why Sucrase does not help here

Sucrase is a fast, per-file transformer for modern JavaScript runtimes. Its official comparison shows an older single-process benchmark measured in July 2022 against Babel, TypeScript, swc and esbuild. That comparison covers neither Vite 8 nor Rolldown/Oxc nor Vue SFCs, and is therefore no reliable speed proof for Sketchdraw.

An integration would have three drawbacks:

- Vue SFCs would still have to run through the official Vue/Vite plugin; Sucrase cannot replace that path.
- The project-wide type check would remain with `vue-tsc` and `tsc`; exactly this step, at about 8.27 seconds locally, is the longest measured single path.
- Electron and MCP require resolution, bundling, source maps and external module rules in addition to TypeScript transformation. esbuild already completes these full builds in under 0.2 seconds each.

Sucrase deliberately supports no plugins and prioritizes a small, modern transformation scope. These properties are useful for Jest/Node development paths but offer no measurable replacement point in the existing Sketchdraw pipeline. A new evaluation only makes sense once a new transformation path that is not covered by Vite or esbuild accounts for at least 20 percent of a repeatable build or test loop.

## VueUse finding

The following candidates were found in the renderer:

- 14 `addEventListener` calls in 8 Vue files;
- 2 `ResizeObserver` instances in 2 Vue files;
- 1 custom, versioned and validating local-storage abstraction.

All long-lived listeners and observers currently have explicit cleanup. There is therefore no confirmed lifecycle leak. `useEventListener` and `useResizeObserver` can nevertheless simplify future changes, because VueUse binds their side effects to the component scope and removes them automatically on unmount.

An isolated, minified browser bundle test with `@vueuse/core@15.0.0`, an external Vue runtime and tree-shaking produced:

| Import | Minified | gzip | Brotli |
| --- | ---: | ---: | ---: |
| `useEventListener` | 2.416 B | 1.200 B | 1.063 B |
| `useResizeObserver` | 2.216 B | 1.127 B | 981 B |
| `useStorage` | 5.821 B | 2.624 B | 2.376 B |
| all three together | 6.410 B | 2.880 B | 2.618 B |

The measurement shows a small runtime cost but is not a guarantee for the final Rolldown output. Vite tree-shakes direct ESM imports; an auto-import plugin is not introduced.

### Usage rules

- Direct imports from `@vueuse/core`; no global auto-import configuration.
- VueUse stays in the renderer. Domain, CRDT, collaboration, Electron and MCP contracts continue to use their explicit, framework-independent lifecycles.
- `useEventListener`, `useResizeObserver`, `useElementSize`, `useDebounceFn` and similar helpers are suitable when they replace manual Vue lifecycle wiring.
- The existing `shape-toolbar-preferences` abstraction remains. `useStorage` alone does not cover its schema versioning, allowlist validation, safe fallbacks and testable `StorageLike` contract.
- A dependency is only added with its first concrete use. For this change, the bundle difference, type checking and the affected UI tests are documented.

### Implementation in #74

`@vueuse/core` 15.0.0 is pinned exactly. `useEventListener` manages the long-lived renderer listeners in `App.vue`, `AnnotationEditor.vue`, `MainMenu.vue`, `Minimap.vue`, `PageSwitcher.vue`, `PresenterMode.vue` and `SelectionToolbar.vue`. `useResizeObserver` replaces the two manual observers in `SelectionToolbar.vue` and `WhiteboardCanvas.vue`. The versioned toolbar persistence and the dynamic pointer gesture in `TableOverlay.vue` remain with their explicit, technically justified lifecycles.

Immediately before installation, Vite produced 398 modules and reported 1,064.93 kB or 326.05 kB gzip for the regular renderer chunk. After the targeted introduction there are 400 modules and 1,065.52 kB or 326.41 kB gzip. The difference observed in the same Vite report is therefore about 0.59 kB uncompressed and 0.36 kB gzip. This is a local build observation, not a cross-platform size or runtime guarantee.

The integrated state was checked with type checking, 375 unit tests, 61 browser UI tests, 6 Electron integration tests, 59 build/lifecycle tests, a full production build and a production dependency audit without known vulnerabilities. The detailed commands and the exact Git state are documented in #74.

## Consequences

The current build remains simple and fast. No second TypeScript transformation path arises, and the static type check remains complete. VueUse standardizes the selected renderer lifecycles without coupling core logic or data contracts to Vue. For a mass migration of working components beyond that, a concrete benefit is still missing.
