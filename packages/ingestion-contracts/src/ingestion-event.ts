import * as v from "valibot";

const id = v.pipe(v.number(), v.safeInteger(), v.minValue(1));
const revision = v.pipe(v.string(), v.regex(/^[a-f0-9]{40}$/i));

export const ingestionEventSchema = v.strictObject({
  schemaVersion: v.literal(1),
  eventId: v.pipe(
    v.string(),
    v.nonEmpty(),
    v.maxLength(128),
    v.regex(/^[\w.-]+$/),
  ),
  source: v.literal("github"),
  eventType: v.literal("push"),
  installationId: id,
  repository: v.strictObject({
    id,
    fullName: v.pipe(v.string(), v.regex(/^[^/\s]+\/[^/\s]+$/)),
  }),
  ref: v.pipe(v.string(), v.regex(/^refs\/heads\/\S+$/)),
  before: revision,
  after: revision,
  receivedAt: v.pipe(v.string(), v.isoTimestamp()),
});

export type IngestionEvent = v.InferOutput<typeof ingestionEventSchema>;

/** SQS MessageBody. Pipes selects the string field for the ECS override. */
export function serializeIngestionMessage(event: IngestionEvent): string {
  const validated = v.parse(ingestionEventSchema, event);
  return JSON.stringify({ ingestionEvent: JSON.stringify(validated) });
}
