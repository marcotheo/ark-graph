import { meta, oc } from "@orpc/contract";
import { openapi } from "@orpc/openapi";
import { implement } from "@orpc/server";
import { Hono } from "hono";
import * as v from "valibot";
import { describe, expect, it } from "vitest";

import { BadRequestError } from "../../errors/app-error";
import type { SharedAppVariables } from "../types";
import type { OrpcContext } from "./context";
import { mountOpenApiRouter } from "./mount-openapi-router";

const failure = oc
  .meta(
    meta.path(["test", "failure"]),
    openapi({ method: "POST", path: "/test/failure" }),
  )
  .input(v.object({}))
  .output(v.object({}));

const contract = { failure };
const os = implement(contract).$context<OrpcContext>();
const router = os.router({
  failure: os.failure.handler(() => {
    throw new BadRequestError("Invalid request");
  }),
});

describe("mountOpenApiRouter error responses", () => {
  it("preserves the oRPC envelope and domain message", async () => {
    const app = new Hono<{ Variables: SharedAppVariables }>();

    mountOpenApiRouter(app, {
      basePath: "/api/test/failure",
      apiPrefix: "/api",
      router,
    });

    const response = await app.request("/api/test/failure", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toMatchObject({
      defined: false,
      inferable: false,
      code: "BAD_REQUEST",
      message: "Invalid request",
    });
    expect(body).not.toHaveProperty("details");
  });
});
