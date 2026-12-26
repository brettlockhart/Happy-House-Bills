import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

export interface BetterAuthUser {
  _id: string;
  email: string;
  name: string;
  emailVerified: boolean;
  twoFactorEnabled?: boolean | null;
  username?: string | null;
  createdAt?: number;
  updatedAt?: number;
  [key: string]: unknown;
}

export interface BetterAuthSession {
  _id: string;
  userId: string;
  token: string;
  expiresAt: number;
  createdAt: number;
  updatedAt?: number;
  [key: string]: unknown;
}

export interface LegacyAuthUser {
  _id: Id<"authUsers">;
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  fullName?: string;
  totpSecret?: string;
  isAdmin?: boolean;
  userStatus?: string;
  subscriptionStatus?: string;
  subscriptionEndsAt?: number;
  disabledAt?: number;
  disabledReason?: string;
  archivedAt?: number;
  preferenceDefaults?: {
    dateFormat?: string;
    autoCategorise?: boolean;
  };
  createdAt?: number;
}

export interface UserProfile {
  _id: Id<"userProfiles">;
  userId: string;
  email: string;
  role?: "user" | "admin";
  status?: "active" | "disabled" | "archived";
  mustChangePassword?: boolean;
  disabledAt?: number;
  disabledBy?: string;
  disabledReason?: string;
  archivedAt?: number;
  archivedBy?: string;
  subscriptionStatus?: string;
  subscriptionEndsAt?: number;
  preferenceDefaults?: {
    dateFormat?: string;
    autoCategorise?: boolean;
  };
  createdAt: number;
  updatedAt: number;
}

export interface ResolvedUser {
  kind: "betterAuth" | "legacy";
  userId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  betterAuthUser: BetterAuthUser | null;
  legacyUser: LegacyAuthUser | null;
  profile: UserProfile | null;
}

interface RunQueryCtx {
  runQuery?: (ref: unknown, args: unknown) => Promise<unknown>;
}

interface RunMutationCtx {
  runMutation?: (ref: unknown, args: unknown) => Promise<unknown>;
}

interface DbCtx {
  db?: {
    query: (table: string) => {
      withIndex: (
        index: string,
        cb: (q: { eq: (field: string, value: unknown) => unknown }) => unknown,
      ) => { first: () => Promise<unknown>; collect?: () => Promise<unknown[]> };
    };
    get: (id: unknown) => Promise<unknown>;
    normalizeId?: (table: string, id: string) => unknown;
    insert: (table: string, doc: Record<string, unknown>) => Promise<string>;
    patch: (id: unknown, patch: Record<string, unknown>) => Promise<void>;
  };
}

function isBetterAuthUser(value: unknown): value is BetterAuthUser {
  if (!value || typeof value !== "object") return false;
  const user = value as { _id?: unknown; email?: unknown };
  return typeof user._id === "string" && typeof user.email === "string";
}

function isBetterAuthSession(value: unknown): value is BetterAuthSession {
  if (!value || typeof value !== "object") return false;
  const session = value as { _id?: unknown; userId?: unknown };
  return typeof session._id === "string" && typeof session.userId === "string";
}

function asArrayPage(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  if (result && typeof result === "object") {
    const page = (result as { page?: unknown }).page;
    if (Array.isArray(page)) return page;
  }
  return [];
}

export async function getBetterAuthUserById(
  ctx: unknown,
  userId: string,
): Promise<BetterAuthUser | null> {
  if (!userId) return null;
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery !== "function") return null;
  try {
    const user = await runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "_id", value: userId }],
    });
    return isBetterAuthUser(user) ? user : null;
  } catch {
    return null;
  }
}

export async function findBetterAuthUsersByUsername(
  ctx: unknown,
  username: string,
): Promise<BetterAuthUser[]> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return [];
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery !== "function") {
    throw new Error("Unable to verify username availability");
  }
  const result = await runQuery(components.betterAuth.adapter.findMany, {
    model: "user",
    where: [{ field: "username", value: normalized }],
    paginationOpts: { numItems: 10, cursor: null },
  });
  return asArrayPage(result).filter(isBetterAuthUser);
}

export async function getBetterAuthSessionById(
  ctx: unknown,
  sessionId: string,
): Promise<BetterAuthSession | null> {
  if (!sessionId) return null;
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery !== "function") return null;
  try {
    const session = await runQuery(components.betterAuth.adapter.findOne, {
      model: "session",
      where: [{ field: "_id", value: sessionId }],
    });
    return isBetterAuthSession(session) ? session : null;
  } catch {
    return null;
  }
}

export async function findBetterAuthUserByEmail(
  ctx: unknown,
  email: string,
): Promise<BetterAuthUser | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery !== "function") return null;
  try {
    const user = await runQuery(components.betterAuth.adapter.findOne, {
      model: "user",
      where: [{ field: "email", value: normalized, mode: "insensitive" }],
    });
    return isBetterAuthUser(user) ? user : null;
  } catch {
    return null;
  }
}

export async function listBetterAuthUsers(ctx: unknown): Promise<BetterAuthUser[]> {
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery !== "function") return [];
  try {
    const all: BetterAuthUser[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 100; page++) {
      const result = (await runQuery(components.betterAuth.adapter.findMany, {
        model: "user",
        paginationOpts: { numItems: 100, cursor },
        sortBy: { field: "createdAt", direction: "desc" },
      })) as { page?: unknown[]; isDone?: boolean; continueCursor?: string } | unknown[];
      all.push(...asArrayPage(result).filter(isBetterAuthUser));
      if (Array.isArray(result)) break;
      const next = result?.continueCursor ?? null;
      if (result?.isDone !== false || !next || next === cursor) break;
      cursor = next;
    }
    return all;
  } catch {
    return [];
  }
}

export async function listBetterAuthSessions(
  ctx: unknown,
  userId?: string,
): Promise<BetterAuthSession[]> {
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery !== "function") return [];
  try {
    const all: BetterAuthSession[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 100; page++) {
      const result = (await runQuery(components.betterAuth.adapter.findMany, {
        model: "session",
        where: userId ? [{ field: "userId", value: userId }] : undefined,
        paginationOpts: { numItems: 100, cursor },
        sortBy: { field: "createdAt", direction: "desc" },
      })) as { page?: unknown[]; isDone?: boolean; continueCursor?: string } | unknown[];
      all.push(...asArrayPage(result).filter(isBetterAuthSession));
      if (Array.isArray(result)) break;
      const next = result?.continueCursor ?? null;
      if (result?.isDone !== false || !next || next === cursor) break;
      cursor = next;
    }
    return all;
  } catch {
    return [];
  }
}

export async function deleteBetterAuthSessions(
  ctx: unknown,
  userId: string,
): Promise<void> {
  const runMutation = (ctx as RunMutationCtx).runMutation;
  if (typeof runMutation !== "function" || !userId) {
    throw new Error("Better Auth session revocation is unavailable");
  }
  for (let attempt = 0; attempt < 20; attempt++) {
    const result = (await runMutation(components.betterAuth.adapter.deleteMany, {
      input: {
        model: "session",
        where: [{ field: "userId", value: userId }],
      },
      paginationOpts: { numItems: 100, cursor: null },
    })) as { count?: number } | undefined;
    const removed = typeof result?.count === "number" ? result.count : 0;
    if (removed === 0) break;
  }
}

export async function deleteBetterAuthSessionById(
  ctx: unknown,
  sessionId: string,
): Promise<void> {
  const runMutation = (ctx as RunMutationCtx).runMutation;
  if (typeof runMutation !== "function" || !sessionId) {
    throw new Error("Better Auth session deletion is unavailable");
  }
  const deleted = await runMutation(components.betterAuth.adapter.deleteOne, {
    input: {
      model: "session",
      where: [{ field: "_id", value: sessionId }],
    },
  });
  if (!deleted) {
    throw new Error("Session not found");
  }
}

export async function resetBetterAuthTwoFactor(
  ctx: unknown,
  userId: string,
): Promise<void> {
  const runMutation = (ctx as RunMutationCtx).runMutation;
  if (typeof runMutation !== "function" || !userId) {
    throw new Error("Better Auth two-factor reset is unavailable");
  }
  await updateBetterAuthUser(ctx, userId, { twoFactorEnabled: false });
  for (let attempt = 0; attempt < 20; attempt++) {
    const result = (await runMutation(components.betterAuth.adapter.deleteMany, {
      input: {
        model: "twoFactor",
        where: [{ field: "userId", value: userId }],
      },
      paginationOpts: { numItems: 100, cursor: null },
    })) as { count?: number } | undefined;
    const removed = typeof result?.count === "number" ? result.count : 0;
    if (removed === 0) break;
  }
  await deleteBetterAuthSessions(ctx, userId);
}

export async function deleteBetterAuthUser(
  ctx: unknown,
  userId: string,
): Promise<void> {
  const runMutation = (ctx as RunMutationCtx).runMutation;
  if (typeof runMutation !== "function" || !userId) {
    throw new Error("Better Auth user deletion is unavailable");
  }
  for (const model of ["session", "account", "twoFactor"]) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const result = (await runMutation(components.betterAuth.adapter.deleteMany, {
        input: {
          model,
          where: [{ field: "userId", value: userId }],
        },
        paginationOpts: { numItems: 100, cursor: null },
      })) as { count?: number } | undefined;
      const removed = typeof result?.count === "number" ? result.count : 0;
      if (removed === 0) break;
    }
  }
  const deleted = await runMutation(components.betterAuth.adapter.deleteOne, {
    input: {
      model: "user",
      where: [{ field: "_id", value: userId }],
    },
  });
  if (!deleted) {
    throw new Error("Better Auth user not found");
  }
}

export async function updateBetterAuthUser(
  ctx: unknown,
  userId: string,
  update: Record<string, unknown>,
): Promise<void> {
  const runMutation = (ctx as RunMutationCtx).runMutation;
  if (typeof runMutation !== "function" || !userId) {
    throw new Error("Better Auth user update is unavailable");
  }
  await runMutation(components.betterAuth.adapter.updateOne, {
    input: {
      model: "user",
      where: [{ field: "_id", value: userId }],
      update: { ...update, updatedAt: Date.now() },
    },
  });
}

export async function getLegacyAuthUserById(
  ctx: unknown,
  userId: string,
): Promise<LegacyAuthUser | null> {
  if (!userId) return null;
  const db = (ctx as DbCtx).db;
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (db) {
    try {
      const normalized =
        typeof db.normalizeId === "function"
          ? db.normalizeId("authUsers", userId)
          : (userId as Id<"authUsers">);
      if (!normalized) return null;
      const user = await db.get(normalized);
      return (user as LegacyAuthUser | null) ?? null;
    } catch {
      return null;
    }
  }
  if (typeof runQuery === "function") {
    try {
      const user = await runQuery(internal.authQueries.getUserById, { userId });
      return (user as LegacyAuthUser | null) ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function findLegacyAuthUserByEmail(
  ctx: unknown,
  email: string,
): Promise<LegacyAuthUser | null> {
  const normalized = email.trim().toLowerCase();
  const db = (ctx as DbCtx).db;
  if (!db || !normalized) return null;
  try {
    const user = await db
      .query("authUsers")
      .withIndex("by_email", (q) => q.eq("email", normalized))
      .first();
    return (user as LegacyAuthUser | null) ?? null;
  } catch {
    return null;
  }
}

export async function getUserProfile(
  ctx: unknown,
  userId: string,
): Promise<UserProfile | null> {
  if (!userId) return null;
  const db = (ctx as DbCtx).db;
  if (db) {
    try {
      const profile = await db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first();
      return (profile as UserProfile | null) ?? null;
    } catch {
      return null;
    }
  }
  const runQuery = (ctx as RunQueryCtx).runQuery;
  if (typeof runQuery === "function") {
    try {
      const profile = await runQuery(internal.profileQueries.getProfile, { userId });
      return (profile as UserProfile | null) ?? null;
    } catch {
      return null;
    }
  }
  return null;
}

export async function upsertUserProfile(
  ctx: unknown,
  userId: string,
  email: string,
  patch: Partial<Omit<UserProfile, "_id" | "userId" | "email" | "createdAt" | "updatedAt">>,
): Promise<void> {
  const db = (ctx as DbCtx).db;
  if (!db) throw new Error("Database unavailable");
  const now = Date.now();
  const existing = await getUserProfile(ctx, userId);
  if (existing) {
    await db.patch(existing._id, { ...patch, email, updatedAt: now });
    return;
  }
  const doc: Record<string, unknown> = {
    userId,
    email,
    createdAt: now,
    updatedAt: now,
  };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) doc[key] = value;
  }
  await db.insert("userProfiles", doc);
}

export async function resolveUserIdentity(
  ctx: unknown,
  userId: string,
): Promise<ResolvedUser | null> {
  const betterAuthUser = await getBetterAuthUserById(ctx, userId);
  if (betterAuthUser) {
    const profile = await getUserProfile(ctx, userId);
    return {
      kind: "betterAuth",
      userId: betterAuthUser._id,
      email: betterAuthUser.email,
      emailVerified: betterAuthUser.emailVerified === true,
      name: betterAuthUser.name ?? "",
      betterAuthUser,
      legacyUser: null,
      profile,
    };
  }
  const legacyUser = await getLegacyAuthUserById(ctx, userId);
  if (!legacyUser) return null;
  const profile = await getUserProfile(ctx, userId);
  const name =
    legacyUser.fullName ??
    [legacyUser.firstName, legacyUser.lastName].filter(Boolean).join(" ") ??
    "";
  return {
    kind: "legacy",
    userId: legacyUser._id as string,
    email: legacyUser.email,
    emailVerified: legacyUser.emailVerified === true,
    name,
    betterAuthUser: null,
    legacyUser,
    profile,
  };
}

export async function assertActiveAndVerifiedUser(
  ctx: unknown,
  userId: string,
  options?: { requireResolved?: boolean },
): Promise<void> {
  const resolved = await resolveUserIdentity(ctx, userId);
  if (!resolved) {
    if (options?.requireResolved) {
      throw new Error("Authenticated account could not be verified");
    }
    return;
  }

  const status =
    resolved.kind === "betterAuth"
      ? resolved.profile?.status
      : (resolved.profile?.status ?? resolved.legacyUser?.userStatus);
  if (status === "disabled" || status === "archived") {
    throw new Error("Account is disabled or archived");
  }

  const unverified =
    resolved.kind === "betterAuth"
      ? resolved.emailVerified !== true
      : resolved.legacyUser?.emailVerified === false;
  if (unverified) {
    throw new Error("Please verify your email address to continue");
  }
}

export function parseAdminEmails(raw?: string): Set<string> {
  const value = raw ?? process.env.ADMIN_EMAILS ?? "";
  return new Set(
    value
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmailInAllowlist(email: string): boolean {
  if (!email) return false;
  return parseAdminEmails().has(email.trim().toLowerCase());
}

export async function isAppAdminAccount(
  ctx: unknown,
  userId: string,
): Promise<boolean> {
  const runQuery = (ctx as RunQueryCtx).runQuery;
  const user = typeof runQuery === "function"
    ? await (async (): Promise<BetterAuthUser | null> => {
        try {
          const result = await runQuery(components.betterAuth.adapter.findOne, {
            model: "user",
            where: [{ field: "_id", value: userId }],
          });
          return isBetterAuthUser(result) ? result : null;
        } catch {
          throw new Error("Unable to verify account type");
        }
      })()
    : await getBetterAuthUserById(ctx, userId);
  if (user) {
    if (isAdminEmailInAllowlist(user.email)) return true;
    const profile = await getUserProfile(ctx, userId);
    return profile?.role === "admin";
  }
  const legacy = await getLegacyAuthUserById(ctx, userId);
  if (legacy) {
    if (isAdminEmailInAllowlist(legacy.email) || legacy.isAdmin === true) return true;
    const profile = await getUserProfile(ctx, userId);
    return profile?.role === "admin";
  }
  return false;
}

export async function assertNotAppAdminAccount(
  ctx: unknown,
  userId: string,
): Promise<void> {
  if (await isAppAdminAccount(ctx, userId)) {
    throw new Error("App administrator accounts must use the admin console and cannot access household features");
  }
}
