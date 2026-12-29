# Milestone 1 — Event-driven ingestion infrastructure

**Status — Phase 1 implemented locally.** Phases 2–7 are proposed for development only. See the [overview](../overview.md) and [architecture](../architecture.md).

## Objective and boundaries

Demonstrate that a simulated event can travel through API Gateway, a webhook Lambda, SQS and EventBridge Pipes to a short-lived Fargate task. The worker validates the message, simulates work and records its outcome. Operators should be able to trace and replay failed events.

The worker and contract are available locally. The existing gateway serves auth and health. Ingestion infrastructure and the webhook endpoint remain planned. Registering a GitHub App and receiving real GitHub events are deferred.

```mermaid
flowchart TD
    Client[Development test client] --> Gateway[Existing API Gateway]
    Gateway --> Hook[Webhook Lambda]
    Hook -->|Invalid| Reject[Reject request]
    Hook -->|Accepted| Queue[SQS ingestion queue]
    Queue -->|Repeated delivery failures| DLQ[SQS dead-letter queue]
    Queue --> Pipe[EventBridge Pipe]
    Pipe -->|RunTask| Cluster[ECS cluster]
    Cluster --> Worker[Fargate task in ingestion VPC]
    ECR[Container image in ECR] --> Worker
    Hook --> Logs[CloudWatch Logs]
    Pipe --> Logs
    Worker --> Logs
    Worker -->|Task state changes| Rule[EventBridge rule]
    Rule --> Logs
```

## SST ownership and resources

Keep provisioning in the existing [API SST application](../../apps/api/sst.config.ts), `ark-graph-be`. Use stage-specific resource names and secrets. Prefer native SST components and use the underlying AWS provider for the pipe. Logical names below are proposals.

| Resource                                     | Implementation and responsibility                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Existing `Api`                               | Reuse `sst.aws.ApiGatewayV2` and the existing domain route generator.                                               |
| `GithubWebhook`                              | Dedicated Lambda for development request validation and enqueueing.                                                 |
| `IngestionQueue`, `IngestionDeadLetterQueue` | Two encrypted `sst.aws.Queue` resources for normal delivery and exhausted retries.                                  |
| `IngestionVpc`, `IngestionSecurityGroup`     | `sst.aws.Vpc` and task network rules.                                                                               |
| `IngestionCluster`, `IngestionTask`          | `sst.aws.Cluster` and `sst.aws.Task` with an SST-managed ECR image.                                                 |
| `IngestionPipe`                              | [aws.pipes.Pipe](https://www.pulumi.com/registry/packages/aws/api-docs/pipes/pipe/) with SQS source and ECS target. |
| `IngestionTaskStateChange`                   | EventBridge rule for task stop events scoped to the ingestion workload.                                             |
| IAM and CloudWatch                           | Resource-specific permissions, log groups and failure alarms.                                                       |

### Proposed workspace changes

```text
apps/api/
  sst.config.ts
  infra/
    api.ts
    domains.ts
    lambda-env.ts
    shared-config.ts
    ingestion/
      index.ts
      network.ts
      queue.ts
      cluster.ts
      task.ts
      pipe.ts
      permissions.ts
      monitoring.ts
  src/
    architecture/manifest.ts
    routes/
      registry.ts
      githubWebhook/
        index.ts
        lambda.ts
    services/github-webhook/
      validation.ts
      enqueue.ts
apps/ingestion/
  src/index.ts
  Dockerfile
  .dockerignore
  package.json
  tsconfig.json
packages/ingestion-contracts/
  src/index.ts
  src/ingestion-event.ts
  package.json
  tsconfig.json
```

Register the webhook in the [manifest](../../apps/api/src/architecture/manifest.ts) and [local registry](../../apps/api/src/routes/registry.ts). Keep [route generation](../../apps/api/infra/domains.ts) manifest-driven. Adapt [route configuration](../../apps/api/infra/api.ts) to scope environment variables and permissions per domain. The [shared Lambda environment](../../apps/api/infra/lambda-env.ts) includes database and Better Auth secrets that the webhook must never receive. Check import-time configuration as well as request middleware so the handler can initialize independently of auth.

The worker owns its runtime, image and dependencies. Both producer and worker use the same versioned Valibot schema in `packages/ingestion-contracts`. Keep this message contract independent of the HTTP API.

## Event intake and message contract

Phase 5 will add a restricted development endpoint through the existing API Gateway and webhook Lambda. Decide its access controls before deployment. Validate simulated messages with the shared schema, reject invalid requests before enqueueing and acknowledge accepted work only after SQS confirms delivery. Keep the event ID for replay. No real GitHub credentials or raw webhook payloads are required.

The [version 1 schema](../../packages/ingestion-contracts/src/ingestion-event.ts) models normalized push metadata. Use the [simulated fixture](../../apps/ingestion/fixtures/push.json) as the executable example. The source label describes the simulated data. It provides no proof of origin.

### Phase 1 local verification

Run from the workspace root after installing dependencies. Build before packaging so Docker copies the current bundle, including Valibot and the shared contract.

```sh
pnpm --filter ingestion test
pnpm --filter ingestion build
export INGESTION_EVENT="$(cat apps/ingestion/fixtures/push.json)"
pnpm --filter ingestion start
docker build -t ark-graph-ingestion:phase1 apps/ingestion
docker run --rm --network none -e INGESTION_EVENT ark-graph-ingestion:phase1
```

The worker reads one JSON string from `INGESTION_EVENT`. Phase 4 must verify that the pipe delivers this string intact through ECS overrides. A valid event logs `started` and `completed` and exits 0. Missing or invalid input exits 1 before work begins. Use `NODE_ENV=development` with `SIMULATE_FAILURE=true` to exercise a failure after startup.

## Queue and task configuration

| Setting                | Proposed development default                                                                                           |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Queue type             | Standard SQS, encrypted, no delivery delay                                                                             |
| Retention              | 4 days on the source queue, 14 days on the DLQ                                                                         |
| Visibility and redrive | Start with 120 seconds and 5 receives. Verify against measured dispatch latency and retry behavior.                    |
| Pipe                   | Batch size 1, zero batching window, no enrichment, one Fargate task per invocation                                     |
| Task input             | Pass the serialized message as `INGESTION_EVENT`. Verify JSON paths and types against a real SQS delivery.             |
| Compute                | Linux x86_64, 0.25 vCPU, 512 MB, Fargate on-demand                                                                     |
| Idle resources         | Zero running tasks, no ECS service, load balancer or persistent worker storage                                         |
| Networking             | Two availability zones, public subnets, public IP per running task, no inbound security group rules or listening ports |
| Egress                 | Permit required HTTPS and supporting network traffic for image pulls and logging. No NAT gateway or NAT instance.      |

Standard SQS permits parallel dispatch and duplicate or out-of-order events. Revisit FIFO if repository ordering becomes necessary. Even ordered dispatch can produce overlapping executions. Batch size one controls message grouping, not the number of concurrent tasks.

The proposed [SST VPC](https://sst.dev/docs/component/aws/vpc/) avoids recurring NAT costs. Budget for active public IPv4 addresses, compute, image storage, logging, traffic and queue operations. Reassess [outbound networking](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/networking-outbound.html) before processing private source code.

### Worker lifecycle

```mermaid
flowchart TD
    Start[Container starts] --> Input[Read and validate overrides]
    Input -->|Invalid| Failure[Log failure and exit 1]
    Input -->|Valid| Run[Log start and simulate bounded work]
    Run -->|Controlled test failure or timeout| Failure
    Run -->|Success| Done[Log completion and exit 0]
```

Build the [SST task](https://sst.dev/docs/component/aws/task/) from the worker Dockerfile. Verify the build context includes its workspace dependencies. Keep failure injection restricted to development tests. The worker needs no database, GitHub or OpenAI credentials.

## Permissions and observability

| Principal            | Minimum access                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Webhook Lambda       | Send to the ingestion queue and write its logs.                                                                                                 |
| Pipe role            | Receive, inspect and delete source messages. Run the designated task on the intended cluster and pass only its execution and task roles to ECS. |
| ECS execution role   | Pull the image and publish container logs.                                                                                                      |
| ECS task role        | No application-specific AWS permissions initially.                                                                                              |
| Monitoring resources | Deliver scoped task lifecycle events and operational logs to designated destinations.                                                           |

Correlate the simulated event ID, SQS message ID and ECS task ARN. Ensure a failed startup can be traced even when the worker emits no logs. Use short development log retention. Exclude secrets and raw payloads from logs.

```json
{
  "eventId": "github-delivery-uuid",
  "repositoryId": 987654,
  "eventType": "push",
  "stage": "dev",
  "status": "completed",
  "durationMs": 1054
}
```

Track Lambda errors, queue depth, oldest message age, DLQ count, pipe invocation failures, ECS stopped reasons, exit codes and worker duration. Select alarm thresholds and notification destinations before unattended use.

## Failure handling and replay

**Task launch and task completion are separate outcomes.** Once the pipe successfully dispatches the task, SQS can delete the message before the container finishes. A worker crash requires independent detection and recovery. See [SQS source behavior](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes-sqs.html), [ECS target parameters](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes-event-target.html) and [ECS task events](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs_task_events.html).

```mermaid
sequenceDiagram
    participant Q as SQS
    participant P as EventBridge Pipes
    participant F as ECS Fargate
    participant E as EventBridge
    participant C as CloudWatch
    P->>Q: Receive message
    P->>F: RunTask
    F-->>P: Launch accepted
    P->>Q: Delete processed message
    Note over F: Worker executes independently
    alt Successful execution
        F->>E: STOPPED with exit code 0
        E->>C: Record success
    else Startup or runtime failure
        F->>E: STOPPED with reason and available exit code
        E->>C: Record failure and alert
    end
```

| Failure point                                    | Development recovery                                                                                                                                                            |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Enqueue failure                                  | Record the event ID, correct the cause and resubmit the original fixture.                                                                                                       |
| Pipe invocation failure                          | Check pipe state, IAM and target configuration. Verify retryable failures return to the queue and repeatedly received messages reach the DLQ. Repair disabled pipes separately. |
| DLQ message                                      | Inspect the failure, correct the cause and redrive a controlled sample before replaying the backlog.                                                                            |
| Container fails to start or exits unsuccessfully | Inspect the task ARN, stopped reason, exit code and logs. Find the original delivery and replay manually after correcting the cause. Verify a successful replacement task.      |

Before replay, check for a successful or still-running attempt. Retain the original simulated fixture for manual replay. Durable job tracking and automated execution retries remain deferred.

## Implementation phases and acceptance gates

| Phase                      | Work                                                                                                                        | Exit criterion                                                                                       |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1. Workspace and contracts | Add the worker, shared schema, TypeScript and Turbo integration, Docker packaging and local tests.                          | Valid input completes successfully. Invalid input fails with a nonzero exit code.                    |
| 2. Queues                  | Provision encrypted source and dead-letter queues, redrive settings and scoped permissions.                                 | A development test message can be sent and received before pipe consumption starts.                  |
| 3. Fargate                 | Provision networking, cluster, task definition, image, roles and logging.                                                   | A manually launched task receives the intended input, logs its outcome and terminates.               |
| 4. Pipes                   | Connect the queue and ECS target. Configure overrides and test dispatch failure.                                            | One test message launches a task with intact metadata. Verify retry and redrive behavior.            |
| 5. Simulated webhook       | Register a restricted API Gateway endpoint and Lambda. Validate and enqueue simulated events.                               | Valid fixtures reach the worker. Rejected requests launch no work.                                   |
| 6. Monitoring and recovery | Capture task stops, add alarms, exercise startup and runtime failures and document replay.                                  | An operator traces and recovers a failed delivery and a failed task independently.                   |
| 7. End-to-end verification | Run workspace checks, review SST changes, verify the development deployment, update architecture docs and refresh Graphify. | All acceptance scenarios have recorded results, including idle resource usage and regression checks. |

Review SST changes before each development deployment. Keep production out of scope. Run type checks, lint, tests, workspace builds, infrastructure type checks and the container build. Inspect IAM permissions, network exposure and the deployment diff for unintended changes to existing resources.

### Acceptance scenarios

| Scenario                                  | Expected result                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| Valid simulated push                      | SQS accepts the message and a task logs the matching repository, revision and delivery ID. |
| Unsupported event or schema version       | Reject before enqueueing.                                                                  |
| Unauthorized request or malformed payload | Reject before enqueueing.                                                                  |
| Queue unavailable                         | Report failure and retain the delivery ID for recovery.                                    |
| Repeated retryable dispatch failures      | Observe redelivery and eventual DLQ placement.                                             |
| Unavailable worker image                  | Observe startup failure without requiring worker logs.                                     |
| Worker exits with code 1                  | Capture the stopped task and demonstrate manual replay.                                    |
| Duplicate or out-of-order deliveries      | Preserve event IDs and revisions. Duplicate execution remains possible.                    |
| Concurrent deliveries                     | Independent tasks can run in parallel with traceable inputs.                               |
| Traffic stops                             | Running ingestion task count returns to zero.                                              |
| Existing API                              | Signup, login, sessions and public `GET /health` continue to work.                         |

## Decisions before rollout

- Confirm the development AWS account, region, stage, authorized test clients and access controls.
- Confirm the development endpoint authentication and fixture replay procedure.
- Verify override mapping, correlation before container startup and manual replay with real AWS events.
- Agree on a safe development workload limit, alarm thresholds and a way to stop dispatch. Direct Pipes-to-Fargate dispatch has no strict running-task cap in this proposal.
- Review queue ordering, concurrent job control and durable recovery before allowing real ingestion writes.

## Deferred scope

GitHub App registration, real webhook authentication and filtering, repository cloning, extraction, entity resolution, impact analysis, graph schemas and migrations, pgvector, embeddings, OpenAI, HTTP and MCP retrieval, ingestion management UI and production deployment are excluded.
