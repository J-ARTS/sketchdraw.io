# #149 — HyperDHT and encrypted relay fallback

- Issue: https://github.com/J-ARTS/de.sketchdraw.io/issues/149
- Starting state: `bd610f6`, branch `codex/149-hyperdht-relay`.
- Current status: local product acceptance passed; review / integration into the target branch pending. No release or public network evidence. The following interim states remain preserved as history.
- Execution: Claude Code CLI 2.1.185, `claude-sonnet-5-5`, `--effort high`; run/session `7fcd65b3-bd16-4c09-8731-18ec7a9f4487`. Model confirmed in the initial CLI event; no model fallback configured.
- Root/Codex: architecture, GitHub, independent review, overall check, ledger/Graphify.
- Read-only Codex subreview: `/root/hyperdht_architecture_review`, existing contracts/roles/build and security/test gaps; no parallel code changes.
- Claude scope: collaboration transport, necessary Electron IPC/build connection, URL/PIN interface, relay service, focused tests and implementation report.
- Limits: native HyperDHT direct connection plus actual encrypted WSS data fallback. The explicit relay requirement replaces the old relay-free target for this mode. Document authority, roles and Yjs remain. No invented public relay endpoint.
- Artifacts: `docs/reviews/claude-149-hyperdht-relay.md` (in preparation); run log locally `/tmp/sketchdraw-149-claude-run.jsonl`, assignment `/tmp/sketchdraw-149-claude-prompt.md`.
- Test plan: real local HyperDHT and WebSocket relay, bidirectional document sync, wrong PIN/manipulation/replay/viewer, direct timeout→relay, reconnect/abort/cleanup, payload/backpressure limits, typecheck/unit/UI/Electron/build. Real different NAT/proxy networks and Windows/Linux remain unconfirmed without a corresponding environment.
- Known adjacent gaps: #72 external Trystero network acceptance, #145 Graphify node protection. These tasks are not generally claimed as done.
- Next step: independently review the Claude changes, fix findings, publish test evidence and remaining limits in the issue.

## Review notes before acceptance

- Existing automatic viewer/MCP bug is tracked separately as #150.
- Codex pre-check: `bootstrapRoomDocument` must request again after a reconnect if the first sync request was lost (until now a permanent `requested`).
- Claude's preliminary draft names `adoptRoomDocument(..., { readOnly })`; that alone is not sufficient for MCP guest authority and write lock during reconnect. The final implementation is to be checked explicitly for this.
- Baseline: 9 files / 85 collaboration/session tests passed; no evidence for the new transport.

## User correction 11.11.2026 19:46

No own server/domain present; explicitly check decentralized discovery and decentralized relay. Root has, on the basis of official sources and two independent reviews, switched the implementation to native voluntary peer relays with HyperDHT discovery. WSS remains optional, no mandatory infrastructure. Decision: `docs/reviews/149-decentralized-relay-decision.md`.

Claude session unchanged, continuation with `claude-sonnet-5-5 --effort high`; current assignment `/tmp/sketchdraw-149-claude-decentralized.md`, log `/tmp/sketchdraw-149-claude-run5.jsonl`. Previous partial calls were explicitly interrupted for review/scope checkpoints; do not count them as fully successful runs. No changes discarded, no competing implementation edits.

Additional acceptance: real DHT discovery of helpers, three-peer payload relay without manual endpoint input, failover between two helpers, helper participation explicitly activated and limited. Residual findings R16 synchronous attach replay, R17 bootstrap same-identity reconnect/send after abort, R18 commit after connection loss are recorded in the live feedback.

### Community relay appendix and running review
The additional user appendix confirms voluntary community relaying, discovery and failover. Official API examples compared, HyperDHT #296/#300 still open. Architecture remains a limited shared end-to-end application relay via native DHT streams; optional WSS, no invented public infrastructure. Reviewers separately own hub/session, native/lifecycle and store/UI/MCP. R20–R27 handed over to the running Claude session as concrete local findings; details in `docs/reviews/codex-149-validation.md`. #150 now in progress: https://github.com/J-ARTS/de.sketchdraw.io/issues/150#issuecomment-6804558821 . No integration or closure claim.

## Claude limit and confirmed substitution

Segment 6 ends with API 429 / is_error=true: "session limit", reset 00:40 Europe/Berlin. No successful completion despite CLI subtype success. According to the existing substitution approval in AGENTS.md dated 17.10.2026, Codex takes over the open implementation fixes, UI and tests. Actual roles kept separate: previous code Claude CLI Sonnet 5.5/high; following changes Codex. Separate areas of ownership before start: native/lifecycle plus tests; hub/ChannelSocket/PeerRelayHosts plus tests; guest store/CRDT/UI plus tests; root session integration/multi-peer acceptance/tracking. No further Claude call before reset and no circumvention of the limit.

## Confirmed interim state after Codex acceptance

- State local/uncommitted; code on `codex/149-hyperdht-relay`. No release/integration claimed.
- R1–R31 including native firewall rejection, fragment budget and desktop completion order fixed; concrete evidence in `docs/reviews/codex-149-validation.md`.
- Full unit 692/692; 61 build lifecycle; typecheck/build; 6 existing Electron cases plus a new real 2-process native case; 7 HDHT UI cases passed after the last change. Real macOS arm64 package with sandbox/MCP and packed native add-ons/8 MiB transfer checked.
- Additional explicit user request: Fable 5.2/high sparring via Claude Code. Older CLI incompatible; already installed CLI 2.1.321 actually starts `claude-fable-5-2`, session 5db4e51b-d87f-4bd2-a71a-44ca84903e8c. Read-only; result still pending. Run/artifact in the ledger; not to be confused with Sonnet initial implementation.
- Next step: check Fable findings, necessary fixes + repeated affected tests, Graphify/traceability and integration. #72 external networks/scaling still open.

## Final handover after Fable sparring and image sync

- GitHub authoritative: #149, #150 and #151 open with `status: review`, local acceptance passed, integration pending. Confirmed comments: [#149](https://github.com/J-ARTS/de.sketchdraw.io/issues/149#issuecomment-6805630473), [#150](https://github.com/J-ARTS/de.sketchdraw.io/issues/150#issuecomment-6805631636), [#151](https://github.com/J-ARTS/de.sketchdraw.io/issues/151#issuecomment-6805632850). No ticket closure before integration.
- Actual review run `claude-149-fable-sparring-5db4e51b`: Claude Code 2.1.321, `claude-fable-5-2`, high, completed. 50 turns / 508.246 s, no Fable tests/edits. Original report and measured metrics under `docs/reviews/claude-149-fable-sparring.md` and `149-fable-metrics.json`. Earlier Sonnet run with limit remains separate.
- Codex run `codex-149-fallback-review-fixes`: five finding groups and R31 follow-up corrected; new large-transfer errors independently reproduced and fixed. Three subagents completed, no active competing edits. Only Root changed issue/ledger/graph status.
- New separate bounded Yjs transfer synchronizes large real PNGs and all supported document contents: shapes/freehand paths, pages, texts, notes, annotations, comments, tasks. Exact Yjs IDs preserved, shadow validation/document ID/roles protected. Viewers and interrupted guests remain locally read-only and without MCP.
- Final check: **751 unit, 10 UI, 7 Electron, 61 build lifecycle and 22 Python tests passed**; typecheck and build green. Actual new macOS arm64 directory package/sandbox/MCP as well as 8 MiB native probe from app.asar passed. All source/package hashes and commands in `docs/reviews/149-local-validation.json`, history/failed runs in `codex-149-validation.md`.
- Two earlier UI abort expectations proved unsuitable for recoverable socket errors; only tests corrected, actual interruption/write protection/redelivery/reverse direction demonstrated. Final complete UI suite ten cases green.
- Open follow-up work: #152 backoff/eligibility/forwarding check for helper search planned; #72 real NAT/CGNAT/proxy/scaling acceptance open. No public helper fleet proven. Windows/Linux/signing/installer/release of this revision not checked.
- Graphify: last code update refused by node protection (5,801 new / 6,036 existing), #145 updated with repro; not forced. Ledger/traceability projection regenerated and checked separately, no fresh complete code graph claimed.
- Next concrete step: integrate local state of `codex/149-hyperdht-relay` on the basis of `bd610f6`; run CI/platform checks and release separately. Before continuing, reconcile current issues and source/package hashes. Do not take over files from foreign `.claude/`/`.idea/` changes.

## Main integration (2026-11-11)

User-authorized commit, fast-forward merge and push completed at `bdfbb20`. Initial CI: Linux product checks/package passed; direct P2P product-UI test still used controls hidden by the new layout. Test-only selector correction independently reproduced and verified: all 3 native P2P tests passed. Final CI pending after correction; tickets remain review. Durable evidence: `docs/reviews/149-153-main-integration.json`. No release published. Earlier local-only entries are historical.
