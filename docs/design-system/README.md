# Design System

The design system is the one place for all UI components of Sketchdraw. It lives under `src/renderer/design-system/` and follows [Atomic Design](https://atomicdesign.bradfrost.com/chapter-2/): larger components are built from small building blocks, and each level uses only the levels before it.

- **Catalogue to look at:** `npm run storybook` (http://localhost:6006), static via `npm run build:storybook`.
- **Directory for reference:** [`manifest.md`](manifest.md) with description, props, events, slots and methods of every component. It is generated from the code (`npm run design-system:manifest`).
- **Rules for agents:** Section "Design System" in `AGENTS.md` and `CLAUDE.md`.

## Levels

| Level | Folder | What lives there | Examples |
| --- | --- | --- | --- |
| Tokens | `src/renderer/styles/tokens.css`, `base.css` | Colors, spacing, radii, typography, heights; shared classes | `--surface-panel`, `--chrome-height`, `.sd-panel` |
| Atoms | `atoms/` | Smallest building blocks from HTML and tokens | `AppButton`, `AppIconButton`, `AppTextField`, `AppIcon` |
| Molecules | `molecules/` | A few atoms with one task, controlled only via props and events | `AppSelect`, `ColorPicker`, `TaskCard` |
| Organisms | `organisms/` | Self-contained sections of the interface, read and change the store | `Toolbar`, `SelectionToolbar`, `AppDialog`, `WhiteboardCanvas` |
| Templates | `templates/` | Arrangement of organisms without content of their own | `WorkspaceLayout`, `WorkspacePanels` |
| Pages | `pages/` | A template with real application state | `WorkspacePage` |

In addition: `composables/` (shared logic such as `use-anchored-popover`), `storybook/` (helpers only for stories) and `index.ts` (list of all components).

Two rules decide the classification:

1. **Store or not:** Whoever needs `useWhiteboard()` or `@/renderer/state/…` is at least an organism. Atoms and molecules receive everything via props and report everything via events; that is what lets them be shown and tested individually.
2. **Direction:** Imports go only downward. A molecule uses atoms, an organism uses molecules and atoms. If a building block needs something from a higher level, it belongs there itself (so `FramePreview` and `PayloadPreview` are organisms: they draw with `ElementView`).

## Use

```vue
<script setup lang="ts">
import AppButton from '@/renderer/design-system/atoms/AppButton.vue';
import AppIconButton from '@/renderer/design-system/atoms/AppIconButton.vue';
import AppTextField from '@/renderer/design-system/atoms/AppTextField.vue';
</script>

<template>
  <AppTextField v-model="name" aria-label="Name" />
  <AppButton intent="primary" type="submit">Speichern</AppButton>
  <AppIconButton icon="close" label="Dialog schließen" @click="emit('close')" />
</template>
```

| Task | Building block |
| --- | --- |
| Action with text | `AppButton` (`intent`: `neutral`, `primary`, `danger`) |
| Action as symbol only | `AppIconButton` (`icon`, `label`; `pressed` for toggles) |
| Single-line input | `AppTextField` (`v-model`, `type`, `invalid`) |
| Multi-line input | `AppTextarea` |
| Label of a field | `AppFieldLabel` (`for`) |
| Key hint | `AppKbd` |
| Setting that is immediately on or off | `AppSwitch` (`v-model`, slot `description`) |
| Symbol | `AppIcon` (names from `atoms/icons.ts`) |
| Selection from a list | `AppSelect` (also with free input via `editable`) |
| Date | `AppDatePicker` |
| Color | `ColorPicker` |
| Changes of a text file line by line | `DiffView` |
| Help, unsaved changes, save conflict | `AppDialog` via `store.state.dialog` |

Attributes and listeners that are not props (`disabled`, `aria-*`, `data-testid`, `@click`, `class`) go on the atoms to the native element.

## Add

1. **Choose the level** according to the two rules above.
2. **Create the file:** `src/renderer/design-system/<level>/<Name>.vue`. Shared building blocks are called `App…`.
3. **Describe:** First line `<!-- @component What the component is and when to use it. -->`. Document props, events, slots and `defineExpose` with `/** … */`; these texts end up in the manifest and in Storybook.
4. **Type variants:** Appearance variants as a `cva` table in `<name>.variants.ts` next to it; the type of the prop comes from the table (see `atoms/button.variants.ts`).
5. **Use tokens:** no fixed colors, spacing or heights. If a value is missing, it is added in `tokens.css` (light and dark).
6. **Register:** export in `index.ts`.
7. **Write the story:** `<Name>.stories.ts` next to it, title `<Level>/<Name>`, one export each for the important states (default, disabled, error, empty). Organisms get their store via `withWhiteboard()` from `storybook/with-whiteboard.ts`.
8. **Generate the manifest:** `npm run design-system:manifest`, check in the result.
9. **Check:** `npx vitest run --config vitest.config.ts tests/unit/renderer/design-system.spec.ts`, `npm run typecheck`, `npm run build:storybook`; view the story in light and dark.

## What is checked

`tests/unit/renderer/design-system.spec.ts` runs with the unit tests and in the CI:

- Every `.vue` file of the renderer lies in exactly one level; outside there is only `App.vue`.
- `index.ts` names every component and nothing that does not exist.
- Every component has its `@component` description.
- No imports into a higher level; atoms and molecules without store.
- Every atom, molecule, template and page is visible in Storybook. For organisms there is a list of the still missing ones, which may only get shorter.
- `manifest.md` corresponds to the code.
- No native `<select>` or `<datalist>`.
- The number of hand-written `sd-btn`, `sd-icon-btn`, `sd-input` and `sd-textarea` elements outside the atoms is fixed and may only decrease. Whoever switches a location to an atom lowers the number in the test.

## Status and open points

- 51 text buttons use `AppButton`. The legacy stock (15 text buttons, 34 icon buttons, 7 input fields) is switched when the respective component is next touched.
- Twelve organisms still have no story (list in the test), because they need a document state that cannot be produced with a single call.
- Buttons in menus and bars with their own design (`role="menuitem"`, tool buttons) are deliberately not `AppButton`; they belong to their organism.
