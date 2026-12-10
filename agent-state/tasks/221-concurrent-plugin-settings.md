# Concurrent plugin settings changes can overwrite independent values

Issue: https://github.com/J-ARTS/de.sketchdraw.io/issues/221

Status: planned, open. Recorded by root as a pre-existing finding after a duplicate search. Source: the actual Fable report `docs/reviews/210-confluence-auto-sync/full-fable-review/fable-correction.md`, section "remaining gaps".

Two independent settings operations can write from the same old configuration snapshot and overwrite values of the other operation. So far this is a static observation, not an independent reproduction or a successful fix. B1 now protects the live-link progress, but it does not replace a complete atomic contract for all settings values.

Next step: an isolated concurrency reproduction; then define atomic partial changes or the serialized contract together and run the matching regression. Not part of the six completed corrections; no product change, release or closure through this evidence management.
