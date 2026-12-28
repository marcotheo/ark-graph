// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- SST generates these globals during setup.
/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "ark-graph-marketing",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    }
  },

  async run() {
    const rootDomain = process.env.ROOT_DOMAIN
    const certificateArn = process.env.ACM_CERTIFICATE_ARN

    if (!rootDomain) {
      throw new Error("ROOT_DOMAIN is not set")
    }

    if (!certificateArn) {
      throw new Error("CERTIFICATE_ARN is not set")
    }

    const site = new sst.aws.StaticSite("ArkGraphMarketing", {
      domain: {
        name: rootDomain,
        cert: certificateArn,
      },
      environment: {
        PUBLIC_APP_URL:
          $app.stage === "production"
            ? `https://app.${rootDomain}`
            : `https://app-${$app.stage}.${rootDomain}`,
      },
      path: ".",
      build: {
        command: "npm run build",
        output: "dist",
      },
    })

    return {
      url: site.url,
    }
  },
})
