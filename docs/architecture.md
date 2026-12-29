# Ark Graph architecture

See the [overview](overview.md) for the product goals and milestone boundaries. **Implemented** means present in this repository. Deployment status is unverified. All workflows below the repository map describe the target architecture.

## Implemented foundation

The pnpm and Turborepo workspace uses TypeScript. Its application structure follows conventions inherited from Kardops.

| Location                                              | Current responsibility                                                                                                                                                                                           |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [API](../apps/api/src/create-app.ts)                  | Hono composes domains locally. [Shared middleware](../apps/api/src/architecture/shared-app.ts) handles request IDs, CORS, sessions and errors.                                                                   |
| [Authentication](../apps/api/src/utils/auth.ts)       | Better Auth serves email/password and optional Google authentication under `/api/auth`. Drizzle maps PostgreSQL [auth tables](../apps/api/src/db/auth-schema.ts) for users, sessions, accounts and verification. |
| [Health](../apps/api/src/routes/health/index.ts)      | Public `GET /health` reports process liveness independently of session and database queries.                                                                                                                     |
| [Web](../apps/web) and [marketing](../apps/marketing) | React with TanStack provides the sign-in flow and protected home page. Astro serves the landing page.                                                                                                            |
| [API contracts](../packages/api-contracts/src)        | Shared HTTP validators. The API retains [oRPC and OpenAPI infrastructure](../apps/api/src/architecture/orpc) for typed routes.                                                                                   |

The [SST entry point](../apps/api/sst.config.ts) loads the [API Gateway configuration](../apps/api/infra/api.ts). The [domain manifest](../apps/api/src/architecture/manifest.ts) supplies base paths to the [route generator](../apps/api/infra/domains.ts), which maps each base path and its subpaths to `src/routes/<domain>/lambda.handler`. The [local registry](../apps/api/src/routes/registry.ts) mounts the same domains in one process.

Auth and health use the shared Lambda configuration. Only the dev stack registers the exact `POST /api/webhooks/github` route. Its [dedicated Lambda](../apps/api/src/routes/githubWebhook/lambda.ts) accepts simulated events with a bearer secret and has permission to send to the ingestion queue. It runs independently of browser sessions and database credentials.

The [dev ingestion infrastructure](../apps/api/infra/ingestion) defines a source queue, dead-letter queue and [EventBridge pipe](../apps/api/infra/ingestion/pipe.ts) targeting an on-demand Fargate task. The [simulated worker](../apps/ingestion) validates a [versioned event](../packages/ingestion-contracts) supplied through a container override. Real GitHub integration remains planned. See the [implementation plan](implementations/01-event-driven-ingestion.md) for the queue message format and rollout checks.

## Target system

```mermaid
flowchart LR
  GH[GitHub App] --> GW[API Gateway]
  GW --> Hook[Webhook Lambda]
  Hook --> Q[Amazon SQS]
  Q --> Pipe[EventBridge Pipes]
  Pipe --> Task[ECS Fargate task]
  Task -->|Later: persist graph| DB[(PostgreSQL + pgvector)]
  Clients[Agents, IDEs and applications] -->|HTTP or MCP| GW
  GW --> Read[Hono retrieval Lambda]
  Read -->|Query graph| DB
  DB -->|Evidence and versions| Read
  Read -->|Cited response via gateway| Clients
```

The first milestone covers the webhook delivery path through task execution. Repository processing, graph writes and the entire retrieval path are later work. SST remains the infrastructure definition tool.

## 1. Event processing · milestone one

The GitHub App supplies repository events. API Gateway accepts the request. Lambda verifies the webhook signature against the original request body, validates the event, filters unsupported events and prepares a compact work message. Browser sessions cannot establish webhook authenticity.

```mermaid
sequenceDiagram
  participant G as GitHub
  participant A as API Gateway
  participant L as Webhook Lambda
  participant Q as SQS
  participant P as EventBridge Pipes
  participant F as ECS Fargate
  G->>A: Signed delivery
  A->>L: Body and headers
  alt Invalid or unsupported
    L-->>A: Reject invalid or acknowledge ignored event
    A-->>G: No work queued
  else Accepted event
    L->>Q: Enqueue work
    Q-->>L: Enqueue result
    L-->>A: Acknowledge success or report failure
    A-->>G: Delivery result
    opt Successfully queued
      P->>Q: Poll for work
      Q-->>P: Messages
      P->>F: Request task launch
      F-->>P: Launch result
      Note over F: Task execution and exit occur separately
    end
  end
```

Acknowledge accepted work only after enqueue succeeds. Preserve enough context to correlate delivery, repository, intended revision and task outcome. The message schema, batching and job identity are open.

**Failure boundary.** A pipe can finish processing an SQS message before the container exits. A successful launch cannot establish successful ingestion. Verify enqueue failure, duplicate delivery, launch failure and a task that starts then fails as separate scenarios. Decide how to observe and replay failed work before relying on the pipeline. See AWS documentation for [SQS sources in Pipes](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes-sqs.html) and [ECS RunTask](https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_RunTask.html).

## 2. Ingestion · planned

Full ingestion reads an entire selected revision to establish or rebuild a baseline. Incremental ingestion compares the target revision with a known processed revision and follows graph dependencies to find indirect effects. For example, deleting an exported function can invalidate a caller edge even when the caller file is unchanged.

```mermaid
flowchart TD
  Full[Full snapshot] --> Ops[Identify creates, updates and deletes]
  Delta[Revision diff] --> Ops
  Ops --> Extract[Extract candidate knowledge]
  Extract --> Hash[Deduplicate and detect changes]
  Hash --> Resolve[Resolve entity identities]
  Resolve --> Impact[Traverse affected dependencies]
  Impact --> Evaluate[Evaluate evidence using rules then graph context]
  Evaluate --> Final[Finalize affected nodes, edges and evidence]
  Final --> Embed[Embed new or changed entities]
  Embed --> Version[Assign versions and validity intervals]
  Version --> Commit[Commit graph changes transactionally]
```

Use deterministic extraction for source, configuration and documentation first. Escalate ambiguous identity matches progressively through normalization and exact matching, rules, fuzzy and vector matching, graph context and finally optional LLM assistance. Stop when the evidence is sufficient. Matching thresholds and the handling of unresolved candidates remain open.

## 3. Graph and persistence · planned

PostgreSQL with pgvector is the intended graph store, accessed through Drizzle ORM. Supabase and Neon are candidates. The following is a conceptual model, with no migration or physical schema implied.

| Entity   | Role                                                   | Example                                                   |
| -------- | ------------------------------------------------------ | --------------------------------------------------------- |
| Node     | Identifies a software entity in repository context     | A function, service or module                             |
| Edge     | Connects entities through a typed relationship         | A caller invokes a function                               |
| Evidence | Supports a node or edge with provenance and confidence | A call site at a particular revision, file and line range |

An identity hash supports deduplication. A content hash indicates whether the represented content changed. Preserve prior versions and their evidence when a relationship changes or ceases to hold. Associate embeddings with the content they represent.

Track ingestion jobs and idempotency so retries cannot publish duplicate versions. Publish affected graph changes and their evidence consistently in a transaction. Retrieval derives facts from the applicable graph versions and evidence. There is no separate primary fact entity.

## 4. Retrieval · planned

Consumers use HTTP or MCP through API Gateway and a Hono Lambda. Repository access must constrain seed selection, traversal and citations, including cross-repository edges.

```mermaid
flowchart LR
  Query[Query] --> Strategy[Explicit or AI-assisted strategy]
  Strategy --> Search[Lexical, vector or hybrid search]
  Search --> Seeds[Seed nodes]
  Seeds --> Walk[Traverse relevant edges]
  Walk --> Rank[Rank results]
  Rank --> Facts[Derive facts deterministically]
  Facts --> Structured[Structured facts with citations]
  Facts --> Analysis[Optional AI analysis with citations]
```

Vector and hybrid searches can reuse query embeddings through an expiring cache. OpenAI is the intended provider for embeddings and optional model assistance. Preserve the source revision and location behind each citation so consumers can inspect the evidence independently.

## Scaling, reliability and cost

- Use queue depth and oldest message age to assess backlog. Bound task launches against GitHub limits, database connections and model budgets.
- Correlate webhook acceptance, queue delivery, task start and exit. Later, track the last committed revision separately from the last event received.
- Avoid an always-running ingestion service. Account for idle networking, storage and database costs as well as task startup latency, model usage and retrieval traffic.
- Limit traversal work and reuse unchanged embeddings. Measure coverage and latency before choosing limits.

## Open decisions

| Stage          | Decisions still required                                                                                                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Event intake   | Which GitHub events and refs qualify? How are installation permissions, webhook secrets, message fields and duplicate deliveries handled?                                                                             |
| Task execution | Which SQS ordering, batching, retry and dead-letter policies apply? How are task inputs passed, concurrency bounded and post-launch failures detected and replayed? What networking and IAM permissions are required? |
| Ingestion      | How are baselines selected after missed events or rewritten history? How are overlapping jobs, renames, cross-repository identity and conflicting evidence resolved?                                                  |
| Persistence    | Which provider, isolation model, temporal semantics, transaction boundaries, embedding model and indexes fit the workload?                                                                                            |
| Retrieval      | How are HTTP and MCP clients authorized? Which MCP transport, ranking rules, traversal limits, citation format and cache expiry policy should be used?                                                                |
