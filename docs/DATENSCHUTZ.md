# Privacy policy for Sketchdraw

Status: 24 November 2026. Applies to Sketchdraw 0.1.10 and later. The English version is in [PRIVACY.md](PRIVACY.md); in case of discrepancies, the German-language version of this policy applies to users in Germany.

This policy describes which personal data Sketchdraw (the desktop app for Windows, macOS and Linux as well as the session relay) processes. It is based on the source code of this repository.

## Summary

- Sketchdraw has **no user accounts**, **no advertising** and **no analytics, telemetry or crash reporting feature**. The publisher does not receive your documents.
- Your documents and settings are **on your device**.
- The app opens network connections **only** for: the **update check**, **collaboration sessions** that you start or join, **plugins** (Jira, Azure Boards, Confluence, Git) that you set up yourself, and **web embeds** that a document contains.
- Collaboration data is **end-to-end encrypted**. The network operators and helper peers involved see technical connection data (such as IP addresses), not your drawing.

## Controller

Jeremy Teichmann (J-ARTS) publishes Sketchdraw and is the controller for the data processing described here that the publisher carries out itself (the relay in section 3 and the repository on GitHub). Contact: via the [issues of the repository](https://github.com/J-ARTS/de.sketchdraw.io/issues) or the profile [J-ARTS](https://github.com/J-ARTS).

## 1. Data on your device

| What | Where | Content |
| --- | --- | --- |
| Documents | Files you save, and a recovery cache in the app's browser storage (IndexedDB) | Your diagrams and their history |
| Settings | App browser storage (`localStorage`) | Preferences, tool defaults, custom components, the display name for sessions, the chosen connection path and the relay address |
| Plugin settings | `plugins.json` in the app's data folder | Server addresses and user names of your plugins. **Access tokens and passwords are encrypted with the operating system's secure storage** (Electron `safeStorage`); if it is not available, the app does not store them. |
| Update settings | `updates.json` in the app's data folder | Whether the automatic check is on, and a dismissed version |

This data leaves your device only if you share a document, join a session or use a plugin. You delete it by deleting the files, emptying the app's data folder and uninstalling the app.

## 2. Update check

By default the app asks GitHub for the latest version **15 seconds after startup and then every six hours** (`https://api.github.com/repos/J-ARTS/de.sketchdraw.io/releases/latest`). The request contains the name and version of the app (`Sketchdraw/<version>`) and, like any internet request, your IP address. If you install an update, the app downloads the installer from `github.com` and checks its size and SHA-256. The automatic check can be switched off in the app's settings. GitHub processes the requests under its own [privacy statement](https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement); the publisher sees only the aggregated download figures that GitHub shows to repository owners.

## 3. Collaboration sessions

Connections are opened only when you **start a session or join one**. A session link contains the keys and the address of the room; anyone who knows **the link and the PIN** can join – share both with care. Content, PIN and keys are end-to-end encrypted between the participants. The other participants see: your **display name**, your **cursor and selection**, and the document.

How the devices reach each other depends on the path the host chooses:

- **Direct path (peer-to-peer):** The devices connect directly via the HyperDHT network. The participants learn **each other's IP addresses**. To find each other, the app contacts the public HyperDHT bootstrap nodes (`node1.hyperdht.org`, `node2.hyperdht.org`, `node3.hyperdht.org`) and further nodes of the DHT. These see IP addresses and that a search for a topic (a hash, not the document) took place.
- **Voluntary helper peers:** During a session, if no direct path exists, your device can **forward encrypted data records for other participants**; likewise, helpers of other participants can work for you. A helper sees IP addresses, times and data volumes, never content, PIN or keys.
- **Path via the Cloudflare relay:** All devices connect to a relay (a Cloudflare Worker) that forwards the encrypted data records. The app ships with the address of the relay operated by the publisher (`sketchdraw-relay.jeremy-teichman74.workers.dev`); you can enter a different relay or operate your own (`relay/` in the repository). The relay sees **IP addresses, connection times, the session topic (a hash of the host's public key) and data volumes**. It stores nothing: the room lives in memory and disappears when the last connection ends. The relay writes no logs; Cloudflare's observability features are switched off. As the platform operator, Cloudflare processes the connections technically under its own [privacy policy](https://www.cloudflare.com/de-de/privacypolicy/).

You choose the path per session. The legal basis for processing IP addresses to establish the connection is the performance of the function you request (Art. 6(1)(b) GDPR (DSGVO)) and, for operating the relay, the publisher's legitimate interest in a working service (Art. 6(1)(f) GDPR (DSGVO)).

## 4. Plugins

Plugins for **Jira, Azure Boards (Azure DevOps), Confluence and Git remotes** connect to the servers whose addresses and credentials **you** enter. The app sends requests only to these servers, with the stored credentials, and shows or writes back what you request (for example tickets or wiki pages). The operators of these services process the data under their own privacy terms. Nothing runs via a server of the publisher. Credentials are encrypted as described in section 1.

## 5. Embedded web pages

A document can contain a **web embed**, a live preview of a web page (an `iframe`). The page is loaded **as soon as the document with the embed is displayed**, even if the document comes from someone else; the app sends no referrer. The operator of the page sees your **IP address** and the usual technical data of the browser engine and can set cookies in the embed. Otherwise the app does not load web pages on its own. If a page should not be contacted, remove the embed before you open the document, or do not open documents from sources you do not trust. The privacy policy of the operator applies to the embedded page.

## 6. Agent access (MCP)

Sketchdraw offers a **local** connection for AI agents (for example Claude Code, OpenAI Codex or Google Antigravity) that you run on the same computer. An agent you connect can read and change the open document. Sketchdraw sends nothing to the provider of the agent; what the agent does with the data is governed by that provider's terms and your settings there. Documents from the browser or from session guests do not receive this access.

## 7. What the publisher does not do

No advertising, no tracking, no profiling, no sale of data. No cookies. Fonts, icons and the diagram renderer are shipped with the app and not loaded from the internet; images are not loaded from other sites. Web pages are contacted only for embeds (section 5), plugins (section 4) and the update check (section 2). The repository and its downloads are hosted by GitHub.

## 8. Your rights

If the publisher processes personal data about you (in practice: IP addresses at the relay), you have the right to **access, rectification, erasure, restriction of processing, data portability** and **objection**, as well as the right to lodge a complaint with a data protection supervisory authority, for example the one at your place of residence. Because the relay stores nothing and keeps no logs, the publisher can generally not attribute a connection to a person afterwards. Send requests to the contact in the section "Controller".

## 9. Children

Sketchdraw is a professional tool and is not directed at children.

## 10. Changes

If the app changes what it sends over the network, this policy is adjusted in the same release. The history is in the Git history of the repository.
