import { DOMAIN_MANIFEST } from "../src/architecture/manifest";

export interface DomainRoute {
  name: string;
  /** ApiGatewayV2 route key, matching every method and sub-path under the domain's base path. */
  routeKey: string;
  /** Path (relative to this app's root) to the domain's own Lambda handler. */
  handler: string;
}

// Only the development stack binds the exact webhook POST with its own role.
const { githubWebhook, ...sharedDomains } = DOMAIN_MANIFEST;
export const webhookRoute = {
  routeKey: `POST ${githubWebhook.basePath}`,
  handler: "src/routes/githubWebhook/lambda.handler",
};

export const domainRoutes: DomainRoute[] = Object.entries(
  sharedDomains,
).flatMap(([name, { basePath }]) => [
  {
    name,
    routeKey: `ANY ${basePath}`,
    handler: `src/routes/${name}/lambda.handler`,
  },
  {
    name,
    routeKey: `ANY ${basePath}/{proxy+}`,
    handler: `src/routes/${name}/lambda.handler`,
  },
]);
