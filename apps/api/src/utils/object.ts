/** Optional null/undefined fields are omitted, never serialized into the hash. */
export function omitNullish<T extends object>(value: T) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item != null),
  );
}

/** Sorted object keys; arrays preserve order. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value !== null && typeof value === "object")
    return `{${Object.keys(value)
      .sort()
      .map(
        (key) =>
          `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`,
      )
      .join(",")}}`;
  return JSON.stringify(value);
}
