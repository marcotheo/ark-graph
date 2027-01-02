import { describe, expect, it } from "vitest";
import { configure } from "./test-stack";

describe("ingestion infrastructure", () => {
  it.each(["local", "production"])("keeps %s API-only", async (stage) => {
    const {
      Vpc,
      Cluster,
      Task,
      Queue,
      Role,
      RolePolicy,
      Pipe,
      outputs,
      route,
      Secret,
      cloudwatch,
    } = await configure(stage);
    expect(outputs).toEqual({ apiUrl: "https://example.test" });
    expect(route.mock.calls.map(([key]) => key)).toEqual([
      "ANY /api/auth",
      "ANY /api/auth/{proxy+}",
      "ANY /health",
      "ANY /health/{proxy+}",
    ]);
    expect(Secret).not.toHaveBeenCalled();
    for (const resource of Object.values(cloudwatch))
      expect(resource).not.toHaveBeenCalled();
    for (const resource of [
      Vpc,
      Cluster,
      Task,
      Queue,
      Role,
      RolePolicy,
      Pipe,
    ]) {
      expect(resource).not.toHaveBeenCalled();
    }
  });

  it("isolates the exact dev webhook route, credentials and queue permissions", async () => {
    const { route, Secret } = await configure("dev");
    expect(Secret).toHaveBeenCalledWith("IngestionWebhookSecret");
    expect(route).toHaveBeenCalledTimes(5);
    expect(route).toHaveBeenCalledWith("POST /api/webhooks/github", {
      handler: "src/routes/githubWebhook/lambda.handler",
      runtime: "nodejs22.x",
      memory: "256 MB",
      timeout: "10 seconds",
      logging: { retention: "1 week", format: "text" },
      environment: {
        INGESTION_WEBHOOK_SECRET: "webhook-only",
        INGESTION_QUEUE_URL: "IngestionQueue",
      },
      permissions: [
        { actions: ["sqs:SendMessage"], resources: ["IngestionQueue"] },
      ],
    });
    for (const [key, config] of route.mock.calls) {
      if (key.startsWith("ANY ")) {
        expect(config.environment).toEqual({ DATABASE_URL: "auth-only" });
        expect(config.permissions).toBeUndefined();
      }
    }
  });

  it("dispatches one message per task using the worker network and container", async () => {
    const { Pipe, RolePolicy, outputs } = await configure("dev");
    expect(outputs).toMatchObject({
      ingestionPipeName: "ark-graph-be-dev-ingestion",
      ingestionPipeArn: "pipe-arn",
    });
    expect(Pipe).toHaveBeenCalledTimes(1);
    expect(Pipe).toHaveBeenCalledWith(
      "IngestionPipe",
      {
        name: "ark-graph-be-dev-ingestion",
        desiredState: "RUNNING",
        logConfiguration: {
          level: "ERROR",
          cloudwatchLogsLogDestination: { logGroupArn: "IngestionPipeLogs" },
        },
        roleArn: "pipe-role",
        source: "IngestionQueue",
        sourceParameters: {
          sqsQueueParameters: {
            batchSize: 1,
            maximumBatchingWindowInSeconds: 0,
          },
        },
        target: "cluster",
        targetParameters: {
          ecsTaskParameters: {
            taskDefinitionArn: "task",
            launchType: "FARGATE",
            group: "$.messageId",
            taskCount: 1,
            networkConfiguration: {
              awsVpcConfiguration: {
                subnets: ["subnet-a", "subnet-b"],
                securityGroups: ["worker-group"],
                assignPublicIp: "ENABLED",
              },
            },
            overrides: {
              containerOverrides: [
                {
                  name: "worker",
                  cpu: 256,
                  memory: 512,
                  memoryReservation: 256,
                  environments: [
                    { name: "INGESTION_EVENT", value: "$.body.ingestionEvent" },
                  ],
                },
              ],
            },
          },
        },
      },
      { dependsOn: [RolePolicy.mock.instances[0]] },
    );
  });

  it("restricts dispatch to the dev pipe, source queue, cluster and task roles", async () => {
    const { Role, RolePolicy } = await configure("dev");
    expect(Role).toHaveBeenCalledWith("IngestionPipeRole", {
      assumeRolePolicy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: { Service: "pipes.amazonaws.com" },
            Action: "sts:AssumeRole",
            Condition: {
              StringEquals: { "aws:SourceAccount": "123456789012" },
              ArnEquals: {
                "aws:SourceArn":
                  "arn:aws:pipes:ap-southeast-1:123456789012:pipe/ark-graph-be-dev-ingestion",
              },
            },
          },
        ],
      }),
    });
    expect(RolePolicy).toHaveBeenCalledWith("IngestionPipePolicy", {
      role: "role-id",
      policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: [
              "sqs:ReceiveMessage",
              "sqs:DeleteMessage",
              "sqs:GetQueueAttributes",
            ],
            Resource: "IngestionQueue",
          },
          {
            Effect: "Allow",
            Action: "ecs:RunTask",
            Resource: "task",
            Condition: { ArnEquals: { "ecs:cluster": "cluster" } },
          },
          {
            Effect: "Allow",
            Action: "iam:PassRole",
            Resource: ["execution-role", "task-role"],
            Condition: {
              StringEquals: {
                "iam:PassedToService": "ecs-tasks.amazonaws.com",
              },
            },
          },
        ],
      }),
    });
  });

  it("defines one on-demand worker and preserves both dev queues", async () => {
    const { Vpc, Cluster, Task, outputs } = await configure("dev");
    expect(outputs).toMatchObject({
      apiUrl: "https://example.test",
      ingestionQueueUrl: "IngestionQueue",
      ingestionDeadLetterQueueUrl: "IngestionDeadLetterQueue",
      ingestionClusterArn: "cluster",
      ingestionTaskDefinitionArn: "task",
    });
    expect(Vpc).toHaveBeenCalledWith("IngestionVpc", {
      az: 2,
      transform: {
        securityGroup: {
          ingress: [],
          egress: [
            {
              protocol: "tcp",
              fromPort: 443,
              toPort: 443,
              cidrBlocks: ["0.0.0.0/0"],
            },
          ],
        },
      },
    });
    expect(Cluster).toHaveBeenCalledWith("IngestionCluster", {
      vpc: Vpc.mock.instances[0],
    });
    expect(Task).toHaveBeenCalledTimes(1);
    expect(Task).toHaveBeenCalledWith("IngestionTask", {
      cluster: Cluster.mock.results[0].value,
      dev: false,
      public: false,
      architecture: "x86_64",
      cpu: "0.25 vCPU",
      memory: "0.5 GB",
      image: { context: "../ingestion" },
      logging: { retention: "1 week" },
      transform: {
        executionRole: { inlinePolicies: [] },
        taskRole: { inlinePolicies: [] },
      },
    });
  });
});
