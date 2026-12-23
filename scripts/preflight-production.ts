import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { exit } from "node:process";
import { pathToFileURL } from "node:url";

export interface PreflightCheck {
  name: string;
  passed: boolean;
  detail: string;
}

type EnvLike = Record<string, string | undefined>;

export const CURRENT_CONVEX_URL = "https://marvelous-sparrow-497.convex.cloud";
export const CURRENT_CONVEX_DEPLOYMENT = "marvelous-sparrow-497";
export const PLACEHOLDER_STRIPE_PRICE_ID = "price_pro_monthly";
const FORBIDDEN_BUNDLE_MARKERS = ["pk_test_", PLACEHOLDER_STRIPE_PRICE_ID];
const BUNDLE_EXTENSIONS = [".js", ".mjs", ".cjs", ".html", ".json"];

function isEnabled(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

function normalizeUrl(value: string | undefined): string {
  return (value ?? "").trim().replace(/\/+$/, "");
}

function isValidCurrentConvexUrl(convexUrl: string): boolean {
  if (!convexUrl) return false;
  try {
    const parsed = new URL(convexUrl);
    const expected = new URL(CURRENT_CONVEX_URL);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname === expected.hostname &&
      parsed.port === "" &&
      parsed.username === "" &&
      parsed.password === "" &&
      (parsed.pathname === "" || parsed.pathname === "/") &&
      parsed.search === "" &&
      parsed.hash === ""
    );
  } catch {
    return false;
  }
}

export function validateProductionEnvironment(env: EnvLike): PreflightCheck[] {
  const publicConvexUrl = normalizeUrl(env.NUXT_PUBLIC_CONVEX_URL);
  const serverConvexUrl = normalizeUrl(env.CONVEX_URL);
  const convexUrl = publicConvexUrl || serverConvexUrl;
  const stripePriceId = env.NUXT_PUBLIC_STRIPE_PRO_PRICE_ID?.trim() || "";
  const bypassEnabled =
    isEnabled(env.HHB_DEV_BYPASS) || isEnabled(env.NUXT_PUBLIC_AUTH_BYPASS);
  const urlValid = isValidCurrentConvexUrl(convexUrl);

  const configuredCheck: PreflightCheck = {
    name: "Convex URL configured",
    passed: convexUrl.length > 0,
    detail: convexUrl
      ? "Convex URL present"
      : "NUXT_PUBLIC_CONVEX_URL or CONVEX_URL is required",
  };

  const urlCheck: PreflightCheck = {
    name: "Current production Convex URL",
    passed: urlValid,
    detail: urlValid
      ? `Matches current data backend (${CURRENT_CONVEX_URL})`
      : `Must be exactly ${CURRENT_CONVEX_URL} with no credentials, port, path, query or hash`,
  };

  const consistencyPassed =
    !publicConvexUrl || !serverConvexUrl || publicConvexUrl === serverConvexUrl;
  const consistencyCheck: PreflightCheck = {
    name: "Convex URL values agree",
    passed: consistencyPassed,
    detail: consistencyPassed
      ? "NUXT_PUBLIC_CONVEX_URL and CONVEX_URL agree"
      : "NUXT_PUBLIC_CONVEX_URL and CONVEX_URL must point at the same deployment",
  };

  const bypassCheck: PreflightCheck = {
    name: "Local dev bypasses disabled",
    passed: !bypassEnabled,
    detail: bypassEnabled
      ? "HHB_DEV_BYPASS and NUXT_PUBLIC_AUTH_BYPASS must be disabled"
      : "No local dev bypass flags enabled",
  };

  const stripeCheck: PreflightCheck = {
    name: "Stripe price ID not a placeholder",
    passed: stripePriceId !== PLACEHOLDER_STRIPE_PRICE_ID,
    detail:
      stripePriceId === PLACEHOLDER_STRIPE_PRICE_ID
        ? "NUXT_PUBLIC_STRIPE_PRO_PRICE_ID must be a real Stripe price ID or unset"
        : stripePriceId
          ? "Stripe price ID configured"
          : "Stripe price ID not set; paid upgrades are disabled until configured",
  };

  return [
    configuredCheck,
    urlCheck,
    consistencyCheck,
    bypassCheck,
    stripeCheck,
  ];
}

export function validateBundleText(
  text: string,
  label = "bundle",
): PreflightCheck[] {
  const found = FORBIDDEN_BUNDLE_MARKERS.filter((marker) => text.includes(marker));
  return [
    {
      name: `Production bundle clean (${label})`,
      passed: found.length === 0,
      detail:
        found.length === 0
          ? "No test/placeholder markers found"
          : `Forbidden markers found: ${found.join(", ")}`,
    },
  ];
}

function runtimeStringValue(text: string, key: string): string | null {
  const match = text.match(new RegExp(`${key}\\s*:\\s*["']([^"']*)["']`));
  return match ? match[1] ?? "" : null;
}

export function validateBundleContents(
  contents: ReadonlyArray<{ label: string; text: string }>,
): PreflightCheck[] {
  if (contents.length === 0) {
    return [
      {
        name: "Production bundle exists",
        passed: false,
        detail: "No JavaScript/HTML/JSON files found in the build output",
      },
    ];
  }

  const markerFailures: string[] = [];
  for (const content of contents) {
    const found = FORBIDDEN_BUNDLE_MARKERS.filter((marker) => content.text.includes(marker));
    if (found.length > 0) {
      markerFailures.push(`${content.label} (${found.join(", ")})`);
    }
  }
  const markerCheck: PreflightCheck = {
    name: "Production bundle markers clean",
    passed: markerFailures.length === 0,
    detail:
      markerFailures.length === 0
        ? `${contents.length} files scanned; no test/placeholder markers found`
        : `Forbidden markers found in: ${markerFailures.join("; ")}`,
  };

  const combined = contents.map((content) => content.text).join("\n");
  const convexUrls = Array.from(
    new Set(combined.match(/https:\/\/[a-z0-9-]+\.convex\.cloud/g) ?? []),
  );
  const expectedHost = new URL(CURRENT_CONVEX_URL).hostname;
  const unexpectedUrls = convexUrls.filter((url) => new URL(url).hostname !== expectedHost);
  const backendCheck: PreflightCheck = {
    name: "Production bundle targets current Convex backend",
    passed: convexUrls.includes(CURRENT_CONVEX_URL) && unexpectedUrls.length === 0,
    detail:
      convexUrls.includes(CURRENT_CONVEX_URL) && unexpectedUrls.length === 0
        ? `Only ${CURRENT_CONVEX_URL} found`
        : unexpectedUrls.length > 0
          ? `Unexpected Convex deployment URLs: ${unexpectedUrls.join(", ")}`
          : `Expected ${CURRENT_CONVEX_URL} was not found in the bundle`,
  };

  const authBypass = runtimeStringValue(combined, "authBypass");
  const authBypassUserId = runtimeStringValue(combined, "authBypassUserId");
  const authBypassOrgId = runtimeStringValue(combined, "authBypassOrgId");
  const bypassSafe =
    authBypass === "false" && authBypassUserId === "" && authBypassOrgId === "";
  const bypassCheck: PreflightCheck = {
    name: "Production bundle auth bypass disabled",
    passed: bypassSafe,
    detail: bypassSafe
      ? "authBypass is false with no development bypass IDs"
      : `Expected authBypass "false" and empty bypass IDs; found ${JSON.stringify({ authBypass, authBypassUserId, authBypassOrgId })}`,
  };

  return [markerCheck, backendCheck, bypassCheck];
}

function collectBundleFiles(directory: string): string[] {
  if (!existsSync(directory)) return [];
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const fullPath = join(directory, entry);
    const stats = statSync(fullPath);
    if (stats.isDirectory()) {
      files.push(...collectBundleFiles(fullPath));
    } else if (BUNDLE_EXTENSIONS.some((extension) => entry.endsWith(extension))) {
      files.push(fullPath);
    }
  }
  return files;
}

export function validateProductionBundle(distDirectory: string): PreflightCheck[] {
  if (!existsSync(distDirectory)) {
    return [
      {
        name: "Production bundle exists",
        passed: false,
        detail: `Build output not found at ${distDirectory}; run npm run build first`,
      },
    ];
  }
  const files = collectBundleFiles(distDirectory);
  if (files.length === 0) {
    return [
      {
        name: "Production bundle exists",
        passed: false,
        detail: `No bundle files found in ${distDirectory}`,
      },
    ];
  }
  return validateBundleContents(
    files.map((file) => ({
      label: file.slice(distDirectory.length + 1).replace(/\\/g, "/"),
      text: readFileSync(file, "utf-8"),
    })),
  );
}

export function validateRemoteConvexDevBypass(envNamesOutput: string): PreflightCheck {
  const names = envNamesOutput
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const bypassEnabled = names.includes("HHB_DEV_BYPASS");
  const allowCloudTestBypass = names.includes("HHB_DEV_BYPASS_ALLOW_CLOUD");
  if (bypassEnabled && !allowCloudTestBypass) {
    return {
      name: "Remote Convex dev bypass disabled",
      passed: false,
      detail: "HHB_DEV_BYPASS is set on the current Convex deployment; remove it",
    };
  }
  return {
    name: "Remote Convex dev bypass disabled",
    passed: true,
    detail: bypassEnabled
      ? "Temporary cloud dev bypass enabled (HHB_DEV_BYPASS_ALLOW_CLOUD=1)"
      : "HHB_DEV_BYPASS is not set on the current Convex deployment",
  };
}

function validateRemoteConvexDeploymentEnv(): PreflightCheck {
  try {
    const output = execSync(
      `npx convex env list --names-only --deployment ${CURRENT_CONVEX_DEPLOYMENT}`,
      {
        encoding: "utf-8",
        timeout: 30_000,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    return validateRemoteConvexDevBypass(output);
  } catch {
    return {
      name: "Remote Convex dev bypass disabled",
      passed: false,
      detail:
        "Unable to inspect the current Convex deployment environment; verify Convex login/deployment access",
    };
  }
}

function main() {
  const checks = [
    ...validateProductionEnvironment(process.env),
    ...validateProductionBundle(join(process.cwd(), "dist")),
    validateRemoteConvexDeploymentEnv(),
  ];
  for (const check of checks) {
    console.log(`[preflight] ${check.passed ? "PASS" : "FAIL"} ${check.name}: ${check.detail}`);
  }
  if (checks.some((check) => !check.passed)) {
    console.error("[preflight] Production environment checks failed");
    exit(1);
  }
  console.log("[preflight] Production environment checks passed");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
