import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SharedApp } from "../../architecture/types";
import { githubWebhookDomain } from "./index";

const send = vi.hoisted(() => vi.fn());
vi.mock("@aws-sdk/client-sqs", () => ({
  SQSClient: class {
    send = send;
  },
  SendMessageCommand: class {
    constructor(readonly input: unknown) {}
  },
}));

const fixture = readFileSync(
  new URL("../../../../ingestion/fixtures/push.json", import.meta.url),
  "utf8",
);
const event = JSON.parse(fixture);
const secret = randomBytes(32).toString("hex");
const path = "/api/webhooks/github";

function request(body = fixture, authorization = `Bearer ${secret}`) {
  const app: SharedApp = new Hono();
  githubWebhookDomain.register(app);
  return app.request(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: authorization,
    },
    body,
  });
}

beforeEach(() => {
  vi.stubEnv("INGESTION_WEBHOOK_SECRET", secret);
  vi.stubEnv("INGESTION_QUEUE_URL", "https://queue.test/dev");
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  send.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("simulated GitHub intake", () => {
  it("sends one serialized event and reports the SQS acknowledgement", async () => {
    send.mockResolvedValue({ MessageId: "message-1" });
    const response = await request();
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({
      eventId: event.eventId,
      messageId: "message-1",
    });
    expect(send).toHaveBeenCalledTimes(1);
    const { QueueUrl, MessageBody } = send.mock.calls[0][0].input;
    expect(QueueUrl).toBe("https://queue.test/dev");
    expect(JSON.parse(JSON.parse(MessageBody).ingestionEvent)).toEqual(event);
    expect(console.info).toHaveBeenCalledWith(
      expect.stringContaining("message-1"),
    );
  });

  it.each(["", "Bearer wrong", "Bearer " + "a".repeat(64)])(
    "checks authorization before parsing",
    async (header) => {
      expect((await request("malformed", header)).status).toBe(401);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("fails closed without a configured secret", async () => {
    vi.stubEnv("INGESTION_WEBHOOK_SECRET", "");
    expect((await request()).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    "{",
    "null",
    JSON.stringify({ ...event, schemaVersion: 2 }),
    JSON.stringify({ ...event, unexpected: true }),
  ])("rejects malformed or unsupported input", async (body) => {
    expect((await request(body)).status).toBe(400);
    expect(send).not.toHaveBeenCalled();
  });

  it("rejects oversized requests before dispatch", async () => {
    expect((await request(" ".repeat(4096) + fixture)).status).toBe(413);
    expect(send).not.toHaveBeenCalled();
  });

  it("sanitizes queue failures and retains the event ID", async () => {
    send.mockRejectedValue(new Error(secret));
    const response = await request();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "queue_unavailable",
      eventId: event.eventId,
    });
    const log = JSON.parse(String(vi.mocked(console.error).mock.calls[0][0]));
    expect(log).toEqual({ status: "enqueue_failed", eventId: event.eventId });
  });

  it("does not acknowledge an empty SQS result", async () => {
    send.mockResolvedValue({});
    expect((await request()).status).toBe(503);
  });
});
