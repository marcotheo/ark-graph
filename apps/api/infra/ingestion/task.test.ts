import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../api", () => ({ api: { url: "https://example.test" } }));

// Capture the inputs to SST without loading AWS providers or creating resources.
async function configure(stage: string) {
  const Vpc = vi.fn();
  const Cluster = vi.fn(() => ({ nodes: { cluster: { arn: "cluster" } } }));
  const Task = vi.fn(() => ({ taskDefinition: "task" }));
  const Queue = vi.fn((name: string) => ({ url: name, arn: name }));
  vi.stubGlobal("sst", { aws: { Vpc, Cluster, Task, Queue } });
  vi.stubGlobal("$app", { stage });
  vi.stubGlobal("$config", (config: unknown) => config);
  const { default: config } = await import("../../sst.config");
  const outputs = await config.run();
  return { Vpc, Cluster, Task, Queue, outputs };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("ingestion infrastructure", () => {
  it.each(["local", "production"])("keeps %s API-only", async (stage) => {
    const { Vpc, Cluster, Task, Queue, outputs } = await configure(stage);
    expect(outputs).toEqual({ apiUrl: "https://example.test" });
    for (const resource of [Vpc, Cluster, Task, Queue]) {
      expect(resource).not.toHaveBeenCalled();
    }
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
