import { createIngestionDashboard } from "./alarms";
import { ingestionCluster } from "./cluster";
import { ingestionPipe, pipeLogs } from "./pipe";
import { ingestionQueue, ingestionDeadLetterQueue } from "./queue";
import { ingestionTask } from "./task";

function monitorTaskStops() {
  const logs = new aws.cloudwatch.LogGroup("IngestionTaskStops", {
    name: `/aws/events/${$app.name}-${$app.stage}-ingestion-stops`,
    retentionInDays: 7,
  });
  const family = ingestionTask.nodes.taskDefinition.family;
  const rule = new aws.cloudwatch.EventRule("IngestionTaskStateChange", {
    eventPattern: $jsonStringify({
      source: ["aws.ecs"],
      "detail-type": ["ECS Task State Change"],
      detail: {
        clusterArn: [ingestionCluster.nodes.cluster.arn],
        taskDefinitionArn: [
          { wildcard: $interpolate`*:task-definition/${family}:*` },
        ],
        lastStatus: ["STOPPED"],
      },
    }),
  });
  const policy = new aws.cloudwatch.LogResourcePolicy(
    "IngestionTaskStopDelivery",
    {
      policyName: `${$app.name}-${$app.stage}-ingestion-stops`,
      policyDocument: $jsonStringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: {
              Service: ["events.amazonaws.com", "delivery.logs.amazonaws.com"],
            },
            Action: ["logs:CreateLogStream", "logs:PutLogEvents"],
            Resource: $interpolate`${logs.arn}:*`,
          },
        ],
      }),
    },
  );
  new aws.cloudwatch.EventTarget(
    "IngestionTaskStopLogs",
    {
      rule: rule.name,
      arn: logs.arn,
      // Never forward the full event. Container overrides include the SQS payload.
      inputTransformer: {
        inputPaths: {
          timestamp: "$.time",
          task: "$.detail.taskArn",
          group: "$.detail.group",
          code: "$.detail.stopCode",
          reason: "$.detail.stoppedReason",
          exit: "$.detail.containers[0].exitCode",
        },
        inputTemplate:
          '{"timestamp":<timestamp>,"message":"ECS_STOPPED task=<task> group=<group> exit=<exit>; code=<code> reason=<reason>"}',
      },
    },
    { dependsOn: [policy] },
  );
  return { logs, rule };
}

export function monitorIngestion(
  webhookName: $util.Input<string>,
  webhookLogs: $util.Input<string>,
) {
  const { logs, rule } = monitorTaskStops();
  const namespace = `ArkGraph/${$app.stage}/Ingestion`;
  // Read SST's generated log group name from the single worker container.
  const workerLogs =
    ingestionTask.nodes.taskDefinition.containerDefinitions.apply(
      (definitions) => {
        const [worker] = JSON.parse(definitions);
        return worker.logConfiguration.options["awslogs-group"] as string;
      },
    );
  function metricFilter(
    name: string,
    logGroupName: $util.Input<string>,
    pattern: string,
    value = "1",
  ) {
    new aws.cloudwatch.LogMetricFilter(`Ingestion${name}Filter`, {
      logGroupName,
      pattern,
      metricTransformation: { namespace, name, value },
    });
  }

  metricFilter("EnqueueFailures", webhookLogs, 'ERROR "enqueue_failed"');
  // Startup failures may have no exit code. Only an explicit zero is success.
  metricFilter("TaskFailures", logs.name, '"ECS_STOPPED" -"exit=0;"');
  metricFilter(
    "WorkerDurationMs",
    workerLogs,
    "{ $.durationMs = * }",
    "$.durationMs",
  );

  const queue = { QueueName: ingestionQueue.nodes.queue.name };
  const dashboard = createIngestionDashboard([
    {
      id: "WebhookErrors",
      title: "Webhook Lambda errors",
      namespace: "AWS/Lambda",
      metricName: "Errors",
      dimensions: { FunctionName: webhookName },
      statistic: "Sum",
      threshold: 1,
    },
    {
      id: "EnqueueFailures",
      title: "Unconfirmed SQS sends",
      namespace,
      metricName: "EnqueueFailures",
      statistic: "Sum",
      threshold: 1,
    },
    {
      id: "Backlog",
      title: "Visible source messages",
      namespace: "AWS/SQS",
      metricName: "ApproximateNumberOfMessagesVisible",
      dimensions: queue,
      statistic: "Maximum",
      threshold: 10,
      evaluationPeriods: 2,
    },
    {
      id: "OldestMessage",
      title: "Oldest source message (seconds)",
      namespace: "AWS/SQS",
      metricName: "ApproximateAgeOfOldestMessage",
      dimensions: queue,
      statistic: "Maximum",
      threshold: 300,
      evaluationPeriods: 2,
    },
    {
      id: "DeadLetters",
      title: "Visible dead letters",
      namespace: "AWS/SQS",
      metricName: "ApproximateNumberOfMessagesVisible",
      dimensions: { QueueName: ingestionDeadLetterQueue.nodes.queue.name },
      statistic: "Maximum",
      threshold: 1,
    },
    {
      id: "PipeFailures",
      title: "Pipe execution failures",
      namespace: "AWS/EventBridge/Pipes",
      metricName: "ExecutionFailed",
      dimensions: { PipeName: ingestionPipe.name },
      statistic: "Sum",
      threshold: 1,
    },
    {
      id: "TaskFailures",
      title: "Stopped tasks without a successful exit",
      namespace,
      metricName: "TaskFailures",
      statistic: "Sum",
      threshold: 1,
    },
    {
      id: "WorkerDuration",
      title: "Mean worker duration (ms)",
      namespace,
      metricName: "WorkerDurationMs",
      statistic: "Average",
    },
    {
      id: "StopDeliveryFailures",
      title: "Undelivered ECS stop events",
      namespace: "AWS/Events",
      metricName: "FailedInvocations",
      dimensions: { RuleName: rule.name },
      statistic: "Sum",
      threshold: 1,
    },
  ]);
  return {
    ingestionDashboardName: dashboard.dashboardName,
    ingestionWebhookLogGroup: webhookLogs,
    ingestionPipeLogGroup: pipeLogs.name,
    ingestionTaskStopLogGroup: logs.name,
    ingestionWorkerLogGroup: workerLogs,
  };
}
