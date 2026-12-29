import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { serializeIngestionMessage } from "ingestion-contracts";

const fixture = readFileSync("fixtures/push.json", "utf8");
const event = JSON.parse(fixture);

function execute(input?: string, env: Record<string, string> = {}) {
  const result = spawnSync(process.execPath, ["dist/index.mjs"], {
    env: { INGESTION_EVENT: input, ...env },
    timeout: 5000,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  return result;
}

describe("ingestion worker", () => {
  it("accepts the serialized field selected from the SQS body", () => {
    const body = JSON.parse(serializeIngestionMessage(event));
    expect(typeof body.ingestionEvent).toBe("string");
    expect(JSON.parse(body.ingestionEvent)).toEqual(event);
    expect(execute(body.ingestionEvent).status).toBe(0);
  });

  it("rejects invalid events before serialization", () => {
    expect(() =>
      serializeIngestionMessage({ ...event, schemaVersion: 2 }),
    ).toThrow();
  });

  it("correlates start and completion without exposing the full event", () => {
    const result = execute(fixture, {
      NODE_ENV: "production",
      SIMULATE_FAILURE: "true",
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    const context = {
      eventId: event.eventId,
      repositoryId: event.repository.id,
      revision: event.after,
    };
    expect(
      result.stdout
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line)),
    ).toEqual([
      { ...context, status: "started" },
      { ...context, status: "completed", durationMs: expect.any(Number) },
    ]);
  });

  it.each([
    ["missing input", undefined],
    ["broken JSON", "private-payload"],
    ["unknown version", JSON.stringify({ ...event, schemaVersion: 2 })],
    ["unsupported event", JSON.stringify({ ...event, eventType: "ping" })],
    [
      "invalid repository",
      JSON.stringify({ ...event, repository: { ...event.repository, id: -1 } }),
    ],
    ["invalid commit", JSON.stringify({ ...event, after: "invalid" })],
    ["extra field", JSON.stringify({ ...event, secret: "private-payload" })],
  ])("rejects %s before starting", (_, input) => {
    const result = execute(input);
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(JSON.parse(result.stderr)).toEqual({
      status: "failed",
      reason: "invalid_event",
    });
  });

  it("supports controlled development failures", () => {
    const result = execute(fixture, {
      NODE_ENV: "development",
      SIMULATE_FAILURE: "true",
    });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout).status).toBe("started");
    expect(JSON.parse(result.stderr)).toMatchObject({
      eventId: event.eventId,
      status: "failed",
      reason: "simulated_failure",
    });
  });
});
