import { randomBytes } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { DOMAIN_MANIFEST } from "./architecture/manifest";

vi.stubEnv("BETTER_AUTH_SECRET", randomBytes(32).toString("hex"));
vi.stubEnv("DATABASE_URL", "postgres://localhost:1/unused");
vi.stubEnv("ROOT_DOMAIN", "");
vi.stubEnv("STAGE", "test");
const { createApp } = await import("./create-app");
const { auth } = await import("./utils/auth");
const app = createApp();
afterAll(() => vi.unstubAllEnvs());

describe("Ark Graph API", () => {
  it("serves uncached liveness without looking up a session", async () => {
    const getSession = vi.spyOn(auth.api, "getSession");
    try {
      const response = await app.request("/health");
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toEqual({
        status: "ok",
        message: "Service is healthy",
      });
      expect(getSession).not.toHaveBeenCalled();
    } finally {
      getSession.mockRestore();
    }
  });

  it("mounts auth and health and rejects unknown routes", async () => {
    expect(
      (
        await app.request(DOMAIN_MANIFEST.githubWebhook.basePath, {
          method: "POST",
        })
      ).status,
    ).toBe(404);
    expect((await app.request("/health", { method: "POST" })).status).toBe(404);
    expect((await app.request("/api/unknown")).status).toBe(404);
    expect((await app.request("/api/auth/organization/list")).status).toBe(404);
  });

  it("returns no session for anonymous requests", async () => {
    const response = await app.request("/api/auth/get-session");
    expect(response.status).toBe(200);
    expect(await response.json()).toBeNull();
  });

  it("does not allow cross-origin credential access from unknown hosts", async () => {
    const response = await app.request("/api/auth/get-session", {
      headers: { Origin: "https://other.example" },
    });
    expect(response.headers.get("access-control-allow-origin")).toBeFalsy();
  });
});
