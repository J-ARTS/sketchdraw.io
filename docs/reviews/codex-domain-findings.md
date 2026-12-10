# Independent domain review — repair order

Issues #9/#15, follow-up bugs #18–#21. Local base 17.10.2026; Node 22.16 / Vitest 5.0.5. The Antigravity domain first run is complete. No src changes by the reviewer.

- 18 original acceptance tests passed; config/test typecheck passed.
- #18: Own connector rotation is missing in the world-to-local anchor conversion. `tests/unit/geometry-acceptance.spec.ts` failed. The endpoint must stay on the visible world anchor during own rotation, movement and detachment.
- #19: replace can change the kind, history ignores the kind. Undo reports success without restoring anything.
- #20: Validation/commit allows JSON above 32 MiB; only serialization fails. The size budget must apply before a successful commit, including for controller start, undo/redo and the direct applyCommand/validateDocument entry points. Take canonical output with indentation and JSON escaping into account; no recursion loop validation→serialize→validation.
- #21: Revision 2**53 and increments above MAX_SAFE_INTEGER break the CAS. A safe non-negative integer and overflow protection before any mutation or history change are required; semantic no-ops do not increment and remain allowed at the limit.

`tests/unit/domain-review.spec.ts` contained three reproduced failures; root added a MAX_SAFE_INTEGER commit/undo/redo regression case. Do not weaken these independent tests. The initial verified hashes are in the GitHub review; the repair keeps its own state.

Check commands after the repair: `npx vitest run tests/unit/domain.spec.ts tests/unit/domain-review.spec.ts tests/unit/geometry-acceptance.spec.ts tests/unit/domain/`; `npm run typecheck:config`. The shell run is performed by Codex.
