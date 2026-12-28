import { describe, expect, it } from "vitest";
import { getFrontendAuthCallbackURL } from "./auth-routing";

describe("OAuth callbacks", () => {
  it("returns to the signed-in page on the current origin", () => {
    expect(getFrontendAuthCallbackURL("/")).toBe(window.location.origin + "/");
  });

  it("rejects cross-origin redirects", () => {
    expect(getFrontendAuthCallbackURL("//other.example/path")).toBe(
      window.location.origin + "/",
    );
  });
});
