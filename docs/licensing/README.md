# Licensing of Sketchdraw

Sketchdraw is licensed under the **Apache License, Version 2.0** (SPDX identifier `Apache-2.0`), except where individual components are marked otherwise. The English text in [LICENSE](../../LICENSE) is authoritative; this page only summarizes it. `LICENSE` contains the unchanged license text. The copyright notice and the notices on bundled third-party works are in [NOTICE](../../NOTICE).

Sketchdraw is therefore **open source**: the Apache License 2.0 is recognized by the Open Source Initiative. For this reason `package.json` states `Apache-2.0`.

The copyright holder and licensor is Jeremy Teichmann (J-ARTS).

## What is permitted

- **Use:** Use Sketchdraw free of charge — privately, at work and commercially.
- **Your own content:** Diagrams, documents and exports belong to those who create them and may be used freely.
- **Read, modify, derive:** Read the source code, build from it, modify it and create derivative works, including as part of your own products.
- **Redistribute and sell:** Pass on copies, modifications and derivative works, free of charge or for a fee, including as a hosted service, and also under other license terms for your own modifications. The license does not prohibit sale.
- **Patents:** Each contributor grants a patent license for their contributions (Section 3).

## What is required

Anyone who redistributes Sketchdraw or a derivative work (Section 4 of the license)

1. includes a copy of the license,
2. clearly marks modified files as changed,
3. retains all copyright, patent, trademark and attribution notices in the source code,
4. passes on the notices from the `NOTICE` file in a readable form.

## What the license does not grant

- **Trademarks:** No right to the name, trademarks and logo "Sketchdraw", except insofar as needed for the customary attribution of origin (Section 6). Anyone offering their own version needs their own name or permission for it.
- **Patent suits:** Anyone who brings a patent suit because of Sketchdraw loses the patent license from Section 3.
- **Warranty and liability:** The software is provided without warranty, and liability is excluded (Sections 7 and 8). Whether and to what extent this exclusion is effective under German law has not been checked.

## Contributions

Anyone who submits a contribution makes it available under the same terms according to Section 5 of the license, unless something else is expressly agreed.

## Limits to be aware of

- **Earlier versions and states:**
  - All versions published up to and including v0.1.6 were under the **PolyForm Noncommercial License 1.0.0**.
  - Versions **0.1.7 to 0.1.10** were under the **Sketchdraw End User License Agreement, Version 1.0** (20 November 2026).
  - The states of the repository from **24 November 2026 until the switch to the Apache License** carried the **Functional Source License, Version 1.1, ALv2 Future License** (`FSL-1.1-ALv2`). No release was published under it.
  - For copies of these versions and states, the terms under which they were published continue to apply.
  - The Apache License applies from **v0.1.11** and to every state of the repository whose `LICENSE` contains it.
- **Irrevocable:** The Apache License is unlimited in time and irrevocable. A state once published under it remains usable under it, even if later versions get other terms.
- **Not legal advice:** This summary does not replace a legal review.

## Third-party components and fonts

Third-party components retain their respective licenses; the Sketchdraw license does not replace these and does not restrict the rights arising from them. The notices on the bundled image material (Git logo, Jira icon, Lucide icons) are in [NOTICE](../../NOTICE), the origin of the icon sets in [THIRD_PARTY_ICONS.md](../../THIRD_PARTY_ICONS.md). The directly used collaboration packages and their pinned versions are listed in the [Third-party software notices](../../THIRD_PARTY_NOTICES.md). In particular, **Inter** and **JetBrains Mono** are provided under the **SIL Open Font License 1.1 (OFL-1.1)**. Both complete font licenses, including copyright notices, are in [public/FONT_LICENSES.txt](../../public/FONT_LICENSES.txt).

The fonts remain under the OFL. When they are passed on, the respective copyright notices and license terms must be retained. The OFL permits bundling with software under its terms; it does not automatically apply to documents created with the fonts. See the [official OFL text](https://openfontlicense.org/open-font-license-official-text/).

## Already built installers and future packages

The installers for **v0.1.1** were built from revision `c4bdfd6e38ac4f6db470ff7f8bf3f3788e78e1ee` and remain unchanged. The subsequent addition of a license file to the repository does not mean that the new file `LICENSE` is contained in already built installers. Version-specific license notes are kept separately in the release notes.

The [package configuration](../../electron-builder.json) explicitly includes `LICENSE` and `NOTICE` for future packages. This configuration change is not evidence of a newly built installer.

## Origin of the license text

- `LICENSE` is the unchanged standard text of the Apache License 2.0 from <http://www.apache.org/licenses/LICENSE-2.0> ([#315](https://github.com/J-ARTS/de.sketchdraw.io/issues/315)). Sketchdraw has no connection to the Apache Software Foundation.
- Until 20 November 2026, `LICENSE` contained the unchanged text of the [PolyForm Noncommercial License 1.0.0](https://polyformproject.org/licenses/noncommercial/1.0.0); thereafter, up to and including v0.1.10, the Sketchdraw End User License Agreement 1.0; from 24 November 2026 until the switch, the FSL-1.1-ALv2 (official text from <https://fsl.software>). All three are in the Git history.
