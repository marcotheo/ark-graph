/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "ark-graph-be",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    const apiInfra = await import("./infra/api");
    const outputs = { apiUrl: apiInfra.api.url };

    if ($app.stage !== "dev") return outputs;

    const {
      ingestionQueue,
      ingestionDeadLetterQueue,
      ingestionCluster,
      ingestionTask,
      ingestionPipe,
    } = await import("./infra/ingestion");

    return {
      ...outputs,
      ingestionQueueUrl: ingestionQueue.url,
      ingestionPipeArn: ingestionPipe.arn,
      ingestionPipeName: ingestionPipe.name,
      ingestionDeadLetterQueueUrl: ingestionDeadLetterQueue.url,
      ingestionClusterArn: ingestionCluster.nodes.cluster.arn,
      ingestionTaskDefinitionArn: ingestionTask.taskDefinition,
      ingestionContainerNames: ingestionTask.containers,
      ingestionSubnetIds: ingestionTask.subnets,
      ingestionSecurityGroupIds: ingestionTask.securityGroups,
      ingestionAssignPublicIp: ingestionTask.assignPublicIp,
    };
  },
});
