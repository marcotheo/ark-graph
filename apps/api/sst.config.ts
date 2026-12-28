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

    return {
      apiUrl: apiInfra.api.url,
    };
  },
});
