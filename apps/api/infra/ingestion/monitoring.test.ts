import { describe, expect, it } from "vitest";
import { configure } from "./test-stack";

describe("dev ingestion monitoring", () => {
  it("limits stop events to this cluster and worker family across revisions", async () => {
    const { cloudwatch, outputs } = await configure("dev");
    const rule = cloudwatch.EventRule.mock.calls[0][1] as {
      eventPattern: string;
    };
    expect(JSON.parse(rule.eventPattern)).toEqual({
      source: ["aws.ecs"],
      "detail-type": ["ECS Task State Change"],
      detail: {
        clusterArn: ["cluster"],
        taskDefinitionArn: [{ wildcard: "*:task-definition/worker-family:*" }],
        lastStatus: ["STOPPED"],
      },
    });
    const [, target, options] = cloudwatch.EventTarget.mock.calls[0];
    expect(target.rule).toBe("IngestionTaskStateChange");
    expect(target.arn).toBe("IngestionTaskStops");
    expect(options.dependsOn).toEqual([
      cloudwatch.LogResourcePolicy.mock.instances[0],
    ]);
    const policy = JSON.parse(
      cloudwatch.LogResourcePolicy.mock.calls[0][1].policyDocument,
    );
    expect(policy.Statement[0].Resource).toBe("IngestionTaskStops:*");
    expect(target.inputTransformer.inputPaths).toEqual({
      timestamp: "$.time",
      task: "$.detail.taskArn",
      group: "$.detail.group",
      code: "$.detail.stopCode",
      reason: "$.detail.stoppedReason",
      exit: "$.detail.containers[0].exitCode",
    });
    expect(target.inputTransformer.inputTemplate).toContain("exit=<exit>;");
    expect(outputs).toMatchObject({
      ingestionWebhookLogGroup: "webhook-logs",
      ingestionWorkerLogGroup: "worker-logs",
      ingestionDashboardName: "ark-graph-be-dev-ingestion",
    });
    expect(cloudwatch.LogGroup).toHaveBeenCalledTimes(2);
    for (const [, args] of cloudwatch.LogGroup.mock.calls) {
      expect(args).toMatchObject({ retentionInDays: 7 });
    }
  });

  it("distinguishes enqueue failures, unsuccessful stops and worker duration", async () => {
    const { cloudwatch } = await configure("dev");
    const filters = Object.fromEntries(
      cloudwatch.LogMetricFilter.mock.calls.map(([, filter]) => [
        filter.metricTransformation.name,
        filter,
      ]),
    );
    expect(filters.EnqueueFailures).toMatchObject({
      logGroupName: "webhook-logs",
      pattern: 'ERROR "enqueue_failed"',
    });
    expect(filters.TaskFailures).toMatchObject({
      logGroupName: "/aws/events/ark-graph-be-dev-ingestion-stops",
      pattern: '"ECS_STOPPED" -"exit=0;"',
    });
    expect(filters.WorkerDurationMs).toMatchObject({
      logGroupName: "worker-logs",
      metricTransformation: {
        namespace: "ArkGraph/dev/Ingestion",
        value: "$.durationMs",
      },
    });
  });

  it("uses scoped metrics, tolerates idle periods and creates no notification actions", async () => {
    const { cloudwatch } = await configure("dev");
    const alarms = cloudwatch.MetricAlarm.mock.calls.map(([, args]) => args);
    expect(alarms).toHaveLength(8);
    for (const alarm of alarms) {
      expect(alarm).toMatchObject({
        treatMissingData: "notBreaching",
        period: 60,
      });
      expect(alarm.alarmActions).toBeUndefined();
    }
    const dashboard = JSON.parse(
      cloudwatch.Dashboard.mock.calls[0][1].dashboardBody,
    );
    const metrics = dashboard.widgets.map(
      (widget: { properties: { metrics: string[][] } }) =>
        widget.properties.metrics[0],
    );
    expect(metrics).toContainEqual([
      "AWS/Lambda",
      "Errors",
      "FunctionName",
      "webhook",
    ]);
    expect(metrics).toContainEqual([
      "AWS/EventBridge/Pipes",
      "ExecutionFailed",
      "PipeName",
      "ark-graph-be-dev-ingestion",
    ]);
    expect(metrics).toContainEqual([
      "ArkGraph/dev/Ingestion",
      "WorkerDurationMs",
    ]);
    expect(alarms).toContainEqual(
      expect.objectContaining({
        metricName: "ApproximateNumberOfMessagesVisible",
        dimensions: { QueueName: "IngestionDeadLetterQueue" },
        threshold: 1,
      }),
    );
    expect(alarms).toContainEqual(
      expect.objectContaining({
        metricName: "ApproximateAgeOfOldestMessage",
        dimensions: { QueueName: "IngestionQueue" },
        threshold: 300,
        evaluationPeriods: 2,
      }),
    );
  });
});
