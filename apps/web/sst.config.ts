/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "ark-graph-fe",
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    const rootDomain = process.env.ROOT_DOMAIN;
    const certificateArn = process.env.ACM_CERTIFICATE_ARN;

    if (!rootDomain) {
      throw new Error("ROOT_DOMAIN is not set");
    }

    if (!certificateArn) {
      throw new Error("ACM_CERTIFICATE_ARN is not set");
    }

    const subdomainAPI =
      $app.stage === "production" ? "api" : `api-${$app.stage}`;
    const webDomain =
      $app.stage === "production"
        ? `app.${rootDomain}`
        : `app-${$app.stage}.${rootDomain}`;

    const MyWeb = new sst.aws.StaticSite("MyWeb", {
      build: {
        command: "pnpm run build",
        output: "dist",
      },
      domain: {
        name: webDomain,
        cert: certificateArn,
      },

      environment: {
        VITE_GOOGLE_AUTH: process.env.VITE_GOOGLE_AUTH ?? "false",
        VITE_API_URL: `https://${subdomainAPI}.${rootDomain}`,
      },
      // In the AWS console, CloudFront may list origin `placeholder.sst.dev` (custom).
      // That is expected in SST v3: the distribution needs a default origin, but the
      // viewer-request function routes each request to the real S3 bucket using the
      // bucket domain stored in the CloudFront KeyValueStore (see SST Router notes).
      // Do not replace `transform.cdn` `origins` with a static S3 origin unless you
      // are abandoning that behavior — it can break routing.
      // https://sst.dev/docs/component/aws/router/
      // https://sst.dev/docs/component/aws/static-site/#transform
    });

    return {
      site: MyWeb.url,
      bucket: MyWeb.nodes.assets?.name,
      cdnUrl: MyWeb.nodes.cdn?.url,
    };
  },
});
