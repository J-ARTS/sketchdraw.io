# Mermaid examples

The flowchart and sequence diagram examples from https://mermaid.js.org/syntax/all-examples.html (Mermaid, MIT license), retrieved on 22.11.2026; the number in the file name is the position on the page. `tests/unit/renderer/mermaid-import.spec.ts` checks that each of them is imported as an editable diagram.

## `all/`: all 81 examples of the page

The page is generated from the package `@mermaid-js/examples` (MIT). `all/` contains the 81 examples from version 2.1.0 of this package, 34 diagram types, read as text from the package file (not executed). File name: diagram type, running number, title. The seven flowchart and sequence examples in it are the same as the ones above.

- `tests/unit/renderer/mermaid-image.spec.ts` checks that flowcharts and sequence diagrams become shapes and that every other type goes to Mermaid (#279).
- `tests/ui/mermaid-image.spec.ts` lets Mermaid draw all 74 remaining examples in the app.
