import { authDomain } from "./auth";
import { healthDomain } from "./health";
import { githubWebhookDomain } from "./githubWebhook";
import { env } from "../utils/env";

export const domains = [authDomain, healthDomain];

if (
  env.NODE_ENV !== "production" &&
  (!env.STAGE || env.STAGE === "local" || env.STAGE === "dev") &&
  process.env.INGESTION_WEBHOOK_SECRET &&
  process.env.INGESTION_QUEUE_URL
) {
  domains.push(githubWebhookDomain);
}
