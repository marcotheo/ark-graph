import { SmartCoercionHandlerPlugin } from "@orpc/json-schema";
import type { AnyRouter } from "@orpc/server";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { ValibotToJsonSchemaConverter } from "@orpc/valibot";
import type { Context } from "hono";

import type { SharedApp } from "../types";
import { createOrpcContext } from "./context";
import {
  appErrorInterceptor,
  classifyAndLogInterceptor,
} from "../../errors/interceptors";

const valibotJsonSchemaConverter = new ValibotToJsonSchemaConverter();

/**
 * Mounts an oRPC OpenAPI router onto a Hono app at the given base path.
 * Domains call this from their `register` function — the shared app builder
 * stays unaware of oRPC internals.
 *
 * Error pipeline (in order):
 * 1. `classifyAndLogInterceptor` — outermost wrapper; classifies every
 *    exception, logs it with structured metadata, converts it to ORPCError.
 * 2. `appErrorInterceptor` — converts domain AppErrors to ORPCError so oRPC
 *    picks up the correct HTTP status code.
 *
 * Responses are forwarded without changing their bodies. oRPC clients need
 * the framework error envelope to reconstruct the original error and message.
 */
export function mountOpenApiRouter(
  app: SharedApp,
  options: {
    basePath: string;
    /** Prefix passed to OpenAPIHandler.handle — must match contract route paths. */
    apiPrefix: string;
    router: AnyRouter;
  },
) {
  const handler = new OpenAPIHandler(options.router, {
    plugins: [
      new SmartCoercionHandlerPlugin({
        converters: [valibotJsonSchemaConverter],
      }),
    ],
    interceptors: [
      classifyAndLogInterceptor as any,
      appErrorInterceptor as any,
    ],
  });

  const handleRequest = async (
    c: Context<{ Variables: import("../types").SharedAppVariables }>,
  ) => {
    const { matched, response } = await handler.handle(c.req.raw, {
      prefix: options.apiPrefix as `/${string}`,
      context: createOrpcContext(c),
    });

    if (!matched) {
      return c.notFound();
    }

    return c.newResponse(response.body, response);
  };

  app.on(
    ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    options.basePath,
    handleRequest,
  );
  app.on(
    ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    `${options.basePath}/*`,
    handleRequest,
  );
}
