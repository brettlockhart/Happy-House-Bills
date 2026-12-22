import { exit } from "node:process";
import { pathToFileURL } from "node:url";

export interface PreflightCheck {
  name: string;
  passed: boolean;
  detail: string;
}

type EnvLike = Record<string, string | undefined>;

const KNOWN_DEV_CONVEX_HOSTS = new Set(["marvelous-sparrow-497.convex.cloud"]);

function isEnabled(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

function isValidProductionConvexUrl(convexUrl: string): boolean {
  if (!convexUrl) return false;
  try {
    const parsed = new URL(convexUrl);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".convex.cloud") &&
      !["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) &&
      !KNOWN_DEV_CONVEX_HOSTS.has(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function validateProductionEnvironment(env: EnvLike): PreflightCheck[] {
  const convexUrl =
    env.NUXT_PUBLIC_CONVEX_URL?.trim() || env.CONVEX_URL?.trim() || "";
  const clerkKey = env.NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() || "";
  const deployment = env.CONVEX_DEPLOYMENT?.trim() || "";

  const configuredCheck: PreflightCheck = {
    name: "Convex URL configured",
    passed: convexUrl.length > 0,
    detail: convexUrl
      ? "Convex URL present"
      : "NUXT_PUBLIC_CONVEX_URL or CONVEX_URL is required",
  };

  const urlValid = isValidProductionConvexUrl(convexUrl);

  const urlCheck: PreflightCheck = {
    name: "Production Convex URL",
    passed: urlValid,
    detail: urlValid
      ? "HTTPS production Convex host"
      : "Must be an HTTPS non-development *.convex.cloud URL",
  };

  const deploymentCheck: PreflightCheck = {
    name: "Production Convex deployment",
    passed: !deployment.toLowerCase().startsWith("dev:"),
    detail: deployment
      ? deployment.startsWith("dev:")
        ? "CONVEX_DEPLOYMENT points at a dev deployment"
        : "CONVEX_DEPLOYMENT is not a dev deployment"
      : "CONVEX_DEPLOYMENT not set",
  };

  const clerkCheck: PreflightCheck = {
    name: "Live Clerk publishable key",
    passed: clerkKey.startsWith("pk_live_"),
    detail: clerkKey.startsWith("pk_live_")
      ? "Live publishable key configured"
      : "NUXT_PUBLIC_CLERK_PUBLISHABLE_KEY must be a pk_live_ key",
  };

  const bypassCheck: PreflightCheck = {
    name: "Dev bypasses disabled",
    passed: !isEnabled(env.HHB_DEV_BYPASS) && !isEnabled(env.NUXT_PUBLIC_AUTH_BYPASS),
    detail:
      !isEnabled(env.HHB_DEV_BYPASS) && !isEnabled(env.NUXT_PUBLIC_AUTH_BYPASS)
        ? "No dev bypass flags enabled"
        : "HHB_DEV_BYPASS and NUXT_PUBLIC_AUTH_BYPASS must be disabled",
  };

  return [configuredCheck, urlCheck, deploymentCheck, clerkCheck, bypassCheck];
}

function main() {
  const checks = validateProductionEnvironment(process.env);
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
