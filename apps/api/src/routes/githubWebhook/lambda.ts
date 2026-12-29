import { Hono } from "hono";
import { handle } from "hono/aws-lambda";
import { requestId } from "hono/request-id";
import type { SharedApp } from "../../architecture/types";
import { githubWebhookDomain } from "./index";

// Keep the Lambda independent of Better Auth, database initialization and secrets.
const app: SharedApp = new Hono();
app.use("*", requestId());
githubWebhookDomain.register(app);

export const handler = handle(app);
