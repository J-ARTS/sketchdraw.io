# Tickets, agent runs and effort in Graphify

On [Issue #7](https://github.com/J-ARTS/de.sketchdraw.io/issues/7). GitHub remains the authoritative source for ticket status and handovers. `agent-state/work-ledger.json` is the local, explicitly maintained snapshot. The adapter does not synchronise GitHub or billing data automatically.

## Generate and query

Run in the repository directory with Python 3.9 or newer; the adapter requires only the standard library:

```sh
python3 tools/graphify-links.py
python3 tools/graphify-links.py --check
graphify query 'Run codex-graph-001' --context traceability --budget 4000
graphify path 'Ticket #7:' 'Tool codex-subagent'
graphify path 'Tool codex-subagent' 'Run codex-graph-001'
graphify path 'Ticket #7:' 'Ist-Aufwand codex-graph-001:'
```

The last query shows the direct assignment `Ticket → Run → observed effort`. In addition there is the connection `Ticket → Tool → Run → observed effort`. The direct ticket/run edge is required: a shared tool alone does not prove that each of its runs belongs to each neighbouring ticket.

Graphify 0.8.44 searches labels for `path`; a technical node ID passed in was resolved ambiguously in the local check. The labels above were checked successfully. The text output of `query` on an undirected graph may show the visit direction instead of the stored edge direction. For directed statements use the `source`/`target` values in JSON or the arrows of `path`.

Generated files:

| File | Content |
| --- | --- |
| `graphify-out/graph.json` | Existing graph plus current traceability projection; default file for Graphify |
| `graphify-out/traceability.json` | Standalone traceability graph, also queryable with `--graph` |
| `graphify-out/effort-summary.json` | Separate plan values and conservative totals with measurement coverage |

`--ledger PATH` and `--graph PATH` allow other inputs/targets. The two by-products are stored next to the chosen graph file. With identical inputs the content is byte-identical. The time of execution does not flow into the graph.

Ledger, graph file and both by-products must designate four different files. Before reading and writing, all paths are resolved and checked for collisions, including symbolic links and existing hard links. For example, `--graph /tmp/x/traceability.json` is therefore rejected with error code `1`, instead of replacing the graph file with the by-product. `--check` also rejects such calls. As an existing input, the graph file may simultaneously be the target of its own merge; it may not take over any other file function.

## Update after changes

After code changes, first refresh the code graph, then mix the ledger in again:

```sh
python3 tools/graphify-update.py
python3 tools/graphify-links.py
python3 tools/graphify-links.py --check
```

Run the commands one after the other and check for errors. The project wrapper runs `graphify update` in a temporary working directory. There it removes only its own ledger projection from the source graph and mixes it back in after successful extraction. This prevents artefact nodes that carry the same label but belong to different runs from entering Graphify's general entity deduplication (#145). Graphify's manifest, which is written relative to the working directory, also stays in the temporary directory until acceptance. The final `graphify-links` run confirms the canonical projection. `--force` is not used; an inherited `GRAPHIFY_FORCE` is removed for the subprocess.

`python3 tools/graphify-update.py --check` extracts and checks the same candidate without replacing project graph files. The wrapper rejects vanished non-ledger nodes even when other new nodes increase the total count. Legitimate symbol or file deletions must be reconciled separately in that case; they are not released automatically. Foreign edges or hyperedges pointing to the detached ledger projection are likewise rejected. Input changes and competing changes to the graph files during the run lead to an abort. Publishing several files is, as with the ledger adapter, not an atomic overall transaction; on interruption run again. Start graph writers strictly one after another.

For an intended symbol or file deletion, first the old graph is backed up and the complete difference of the non-ledger IDs between the source graph and the temporary extraction is determined. Each missing ID must be proven by the concrete source change; a mere change of the extractor version or a symbol that still exists is not a permissible deletion. The ID list to be released, source revision and justification are documented in the responsible issue and independently checked. Only then may an editor remove precisely the released nodes and their affected relationships from a copy of the source basis and check the wrapper again. After successful reconciliation this checked basis is adopted and the normal serial wrapper/merge/check sequence is repeated. Unclarified or additional missing IDs remain blocked. The complete old basis remains preserved as a revision or backup artefact; no blanket `--force` and no automatic acceptance of a new total count. This is a deliberate manual maintenance step, not an implicit release by this wrapper.

For pure ledger changes `python3 tools/graphify-links.py` is sufficient. If a report or visualisation is needed, they can be recreated after the merge with `graphify cluster-only . --no-label`. Afterwards run the adapter again to restore the canonical metadata and the `--check` state. `GRAPH_REPORT.md` and `graph.html` are additional Graphify views and may show an older state until then.

The adapter replaces only records marked with `_traceability_owner=sketchdraw-work-ledger-v1`. Other nodes, edges, hyperedges and graph metadata are preserved. Colliding foreign IDs or foreign edges to a traceability node that has since been removed trigger an error; they are not silently deleted. The normalised output format uses `links`, also accepts `edges` as input and preserves the existing `directed`/`multigraph` settings.

Multiple edges with the same endpoints are rejected before output when `multigraph: false`: a graph loader would otherwise overwrite one of the relations. With `directed: false`, reversed endpoint pairs also count as identical. Graphs already declared as multigraphs keep parallel edges with different keys; colliding keys are likewise rejected. The adapter does not change the graph type automatically.

Hyperedges are checked both under `hyperedges` and under `graph.hyperedges`. Each entry must contain a `nodes` or `members` array with existing node IDs; if both fields exist, both are checked. Unknown hyperedge structures or references to removed runs lead to an error before writing. The person responsible must check the relevant relationship in the source graph and correct it explicitly; the adapter does not remove it automatically.

The graph file is replaced atomically. Before writing, the adapter checks whether the ledger or graph has changed since reading. This does not replace a common write lock: the generator, Graphify watcher and other graph writers must not run simultaneously. Several output files do not form an atomic transaction; after an abort, generate again and run `--check`.

## Data contract and effort

`schemaVersion` is `1`. `repository` and `updatedAt` are required fields; timestamps include a time zone. `issues` and `runs` are arrays. Issue numbers and run IDs must be unique; every dependency/run reference must point to an existing issue. Errors are rejected before writing.

| Record | Required content |
| --- | --- |
| Issue | `number`, `title`, `url`, `owner`, `phase`, `status`, `dependencies`, `estimatedEffort` |
| Planned effort | `kind: planning_estimate`, `unit: story_points`, `value: number or null` |
| Run | `id`, `tool`, `issues`, `status`, `observedSeconds`, `tokens`, `costUsd`, `artifacts`, `concerns` |
| Optional run details | `model`, `startedAt`, `endedAt`; unknown as `null` |

The measurement fields contain finite, non-negative numbers or explicitly `null`; `tokens` is an integer for the total reported by the caller. The adapter does not estimate tokens from text length and does not estimate costs from model names. `observedSeconds` is not calculated from start/end times. With a future documented capture procedure, the coordinator may enter an actually observed value and document its origin as an artefact.

`artifacts` and `concerns` accept non-empty strings or objects with at least one of the fields `path`, `url`, `id`, `summary`, `title`, `description`. Additional fields are preserved in the node. An artefact reference confirms neither existence nor passing tests. Concerns and results carry `recorded_unverified` until another process checks them independently; the adapter itself does not promote any statement to checked product knowledge.

Effort is reported as follows:

- Story points remain plan values. There is no conversion into time, tokens or money.
- The global total and each tool total count every unique run ID exactly once.
- A run with several issues is listed under `sharedUnallocatedRunIds` for all affected issues. Its measured values are not allocated to any issue and not divided evenly.
- `exclusiveRuns` contains only runs assigned to exactly this one issue. The sum of the exclusive issue values can therefore be smaller than the global total.
- Each measurement includes `knownSubtotal`, `knownRuns`, `unknownRuns` and `total`. As soon as a value is unknown, `total: null` remains. Even an empty set of runs has no measured total. An explicitly reported value `0`, by contrast, remains a known value.
- Summed run seconds are run durations of the reported runs. They are neither person-hours nor elapsed project time; parallel or nested runs can overlap in time. Different IDs prove no disjoint working intervals.

## Provenance and limits

Technical IDs begin with `traceability:`. Tickets and plan values belong to the subgraph `task-plan`, responsibility details and tools to `agent-tool-capability`, runs to `resource-operational`, measured values to `evaluation-feedback`, artefacts to `artifact-traceability` and concerns to `claim`.

Every generated node and edge contains source file, JSON pointer, SHA-256 of the ledger snapshot, extractor version, `timestamp`, `confidence`, `confidence_score`, `validation_state` and `review_status`. Merged links keep all source references in `evidence`. The timestamp comes from `updatedAt`; its maintenance lies with the ledger owner. `--check` compares the current file content and detects outdated generated files even if someone has not updated the timestamp.

`EXTRACTED` with `confidence_score: 1.0` means exclusively that the record was adopted deterministically from the named snapshot. `schema_validated` confirms format and referential integrity, not the truth of the ticket status, the quality of an agent result or the correctness of an effort record. All records remain `operational_only`; `official_score_claim_ready` is always `false`.

`owner` is adopted as a literal responsibility statement. No individual executions are invented from `Antigravity + Claude Code` or `Claude Code / Codex-Recherche`. An actual run is documented only via an explicit `runs` entry. `tool` designates the reported execution path; a model identity is not derived from it.

The projection contains the current snapshot; it does not replace an immutable event log. Earlier status states and handovers remain traceable according to the project workflow in GitHub and in versioned ledger states. No automatic promotion into a domain knowledge graph or official benchmark, no automatic billing, no global Graphify changes.

## Check

```sh
python3 -m unittest discover -s tools/tests -v
python3 tools/graphify-links.py --check
```

The tests check referential integrity, invalid measured values, unknown values, known zeros, shared runs, duplicate run IDs, preservation of foreign nodes, repeated merges, the replacement of outdated projections, recovery after a code graph rebuild and the detection of outdated outputs. Regression tests also cover colliding input/output paths including links, lossy parallel edges and orphaned hyperedge references. In these error cases the existing files must remain byte-identical.

The EvoCodeGraph skills provide additional `cargo run` checks for an existing `kg-bench` Rust project. This repository does not contain this harness. The Python checks named here and the real Graphify CLI queries apply; no official benchmark evidence results from them.
