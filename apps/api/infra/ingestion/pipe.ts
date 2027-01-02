import { ingestionCluster } from "./cluster";
import { createPipeRole } from "./permissions";
import { ingestionQueue } from "./queue";
import { ingestionTask } from "./task";

const name = `${$app.name}-${$app.stage}-ingestion`;
export const pipeLogs = new aws.cloudwatch.LogGroup("IngestionPipeLogs", {
  name: `/aws/vendedlogs/pipes/${name}`,
  retentionInDays: 7,
});
const role = createPipeRole(name);
const clusterArn = ingestionCluster.nodes.cluster.arn;
const policy = new aws.iam.RolePolicy("IngestionPipePolicy", {
  role: role.id,
  policy: $jsonStringify({
    Version: "2012-10-17",
    Statement: [
      {
        Effect: "Allow",
        Action: [
          "sqs:ReceiveMessage",
          "sqs:DeleteMessage",
          "sqs:GetQueueAttributes",
        ],
        Resource: ingestionQueue.arn,
      },
      {
        Effect: "Allow",
        Action: "ecs:RunTask",
        Resource: ingestionTask.taskDefinition,
        Condition: { ArnEquals: { "ecs:cluster": clusterArn } },
      },
      {
        Effect: "Allow",
        Action: "iam:PassRole",
        Resource: [
          ingestionTask.nodes.executionRole.arn,
          ingestionTask.nodes.taskRole.arn,
        ],
        Condition: {
          StringEquals: { "iam:PassedToService": "ecs-tasks.amazonaws.com" },
        },
      },
    ],
  }),
});

export const ingestionPipe = new aws.pipes.Pipe(
  "IngestionPipe",
  {
    name,
    desiredState: "RUNNING",
    logConfiguration: {
      level: "ERROR",
      cloudwatchLogsLogDestination: { logGroupArn: pipeLogs.arn },
    },
    roleArn: role.arn,
    source: ingestionQueue.arn,
    sourceParameters: {
      sqsQueueParameters: { batchSize: 1, maximumBatchingWindowInSeconds: 0 },
    },
    target: clusterArn,
    targetParameters: {
      ecsTaskParameters: {
        taskDefinitionArn: ingestionTask.taskDefinition,
        launchType: "FARGATE",
        // Correlate even a failed container launch with the webhook's SQS receipt.
        group: "$.messageId",
        taskCount: 1,
        networkConfiguration: {
          awsVpcConfiguration: {
            subnets: ingestionTask.subnets,
            securityGroups: ingestionTask.securityGroups,
            assignPublicIp: ingestionTask.assignPublicIp.apply((enabled) =>
              enabled ? "ENABLED" : "DISABLED",
            ),
          },
        },
        overrides: {
          containerOverrides: [
            {
              name: ingestionTask.containers.apply((names) => names[0]),
              // Omitted override limits reached ECS as zero on the dev pipe.
              cpu: 256,
              memory: 512,
              memoryReservation: 256,
              // Keep the inner event serialized so the dynamic value is a string.
              environments: [
                { name: "INGESTION_EVENT", value: "$.body.ingestionEvent" },
              ],
            },
          ],
        },
      },
    },
  },
  { dependsOn: [policy] },
);
