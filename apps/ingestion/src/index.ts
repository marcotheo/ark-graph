import { ingestionEventSchema } from "ingestion-contracts";
import * as v from "valibot";
import { setTimeout as delay } from "node:timers/promises";

async function run() {
  let input: unknown;
  try {
    input = JSON.parse(process.env.INGESTION_EVENT ?? "");
  } catch {
    // Never include raw input or parser errors in worker logs.
    input = null;
  }

  const result = v.safeParse(ingestionEventSchema, input);
  if (!result.success) {
    console.error(
      JSON.stringify({ status: "failed", reason: "invalid_event" }),
    );
    return 1;
  }

  const { eventId, repository, after } = result.output;
  const context = { eventId, repositoryId: repository.id, revision: after };
  const start = performance.now();
  console.log(JSON.stringify({ ...context, status: "started" }));

  // Simulate one bounded unit of work without external services.
  await delay(50);
  const durationMs = Math.round(performance.now() - start);

  if (
    process.env.NODE_ENV === "development" &&
    process.env.SIMULATE_FAILURE === "true"
  ) {
    console.error(
      JSON.stringify({
        ...context,
        status: "failed",
        reason: "simulated_failure",
        durationMs,
      }),
    );
    return 1;
  }

  console.log(JSON.stringify({ ...context, status: "completed", durationMs }));

  return 0;
}

process.exitCode = await run();
