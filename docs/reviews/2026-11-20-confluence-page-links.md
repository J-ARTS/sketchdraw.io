# Confluence target page per diagram page (#240): review and decisions

Ticket: #240, building on #210. Tool: Claude Code (cloud session), model Claude Fable 5.2. Measured values for time, tokens and cost are not available.

## Decisions

| Question | Decision | Reason |
| --- | --- | --- |
| Where does the link live? | Still in the profile, in a new field `confluencePageLinks` (key: file + diagram page). | Diagrams never carry a link (#210). A separate field keeps the profile file readable for v0.1.6; there exactly one entry per file applies in `confluenceLinks`. |
| What belongs to a page link on the Confluence page? | Exactly the attachment of this diagram page (`sketchdraw-<Diagramm>-<Seite>.png`). | With the diagram prefix, publishing one page would remove the images of other pages of the same diagram as "surplus" as soon as two pages use the same Confluence page. |
| One transfer for all pages or one per page? | One per linked page, with exactly one image. | Each page has its own target, its own state (`published`, `pending`) and its own status. The existing state machine is instantiated once per page instead of being extended. |
| Existing diagram link | Is automatically converted on opening into one link per page to the same Confluence page; the known state of each attachment moves along. | Behavior stays the same, nothing is uploaded again and the Confluence page is not changed. Two models side by side would have removed each other's images on the same Confluence page. |
| Interface | Entry in the page menu, own dialog; the plugin settings show only the overview. | Owner's requirement: determine per page, not globally in the plugin settings. |

## Concerns

1. **Every change to a link aborts all running transfers.** `revokeAuthority()` still applies to the whole profile. Failure case: page 1 is transferring, the user links page 2. Impact: the transfer of page 1 ends with "abgebrochen" (cancelled) and is repeated by the store after a few seconds; nothing is lost, but there is an additional read access. Alternative: authority per link — a larger intervention in the security model of #210, deliberately not touched here.
2. **Detached links and deleted pages do not clean up Confluence.** The image remains on the Confluence page and becomes outdated. Previously the diagram link automatically removed images of deleted pages. Alternative: when detaching, offer to remove the image; for deleted pages this is delicate because of "Rückgängig" (undo). Open.
3. **New pages are not linked.** Previously every new page automatically appeared on the Confluence page; now it is a decision per page. Intended, but a behavior change for converted diagrams.
4. **The heading in the image depends on the page count.** If a second page is added to a one-page diagram, the image of the first changes (title · page name) and is transferred again. Not an error, but a transfer without change to the page itself.
5. **Backward compatibility has a gap.** v0.1.6 reads the file and leaves the new field in place for most write operations; however "Jira speichern" (save Jira) rebuilds the Atlassian section there and loses the page links.
6. **Shared contract.** `PluginBridge.setConfluenceLiveLink` takes additional fields, `convertConfluenceLiveLink` and `PluginSettingsSnapshot.confluencePageLinks` are new; `publishConfluenceLive` knows `diagramPageId`. All additive. #209 and #217 run in parallel in the same service — when merging, pay attention to `updateLiveLinks` and `assertLiveJob`.
7. **Electron test only in CI.** `tests/electron/confluence-live.spec.ts` does not run in the cloud environment (Chromium sandbox as root); it has been rewritten for two page links and will only be executed in CI.
