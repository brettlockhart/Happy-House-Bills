import { afterEach, describe, expect, it, vi } from "vitest";
import { isDevBypassEnabled } from "../../convex/devBypass";

describe("convex dev bypass guard", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires HHB_DEV_BYPASS=1", () => {
    vi.stubEnv("CONVEX_CLOUD_URL", "http://127.0.0.1:3210");
    expect(isDevBypassEnabled()).toBe(false);
    vi.stubEnv("HHB_DEV_BYPASS", "0");
    expect(isDevBypassEnabled()).toBe(false);
  });

  it("allows bypass only for local backend URLs", () => {
    vi.stubEnv("HHB_DEV_BYPASS", "1");
    vi.stubEnv("CONVEX_CLOUD_URL", "http://127.0.0.1:3210");
    expect(isDevBypassEnabled()).toBe(true);
    vi.stubEnv("CONVEX_CLOUD_URL", "http://localhost:3210");
    expect(isDevBypassEnabled()).toBe(true);
    vi.stubEnv("CONVEX_CLOUD_URL", "http://[::1]:3210");
    expect(isDevBypassEnabled()).toBe(true);
  });

  it("denies bypass on cloud, missing or malformed backend URLs", () => {
    vi.stubEnv("HHB_DEV_BYPASS", "1");
    vi.stubEnv("CONVEX_CLOUD_URL", "https://marvelous-sparrow-497.convex.cloud");
    expect(isDevBypassEnabled()).toBe(false);
    vi.stubEnv("CONVEX_CLOUD_URL", "");
    expect(isDevBypassEnabled()).toBe(false);
    vi.stubEnv("CONVEX_CLOUD_URL", "not a url");
    expect(isDevBypassEnabled()).toBe(false);
  });

  it("allows an explicit temporary cloud test bypass only when double-opt-in flags are set", () => {
    vi.stubEnv("HHB_DEV_BYPASS", "1");
    vi.stubEnv("CONVEX_CLOUD_URL", "https://marvelous-sparrow-497.convex.cloud");
    vi.stubEnv("HHB_DEV_BYPASS_ALLOW_CLOUD", "1");
    expect(isDevBypassEnabled()).toBe(true);
  });
});
