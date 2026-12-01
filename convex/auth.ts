import type { UserIdentity } from "convex/server";
import type { DatabaseReader } from "./_generated/server";

const CLERK_ORG_ID = "org_id";

function getBypassAuth(): { userId: string; orgId: string } | null {
  // Dev-only bypass. Set HHB_DEV_BYPASS=1 in Convex env.
  // The bypass param from clients is gated by this env var (see requireAuthenticatedOrg),
  // so it cannot be exploited unless this env var is set server-side.
  if (process.env.HHB_DEV_BYPASS !== "1") return null;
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
  // server-side. This prevents any client from bypassing auth on a deployment
  // where the dev bypass is not enabled.
  if (bypass && process.env.HHB_DEV_BYPASS === "1") {
    return { userId: "dev-user", orgId: "dev-org" };
  }

  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error("Unauthenticated");
  }

  const userId = identity.subject;
  // org_id comes from Clerk Organizations. Since we're not using Clerk
  // Organizations, fall back to using the user's subject as the org ID
  // (one household per user). When Clerk Organizations are enabled later,
  // this will automatically use the real org ID.
  const orgId = (identity as Record<string, unknown>)[CLERK_ORG_ID] as
    | string
    | undefined;

  if (!userId) {
    throw new Error("Unauthenticated or no organisation");
  }

  const effectiveOrgId = orgId || userId;

  // SEC-007: verify local membership is active (revokes access for deleted users)
  if (ctx.db) {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", effectiveOrgId).eq("userId", userId))
      .first();
    if (
      !membership ||
      membership.status !== "active" ||
      membership.deletedAt !== undefined
    ) {
      throw new Error("Membership not active");
    }
  }

  return { userId, orgId: effectiveOrgId };
}
