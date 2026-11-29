import type { UserIdentity } from "convex/server";
import type { DatabaseReader } from "./_generated/server";

const CLERK_ORG_ID = "org_id";

function getBypassAuth(): { userId: string; orgId: string } | null {
  // Explicit dev-only bypass. Set HHB_DEV_BYPASS=1 in Convex env on a
  // NON-production deployment only. Uses a custom name to avoid Convex
  // platform interception of reserved AUTH_* env vars.
  if (process.env.HHB_DEV_BYPASS !== "1") return null;
  // Defense-in-depth: never allow the bypass on a cloud deployment,
  // regardless of the env var being set. Only localhost/local backends.
  const cloudUrl = process.env.CONVEX_CLOUD_URL || "";
  const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(cloudUrl);
  if (!isLocal) return null;
  const userId = process.env.HHB_DEV_BYPASS_USER_ID?.trim() || "dev-user";
  const orgId = process.env.HHB_DEV_BYPASS_ORG_ID?.trim() || "dev-org";
  return { userId, orgId };
}

export async function requireAuthenticatedUser(
  ctx: { auth: { getUserIdentity: () => Promise<UserIdentity | null> } },
): Promise<{ userId: string }> {
  const bypass = getBypassAuth();
  if (bypass) return { userId: bypass.userId };

  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated");
  }
  const userId = identity.subject;
  if (!userId) {
    throw new Error("Unauthenticated");
  }
  return { userId };
}

export async function requireAuthenticatedOrg(
  ctx: {
    auth: { getUserIdentity: () => Promise<UserIdentity | null> };
    db?: DatabaseReader;
  },
  bypass?: boolean,
): Promise<{ userId: string; orgId: string }> {
  // Env-based bypass (only works on local dev backends).
  const envBypass = getBypassAuth();
  if (envBypass) return envBypass;

  // Client-supplied bypass param: ONLY honored when HHB_DEV_BYPASS=1 is set
  // server-side AND we're on a local backend. This prevents any client from
  // bypassing auth on a cloud deployment, even if they pass bypass=true.
  if (bypass && process.env.HHB_DEV_BYPASS === "1") {
    const cloudUrl = process.env.CONVEX_CLOUD_URL || "";
    const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(cloudUrl);
    if (isLocal) {
      return { userId: "dev-user", orgId: "dev-org" };
    }
  }

  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated");
  }

  const userId = identity.subject;
  const orgId = (identity as Record<string, unknown>)[CLERK_ORG_ID] as
    | string
    | undefined;

  if (!userId || !orgId) {
    throw new Error("Unauthenticated or no organisation");
  }

  // SEC-007: verify local membership is active (revokes access for deleted users)
  if (ctx.db) {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
      .first();
    if (
      !membership ||
      membership.status !== "active" ||
      membership.deletedAt !== undefined
    ) {
      throw new Error("Membership not active");
    }
  }

  return { userId, orgId };
}
