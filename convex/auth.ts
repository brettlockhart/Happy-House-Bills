import type { DatabaseReader } from "./_generated/server";

function getBypassAuth(): { userId: string; orgId: string } | null {
  // Dev-only bypass. Set HHB_DEV_BYPASS=1 in Convex env.
  if (process.env.HHB_DEV_BYPASS !== "1") return null;
  const userId = process.env.HHB_DEV_BYPASS_USER_ID?.trim() || "dev-user";
  const orgId = process.env.HHB_DEV_BYPASS_ORG_ID?.trim() || "dev-org";
  return { userId, orgId };
}

export async function requireAuthenticatedUser(
  ctx: {
    auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
    db?: DatabaseReader;
  },
  sessionToken?: string,
): Promise<{ userId: string }> {
  const bypass = getBypassAuth();
  if (bypass) return { userId: bypass.userId };

  // Try session token from Better Auth
  if (sessionToken && ctx.db) {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", sessionToken))
      .first();
    if (session && session.expiresAt > Date.now()) {
      return { userId: session.userId };
    }
  }

  // Fall back to Clerk identity (for backward compatibility during migration)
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
    auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
    db?: DatabaseReader;
  },
  bypass?: boolean,
  sessionToken?: string,
): Promise<{ userId: string; orgId: string }> {
  // Env-based bypass
  const envBypass = getBypassAuth();
  if (envBypass) return envBypass;

  // Client-supplied bypass param
  if (bypass && process.env.HHB_DEV_BYPASS === "1") {
    return { userId: "dev-user", orgId: "dev-org" };
  }

  let userId: string | null = null;

  // Try session token from Better Auth
  if (sessionToken && ctx.db) {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", sessionToken))
      .first();
    if (session && session.expiresAt > Date.now()) {
      userId = session.userId;
    }
  }

  // Fall back to Clerk identity
  if (!userId) {
    const identity = await ctx.auth.getUserIdentity();
    if (identity?.subject) {
      userId = identity.subject;
    }
  }

  if (!userId) {
    throw new Error("Unauthenticated");
  }

  // Use the user's ID as the org ID (one household per user)
  const orgId = userId;

  // SEC-007: verify local membership is active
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

export async function requireAuthenticatedOrgFor(
  ctx: {
    auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
    db?: DatabaseReader;
  },
  clientOrgId: string,
  bypass?: boolean,
): Promise<{ userId: string; orgId: string }> {
  const envBypass = getBypassAuth();
  if (envBypass) return { userId: envBypass.userId, orgId: envBypass.orgId };

  if (bypass && process.env.HHB_DEV_BYPASS === "1") {
    return { userId: "dev-user", orgId: clientOrgId || "dev-org" };
  }

  const { userId } = await requireAuthenticatedUser(ctx);

  if (ctx.db) {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", clientOrgId).eq("userId", userId))
      .first();
    if (
      !membership ||
      membership.status !== "active" ||
      membership.deletedAt !== undefined
    ) {
      throw new Error("Membership not active for this organisation");
    }
  }

  return { userId, orgId: clientOrgId };
}