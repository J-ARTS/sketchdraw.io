# Final limited Fable follow-up review: plugins — 13.11.2026

Unchanged original report; actual model `claude-fable-5-2`, `high`, read-only, only targeted current source excerpts. The conditional P2 question is resolved in the audit report on the basis of `adoptActiveProfile`.

---

**Result: Both reported regressions are fixed; a conditional P2 remains open in correction 2 because the excerpt does not prove the profile check.** No separate test run, only the one file read (graphify deliberately not run despite the hook hint, as instructed).

**1. `credentialRemoteUrl`: fixed, no P1/P2.**
- `plugin-service.ts:142` now only checks the historical value as bounded text.
- `:553` normalizes the automatically detected URL inside the `try`; an unsafe binding is dropped.
- `:138–139` and `:535–536` remain strict.
- The test `:517–538` covers a real `user@host` remote, restart and the historical file.

**2. Preflight in the queue: fixed.**
- `:530–532` enqueues the preflight and writes the queue forward.
- The gate test `:493–515` distinguishes clearly: without the fix, the preflight would read the old bytes and block.

**Conditional P2 (profile switch):**
- `profileId` is captured in `:527`, but never compared before `:559`; `:533` and `:554` only check `projectGeneration`.
- After the awaits, `:537–540` and `:557` read `this.config`.
- If a profile switch does not increase `projectGeneration`, the token and `credentialRemoteUrl` or the Atlassian block of the newly active profile end up under the old `profileId`.
- The separate double check in `:559` suggests that both values are independent; `assertGeneration` and `activateProfile` are not part of the excerpt.
- Remedy: after `:533` and `:554`, abort if `profileId !== this.activeProfileId`, or build the configuration from the profile by its ID.
- If `assertGeneration` already covers profile switches, no P1/P2 remains here.

**3. Renderer `runProfileChange` (`whiteboard.ts:143–146`): no obvious error, no P1/P2.**
- P3: the stale error path in `:153` does not reload the settings.
