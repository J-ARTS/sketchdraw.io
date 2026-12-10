# Third-party architecture icons

Sketchdraw includes the official architecture icon libraries of AWS, Microsoft Azure, Google Cloud, and Kubernetes for offline use, plus a small starter set kept for existing documents and agent integrations. The source SVG geometry and colors are preserved. Editor metadata and unsupported XML attributes are removed so the files can pass the application’s strict, script-free SVG parser. The icon files remain subject to their publishers’ terms and trademarks; the project’s PolyForm Noncommercial license does not replace those terms.

Retrieved on 2026-10-18.

## Amazon Web Services

- Source: [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/)
- Package: `Architecture-Service-Icons_07312026`, 32 px SVG variants
- Included services: Amazon EC2, AWS Lambda, Amazon S3, Amazon RDS, Amazon DynamoDB, Amazon API Gateway, Amazon SQS, and Amazon EKS
- Usage: AWS publishes the package for architecture diagrams, training material, and technical documentation. The AWS architecture icon terms and AWS trademark guidelines apply.

## Microsoft Azure

- Source: [Azure architecture icons](https://learn.microsoft.com/azure/architecture/icons/)
- Package: `Azure_Public_Service_Icons_V24`
- Included services: Virtual Machines, Function Apps, Storage Accounts, SQL Database, Azure Cosmos DB, Virtual Networks, Key Vaults, and Kubernetes Services
- Usage: Microsoft permits these icons in architecture diagrams, training materials, and documentation. Do not crop, flip, rotate, distort, or alter the icons; Microsoft’s terms of use and trademark guidelines apply.

## Google Cloud

- Source: [Google Cloud product icons](https://cloud.google.com/icons)
- Package: current official Google Cloud product icon SVG archive at retrieval time
- Included services: Compute Engine, Cloud Run, Cloud Storage, Cloud SQL, BigQuery, Google Kubernetes Engine, Vertex AI, and Apigee
- Usage: Google’s brand resource and trademark rules apply. The icons identify Google Cloud products and are stored without geometric or color changes.

## Kubernetes

- Source: [Kubernetes community icons](https://github.com/kubernetes/community/tree/master/icons)
- Included resources: Pod, Deployment, Service, Ingress, ConfigMap, Secret, Persistent Volume, and Node
- License: [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0) or [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/), as stated by the icon directory README
- Trademark: The Kubernetes name and logo are governed by the [CNCF trademark guidelines](https://www.linuxfoundation.org/legal/trademark-usage).

## Full libraries (since 2026-10-18, #92)

The library panel offers the complete packages, reduced and validated by `scripts/import-official-icons.mjs` (run with `npm run icons:import -- --aws <dir> --azure <dir> --gcp <dir> --gcp-core <dir> --kubernetes <dir>`):

| Provider | Package | Icons |
| --- | --- | --- |
| AWS | `Icon-package_07312026` (service icons 64 px, resource icons 48 px light, group icons 32 px) | 784 |
| Microsoft Azure | `Azure_Public_Service_Icons_V24` | 713 |
| Google Cloud | `google-cloud-legacy-icons` (product icons) and `core-products-icons` (512 px color) | 235 |
| Kubernetes | `kubernetes/community` `icons/svg/*/labeled` | 39 |

The import keeps geometry and colors. It only removes what the strict parser rejects and does not draw anyway (titles, metadata, editor namespaces, clip paths, `<defs>` children other than gradients), converts CSS classes, inline styles, named and `rgb()` colors and `px` units into equivalent attributes, prefixes gradient ids that start with a digit, and applies SVG defaults for missing gradient stop attributes. Icons that would still fail validation are skipped and reported. The generated data lives in `src/catalog/official/*.json`, one component set per provider category, loaded on demand by the renderer.

## Implementation

The curated SVG strings are stored in `src/catalog/official-icons.ts`. `src/catalog/icon.ts` parses them into an allowlisted element tree and rejects scripts, event handlers, remote resources, external paint references, unsafe namespaces, and malformed geometry before any icon reaches the renderer or export path.

## Lucide Icons (since 2026-11-18, #227)

Under "Lucide Icons", the shape library offers all icons of [Lucide](https://github.com/lucide-icons/lucide), organised by Lucide's categories.

| Package | Version | Icons | License | Retrieved |
| --- | --- | --- | --- | --- |
| `lucide-static` (npm), categories and search keywords from the `lucide-icons/lucide` repository at the same version tag | 1.75.0 | 2091 in 41 categories | ISC; the icons that Lucide lists as derived from Feather are MIT | 2026-11-18 |

- Import: `npm run icons:import:lucide -- --package <unpacked lucide-static> --repo <checkout of lucide-icons/lucide>` (`scripts/import-lucide-icons.mjs`). Result: `src/catalog/lucide/lucide.json` and `manifest.json`.
- Every icon is reassembled from its drawing elements (geometry unchanged, arc flags written out) and checked with `validateSafeIconSvg`. The lines use `currentColor` and follow the element's line colour.
- The license text is unchanged in `src/catalog/lucide/LICENSE` and in the "Third-Party Notices" section of `NOTICE`, which ships with the installer.
- Lucide includes no brand logos (`BRAND_LOGOS_STATEMENT.md` in the repository); no additional trademark terms therefore apply.

## Plugin logos (Git, Jira)

The tiles in the plugin settings show the manufacturers' unmodified files from `src/renderer/assets/plugin-logos/` on a white surface (#165). Without a file, a tile shows the initial letter.

| Plugin | File | Source | Terms | Retrieved |
| --- | --- | --- | --- | --- |
| Git | `git.svg` (SHA-256 `1080a5430edb6278…`) | https://git-scm.com/images/logos/downloads/Git-Icon-1788C.svg, named on https://git-scm.com/community/logos | "Git Logo by Jason Long is licensed under the Creative Commons Attribution 3.0 Unported License." (https://creativecommons.org/licenses/by/3.0/) – attribution required | 12 November 2026 |
| Jira | `jira.svg` (SHA-256 `ad20a13973de9ff9…`) | Provided by the project owner on 12 November 2026 as `Jira_icon.svg` | Trademark of Atlassian; no open license. According to https://www.atlassian.com/legal/trademark (retrieved 12 November 2026), authorised partners may use the logos unmodified to indicate compatibility; "All other usages of the Atlassian logos require the written approval of Atlassian." No such approval is documented here | 12 November 2026 |

Both files are included unmodified. The attribution for the Git logo and the trademark notice are also in the "Third-Party Notices" section of `NOTICE`, which ships with the installer. Git and the Git logo are trademarks of the Software Freedom Conservancy; Jira and Atlassian are trademarks of Atlassian. Sketchdraw is not affiliated with any of the manufacturers.

## Agent logos (Settings → AI agents)

The rows under "AI agents" show one white tile per agent, like the plugin settings (#325). A file named after the agent's identifier in `src/renderer/assets/agent-logos/` appears unmodified in the tile; without a file, the initial letter is shown. **As of 10 December 2026 no file is present there**: the logos are third-party trademarks and are only added once the project owner has approved them.

Manufacturer sources checked (retrieved 10 December 2026, nothing downloaded):

| Agent | File | Manufacturer source | Terms |
| --- | --- | --- | --- |
| Claude Code | `claude.svg` | No individual logo file found at the manufacturer; press kit at https://www.anthropic.com/press-kit (ZIP, about 26 MB, contents not checked) | https://www.anthropic.com/legal/trademark-guidelines: use only as Anthropic expressly permits, unmodified. No approval is documented |
| Codex | `codex.svg` | No Codex logo file found at the manufacturer; https://openai.com/brand/ lists only the OpenAI logo | https://openai.com/brand/: no logo use without permission. No approval is documented |
| Antigravity | `antigravity.svg` | https://antigravity.google/press/ → `assets/image/brand/antigravity-icon__full-color.svg` (5,301 bytes) | The press page states no terms of use; trademark of Google |
| OpenCode | `opencode.svg` | https://opencode.ai/brand → `brand/files/opencode-logo-light-square.svg` (631 bytes) | "OpenCode and the OpenCode logo are trademarks of Anomaly." Integrations may show the mark unmodified and without implying endorsement |
| Hermes | `hermes.svg` | https://github.com/NousResearch/hermes-agent/tree/main/assets → `icon-master.svg` (116,350 bytes) | Repository under MIT; no separate trademark policy found |

When a file is added, its SHA-256, exact source and retrieval date go into this table, as with the plugin logos, and the trademark notice goes into `NOTICE`.
