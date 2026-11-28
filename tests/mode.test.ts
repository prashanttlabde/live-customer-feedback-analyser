import { afterEach, describe, expect, it, vi } from "vitest";
import { guardMutation } from "@/lib/mode";

const request = (token?: string) =>
  new Request("http://localhost/api/admin/collect", {
    method: "POST",
    headers: token ? { "x-admin-token": token } : {},
  });

afterEach(() => vi.unstubAllEnvs());

describe("guardMutation", () => {
  it("returns 403 in viewer mode", () => {
    vi.stubEnv("APP_MODE", "viewer");
    expect(guardMutation(request())?.status).toBe(403);
  });

  it("treats a missing APP_MODE as viewer", () => {
    vi.stubEnv("APP_MODE", "");
    expect(guardMutation(request())?.status).toBe(403);
  });

  it("allows admin mode when no token is configured", () => {
    vi.stubEnv("APP_MODE", "admin");
    vi.stubEnv("ADMIN_TOKEN", "");
    expect(guardMutation(request())).toBeNull();
  });

  it("requires the matching token in admin mode when configured", () => {
    vi.stubEnv("APP_MODE", "admin");
    vi.stubEnv("ADMIN_TOKEN", "secret-token");
    expect(guardMutation(request())?.status).toBe(403);
    expect(guardMutation(request("wrong"))?.status).toBe(403);
    expect(guardMutation(request("secret-token"))).toBeNull();
  });
});
