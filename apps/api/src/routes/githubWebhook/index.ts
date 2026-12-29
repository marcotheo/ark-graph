import { bodyLimit } from "hono/body-limit";
import { defineDomain } from "../../architecture/domain";
import { DOMAIN_MANIFEST } from "../../architecture/manifest";
import { enqueue } from "../../services/github-webhook/enqueue";
import {
  isAuthorized,
  parseEvent,
} from "../../services/github-webhook/validation";

// Development intake accepts normalized fixtures, never raw GitHub webhooks.
export const githubWebhookDomain = defineDomain({
  name: "githubWebhook",
  register(app) {
    const secret = process.env.INGESTION_WEBHOOK_SECRET ?? "";
    const queueUrl = process.env.INGESTION_QUEUE_URL;
    app.post(
      DOMAIN_MANIFEST.githubWebhook.basePath,
      async (c, next) => {
        if (!isAuthorized(c.req.header("Authorization"), secret)) {
          c.header("WWW-Authenticate", "Bearer");
          return c.json({ error: "unauthorized" }, 401);
        }
        await next();
      },
      // Reserve space for escaped JSON and the ECS override structure.
      bodyLimit({
        maxSize: 4096,
        onError: (c) => c.json({ error: "event_too_large" }, 413),
      }),
      async (c) => {
        const input: unknown = await c.req.json().catch(() => null);
        const event = parseEvent(input);
        if (!event) return c.json({ error: "invalid_event" }, 400);

        const context = {
          requestId: c.get("requestId"),
          eventId: event.eventId,
        };
        try {
          if (!queueUrl) throw new Error("Missing queue configuration");
          const messageId = await enqueue(queueUrl, event);
          console.info(
            JSON.stringify({ ...context, status: "queued", messageId }),
          );
          return c.json({ eventId: event.eventId, messageId }, 202);
        } catch {
          console.error(
            JSON.stringify({ ...context, status: "enqueue_failed" }),
          );
          return c.json(
            { error: "queue_unavailable", eventId: event.eventId },
            503,
          );
        }
      },
    );
  },
});
