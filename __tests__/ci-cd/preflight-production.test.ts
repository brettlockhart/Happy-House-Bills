import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  CURRENT_CONVEX_SITE_URL,
  CURRENT_CONVEX_URL,
  PLACEHOLDER_STRIPE_PRICE_ID,
  validateBundleContents,
  validateBundleText,
  validateProductionBundle,
  validateProductionEnvironment,
  validateRemoteConvexDevBypass,
} from "../../scripts/preflight-production";

const tempDirs: string[] = [];

function makeTempDir(): string {
  const directory = mkdtempSync(join(tmpdir(), "tallyduo-preflight-"));
  tempDirs.push(directory);
  return directory;
}

function cleanRuntimeBundle(overrides: { convexUrl?: string; convexSiteUrl?: string; authBypass?: string; userId?: string; orgId?: string } = {}) {
  return `public:{convexUrl:"${overrides.convexUrl ?? CURRENT_CONVEX_URL}",convexSiteUrl:"${overrides.convexSiteUrl ?? CURRENT_CONVEX_SITE_URL}",authBypass:"${overrides.authBypass ?? "false"}",authBypassUserId:"${overrides.userId ?? ""}",authBypassOrgId:"${overrides.orgId ?? ""}",stripeProPriceId:""}`;
}

function validEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NUXT_PUBLIC_CONVEX_URL: CURRENT_CONVEX_URL,
    CONVEX_URL: CURRENT_CONVEX_URL,
    NUXT_PUBLIC_CONVEX_SITE_URL: CURRENT_CONVEX_SITE_URL,
    CONVEX_SITE_URL: CURRENT_CONVEX_SITE_URL,
    SITE_URL: "https://tallyduo.com",
    BETTER_AUTH_SECRET: "a-production-grade-secret-value-at-least-32-chars",
    NUXT_PUBLIC_AUTH_BYPASS: "false",
    ...overrides,
  };
}

function failedNames(env: Record<string, string | undefined>) {
  return validateProductionEnvironment(env)
    .filter((check) => !check.passed)
    .map((check) => check.name);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const directory = tempDirs.pop();
    if (directory) rmSync(directory, { recursive: true, force: true });
  }
});

describe("direct production preflight environment", () => {
  it("passes with the current production Convex backend and Better Auth config", () => {
    expect(failedNames(validEnv())).toEqual([]);
    expect(
      failedNames(validEnv({ NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_test_legacy" })),
    ).toEqual([]);
  });

  it("accepts trimmed/trailing-slash current URL and server-only config", () => {
    expect(
      failedNames(
        validEnv({
          NUXT_PUBLIC_CONVEX_URL: `  ${CURRENT_CONVEX_URL}/  `,
          CONVEX_URL: undefined,
        }),
      ),
    ).toEqual([]);
    expect(
      failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: undefined, CONVEX_URL: CURRENT_CONVEX_URL })),
    ).toEqual([]);
  });

  it("rejects missing, non-HTTPS, local or different Convex deployments", () => {
    expect(
      failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: undefined, CONVEX_URL: undefined })),
    ).toContain("Convex URL configured");
    expect(
      failedNames(
        validEnv({
          NUXT_PUBLIC_CONVEX_URL: "http://marvelous-sparrow-497.convex.cloud",
          CONVEX_URL: undefined,
        }),
      ),
    ).toContain("Current production Convex URL");
    expect(
      failedNames(
        validEnv({ NUXT_PUBLIC_CONVEX_URL: "https://localhost:3000", CONVEX_URL: undefined }),
      ),
    ).toContain("Current production Convex URL");
    expect(
      failedNames(
        validEnv({
          NUXT_PUBLIC_CONVEX_URL: "https://charming-malamute-876.convex.cloud",
          CONVEX_URL: "https://charming-malamute-876.convex.cloud",
        }),
      ),
    ).toContain("Current production Convex URL");
    expect(
      failedNames(
        validEnv({ NUXT_PUBLIC_CONVEX_URL: "https://marvelous-sparrow-497.convex.cloud.evil" }),
      ),
    ).toContain("Current production Convex URL");
  });

  it("rejects credentials, ports, paths, queries and hashes on the current host", () => {
    const variants = [
      `${CURRENT_CONVEX_URL}:444`,
      `${CURRENT_CONVEX_URL}/path`,
      `${CURRENT_CONVEX_URL}?query=1`,
      `${CURRENT_CONVEX_URL}#hash`,
      "https://user:pass@marvelous-sparrow-497.convex.cloud",
    ];
    for (const url of variants) {
      expect(failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: url, CONVEX_URL: undefined }))).toContain(
        "Current production Convex URL",
      );
    }
    expect(failedNames(validEnv({ NUXT_PUBLIC_CONVEX_URL: "not a url" }))).toContain(
      "Current production Convex URL",
    );
  });

  it("rejects mismatched public and server Convex URLs", () => {
    expect(
      failedNames(
        validEnv({
          NUXT_PUBLIC_CONVEX_URL: CURRENT_CONVEX_URL,
          CONVEX_URL: "https://charming-malamute-876.convex.cloud",
        }),
      ),
    ).toContain("Convex URL values agree");
  });

  it("rejects missing or placeholder Better Auth env, non-production SITE_URL and wrong Convex site URLs", () => {
    expect(failedNames(validEnv({ BETTER_AUTH_SECRET: undefined }))).toContain(
      "Better Auth secret configured",
    );
    expect(failedNames(validEnv({ BETTER_AUTH_SECRET: "short" }))).toContain(
      "Better Auth secret configured",
    );
    expect(
      failedNames(validEnv({ BETTER_AUTH_SECRET: "changeme".repeat(8) })),
    ).toContain("Better Auth secret configured");
    expect(failedNames(validEnv({ SITE_URL: undefined }))).toContain(
      "Production site URL configured",
    );
    expect(failedNames(validEnv({ SITE_URL: "http://localhost:3000" }))).toContain(
      "Production site URL configured",
    );
    expect(
      failedNames(validEnv({ NUXT_PUBLIC_CONVEX_SITE_URL: "https://charming-malamute-876.convex.site" })),
    ).toContain("Convex site URL configured");
    expect(
      failedNames(validEnv({ CONVEX_SITE_URL: "https://charming-malamute-876.convex.site" })),
    ).toContain("Convex site URL configured");
    expect(
      failedNames(
        validEnv({
          NUXT_PUBLIC_CONVEX_SITE_URL: "https://marvelous-sparrow-497.convex.site",
          CONVEX_SITE_URL: "https://charming-malamute-876.convex.site",
        }),
      ),
    ).toContain("Convex site URL values agree");
  });

  it("rejects enabled dev bypass flags and padded placeholder Stripe prices", () => {
    expect(failedNames(validEnv({ HHB_DEV_BYPASS: "1" }))).toContain(
      "Local dev bypasses disabled",
    );
    expect(failedNames(validEnv({ HHB_DEV_BYPASS_ALLOW_CLOUD: "1" }))).toContain(
      "Local dev bypasses disabled",
    );
    expect(failedNames(validEnv({ HHB_DEV_BYPASS_USER_ID: "dev-user" }))).toContain(
      "Local dev bypasses disabled",
    );
    expect(failedNames(validEnv({ HHB_DEV_BYPASS_ORG_ID: "dev-org" }))).toContain(
      "Local dev bypasses disabled",
    );
    expect(failedNames(validEnv({ NUXT_PUBLIC_AUTH_BYPASS: " TRUE " }))).toContain(
      "Local dev bypasses disabled",
    );
    expect(failedNames(validEnv({ NUXT_PUBLIC_AUTH_BYPASS: "false" }))).toEqual([]);
    expect(failedNames(validEnv({ NUXT_PUBLIC_AUTH_BYPASS: "0" }))).toEqual([]);
    expect(
      failedNames(
        validEnv({ NUXT_PUBLIC_STRIPE_PRO_PRICE_ID: ` ${PLACEHOLDER_STRIPE_PRICE_ID} ` }),
      ),
    ).toContain("Stripe price ID not a placeholder");
    expect(failedNames(validEnv({ NUXT_PUBLIC_STRIPE_PRO_PRICE_ID: "price_live_123" }))).toEqual([]);
    expect(failedNames(validEnv({ NUXT_PUBLIC_STRIPE_PRO_PRICE_ID: undefined }))).toEqual([]);
  });
});

describe("bundle marker and content validation", () => {
  it("returns named checks with labels and details", () => {
    const clean = validateBundleText("const key = 'pk_live_abc';", "client.js");
    expect(clean).toEqual([
      {
        name: "Production bundle clean (client.js)",
        passed: true,
        detail: "No test/placeholder markers found",
      },
    ]);
    const multiples = validateBundleText(
      `const key = "pk_test_abc"; const price = "${PLACEHOLDER_STRIPE_PRICE_ID}";`,
      "vendor.js",
    );
    expect(multiples[0]).toEqual({
      name: "Production bundle clean (vendor.js)",
      passed: false,
      detail: `Forbidden markers found: pk_test_, ${PLACEHOLDER_STRIPE_PRICE_ID}`,
    });
  });

  it("validates current backend, auth bypass values and markers across contents", () => {
    const clean = validateBundleContents([
      { label: "_worker.js/nitro.mjs", text: cleanRuntimeBundle() },
      { label: "_nuxt/app.js", text: "console.log('app');" },
    ]);
    expect(clean.every((check) => check.passed)).toBe(true);
    expect(clean.find((check) => check.name === "Production bundle targets current Convex backend")?.detail).toContain(
      CURRENT_CONVEX_URL,
    );

    const wrongBackend = validateBundleContents([
      {
        label: "_worker.js/nitro.mjs",
        text: cleanRuntimeBundle({ convexUrl: "https://charming-malamute-876.convex.cloud" }),
      },
    ]);
    expect(
      wrongBackend.find((check) => check.name === "Production bundle targets current Convex backend")
        ?.passed,
    ).toBe(false);

    const missingBackend = validateBundleContents([
      { label: "_nuxt/app.js", text: cleanRuntimeBundle().replace(CURRENT_CONVEX_URL, "") },
    ]);
    expect(
      missingBackend.find((check) => check.name === "Production bundle targets current Convex backend")
        ?.passed,
    ).toBe(false);

    const wrongSite = validateBundleContents([
      {
        label: "_worker.js/nitro.mjs",
        text: cleanRuntimeBundle({
          convexSiteUrl: "https://charming-malamute-876.convex.site",
        }),
      },
    ]);
    expect(
      wrongSite.find((check) => check.name === "Production bundle targets current Convex site")
        ?.passed,
    ).toBe(false);

    const missingSite = validateBundleContents([
      { label: "_nuxt/app.js", text: cleanRuntimeBundle().replace(CURRENT_CONVEX_SITE_URL, "") },
    ]);
    expect(
      missingSite.find((check) => check.name === "Production bundle targets current Convex site")
        ?.passed,
    ).toBe(false);

    const bypassed = validateBundleContents([
      {
        label: "_worker.js/nitro.mjs",
        text: cleanRuntimeBundle({ authBypass: "true", userId: "dev-user", orgId: "dev-org" }),
      },
    ]);
    expect(
      bypassed.find((check) => check.name === "Production bundle auth bypass disabled")?.passed,
    ).toBe(false);
    expect(
      bypassed.find((check) => check.name === "Production bundle markers clean")?.passed,
    ).toBe(false);

    const devMarker = validateBundleContents([
      { label: "_nuxt/app.js", text: "const x = 'HHB_DEV_BYPASS';" },
    ]);
    expect(
      devMarker.find((check) => check.name === "Production bundle markers clean")?.passed,
    ).toBe(false);

    const marker = validateBundleContents([
      { label: "_worker.js/nitro.mjs", text: cleanRuntimeBundle() },
      { label: "_nuxt/bad.json", text: '{"key":"pk_test_abc"}' },
    ]);
    expect(marker.find((check) => check.name === "Production bundle markers clean")).toEqual({
      name: "Production bundle markers clean",
      passed: false,
      detail: "Forbidden markers found in: _nuxt/bad.json (pk_test_)",
    });
    expect(validateBundleContents([])[0]?.passed).toBe(false);
  });
});

describe("validateProductionBundle directory scanning", () => {
  it("fails for missing and empty/non-bundle directories", () => {
    const missing = validateProductionBundle(join(makeTempDir(), "missing"));
    expect(missing[0]?.passed).toBe(false);
    expect(missing[0]?.detail).toContain("Build output not found");

    const empty = makeTempDir();
    writeFileSync(join(empty, "styles.css"), "body{}");
    const noFiles = validateProductionBundle(empty);
    expect(noFiles[0]?.passed).toBe(false);
    expect(noFiles[0]?.detail).toContain("No bundle files found");
  });

  it("recursively scans js/mjs/cjs/html/json and ignores other extensions", () => {
    const directory = makeTempDir();
    mkdirSync(join(directory, "_worker.js"), { recursive: true });
    mkdirSync(join(directory, "_nuxt"), { recursive: true });
    writeFileSync(join(directory, "_worker.js", "nitro.mjs"), cleanRuntimeBundle());
    writeFileSync(join(directory, "_nuxt", "app.js"), "console.log('ok');");
    writeFileSync(join(directory, "index.html"), "<html></html>");
    writeFileSync(join(directory, "config.json"), '{"ok":true}');
    writeFileSync(join(directory, "ignored.ts"), "const key = 'pk_test_ignored';");

    expect(validateProductionBundle(directory).every((check) => check.passed)).toBe(true);

    writeFileSync(join(directory, "_nuxt", "bad.cjs"), 'const key = "pk_test_abc";');
    const failed = validateProductionBundle(directory);
    expect(failed.find((check) => check.name === "Production bundle markers clean")).toEqual({
      name: "Production bundle markers clean",
      passed: false,
      detail: "Forbidden markers found in: _nuxt/bad.cjs (pk_test_)",
    });
  });
});
describe("remote Convex env check", () => {
  const baseRemoteAuthEnv = "BETTER_AUTH_SECRET\nSITE_URL\nCONVEX_SITE_URL\nRESEND_API_KEY\n";

  it("detects any HHB_DEV_BYPASS names without reading values", () => {
    expect(
      validateRemoteConvexDevBypass(`${baseRemoteAuthEnv}HHB_DEV_BYPASS\n`).passed,
    ).toBe(false);
    expect(
      validateRemoteConvexDevBypass(`${baseRemoteAuthEnv}HHB_DEV_BYPASS_ALLOW_CLOUD\n`).passed,
    ).toBe(false);
    expect(
      validateRemoteConvexDevBypass(`${baseRemoteAuthEnv}HHB_DEV_BYPASS_USER_ID\n`).passed,
    ).toBe(false);
    expect(
      validateRemoteConvexDevBypass(`${baseRemoteAuthEnv}HHB_DEV_BYPASS_ORG_ID\n`).passed,
    ).toBe(false);
    expect(validateRemoteConvexDevBypass(baseRemoteAuthEnv).passed).toBe(true);
  });

  it("requires Better Auth env names on the remote deployment", () => {
    expect(validateRemoteConvexDevBypass("RESEND_API_KEY\nSTRIPE_SECRET_KEY\n").passed).toBe(false);
    expect(validateRemoteConvexDevBypass("BETTER_AUTH_SECRET\n").passed).toBe(false);
    expect(validateRemoteConvexDevBypass("SITE_URL\n").passed).toBe(false);
    expect(validateRemoteConvexDevBypass("BETTER_AUTH_SECRET\nSITE_URL\n").passed).toBe(true);
    expect(validateRemoteConvexDevBypass("").passed).toBe(false);
  });
});
