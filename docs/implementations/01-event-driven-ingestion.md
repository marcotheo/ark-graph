# Milestone 1 — Event-driven ingestion infrastructure

**Status — Phases 1–6 implemented locally.** Phase 7 covers deployment and verification of the dev pipeline and CloudWatch monitoring. See the [overview](../overview.md) and [architecture](../architecture.md).

## Objective and boundaries

Demonstrate that a simulated event can travel through API Gateway, a webhook Lambda, SQS and EventBridge Pipes to a short-lived Fargate task. The worker validates the message, simulates work and records its outcome. Operators should be able to trace and replay failed events.

The worker and contract are available locally. The existing gateway serves auth and health. The dev pipe connects the source queue to the task. Registering a GitHub App and receiving real GitHub events are deferred.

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

The [route generator](../../apps/api/infra/domains.ts) separates the webhook from the catch-all routes. The [dev stack](../../apps/api/sst.config.ts) grants its Lambda only the application permission to send to the source queue. The Lambda receives a dedicated secret and queue URL and bypasses the shared authentication environment.

The worker owns its runtime, image and dependencies. Both producer and worker use the same versioned Valibot schema in `packages/ingestion-contracts`. Keep this message contract independent of the HTTP API.

## Event intake and message contract

Send the normalized fixture directly to `POST /api/webhooks/github`. The handler validates and serializes it for SQS. A `202` response includes the event ID and SQS message ID. It confirms enqueueing only. Invalid credentials return `401`, malformed or unsupported events return `400`, bodies over 4 KiB return `413`, and an unconfirmed send returns `503`. Check for an earlier successful delivery before retrying.

### Phase 5 setup and verification

For dev deployment, configure the stage-specific SST secret `IngestionWebhookSecret` with a random token of at least 32 characters. The Lambda receives the queue URL automatically. Keep the token separate from Better Auth secrets and out of browser builds.

The local API enables the route only when both `INGESTION_WEBHOOK_SECRET` and `INGESTION_QUEUE_URL` are set in a development or local environment. Configure the AWS region and SDK credentials for the intended queue. A live queue can launch billable tasks. Run `pnpm --filter api test` for an offline check with mocked SQS.

With the bearer token available in the calling shell, run from the workspace root against a configured local API:

```sh
curl -i http://localhost:3000/api/webhooks/github \
  -H "Authorization: Bearer ${INGESTION_WEBHOOK_SECRET}" \
  -H 'Content-Type: application/json' \
  --data-binary @apps/ingestion/fixtures/push.json
```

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

The [SST VPC](https://sst.dev/docs/component/aws/vpc/) avoids recurring NAT costs. SST 4.5.12 creates a Cloud Map private DNS namespace, which incurs a [Route 53 hosted zone charge](https://aws.amazon.com/route53/pricing/) even when idle. Budget for active public IPv4 addresses, compute, image storage, logging, traffic and queue operations.

### Worker lifecycle

```mermaid
flowchart TD
    Start[Container starts] --> Input[Read and validate overrides]
    Input -->|Invalid| Failure[Log failure and exit 1]
    Input -->|Valid| Run[Log start and simulate bounded work]
    Run -->|Controlled test failure or timeout| Failure
    Run -->|Success| Done[Log completion and exit 0]
```

### Phase 3 verification after dev deployment

The API's `deploy:dev` script builds the worker before SST packages the image. When invoking SST directly, first run `pnpm --filter ingestion build` so the Docker context contains a current bundle.

1. Use the dev stack outputs for the cluster ARN and task definition ARN. Launch one task with the Fargate launch type, the output public subnet IDs and security group IDs, and public IP assignment enabled for HTTPS egress.
2. Use the first entry in `ingestionContainerNames` for the container override. Set `INGESTION_EVENT` to the serialized [fixture](../../apps/ingestion/fixtures/push.json). The worker needs no credentials or queue access.
3. Confirm the matching event ID in CloudWatch, exit code 0 and zero remaining running tasks. Repeat with the development failure flags to verify exit code 1. Logs expire after one week.

### Phase 4 delivery and verification

Use `serializeIngestionMessage(event)` from `ingestion-contracts` as the SQS `MessageBody`. It validates the event and returns a JSON object encoded as a string. The object's `ingestionEvent` field contains the serialized event. [Pipes dynamic parameters](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes-event-target.html) select `$.body.ingestionEvent` for the ECS `INGESTION_EVENT` string override. Direct worker invocations still take the original fixture as JSON. Sending that bare fixture to SQS would omit the required envelope.

1. Review the dev backlog before deployment. The pipe starts in `RUNNING` state and can launch billable tasks immediately. Pause the pipe using the `ingestionPipeName` output if dispatch must stop. Already launched tasks continue independently.
2. After deployment, verify the pipe state and send one serialized fixture to `ingestionQueueUrl`. Check the task definition, subnet and security group, matching event ID and revision in CloudWatch, successful exit and source message removal.
3. Test a retryable dispatch failure in isolation. Check the pipe state, receive count and eventual DLQ placement. A malformed worker input or nonzero container exit tests post-launch failure instead.

## Permissions and observability

| Principal            | Minimum access                                                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Webhook Lambda       | Send to the ingestion queue and write its logs.                                                                                                 |
| Pipe role            | Receive, inspect and delete source messages. Run the designated task on the intended cluster and pass only its execution and task roles to ECS. |
| ECS execution role   | Pull the image and publish container logs.                                                                                                      |
| ECS task role        | No application-specific AWS permissions initially.                                                                                              |
| Monitoring resources | Deliver scoped task lifecycle events and operational logs to designated destinations.                                                           |

### Phase 6 monitoring and triage

Open the dashboard named by the dev stack output `ingestionDashboardName`. [Monitoring](../../apps/api/infra/ingestion/monitoring.ts) and [alarms](../../apps/api/infra/ingestion/alarms.ts) use one-minute periods. Missing data is treated as non-breaching to allow idle periods. An idle dashboard alone cannot confirm delivery.

| Signal                                                                                                       | Initial dev threshold                                                  |
| ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Lambda errors and handled enqueue failures                                                                   | Separate alarms, each at one or more per period                        |
| Visible source queue messages                                                                                | Maximum of 10 or more for two consecutive periods                      |
| Oldest source message                                                                                        | Maximum age of 300 seconds or more for two consecutive periods         |
| Visible DLQ messages                                                                                         | At least one                                                           |
| [Pipe execution failures](https://docs.aws.amazon.com/eventbridge/latest/userguide/eb-pipes-monitoring.html) | At least one                                                           |
| Worker stops                                                                                                 | At least one nonzero or missing exit code                              |
| Undelivered stop events                                                                                      | At least one failed EventBridge invocation                             |
| Worker duration                                                                                              | Dashboard mean of reported `durationMs` values, excluding task startup |

Alarms change state in CloudWatch. No notification destinations or automatic recovery actions are configured. Review [CloudWatch charges](https://aws.amazon.com/cloudwatch/pricing/) for one dashboard, eight standard alarms, three custom metrics and log usage. All four ingestion log groups retain seven days of data.

1. Search `ingestionWebhookLogGroup` for the fixture's `eventId`. Record the request ID and each acknowledged `messageId`. A handled 503 emits `enqueue_failed`. A timeout can leave the send outcome uncertain.
2. If the task is absent, check queue age, the DLQ, pipe state and `ingestionPipeLogGroup`. Pipe logging uses error level with execution payload logging disabled.
3. Search `ingestionTaskStopLogGroup` for `group=<messageId>`. The pipe sets the ECS task group from the SQS message ID. The [ECS stop event](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ecs_task_events.html) provides the task ARN, stop code, reason and available exit code even when no worker log exists. The rule only projects selected fields and assumes one container per task.
4. Check `ingestionWorkerLogGroup` for the event ID and matching task ID in the stream name. Check running tasks before replay. A missing stop event is inconclusive.
5. During Phase 7, verify correlation with a successful fixture, an unavailable image and a controlled worker failure. Confirm the stop filter ignores exit 0, counts missing and nonzero exits, and publishes alarm state changes. Check that logs exclude raw event bodies and credentials.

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

Before replay, check for a successful or still-running attempt. Retain the original fixture outside CloudWatch. After fixing the cause, either redrive the dead letter or resubmit the fixture once using the Phase 5 request. Avoid doing both. Keep the original event ID and record the new message ID. Confirm one replacement task exits 0 before replaying other events. Repeated submissions can duplicate work. Durable job tracking and automated execution retries remain deferred.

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
