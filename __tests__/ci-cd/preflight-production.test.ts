import { describe, expect, it } from "vitest";
import { validateProductionEnvironment } from "../../scripts/preflight-production";

function validEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NUXT_PUBLIC_CONVEX_URL: "https://production-project.convex.cloud",
    NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_abc123",
    CLOUDFLARE_API_TOKEN: "token",
    ...overrides,
  };
}

function failedNames(env: Record<string, string | undefined>) {
  return validateProductionEnvironment(env)
    .filter((check) => !check.passed)
    .map((check) => check.name);
}

describe("production deployment preflight", () => {
  it("passes with a production Convex URL and live Clerk key", () => {
    expect(failedNames(validEnv())).toEqual([]);
  });

  it("rejects missing Convex URL, non-HTTPS/local URLs and known dev deployments", () => {
    expect(failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: undefined }))).toContain(
      "Convex URL configured",
    );
    expect(
      failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: "http://production-project.convex.cloud" })),
    ).toContain("Production Convex URL");
    expect(
      failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: "https://localhost:3000" })),
    ).toContain("Production Convex URL");
    expect(
      failedNames(
        validEnv({ NUXT_PUBLIC_CONVEX_URL: "https://marvelous-sparrow-497.convex.cloud" }),
      ),
    ).toContain("Production Convex URL");
    expect(
      failedNames(validEnv({ CONVEX_DEPLOYMENT: "dev:marvelous-sparrow-497" })),
    ).toContain("Production Convex deployment");
  });

  it("rejects test Clerk keys and enabled dev bypass flags", () => {
    expect(failedNames(validEnv({ NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_abc123" }))).toContain(
      "Live Clerk publishable key",
    );
    expect(failedNames(validEnv({ NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY: undefined }))).toContain(
      "Live Clerk publishable key",
    );
    expect(failedNames(validEnv({ HHB_DEV_BYPASS: "1" }))).toContain("Dev bypasses disabled");
    expect(failedNames(validEnv({ NUXT_PUBLIC_AUTH_BYPASS: "true" }))).toContain(
      "Dev bypasses disabled",
    );
  });

});
