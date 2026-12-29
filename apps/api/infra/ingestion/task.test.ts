import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../lambda-env", () => ({
  lambdaEnvironment: { DATABASE_URL: "auth-only" },
}));
vi.mock("../shared-config", () => ({
  rootDomain: "",
  fullDomain: "example.test",
  frontendUrls: [],
}));

// Capture the inputs to SST without loading AWS providers or creating resources.
async function configure(stage: string) {
  const Vpc = vi.fn();
  const Cluster = vi.fn(() => ({ nodes: { cluster: { arn: "cluster" } } }));
  const Task = vi.fn(() => ({
    taskDefinition: "task",
    nodes: {
      executionRole: { arn: "execution-role" },
      taskRole: { arn: "task-role" },
    },
    subnets: ["subnet-a", "subnet-b"],
    securityGroups: ["worker-group"],
    assignPublicIp: { apply: (fn: (enabled: boolean) => string) => fn(true) },
    containers: { apply: (fn: (names: string[]) => string) => fn(["worker"]) },
  }));
  const Queue = vi.fn((name: string) => ({ url: name, arn: name }));
  const route = vi.fn();
  const ApiGatewayV2 = vi.fn(() => ({ url: "https://example.test", route }));
  const Secret = vi.fn(() => ({ value: "webhook-only" }));
  vi.stubGlobal("sst", {
    Secret,
    aws: { ApiGatewayV2, Vpc, Cluster, Task, Queue },
  });
  const Role = vi.fn(() => ({ id: "role-id", arn: "pipe-role" }));
  const RolePolicy = vi.fn();
  const Pipe = vi.fn((_id: string, args: { name: string }) => ({
    name: args.name,
    arn: "pipe-arn",
  }));
  vi.stubGlobal("aws", {
    getCallerIdentityOutput: () => ({ accountId: "123456789012" }),
    getPartitionOutput: () => ({ partition: "aws" }),
    getRegionOutput: () => ({ region: "ap-southeast-1" }),
    iam: { Role, RolePolicy },
    pipes: { Pipe },
  });
  vi.stubGlobal("$jsonStringify", JSON.stringify);
  vi.stubGlobal("$interpolate", String.raw);
  vi.stubGlobal("$app", { stage, name: "ark-graph-be" });
  vi.stubGlobal("$config", (config: unknown) => config);
  const { default: config } = await import("../../sst.config");
  const outputs = await config.run();
  return {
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
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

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
    } = await configure(stage);
    expect(outputs).toEqual({ apiUrl: "https://example.test" });
    expect(route.mock.calls.map(([key]) => key)).toEqual([
      "ANY /api/auth",
      "ANY /api/auth/{proxy+}",
      "ANY /health",
      "ANY /health/{proxy+}",
    ]);
    expect(Secret).not.toHaveBeenCalled();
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
