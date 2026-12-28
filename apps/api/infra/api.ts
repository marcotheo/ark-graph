import { lambdaEnvironment } from "./lambda-env";
import * as config from "./shared-config";
import { domainRoutes } from "./domains";

console.log({ fullDomain: config.fullDomain });

// Create API Gateway with validated domain configuration
export const api = new sst.aws.ApiGatewayV2("Api", {
  // Custom domain configuration
  ...(config.rootDomain
    ? {
        domain: {
          name: config.fullDomain,
          cert: config.certificateArn,
          // Remove path mapping to make API accessible at root domain
        },
      }
    : {}),

  // CORS configuration for frontend integration
  cors: {
    allowOrigins: config.frontendUrls,
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    allowCredentials: true,
  },
  // Access log configuration
  accessLog: {
    retention: "1 week",
  },
});

const sharedRouteConfig = {
  environment: {
    ...lambdaEnvironment,
  },
  runtime: "nodejs22.x" as const,
};

// One Lambda per domain (see `src/architecture/manifest.ts`). Adding a domain
// there is the only change required for it to get its own route + Lambda here.
for (const domain of domainRoutes) {
  api.route(domain.routeKey, {
    handler: domain.handler,
    ...sharedRouteConfig,
  });
}
