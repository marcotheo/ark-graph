import { afterEach, vi } from "vitest";

vi.mock("../lambda-env", () => ({
  lambdaEnvironment: { DATABASE_URL: "auth-only" },
}));
vi.mock("../shared-config", () => ({
  rootDomain: "",
  fullDomain: "example.test",
  frontendUrls: [],
}));

function output<T>(value: T) {
  return { apply: <U>(fn: (value: T) => U) => fn(value) };
}

// Capture inputs to SST without loading AWS providers or creating resources.
export async function configure(stage: string) {
  const Vpc = vi.fn();
  const Cluster = vi.fn(() => ({ nodes: { cluster: { arn: "cluster" } } }));
  const Task = vi.fn(() => ({
    taskDefinition: "task",
    nodes: {
      executionRole: { arn: "execution-role" },
      taskRole: { arn: "task-role" },
      taskDefinition: {
        family: "worker-family",
        containerDefinitions: output(
          JSON.stringify([
            {
              logConfiguration: { options: { "awslogs-group": "worker-logs" } },
            },
          ]),
        ),
      },
    },
    subnets: ["subnet-a", "subnet-b"],
    securityGroups: ["worker-group"],
    assignPublicIp: { apply: (fn: (enabled: boolean) => string) => fn(true) },
    containers: { apply: (fn: (names: string[]) => string) => fn(["worker"]) },
  }));
  const Queue = vi.fn((name: string) => ({
    url: name,
    arn: name,
    nodes: { queue: { name } },
  }));
  const route = vi.fn((_key: string, _config: Record<string, unknown>) => ({
    nodes: {
      function: output({
        name: "webhook",
        nodes: { logGroup: output({ name: "webhook-logs" }) },
      }),
    },
  }));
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
  const cloudwatch = {
    LogGroup: vi.fn((id: string, args: { name: string }) => ({
      name: args.name,
      arn: id,
    })),
    EventRule: vi.fn((id: string, _args: unknown) => ({ name: id })),
    LogResourcePolicy: vi.fn(),
    EventTarget: vi.fn(),
    LogMetricFilter: vi.fn(),
    MetricAlarm: vi.fn(),
    Dashboard: vi.fn(
      (_id: string, args: { dashboardName: string; dashboardBody: string }) =>
        args,
    ),
  };
  vi.stubGlobal("aws", {
    cloudwatch,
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
    cloudwatch,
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
