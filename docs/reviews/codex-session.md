# Shared DocumentAuthority — implementation and check evidence

Status: 17.10.2026. Issues [#13](https://github.com/J-ARTS/de.sketchdraw.io/issues/13), [#14](https://github.com/J-ARTS/de.sketchdraw.io/issues/14), architecture [#6](https://github.com/J-ARTS/de.sketchdraw.io/issues/6). Implementation: real internal **Codex** subagent `domain_review`, after explicit Root delegation and user approval for the takeover; no Claude Code/Antigravity contribution. Changes are local, not yet integrated/committed. Root coordinates GitHub status and independent acceptance.

## Result and public API

`src/session/index.ts` exports the unchanged shared contract from §2/§8 of `docs/contracts-p2p.md`: `createDocumentAuthority`, `SessionAccessError` and the gateway/source/binding/commit/lifecycle types. Only the supplement PP-01 approved by Root was additionally added to the contract: `peerSessionId` on peer bindings and `finalizePeerSession(peerSessionId)`.

- One authority takes over exactly one existing domain controller exclusively and creates the epoch by means of Web Crypto. The same controller cannot be taken over again. There is no direct write export and no dependency on Vue, Electron, MCP or collaboration.
- Immutable bindings hold actor, source, grant and generation. Synchronous guards check reads, history, notifications, result queries and writes. Promise, throw, faulty and reentrant guards are refused.
- The FIFO queue registers IDs before the first asynchronous processing. Canonical JSON and SHA-256 distinguish identical repetitions from changed payloads. One pending item per actor also applies across that actor's human/code/import bindings. Accepted domain rejections and no-ops consume their sequence. Evicted journal results remain blocked against repetition via the high-water mark.
- Directly before dispatch/undo/redo, grant, authority, gate and CAS are checked again synchronously. The real domain history remains actor-related. Source and commit listeners receive copies; journal completion takes place before notification, listener errors are isolated, reentrant writes are queued at the back.
- Controller bypass leads to a permanent `AUTHORITY_DIVERGED` stop without invented commit metadata. If the own linearized outcome cannot thereby be determined as trustworthy, it reads `outcome-unknown`; a commit that may already have happened is not presented as rolled back.
- Revoke and transition lock already synchronously. Entries not yet linearized are terminalized; barriers wait for no remote ACKs. Token identity, revision, epoch and draft generation handed over by the store secure asynchronous dialog continuations. Close/replace silence the authority permanently; revoke completion still permits authorized local bindings.
- Finalization of completely revoked peer groups removes exclusively their retention budgets. Old gateway/source objects and the completed session ID remain locked. Local bindings, history and revision remain. Repeated revocation stays idempotent even after finalization.

Canonicalization accepts pure JSON data only, no accessors, functions, cycles or non-finite numbers; it limits UTF-8 payloads to 40 MiB. The contract limits the queue to 64 entries, local pending entries to 32, retention to 1,024 small results or 4 MiB, and binding counts to the defined limits. Already revoked but still hashing payloads keep their byte reservation until local completion: fast revocation must not circumvent the memory budget. These byte budgets are not an overall RAM guarantee; large productive documents and domain history still need load tests.

## Checks

Environment: macOS, Node 22.16.0, Vitest 5.0.5, TypeScript 6.0.3. Last targeted repetition on 17.10.2026, 16:02:43 local tool time.

| Check | Result |
| --- | --- |
| `npx vitest run tests/unit/session/authority.spec.ts` | **19/19 passed** with a real domain controller |
| `npx tsc -p tsconfig.node.json --noEmit` | **Passed** |
| `npx tsc --ignoreConfig --noEmit --target ES2022 --module ESNext --moduleResolution bundler --lib ES2023,DOM --strict --noUnusedLocals --noUnusedParameters --noUncheckedIndexedAccess --skipLibCheck src/session/index.ts` | **Passed**, isolated session/domain import tree |
| Check of session imports | **Passed**, no Node/MCP/collaboration/Vue/Electron imports |
| Complete `tsc -p tsconfig.app.json` at 15:58 | **Failed** in the concurrently edited interop and renderer state: `src/interop/xml.ts` diagnostic array form and `src/renderer/state/whiteboard.ts` type error; no session errors. The respective implementer/Root repeats after integration. |
| Browser/Electron/MCP/P2P overall acceptance | **Not run**: separate integration scope; the authority alone is not a passed product or network test |

The 19 cases check pending/terminal deduplication, payload deviation and detachment, sequence gaps, no-op, CAS conflict, grant generation before commit, synchronous revoke, cross-source human history, foreign actor changes, undo/redo CAS and history conflicts, atomic invalid commands, subscriber isolation and reentrant queue, one pending operation per actor, barrier/cancel/stale tokens, close/replace, direct and reentrant controller bypass, faulty guards, peer group release with 32 old and 32 new scopes, binding limits, input/byte limits, proxy reentrancy, read rights during subscriber delivery and high-water mark after journal eviction.

## Handover

The renderer implementer `dependency_review` received the composition and the concrete API directly. The store continues to hold `savedRevision`, dirty state and drafts; every pointer/text/IME/code change synchronously increases its draft generation. After every asynchronous dialog/save continuation, `isCurrent(barrier, current generation)` is required. The session authority cannot recognize an unreported UI draft.

Root checks the implementation independently, merges the results and updates tickets/ledger/graph. Afterward MCP, collaboration and renderer are integrated against the same authority. No domain/renderer/collaboration/MCP/root configuration files were changed and no GitHub/graph write operations were carried out by this subagent.

## Checked file states

SHA-256 of the finally checked local state:

| File | SHA-256 |
| --- | --- |
| `src/session/authority.ts` | `9811f336b4dcf3069aa7b385818ff90924cbe889f3d916036f2512dbebb5dd99` |
| `src/session/errors.ts` | `62eed4a9d10b076ebc4541404db57e535e7622a44275590910a9465c6bbb8f63` |
| `src/session/index.ts` | `f58ef4ef3b49202bce249d7e41d35944dcfbcf9a53ec74a427f9578c02b513ce` |
| `src/session/types.ts` | `398a4b8adf7d5e3bf8da9b395b46e3e963439cc17a5bcab446d882f90bd99fdb` |
| `src/session/validation.ts` | `98b72fa4f253b1a1708ec28580b5830619930740c53e3d459f4a2726abd566cc` |
| `tests/unit/session/authority.spec.ts` | `b5339cea273c922e498100f3caa9f57c8f176763fda4b875ab02296b32c54180` |
| `docs/contracts-p2p.md` | `d262b9cff5d312a9c47f6a90a921bb634a24708c8ee422f81caddfc2e6148acb` |
| `src/domain/controller.ts` | `7b15a3d2e63c365a91f8cf92041ac8e5ee6135c923f9c03d5e925051eb21b09b` |
