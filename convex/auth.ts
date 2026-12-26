import type { DatabaseReader } from "./_generated/server";
import { getBypassIdentity, isDevBypassEnabled } from "./devBypass";
import { assertActiveAndVerifiedUser, assertNotAppAdminAccount } from "./authIdentity";
import { internal } from "./_generated/api";

interface MembershipRow {
  _id: string;
  orgId: string;
  userId: string;
  role: string;
  status: string;
  createdAt: number;
  deletedAt?: number;
}

interface AuthContextLike {
  auth: {
    getUserIdentity: () => Promise<{
      subject: string;
      tokenIdentifier?: string;
      issuer?: string;
    } | null>;
  };
  db?: DatabaseReader;
  runQuery?: unknown;
}

type RunQueryFn = (ref: unknown, args: unknown) => Promise<unknown>;

function runQueryOf(ctx: AuthContextLike): RunQueryFn | null {
  const value = (ctx as { runQuery?: unknown }).runQuery;
  if (typeof value !== "function") return null;
  return (value as RunQueryFn).bind(ctx) as RunQueryFn;
}

function getBypassAuth(): { userId: string; orgId: string } | null {
  return getBypassIdentity();
}

function isBetterAuthProviderIdentity(identity: {
  tokenIdentifier?: string;
  issuer?: string;
}): boolean {
  const configuredIssuer = (process.env.CONVEX_SITE_URL ?? "").trim().replace(/\/+$/, "");
  const issuer = (identity.issuer ?? "").trim().replace(/\/+$/, "");
  const tokenIdentifier = identity.tokenIdentifier ?? "";
  if (configuredIssuer) {
    if (issuer === configuredIssuer) return true;
    if (tokenIdentifier.startsWith(`${configuredIssuer}|`)) return true;
  }
  if (/^https:\/\/[a-z0-9-]+\.convex\.site$/i.test(issuer)) return true;
  return /^https:\/\/[a-z0-9-]+\.convex\.site\|/.test(tokenIdentifier);
}

function hasProviderIdentity(identity: {
  tokenIdentifier?: string;
  issuer?: string;
}): boolean {
  return isBetterAuthProviderIdentity(identity);
}

function isActiveMembership(membership: MembershipRow | null): membership is MembershipRow {
  return Boolean(
    membership &&
      membership.status === "active" &&
      membership.deletedAt === undefined,
  );
}

async function loadMembership(
  ctx: AuthContextLike,
  orgId: string,
  userId: string,
): Promise<MembershipRow | null> {
  if (ctx.db) {
    return (await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
      .first()) as MembershipRow | null;
  }
  const runQuery = runQueryOf(ctx);
  if (runQuery) {
    const membership = await runQuery(internal.membershipQueries.getMembership, {
      orgId,
      userId,
    });
    return (membership as MembershipRow | null) ?? null;
  }
  return null;
}

async function loadActiveMemberships(
  ctx: AuthContextLike,
  userId: string,
): Promise<MembershipRow[]> {
  if (ctx.db) {
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .collect();
    return (memberships as unknown as MembershipRow[])
      .filter((item) => isActiveMembership(item))
      .sort((first, second) => first.createdAt - second.createdAt);
  }
  const runQuery = runQueryOf(ctx);
  if (runQuery) {
    const memberships = await runQuery(
      internal.membershipQueries.listActiveMemberships,
      { userId },
    );
    return ((memberships as MembershipRow[] | null) ?? []).slice();
  }
  return [];
}

export async function requireAuthenticatedUser(
  ctx: AuthContextLike,
  sessionToken?: string,
): Promise<{ userId: string }> {
  const identity = await ctx.auth.getUserIdentity();
  if (identity?.subject) {
    await assertActiveAndVerifiedUser(ctx, identity.subject, {
      requireResolved: hasProviderIdentity(identity),
    });
    await assertNotAppAdminAccount(ctx, identity.subject);
    return { userId: identity.subject };
  }

  if (sessionToken && ctx.db) {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", sessionToken))
      .first();
    if (session && session.expiresAt > Date.now()) {
      await assertActiveAndVerifiedUser(ctx, session.userId, {
        requireResolved: true,
      });
      await assertNotAppAdminAccount(ctx, session.userId);
      return { userId: session.userId };
    }
  }

  const bypass = getBypassAuth();
  if (bypass) return { userId: bypass.userId };

  throw new Error("Unauthenticated");
}

export async function requireAuthenticatedOrg(
  ctx: AuthContextLike,
  bypass?: boolean,
  sessionToken?: string,
): Promise<{ userId: string; orgId: string }> {
  let userId: string | null = null;
  let requireResolved = false;
  const identity = await ctx.auth.getUserIdentity();
  if (identity?.subject) {
    userId = identity.subject;
    requireResolved = hasProviderIdentity(identity);
  }

  if (!userId && sessionToken && ctx.db) {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", sessionToken))
      .first();
    if (session && session.expiresAt > Date.now()) {
      userId = session.userId;
      requireResolved = true;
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

  await assertActiveAndVerifiedUser(ctx, userId, { requireResolved });
  await assertNotAppAdminAccount(ctx, userId);

  let orgId = userId;

  const canCheckMembership = Boolean(ctx.db) || Boolean(runQueryOf(ctx));
  if (canCheckMembership) {
    let membership = await loadMembership(ctx, userId, userId);
    if (!isActiveMembership(membership)) {
      const activeMemberships = await loadActiveMemberships(ctx, userId);
      const active = activeMemberships[0] ?? null;
      if (active) {
        orgId = active.orgId;
        membership = active;
      } else {
        membership = null;
      }
    }
    if (!isActiveMembership(membership)) {
      throw new Error("Membership not active");
    }
  }

  return { userId, orgId };
}

export async function requireAuthenticatedOrgFor(
  ctx: AuthContextLike,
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

  const canCheckMembership = Boolean(ctx.db) || Boolean(runQueryOf(ctx));
  if (canCheckMembership) {
    const membership = await loadMembership(ctx, clientOrgId, userId);
    if (!isActiveMembership(membership)) {
      throw new Error("Membership not active for this organisation");
    }
  }

  return { userId, orgId: clientOrgId };
}
