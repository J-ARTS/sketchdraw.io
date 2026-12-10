# ADR 0001 — Canonical document and shared S1 contracts

Status: decided for S1 on 17.10.2026, still to be implemented and verified. Ticket #6, implementation #8/#9/#10. Source: Antigravity review AG-01/02/03/05/06/09/10 and Codex research.

A validated `SketchDocument` remains the shared persistent representation. Canvas, code, agents and peers change it via atomic commands and a revision-checked controller. UI panels, pointer previews and invalid code drafts are separate, short-lived states. The API and error cases are binding as defined in `docs/contracts.md` and `src/domain/types.ts` v2.

JSON-transferable patches must be able to explicitly delete optional fields. Therefore `null` means deletion; styles and metadata are merged field by field. World coordinates avoid ambiguous container transformations. Containers move descendants exactly once and, initially, do not scale or rotate them. Connectors keep their visible geometry when they are detached.

A revision is a successful command or batch. Undo is a new, checked change by the respective actor; it does not restore an outdated overall state. Foreign follow-up changes are preserved or lead to an explainable history conflict. This conservative conflict handling is preferable to silent data loss.

File paths exist exclusively in the Electron main process. The renderer uses opaque handles, expected file versions and structured results. Atomic rename prevents half-written files; external conflicts are detected by version comparison, without claiming a platform-independent atomic filesystem CAS.

Consequences: all implementing agents use the same types and exports. Changes to the design require a shared alignment. The decisions only count as proven once the unit, UI and persistence error cases described in `docs/contracts.md` have been executed.
