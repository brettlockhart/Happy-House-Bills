import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface RuntimeConfigShape {
  public: {
    convexUrl: string;
    authBypass: string;
    authBypassUserId: string;
    authBypassOrgId: string;
    stripeProPriceId: string;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

interface EvaluatedNuxtConfig {
  devtools?: { enabled?: boolean };
  runtimeConfig: RuntimeConfigShape;
}

async function loadConfig(): Promise<EvaluatedNuxtConfig> {
  vi.stubGlobal("defineNuxtConfig", (config: EvaluatedNuxtConfig) => config);
  vi.resetModules();
  const module = await import("../../nuxt.config.ts");
  return module.default as EvaluatedNuxtConfig;
}

describe("nuxt config production env behaviour", () => {
  const source = readFileSync(resolve(process.cwd(), "nuxt.config.ts"), "utf-8");

  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("forces production auth bypass off and blanks dev IDs even if env enables them", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NUXT_PUBLIC_CONVEX_URL", "https://marvelous-sparrow-497.convex.cloud");
    vi.stubEnv("NUXT_PUBLIC_AUTH_BYPASS", "true");
    vi.stubEnv("NUXT_PUBLIC_AUTH_BYPASS_USER_ID", "dev-user");
    vi.stubEnv("NUXT_PUBLIC_AUTH_BYPASS_ORG_ID", "dev-org");
    vi.stubEnv("NUXT_PUBLIC_STRIPE_PRO_PRICE_ID", "price_live_123");

    const config = await loadConfig();
    expect(config.devtools?.enabled).toBe(false);
    expect(config.runtimeConfig.public.authBypass).toBe("false");
    expect(config.runtimeConfig.public.authBypassUserId).toBe("");
    expect(config.runtimeConfig.public.authBypassOrgId).toBe("");
    expect(config.runtimeConfig.public.convexUrl).toBe(
      "https://marvelous-sparrow-497.convex.cloud",
    );
    expect(config.runtimeConfig.public.stripeProPriceId).toBe("price_live_123");
  });

  it("removes hardcoded test/dev fallbacks in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NUXT_PUBLIC_CONVEX_URL", "");
    vi.stubEnv("CONVEX_URL", "");
    vi.stubEnv("NUXT_PUBLIC_STRIPE_PRO_PRICE_ID", "");

    const config = await loadConfig();
    expect(config.runtimeConfig.public.convexUrl).toBe("");
    expect(config.runtimeConfig.public.stripeProPriceId).toBe("");
    expect(config.runtimeConfig.public).not.toHaveProperty("clerkPublishableKey");
    expect(config.runtimeConfig).not.toHaveProperty("clerkSecretKey");
    expect(config.runtimeConfig).not.toHaveProperty("resendApiKey");
    expect(config.runtimeConfig).not.toHaveProperty("resendFromEmail");
    expect(config.runtimeConfig).not.toHaveProperty("r2AccountId");
    expect(config.runtimeConfig).not.toHaveProperty("r2AccessKeyId");
    expect(config.runtimeConfig).not.toHaveProperty("r2SecretAccessKey");
  });

  it("reads dev bypass and public values from env outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NUXT_PUBLIC_CONVEX_URL", "https://marvelous-sparrow-497.convex.cloud");
    vi.stubEnv("NUXT_PUBLIC_AUTH_BYPASS", "true");
    vi.stubEnv("NUXT_PUBLIC_AUTH_BYPASS_USER_ID", "dev-user-2");
    vi.stubEnv("NUXT_PUBLIC_AUTH_BYPASS_ORG_ID", "dev-org-2");
    vi.stubEnv("NUXT_PUBLIC_STRIPE_PRO_PRICE_ID", "price_live_123");

    const config = await loadConfig();
    expect(config.devtools?.enabled).toBe(true);
    expect(config.runtimeConfig.public.authBypass).toBe("true");
    expect(config.runtimeConfig.public.authBypassUserId).toBe("dev-user-2");
    expect(config.runtimeConfig.public.authBypassOrgId).toBe("dev-org-2");
    expect(config.runtimeConfig.public.convexUrl).toBe(
      "https://marvelous-sparrow-497.convex.cloud",
    );
    expect(config.runtimeConfig.public.stripeProPriceId).toBe("price_live_123");
  });

  it("does not ship active test Clerk keys or placeholder Stripe prices in source", () => {
    expect(source).not.toContain("pk_test_");
    expect(source).not.toContain("price_pro_monthly");
    expect(source).not.toContain("clerkPublishableKey");
  });
});
