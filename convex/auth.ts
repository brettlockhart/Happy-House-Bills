import type { DatabaseReader } from "./_generated/server";
import { getBypassIdentity, isDevBypassEnabled } from "./devBypass";

function getBypassAuth(): { userId: string; orgId: string } | null {
  return getBypassIdentity();
}

export async function requireAuthenticatedUser(
  ctx: {
    auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
    db?: DatabaseReader;
  },
  sessionToken?: string,
): Promise<{ userId: string }> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity?.subject) {
    return { userId: identity.subject };
  }

  if (sessionToken && ctx.db) {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", sessionToken))
      .first();
    if (session && session.expiresAt > Date.now()) {
      return { userId: session.userId };
    }
  }

  const bypass = getBypassAuth();
  if (bypass) return { userId: bypass.userId };

  throw new Error("Unauthenticated");
}

export async function requireAuthenticatedOrg(
  ctx: {
    auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
    db?: DatabaseReader;
  },
  bypass?: boolean,
  sessionToken?: string,
): Promise<{ userId: string; orgId: string }> {
  let userId: string | null = null;
  const identity = await ctx.auth.getUserIdentity();
  if (identity?.subject) {
    userId = identity.subject;
  }

  if (!userId && sessionToken && ctx.db) {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", sessionToken))
      .first();
    if (session && session.expiresAt > Date.now()) {
      userId = session.userId;
    }
  }

  const envBypass = getBypassAuth();
  if (!userId && envBypass) return envBypass;
  if (!userId && bypass && isDevBypassEnabled()) {
    return { userId: "dev-user", orgId: "dev-org" };
  }
  if (!userId) {
    throw new Error("Unauthenticated");
  }

  let orgId = userId;

  if (ctx.db) {
    let membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", userId).eq("userId", userId))
      .first();
    if (
      !membership ||
      membership.status !== "active" ||
      membership.deletedAt !== undefined
    ) {
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .collect();
      const active = memberships
        .filter((item) => item.status === "active" && item.deletedAt === undefined)
        .sort((first, second) => first.createdAt - second.createdAt)[0];
      if (active) {
        orgId = active.orgId;
        membership = active;
      }
    }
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
  const identity = await ctx.auth.getUserIdentity();
  if (!identity?.subject) {
    const envBypass = getBypassAuth();
    if (envBypass) return { userId: envBypass.userId, orgId: envBypass.orgId };
    if (bypass && isDevBypassEnabled()) {
      return { userId: "dev-user", orgId: clientOrgId || "dev-org" };
    }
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