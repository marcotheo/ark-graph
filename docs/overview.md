# Ark Graph overview

Ark Graph is a planned knowledge graph platform for software repositories. AI agents, LLMs, IDEs and other applications will query it over HTTP or the Model Context Protocol (MCP). Each answer should identify the repository evidence that supports it.

**Current state.** The TypeScript monorepo has authentication, a public health check, a web app, a marketing site and shared API infrastructure. Graph ingestion, storage and retrieval are planned. The [architecture guide](architecture.md) maps the current code and the target design. See the [README](../README.md) for local setup.

## Problem

A change in one repository can break a consumer in another. Finding a symbol by name rarely tells a developer which revision a consumer uses, how two components interact or whether documentation still matches the code. An agent investigating a bug or reviewing a plan needs to trace each claim to a source and recognize gaps in the evidence.

## Objectives and capabilities

| Developer question                                      | Planned capability                                                                                        |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Where is this API used?                                 | Find definitions and follow dependencies across authorized repositories.                                  |
| What could break if its response changes?               | Traverse affected callers and consumers, with evidence for each dependency.                               |
| When did this behavior change?                          | Compare graph versions and inspect the source revisions behind a relationship.                            |
| Does this implementation plan cover every known caller? | Compare proposed changes with observed dependencies and flag unsupported assumptions or missing coverage. |

Consumers should be able to request structured facts or optional AI-assisted analysis. Both modes must cite evidence and communicate uncertainty.

## Design principles

- **Cheap at rest.** Run ingestion tasks on demand and account for idle storage, database and networking costs.
- **Scale with demand.** Buffer event bursts and bound concurrency to protect downstream systems.
- **Preserve evidence.** Keep provenance and confidence with each supported entity or relationship.
- **Process changes incrementally.** Revisit changed entities and their affected neighbors, including deletions.
- **Keep history.** Record versions and validity intervals so earlier conclusions remain inspectable.
- **Prefer deterministic methods.** Use parsing, rules and graph algorithms first. Reserve model calls for cases where they add value.

## Milestones

Only the first milestone is in scope for initial implementation. The later breakdown describes intended capabilities and leaves scheduling open.

1. **Event delivery.** Connect API Gateway → Lambda → SQS → EventBridge Pipes → ECS Fargate. Demonstrate that an accepted event reaches an on-demand task, that the task exits with an observable outcome and that rejected events launch no work. A minimal task can demonstrate delivery without reading repository contents.
2. **Ingestion and persistence.** Build full and incremental processing, evidence evaluation, transactional graph versioning and embeddings in PostgreSQL with pgvector.
3. **Retrieval.** Expose evidence-backed search, traversal and fact derivation over HTTP and MCP. Add optional AI assistance where deterministic results need interpretation.

Milestone one excludes knowledge extraction, graph tables, embedding generation and retrieval endpoints. The [open decisions](architecture.md#open-decisions) identify what must be settled before each stage.
