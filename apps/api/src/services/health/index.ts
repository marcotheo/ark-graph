/** Liveness only. A probe must succeed even when external dependencies are down. */
export function getHealth() {
  return { status: "ok", message: "Service is healthy" } as const;
}
