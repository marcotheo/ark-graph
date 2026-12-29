import { timingSafeEqual } from "node:crypto";
import { ingestionEventSchema } from "ingestion-contracts";
import * as v from "valibot";

export function isAuthorized(header: string | undefined, secret: string) {
  if (!header || secret.trim().length < 32) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export function parseEvent(input: unknown) {
  const result = v.safeParse(ingestionEventSchema, input);
  return result.success ? result.output : null;
}
