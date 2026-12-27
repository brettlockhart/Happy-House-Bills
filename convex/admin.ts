import { query, mutation, action, internalAction, internalMutation, internalQuery } from "./_generated/server";
import type { ActionCtx, MutationCtx, QueryCtx } from "./_generated/server";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  deleteBetterAuthSessionById,
  deleteBetterAuthSessions,
  deleteBetterAuthUser,
  getBetterAuthSessionById,
  getBetterAuthUserById,
  getUserProfile,
  isAdminEmailInAllowlist,
  listBetterAuthSessions,
  listBetterAuthUsers,
  updateBetterAuthUser,
  upsertUserProfile,
  findLegacyAuthUserByEmail,
  findBetterAuthUserByEmail,
  findBetterAuthUsersByUsername,
  resetBetterAuthTwoFactor,
  type BetterAuthUser,
  type LegacyAuthUser,
  type UserProfile,
} from "./authIdentity";
import { authComponent, createAuth } from "./betterAuth";
import { checkSensitiveOpRateLimit } from "./functions/email";
import { DEFAULT_OCR_MONTHLY_LIMIT, OCR_ABUSE_THRESHOLD, effectiveMonthlyOcrLimit } from "./lib/ocrQuota";

type AnyAdminCtx = QueryCtx | MutationCtx | ActionCtx;

const ADMIN_DESTRUCTIVE_SESSION_MAX_AGE_MS = 15 * 60 * 1000;

interface AdminCaller {
  userId: string;
  email: string;
  user: BetterAuthUser;
  profile: UserProfile | null;
  sessionId: string | null;
}

interface AuditEntryInput {
  action: string;
  targetUserId?: string;
  targetEmail?: string;
  summary: string;
  beforeState?: unknown;
  afterState?: unknown;
  outcome?: string;
}

function sessionIdFromIdentity(identity: unknown): string | null {
  if (!identity || typeof identity !== "object") return null;
  const sessionId = (identity as { sessionId?: unknown }).sessionId;
  return typeof sessionId === "string" && sessionId ? sessionId : null;
}

function serializeAuditState(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  return JSON.stringify(value);
}

function buildAuditDoc(
  actor: { userId: string; email: string },
  entry: AuditEntryInput,
): {
  adminUserId: string;
  adminEmail: string;
  action: string;
  targetUserId?: string;
  targetEmail?: string;
  summary: string;
  beforeState?: string;
  afterState?: string;
  outcome?: string;
  createdAt: number;
} {
  const doc: {
    adminUserId: string;
    adminEmail: string;
    action: string;
    targetUserId?: string;
    targetEmail?: string;
    summary: string;
    beforeState?: string;
    afterState?: string;
    outcome?: string;
    createdAt: number;
  } = {
    adminUserId: actor.userId,
    adminEmail: actor.email,
    action: entry.action,
    summary: entry.summary,
    createdAt: Date.now(),
  };
  if (entry.targetUserId !== undefined) doc.targetUserId = entry.targetUserId;
  if (entry.targetEmail !== undefined) doc.targetEmail = entry.targetEmail;
  const beforeState = serializeAuditState(entry.beforeState);
  if (beforeState !== undefined) doc.beforeState = beforeState;
  const afterState = serializeAuditState(entry.afterState);
  if (afterState !== undefined) doc.afterState = afterState;
  doc.outcome = entry.outcome ?? "completed";
  return doc;
}

async function recordAdminAccessDenied(
  ctx: AnyAdminCtx,
  subject: string | undefined,
  email: string | null | undefined,
  reason: string,
): Promise<void> {
  const db = (ctx as { db?: { insert?: unknown } }).db;
  if (!db || typeof db.insert !== "function") return;
  try {
    await (ctx as MutationCtx).db.insert("adminAuditLog", {
      adminUserId: subject ?? "unknown",
      adminEmail: email ?? "unknown",
      action: "adminAccessDenied",
      summary: reason,
      outcome: "failed",
      createdAt: Date.now(),
    });
  } catch {
    // Never mask the original authorization error.
  }
}

async function writeAdminAudit(
  ctx: MutationCtx,
  actor: { userId: string; email: string },
  entry: AuditEntryInput,
): Promise<void> {
  await ctx.db.insert("adminAuditLog", buildAuditDoc(actor, entry));
}

async function queueAdminAlert(
  ctx: AnyAdminCtx,
  payload: { type: string; subject: string; summary: string; details?: string },
): Promise<void> {
  const scheduler = (ctx as {
    scheduler?: {
      runAfter: (delayMs: number, ref: unknown, args: unknown) => Promise<unknown>;
    };
  }).scheduler;
  if (scheduler) {
    try {
      await scheduler.runAfter(
        0,
        internal.functions.adminNotifications.sendAdminAlert,
        payload,
      );
    } catch {
      // Alert delivery is best-effort and must not fail the admin action.
    }
    return;
  }
  const runAction = (ctx as {
    runAction?: (ref: unknown, args: unknown) => Promise<unknown>;
  }).runAction;
  if (typeof runAction === "function") {
    try {
      await runAction(internal.functions.adminNotifications.sendAdminAlert, payload);
    } catch {
      // Alert delivery is best-effort and must not fail the admin action.
    }
  }
}

export const consumeAdminEmailRateLimit = internalMutation({
  args: { adminUserId: v.string() },
  handler: async (ctx, args) => {
    await checkSensitiveOpRateLimit(ctx, "admin-email", args.adminUserId);
  },
});

export const consumeAdminUsernameRateLimit = internalMutation({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    await checkSensitiveOpRateLimit(ctx, "admin-username", args.username.trim().toLowerCase());
  },
});

export const claimAdminUsername = mutation({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { require2fa: false, destructive: true });
    if ((caller.user.username ?? "").trim()) {
      throw new Error("Username is already set");
    }
    const raw = args.username.trim();
    if (!/^[a-zA-Z0-9]{6,24}$/.test(raw)) {
      throw new Error("Username must be 6-24 letters or numbers");
    }
    const normalized = raw.toLowerCase();
    const matches = await findBetterAuthUsersByUsername(ctx, normalized);
    const taken = matches.some((user) => user._id !== caller.userId);
    if (taken) {
      throw new Error("Username is already taken");
    }
    await updateBetterAuthUser(ctx, caller.userId, {
      username: normalized,
      displayUsername: raw,
    });
    await writeAdminAudit(ctx, caller, {
      action: "claimAdminUsername",
      targetUserId: caller.userId,
      targetEmail: caller.email,
      summary: `Set admin username to ${normalized}`,
    });
    return { success: true, username: normalized };
  },
});

function hasDb(ctx: AnyAdminCtx): ctx is QueryCtx | MutationCtx {
  return "db" in ctx && typeof (ctx as QueryCtx).db?.query === "function";
}

async function readProfile(ctx: AnyAdminCtx, userId: string): Promise<UserProfile | null> {
  if (hasDb(ctx)) {
    return (await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first()) as UserProfile | null;
  }
  return (await ctx.runQuery(internal.admin.getInternalProfile, { userId })) as UserProfile | null;
}

function assertNotEnvManagedAdmin(target: BetterAuthUser): void {
  if (isAdminEmailInAllowlist(target.email)) {
    throw new Error(
      "This admin is managed by ADMIN_EMAILS. Remove the address from the Convex deployment env first.",
    );
  }
}

async function readLegacyUserByEmail(
  ctx: QueryCtx | MutationCtx,
  email: string,
): Promise<LegacyAuthUser | null> {
  return findLegacyAuthUserByEmail(ctx, email);
}

async function requireValidAdminSession(ctx: AnyAdminCtx, caller: AdminCaller): Promise<void> {
  if (!caller.sessionId) {
    throw new Error("Admin session could not be verified. Please sign in again");
  }
  const session = await getBetterAuthSessionById(ctx, caller.sessionId);
  const now = Date.now();
  if (
    !session ||
    session.userId !== caller.userId ||
    session.expiresAt <= now
  ) {
    throw new Error("Admin session is no longer valid. Please sign in again");
  }
}

async function requireFreshAdminSession(ctx: AnyAdminCtx, caller: AdminCaller): Promise<void> {
  if (!caller.sessionId) {
    throw new Error("Recent re-authentication is required for this admin action");
  }
  const session = await getBetterAuthSessionById(ctx, caller.sessionId);
  const now = Date.now();
  if (
    !session ||
    session.userId !== caller.userId ||
    session.expiresAt <= now ||
    now - session.createdAt > ADMIN_DESTRUCTIVE_SESSION_MAX_AGE_MS
  ) {
    throw new Error(
      "Recent re-authentication is required for this admin action. Please sign out and sign in again.",
    );
  }
}

async function requireAdmin(
  ctx: AnyAdminCtx,
  options?: { destructive?: boolean; require2fa?: boolean },
): Promise<AdminCaller> {
  const identity = await ctx.auth.getUserIdentity();
  const subject = identity?.subject;
  if (!subject) {
    await recordAdminAccessDenied(ctx, subject, null, "Admin request without identity");
    throw new Error("Unauthorized — admin access required");
  }

  const user = await getBetterAuthUserById(ctx, subject);
  if (!user) {
    await recordAdminAccessDenied(ctx, subject, null, "Admin access requires a Better Auth user");
    throw new Error("Unauthorized — admin access requires a Better Auth user");
  }
  if (user.emailVerified !== true) {
    await recordAdminAccessDenied(ctx, subject, user.email, "Admin email must be verified");
    throw new Error("Unauthorized — admin email must be verified");
  }

  const profile = await readProfile(ctx, user._id);
  if (profile?.status === "disabled" || profile?.status === "archived") {
    await recordAdminAccessDenied(ctx, subject, user.email, "Admin account is disabled");
    throw new Error("Unauthorized — admin account is disabled");
  }
  if (profile?.mustChangePassword === true) {
    await recordAdminAccessDenied(ctx, subject, user.email, "Admin password setup is not complete");
    throw new Error("Unauthorized — admin password setup is not complete");
  }

  const isAdmin =
    isAdminEmailInAllowlist(user.email) || profile?.role === "admin";
  if (!isAdmin) {
    await recordAdminAccessDenied(ctx, subject, user.email, "Non-admin tried to access admin endpoint");
    throw new Error("Unauthorized — admin access required");
  }
  if (options?.require2fa !== false && user.twoFactorEnabled !== true) {
    await recordAdminAccessDenied(ctx, subject, user.email, "Admin 2FA is not enabled");
    throw new Error("Unauthorized — two-factor authentication is required for admin access");
  }

  const caller: AdminCaller = {
    userId: user._id,
    email: user.email,
    user,
    profile,
    sessionId: sessionIdFromIdentity(identity),
  };

  await requireValidAdminSession(ctx, caller);

  try {
    if (options?.destructive) {
      await requireFreshAdminSession(ctx, caller);
    }
  } catch (error) {
    await recordAdminAccessDenied(ctx, caller.userId, caller.email, (error as Error).message);
    throw error;
  }

  return caller;
}

export const getAdminStatus = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    const subject = identity?.subject;
    if (!subject) {
      return {
        authenticated: false,
        isAdmin: false,
        email: null as string | null,
        emailVerified: false,
        twoFactorEnabled: false,
        twoFactorSetupRequired: false,
      };
    }
    const user = await getBetterAuthUserById(ctx, subject);
    if (!user) {
      return {
        authenticated: false,
        isAdmin: false,
        email: null as string | null,
        emailVerified: false,
        twoFactorEnabled: false,
        twoFactorSetupRequired: false,
      };
    }
    const profile = await getUserProfile(ctx, user._id);
    const isDisabled = profile?.status === "disabled" || profile?.status === "archived";
    const twoFactorEnabled = user.twoFactorEnabled === true;
    const isAdmin =
      !isDisabled &&
      user.emailVerified === true &&
      isUserAdmin(user.email, profile);
    return {
      authenticated: true,
      isAdmin,
      email: user.email,
      emailVerified: user.emailVerified === true,
      twoFactorEnabled,
      twoFactorSetupRequired: isAdmin && !twoFactorEnabled,
      username: user.username ?? null,
      usernameSetupRequired: isAdmin && !(user.username ?? "").trim(),
      passwordSetupRequired: isAdmin && profile?.mustChangePassword === true,
    };
  },
});

export const listAuditArchives = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const archives = await ctx.db
      .query("adminAuditArchives")
      .withIndex("by_createdAt")
      .order("desc")
      .take(50);
    return archives.map((archive) => ({
      _id: archive._id,
      rowCount: archive.rowCount,
      format: archive.format,
      fromCreatedAt: archive.fromCreatedAt,
      toCreatedAt: archive.toCreatedAt,
      createdAt: archive.createdAt,
    }));
  },
});

export const getAuditArchiveContent = action({
  args: { archiveId: v.id("adminAuditArchives") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const archive = (await ctx.runQuery(internal.admin.getAuditArchiveInternal, {
      archiveId: args.archiveId,
    })) as { storageId: Id<"_storage">; rowCount: number; createdAt: number } | null;
    if (!archive) throw new Error("Audit archive not found");
    const blob = await ctx.storage.get(archive.storageId);
    if (!blob) throw new Error("Audit archive content is unavailable");
    return {
      content: await blob.text(),
      rowCount: archive.rowCount,
      createdAt: archive.createdAt,
    };
  },
});

export const getAuditArchiveInternal = internalQuery({
  args: { archiveId: v.id("adminAuditArchives") },
  handler: async (ctx, args) => {
    const archive = await ctx.db.get(args.archiveId);
    if (!archive) return null;
    return {
      storageId: archive.storageId,
      rowCount: archive.rowCount,
      createdAt: archive.createdAt,
    };
  },
});

export const recordAdminAuditInternal = internalMutation({
  args: {
    adminUserId: v.string(),
    adminEmail: v.string(),
    action: v.string(),
    targetUserId: v.optional(v.string()),
    targetEmail: v.optional(v.string()),
    summary: v.string(),
    beforeState: v.optional(v.string()),
    afterState: v.optional(v.string()),
    outcome: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    return await ctx.db.insert("adminAuditLog", {
      ...args,
      outcome: args.outcome ?? "completed",
      createdAt: Date.now(),
    });
  },
});

export const completeAdminAuditInternal = internalMutation({
  args: {
    auditId: v.id("adminAuditLog"),
    outcome: v.string(),
    afterState: v.optional(v.string()),
    summary: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const patch: Record<string, unknown> = { outcome: args.outcome };
    if (args.afterState !== undefined) patch.afterState = args.afterState;
    if (args.summary !== undefined) patch.summary = args.summary;
    await ctx.db.patch(args.auditId, patch);
  },
});

export const listAuditLog = query({
  args: {
    limit: v.optional(v.number()),
    action: v.optional(v.string()),
    adminUserId: v.optional(v.string()),
    targetUserId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = Math.min(Math.max(Math.trunc(args.limit ?? 200), 1), 500);
    const rows = args.adminUserId
      ? await ctx.db
          .query("adminAuditLog")
          .withIndex("by_admin", (q) => q.eq("adminUserId", args.adminUserId as string))
          .order("desc")
          .take(500)
      : args.targetUserId
        ? await ctx.db
            .query("adminAuditLog")
            .withIndex("by_target", (q) => q.eq("targetUserId", args.targetUserId as string))
            .order("desc")
            .take(500)
        : await ctx.db
            .query("adminAuditLog")
            .withIndex("by_createdAt")
            .order("desc")
            .take(500);
    return rows
      .filter((row) => {
        if (args.action && row.action !== args.action) return false;
        if (args.adminUserId && row.adminUserId !== args.adminUserId) return false;
        if (args.targetUserId && row.targetUserId !== args.targetUserId) return false;
        return true;
      })
      .slice(0, limit)
      .map((row) => ({
        _id: row._id,
        adminUserId: row.adminUserId,
        adminEmail: row.adminEmail,
        action: row.action,
        targetUserId: row.targetUserId ?? null,
        targetEmail: row.targetEmail ?? null,
        summary: row.summary,
        beforeState: row.beforeState ?? null,
        afterState: row.afterState ?? null,
        outcome: (row as { outcome?: string }).outcome ?? "completed",
        createdAt: row.createdAt,
      }));
  },
});

async function listProfileMap(
  ctx: QueryCtx | MutationCtx | ActionCtx,
): Promise<Map<string, UserProfile>> {
  const profiles = hasDb(ctx)
    ? ((await ctx.db.query("userProfiles").collect()) as UserProfile[])
    : ((await ctx.runQuery(internal.admin.listInternalProfiles, {})) as UserProfile[]);
  return new Map(profiles.map((profile) => [profile.userId, profile]));
}

function isUserAdmin(email: string, profile: UserProfile | null | undefined): boolean {
  return isAdminEmailInAllowlist(email) || profile?.role === "admin";
}

function isUsableAdmin(
  user: BetterAuthUser,
  profile: UserProfile | null | undefined,
): boolean {
  if (!isUserAdmin(user.email, profile)) return false;
  if (user.emailVerified !== true || user.twoFactorEnabled !== true) return false;
  return profile?.status !== "disabled" && profile?.status !== "archived";
}

function adminSourceFor(
  email: string,
  profile: UserProfile | null | undefined,
): "env" | "role" | "both" | null {
  const envManaged = isAdminEmailInAllowlist(email);
  const roleManaged = profile?.role === "admin";
  if (envManaged && roleManaged) return "both";
  if (envManaged) return "env";
  if (roleManaged) return "role";
  return null;
}

async function countAdminUsers(ctx: AnyAdminCtx): Promise<number> {
  const users = await listBetterAuthUsers(ctx);
  const profileMap = await listProfileMap(ctx);
  return users.filter((user) => isUsableAdmin(user, profileMap.get(user._id))).length;
}

async function getTargetUser(
  ctx: AnyAdminCtx,
  userId: string,
): Promise<BetterAuthUser> {
  const user = await getBetterAuthUserById(ctx, userId);
  if (!user) {
    throw new Error("User not found");
  }
  return user;
}

async function assertNotLastAdmin(
  ctx: AnyAdminCtx,
  target: BetterAuthUser,
  message: string,
): Promise<void> {
  const profile = await readProfile(ctx, target._id);
  if (!isUsableAdmin(target, profile)) return;
  const adminCount = await countAdminUsers(ctx);
  if (adminCount <= 1) {
    throw new Error(message);
  }
}

async function deleteLegacySessionsForUser(
  ctx: MutationCtx,
  legacyUserId: Id<"authUsers">,
): Promise<void> {
  const sessions = await ctx.db
    .query("authSessions")
    .withIndex("by_userId", (q) => q.eq("userId", legacyUserId))
    .collect();
  for (const session of sessions) {
    await ctx.db.delete(session._id);
  }
}

async function cleanupLegacyUserRows(
  ctx: MutationCtx,
  email: string,
): Promise<void> {
  const legacy = await readLegacyUserByEmail(ctx, email);
  if (!legacy) return;
  await deleteLegacySessionsForUser(ctx, legacy._id);
  const legacyLegacyUserId = legacy._id as unknown as string;
  const backupCodes = await ctx.db
    .query("authBackupCodes")
    .withIndex("by_userId", (q) => q.eq("userId", legacyLegacyUserId as Id<"authUsers">))
    .collect();
  for (const row of backupCodes) await ctx.db.delete(row._id);
  const emailTokens = await ctx.db
    .query("authEmailTokens")
    .withIndex("by_userId", (q) => q.eq("userId", legacyLegacyUserId as Id<"authUsers">))
    .collect();
  for (const row of emailTokens) await ctx.db.delete(row._id);
  const resets = await ctx.db
    .query("authPasswordResets")
    .withIndex("by_userId", (q) => q.eq("userId", legacyLegacyUserId as Id<"authUsers">))
    .collect();
  for (const row of resets) await ctx.db.delete(row._id);
  const codes = await ctx.db
    .query("authVerificationCodes")
    .withIndex("by_userId", (q) => q.eq("userId", legacyLegacyUserId as Id<"authUsers">))
    .collect();
  for (const row of codes) await ctx.db.delete(row._id);
  await ctx.db.delete(legacy._id);
}

async function deleteProfileRow(ctx: MutationCtx, userId: string): Promise<void> {
  const profile = await getUserProfile(ctx, userId);
  if (profile) {
    await ctx.db.delete(profile._id);
  }
}

export const getInternalProfile = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, args) => getUserProfile(ctx, args.userId),
});

export const listInternalProfiles = internalQuery({
  args: {},
  handler: async (ctx) => ctx.db.query("userProfiles").collect(),
});

// --- Terminal-only admin bootstrap ---

function generateBootstrapPassword(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return `${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}Aa1!`;
}

export const findUserByEmailInternal = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => findBetterAuthUserByEmail(ctx, args.email),
});

export const isUsernameTakenInternal = internalQuery({
  args: { username: v.string() },
  handler: async (ctx, args) => {
    const matches = await findBetterAuthUsersByUsername(ctx, args.username);
    return matches.length > 0;
  },
});

export const finalizeBootstrapAdminInternal = internalMutation({
  args: { userId: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    await upsertUserProfile(ctx, args.userId, args.email, {
      role: "admin",
      status: "active",
      mustChangePassword: true,
    });
  },
});

export const completeAdminSetupInternal = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const profile = await getUserProfile(ctx, args.userId);
    if (profile?.role === "admin" && profile.mustChangePassword === true) {
      await ctx.db.patch(profile._id, { mustChangePassword: false, updatedAt: Date.now() });
    }
    await updateBetterAuthUser(ctx, args.userId, { emailVerified: true });
    if (profile?.email) {
      await ctx.db.insert("authSecurityEvents", {
        type: "password_changed",
        email: profile.email,
        userId: args.userId,
        createdAt: Date.now(),
      });
    }
  },
});

export const sendAdminSetupLinkInternal = internalAction({
  args: { userId: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    const profile = (await ctx.runQuery(internal.admin.getInternalProfile, {
      userId: args.userId,
    })) as UserProfile | null;
    if (!profile || profile.role !== "admin" || profile.mustChangePassword !== true) {
      return { sent: false };
    }
    const { auth } = await authComponent.getAuth(createAuth, ctx);
    await auth.api.requestPasswordReset({
      body: { email: args.email, redirectTo: `${adminSiteUrl()}/reset-password` },
    });
    return { sent: true };
  },
});

export const bootstrapAdmin = internalAction({
  args: { email: v.string(), username: v.string() },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error("Invalid email address");
    }
    const rawUsername = args.username.trim();
    if (!/^[a-zA-Z0-9]{6,24}$/.test(rawUsername)) {
      throw new Error("Username must be 6-24 letters or numbers");
    }
    const normalizedUsername = rawUsername.toLowerCase();
    const existingUser = await ctx.runQuery(internal.admin.findUserByEmailInternal, { email });
    if (existingUser) {
      throw new Error("A user with this email already exists");
    }
    const usernameTaken = await ctx.runQuery(internal.admin.isUsernameTakenInternal, {
      username: normalizedUsername,
    });
    if (usernameTaken) {
      throw new Error("Username is already taken");
    }

    const { auth } = await authComponent.getAuth(createAuth, ctx);
    const result = await auth.api.signUpEmail({
      body: { email, password: generateBootstrapPassword(), name: "App Admin" },
    });
    const created = result as { user?: { id?: string } } | null;
    const userId = created?.user?.id ?? null;
    if (!userId) {
      throw new Error("Could not create admin account");
    }
    await updateBetterAuthUser(ctx, userId, {
      username: normalizedUsername,
      displayUsername: rawUsername,
    });
    await ctx.runMutation(internal.admin.finalizeBootstrapAdminInternal, { userId, email });
    await ctx.runMutation(internal.admin.recordAdminAuditInternal, {
      adminUserId: "system",
      adminEmail: "system",
      action: "bootstrapAdmin",
      targetUserId: userId,
      targetEmail: email,
      summary: `Bootstrapped admin ${email} (username ${normalizedUsername}); verification email sent, setup link follows verification`,
      afterState: JSON.stringify({ username: normalizedUsername, email }),
      outcome: "completed",
    });
    return { success: true, userId, email, username: normalizedUsername };
  },
});

// --- Terminal-only admin removal (reset bootstrap) ---

export const removeAdminProfileAndLegacyInternal = internalMutation({
  args: { userId: v.string(), email: v.string() },
  handler: async (ctx, args) => {
    await cleanupLegacyUserRows(ctx, args.email);
    await deleteProfileRow(ctx, args.userId);
  },
});

export const removeAdminAccount = internalAction({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error("Invalid email address");
    }
    const user = (await ctx.runQuery(internal.admin.findUserByEmailInternal, {
      email,
    })) as BetterAuthUser | null;
    if (!user) {
      return { success: false, message: "No account found for this email" };
    }
    await deleteBetterAuthUser(ctx, user._id);
    for (let attempt = 0; attempt < 10; attempt++) {
      const result = (await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
        input: {
          model: "verification",
          where: [{ field: "identifier", value: email }],
        },
        paginationOpts: { numItems: 100, cursor: null },
      })) as { count?: number } | undefined;
      const removed = typeof result?.count === "number" ? result.count : 0;
      if (removed === 0) break;
    }
    await ctx.runMutation(internal.admin.removeAdminProfileAndLegacyInternal, {
      userId: user._id,
      email,
    });
    await ctx.runMutation(internal.admin.recordAdminAuditInternal, {
      adminUserId: "system",
      adminEmail: "system",
      action: "removeAdminAccount",
      targetUserId: user._id,
      targetEmail: email,
      summary: `Removed admin account ${email} for clean bootstrap`,
      outcome: "completed",
    });
    return { success: true, userId: user._id, email };
  },
});

// --- Admin user creation (test users / invitations) ---

function adminSiteUrl(): string {
  return (process.env.SITE_URL ?? "https://tallyduo.com").trim().replace(/\/+$/, "");
}

async function recordActionAuditPending(
  ctx: ActionCtx,
  caller: AdminCaller,
  entry: AuditEntryInput,
): Promise<string | null> {
  const result = await ctx.runMutation(internal.admin.recordAdminAuditInternal, {
    adminUserId: caller.userId,
    adminEmail: caller.email,
    action: entry.action,
    targetUserId: entry.targetUserId,
    targetEmail: entry.targetEmail,
    summary: entry.summary,
    beforeState: serializeAuditState(entry.beforeState),
    afterState: serializeAuditState(entry.afterState),
    outcome: "pending",
  });
  return typeof result === "string" ? result : null;
}

async function completeActionAudit(
  ctx: ActionCtx,
  auditId: string | null,
  outcome: "completed" | "failed",
  summary?: string,
  afterState?: unknown,
): Promise<void> {
  if (!auditId) return;
  try {
    await ctx.runMutation(internal.admin.completeAdminAuditInternal, {
      auditId: auditId as Id<"adminAuditLog">,
      outcome,
      summary,
      afterState: serializeAuditState(afterState),
    });
  } catch {
    // Preserve the pending audit row if completion cannot be recorded.
  }
}

export const sendAdminReportNow = action({
  args: {},
  handler: async (ctx) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    await ctx.runMutation(internal.admin.consumeAdminEmailRateLimit, { adminUserId: caller.userId });
    const auditId = await recordActionAuditPending(ctx, caller, {
      action: "sendAdminReport",
      summary: "Requested admin report email",
    });
    try {
      const result = (await ctx.runAction(
        internal.functions.adminNotifications.sendAdminReport,
        {},
      )) as { sent?: number } | undefined;
      const sent = result?.sent ?? 0;
      await completeActionAudit(ctx, auditId, "completed", `Sent admin report email to ${sent} recipient(s)`, { sent });
      return { success: true, sent };
    } catch {
      await completeActionAudit(ctx, auditId, "failed", "Failed to send admin report email");
      throw new Error("Could not send admin report email. Please try again.");
    }
  },
});

export const resendVerificationEmail = action({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    if (target.emailVerified === true) {
      throw new Error("This user's email is already verified");
    }
    const { auth } = await authComponent.getAuth(createAuth, ctx);
    await ctx.runMutation(internal.admin.consumeAdminEmailRateLimit, {
      adminUserId: caller.userId,
    });
    const auditId = await recordActionAuditPending(ctx, caller, {
      action: "resendVerificationEmail",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Requested verification email for ${target.email}`,
    });
    try {
      await auth.api.sendVerificationEmail({
        body: {
          email: target.email,
          callbackURL: `${adminSiteUrl()}/verify-email`,
        },
      });
    } catch {
      await completeActionAudit(ctx, auditId, "failed", `Failed to resend verification email to ${target.email}`);
      throw new Error("Could not send verification email. Please try again.");
    }
    await completeActionAudit(ctx, auditId, "completed", `Resent verification email to ${target.email}`, { sent: true });
    return { success: true };
  },
});

export const sendPasswordResetEmail = action({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    const { auth } = await authComponent.getAuth(createAuth, ctx);
    await ctx.runMutation(internal.admin.consumeAdminEmailRateLimit, {
      adminUserId: caller.userId,
    });
    const auditId = await recordActionAuditPending(ctx, caller, {
      action: "sendPasswordResetEmail",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Requested password reset email for ${target.email}`,
    });
    try {
      await auth.api.requestPasswordReset({
        body: {
          email: target.email,
          redirectTo: `${adminSiteUrl()}/reset-password`,
        },
      });
    } catch {
      await completeActionAudit(ctx, auditId, "failed", `Failed to send password reset email to ${target.email}`);
      throw new Error("Could not send password reset email. Please try again.");
    }
    await completeActionAudit(ctx, auditId, "completed", `Sent password reset email to ${target.email}`, { sent: true });
    return { success: true };
  },
});

export const createUser = action({
  args: {
    email: v.string(),
    password: v.string(),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    await ctx.runMutation(internal.admin.consumeAdminEmailRateLimit, { adminUserId: caller.userId });
    const email = args.email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      throw new Error("Invalid email address");
    }
    if (isAdminEmailInAllowlist(email)) {
      throw new Error("Use the ADMIN_EMAILS allowlist rather than creating an allowlisted admin email as a test user");
    }
    if (args.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }
    const name = args.name.trim();
    if (!name || name.length > 100) {
      throw new Error("Name must be 1-100 characters");
    }

    const { auth } = await authComponent.getAuth(createAuth, ctx);
    const auditId = await recordActionAuditPending(ctx, caller, {
      action: "createUser",
      targetEmail: email,
      summary: `Requested creation of test user ${email}`,
    });
    try {
      const result = await auth.api.signUpEmail({
        body: { email, password: args.password, name },
      });
      const created = result as { user?: { id?: string } } | null;
      const userId = created?.user?.id ?? null;
      await completeActionAudit(ctx, auditId, "completed", `Created test user ${email}`, { userId, email, name, emailVerified: false });
      return { success: true, userId, email };
    } catch (error) {
      await completeActionAudit(ctx, auditId, "failed", `Failed to create test user ${email}`);
      throw error;
    }
  },
});

// --- User and session management ---

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await listBetterAuthUsers(ctx);
    const profiles = await listProfileMap(ctx);
    return users.map((user) => {
      const profile = profiles.get(user._id);
      const nameParts = (user.name ?? "").trim().split(/\s+/).filter(Boolean);
      const firstName = nameParts[0] ?? null;
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : null;
      return {
        _id: user._id,
        email: user.email,
        firstName,
        lastName,
        fullName: user.name ?? null,
        emailVerified: user.emailVerified === true,
        has2FA: user.twoFactorEnabled === true,
        isAdmin: isUserAdmin(user.email, profile),
        adminSource: adminSourceFor(user.email, profile),
        userStatus: profile?.status ?? "active",
        subscriptionStatus: profile?.subscriptionStatus ?? "none",
        subscriptionEndsAt: profile?.subscriptionEndsAt ?? null,
        disabledAt: profile?.disabledAt ?? null,
        disabledReason: profile?.disabledReason ?? null,
        archivedAt: profile?.archivedAt ?? null,
        createdAt: user.createdAt ?? 0,
      };
    });
  },
});

export const listSessions = query({
  args: { userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const sessions = await listBetterAuthSessions(ctx, args.userId);
    const now = Date.now();
    return sessions.slice(0, 50).map((session) => ({
      _id: session._id,
      userId: session.userId,
      token: session.token ? `${session.token.slice(0, 8)}...` : "...",
      expiresAt: session.expiresAt,
      expired: session.expiresAt < now,
      createdAt: session.createdAt,
    }));
  },
});

export const deleteUser = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    await assertNotLastAdmin(
      ctx,
      target,
      "Cannot delete the last admin. Promote another user to admin first.",
    );
    assertNotEnvManagedAdmin(target);
    const targetProfile = await readProfile(ctx, target._id);
    const beforeState = {
      email: target.email,
      emailVerified: target.emailVerified === true,
      twoFactorEnabled: target.twoFactorEnabled === true,
      status: targetProfile?.status ?? "active",
      role: targetProfile?.role ?? "user",
    };
    await deleteBetterAuthUser(ctx, target._id);
    await cleanupLegacyUserRows(ctx, target.email);
    await deleteProfileRow(ctx, target._id);
    await writeAdminAudit(ctx, caller, {
      action: "deleteUser",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Deleted user ${target.email}`,
      beforeState,
      afterState: { deleted: true },
    });
    await queueAdminAlert(ctx, {
      type: "deleteUser",
      subject: "User deleted",
      summary: `${caller.email} deleted user ${target.email}`,
      details: JSON.stringify(beforeState),
    });
    return { success: true };
  },
});

export const deleteSession = mutation({
  args: { sessionId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const session = await getBetterAuthSessionById(ctx, args.sessionId);
    await deleteBetterAuthSessionById(ctx, args.sessionId);
    const normalize = (ctx.db as unknown as {
      normalizeId?: (table: string, value: string) => Id<"authSessions"> | null;
    }).normalizeId;
    if (typeof normalize === "function") {
      const legacySessionId = normalize("authSessions", args.sessionId);
      if (legacySessionId) {
        const legacySession = await ctx.db.get(legacySessionId);
        if (legacySession) {
          await ctx.db.delete(legacySessionId);
        }
      }
    }
    await writeAdminAudit(ctx, caller, {
      action: "deleteSession",
      targetUserId: session?.userId,
      summary: `Revoked session ${args.sessionId.slice(0, 8)}...`,
      beforeState: session
        ? {
            sessionId: session._id,
            userId: session.userId,
            expiresAt: session.expiresAt,
            createdAt: session.createdAt,
          }
        : { sessionId: args.sessionId },
      afterState: { deleted: true },
    });
    return { success: true };
  },
});

export const revokeAllUserSessions = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    const sessions = await listBetterAuthSessions(ctx, target._id);
    await deleteBetterAuthSessions(ctx, target._id);
    const legacy = await readLegacyUserByEmail(ctx, target.email);
    if (legacy) {
      await deleteLegacySessionsForUser(ctx, legacy._id);
    }
    await writeAdminAudit(ctx, caller, {
      action: "revokeAllUserSessions",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Revoked all sessions for ${target.email}`,
      beforeState: { sessionCount: sessions.length },
      afterState: { revoked: sessions.length },
    });
    return { success: true, revoked: sessions.length };
  },
});

export const resetUserTwoFactor = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    if (args.userId === caller.userId) {
      throw new Error("Use account settings to change your own two-factor authentication");
    }
    const target = await getTargetUser(ctx, args.userId);
    assertNotEnvManagedAdmin(target);
    if (target.twoFactorEnabled !== true) {
      throw new Error("Two-factor authentication is not enabled for this user");
    }
    await resetBetterAuthTwoFactor(ctx, target._id);
    const legacy = await readLegacyUserByEmail(ctx, target.email);
    if (legacy) {
      await ctx.db.patch(legacy._id, { totpSecret: undefined, updatedAt: Date.now() });
      await deleteLegacySessionsForUser(ctx, legacy._id);
    }
    await writeAdminAudit(ctx, caller, {
      action: "resetUserTwoFactor",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Reset two-factor authentication for ${target.email}`,
      beforeState: { twoFactorEnabled: true },
      afterState: { twoFactorEnabled: false, sessionsRevoked: true },
    });
    await queueAdminAlert(ctx, {
      type: "resetUserTwoFactor",
      subject: "Two-factor authentication reset",
      summary: `${caller.email} reset 2FA for ${target.email} and revoked their sessions`,
    });
    return { success: true };
  },
});

export const revokeAllAdminSessions = mutation({
  args: {},
  handler: async (ctx) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const users = await listBetterAuthUsers(ctx);
    const profiles = await listProfileMap(ctx);
    const adminUsers = users.filter(
      (user) => user._id !== caller.userId && isUserAdmin(user.email, profiles.get(user._id)),
    );
    for (const admin of adminUsers) {
      await deleteBetterAuthSessions(ctx, admin._id);
      const legacy = await readLegacyUserByEmail(ctx, admin.email);
      if (legacy) {
        await deleteLegacySessionsForUser(ctx, legacy._id);
      }
    }
    await writeAdminAudit(ctx, caller, {
      action: "revokeAllAdminSessions",
      summary: `Revoked sessions for ${adminUsers.length} other app admin(s)`,
      afterState: { revokedAdmins: adminUsers.length },
    });
    if (adminUsers.length > 0) {
      await queueAdminAlert(ctx, {
        type: "revokeAllAdminSessions",
        subject: "Other admin sessions revoked",
        summary: `${caller.email} revoked sessions for ${adminUsers.length} other app admin(s)`,
      });
    }
    return { success: true, revokedAdmins: adminUsers.length };
  },
});

export const getUserDetail = query({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    if (!args.userId) return null;
    const target = await getTargetUser(ctx, args.userId);
    const profile = await readProfile(ctx, target._id);
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", target._id))
      .collect();
    const membershipDetails = [];
    for (const membership of memberships) {
      let orgName: string | null = null;
      const org = await ctx.db
        .query("orgs")
        .withIndex("by_slug", (q) => q.eq("slug", membership.orgId))
        .first();
      if (org) orgName = org.name;
      membershipDetails.push({
        _id: membership._id,
        orgId: membership.orgId,
        orgName,
        role: membership.role,
        status: membership.status,
        deletedAt: membership.deletedAt ?? null,
        joinedAt: membership.joinedAt ?? null,
        createdAt: membership.createdAt,
      });
    }
    const sessions = await listBetterAuthSessions(ctx, target._id);
    const now = Date.now();
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();
    const rateLimitRows = await ctx.db
      .query("emailRateLimits")
      .filter((q) => q.eq(q.field("userId"), target._id))
      .collect();
    const scansThisMonth = rateLimitRows
      .filter((row) => new Date(row.date + "T00:00:00").getTime() >= monthStartMs)
      .reduce((sum, row) => sum + row.count, 0);
    const ocrOverride = await ctx.db
      .query("ocrQuotaOverrides")
      .withIndex("by_user", (q) => q.eq("userId", target._id))
      .first();
    const recentSecurityEvents = (await ctx.db
      .query("authSecurityEvents")
      .withIndex("by_email", (q) => q.eq("email", target.email.toLowerCase()))
      .collect())
      .sort((first, second) => second.createdAt - first.createdAt)
      .slice(0, 10)
      .map((event) => ({ _id: event._id, type: event.type, email: event.email, createdAt: event.createdAt }));
    const recentAudit = await ctx.db
      .query("adminAuditLog")
      .withIndex("by_target", (q) => q.eq("targetUserId", target._id))
      .order("desc")
      .take(10);
    return {
      user: {
        _id: target._id,
        email: target.email,
        name: target.name ?? null,
        emailVerified: target.emailVerified === true,
        twoFactorEnabled: target.twoFactorEnabled === true,
        isAdmin: isUserAdmin(target.email, profile),
        adminSource: adminSourceFor(target.email, profile),
        status: profile?.status ?? "active",
        disabledAt: profile?.disabledAt ?? null,
        disabledReason: profile?.disabledReason ?? null,
        archivedAt: profile?.archivedAt ?? null,
        subscriptionStatus: profile?.subscriptionStatus ?? "none",
        subscriptionEndsAt: profile?.subscriptionEndsAt ?? null,
        createdAt: target.createdAt ?? null,
      },
      memberships: membershipDetails,
      sessions: sessions.slice(0, 20).map((session) => ({
        _id: session._id,
        userId: session.userId,
        token: session.token ? `${session.token.slice(0, 8)}...` : "...",
        expiresAt: session.expiresAt,
        expired: session.expiresAt < now,
        createdAt: session.createdAt,
      })),
      ocr: {
        scansThisMonth,
        additionalScans: ocrOverride?.additionalScans ?? 0,
        totalAllowed: effectiveMonthlyOcrLimit(ocrOverride),
      },
      recentSecurityEvents,
      recentAudit: recentAudit.map((entry) => ({
        _id: entry._id,
        action: entry.action,
        summary: entry.summary,
        adminEmail: entry.adminEmail,
        createdAt: entry.createdAt,
      })),
    };
  },
});

export const setUserEmailVerified = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    const beforeState = { emailVerified: target.emailVerified === true };
    await updateBetterAuthUser(ctx, target._id, { emailVerified: true });
    const legacy = await readLegacyUserByEmail(ctx, target.email);
    if (legacy) {
      await ctx.db.patch(legacy._id, { emailVerified: true, updatedAt: Date.now() });
    }
    await writeAdminAudit(ctx, caller, {
      action: "setUserEmailVerified",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Verified email for ${target.email}`,
      beforeState,
      afterState: { emailVerified: true },
    });
    return { success: true };
  },
});

export const setUserAdmin = mutation({
  args: { userId: v.string(), isAdmin: v.boolean() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    const targetProfile = await readProfile(ctx, target._id);
    const wasAdmin = isUserAdmin(target.email, targetProfile);
    if (!args.isAdmin && isAdminEmailInAllowlist(target.email)) {
      throw new Error("This admin is managed by ADMIN_EMAILS. Remove the address from the Convex deployment env instead.");
    }
    if (args.isAdmin) {
      const memberships = await ctx.db
        .query("memberships")
        .withIndex("by_user", (q) => q.eq("userId", target._id))
        .collect();
      const hasHousehold = memberships.some(
        (membership) => membership.status === "active" && membership.deletedAt === undefined,
      );
      if (hasHousehold) {
        throw new Error("App administrators must be dedicated accounts with no household memberships");
      }
    }
    if (!args.isAdmin) {
      await assertNotLastAdmin(
        ctx,
        target,
        "Cannot remove admin privileges from the last admin. Promote another user first.",
      );
    }
    await upsertUserProfile(ctx, target._id, target.email, {
      role: args.isAdmin ? "admin" : "user",
    });
    await writeAdminAudit(ctx, caller, {
      action: args.isAdmin ? "promoteAdmin" : "demoteAdmin",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `${args.isAdmin ? "Promoted" : "Demoted"} ${target.email} ${args.isAdmin ? "to" : "from"} app admin`,
      beforeState: { isAdmin: wasAdmin },
      afterState: { isAdmin: args.isAdmin },
    });
    await queueAdminAlert(ctx, {
      type: "adminRoleChanged",
      subject: args.isAdmin ? "Admin promoted" : "Admin demoted",
      summary: `${caller.email} ${args.isAdmin ? "promoted" : "demoted"} ${target.email} ${args.isAdmin ? "to" : "from"} app admin`,
    });
    return { success: true };
  },
});

// --- User lifecycle management ---

export const disableUser = mutation({
  args: {
    userId: v.string(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    await assertNotLastAdmin(
      ctx,
      target,
      "Cannot disable the last admin. Promote another user first.",
    );
    assertNotEnvManagedAdmin(target);
    const targetProfile = await readProfile(ctx, target._id);
    const beforeState = { status: targetProfile?.status ?? "active" };
    const now = Date.now();
    await upsertUserProfile(ctx, target._id, target.email, {
      status: "disabled",
      disabledAt: now,
      disabledBy: caller.userId,
      disabledReason: args.reason,
    });
    await deleteBetterAuthSessions(ctx, target._id);
    const legacy = await readLegacyUserByEmail(ctx, target.email);
    if (legacy) {
      await deleteLegacySessionsForUser(ctx, legacy._id);
    }
    await writeAdminAudit(ctx, caller, {
      action: "disableUser",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Disabled user ${target.email}${args.reason ? ` (${args.reason})` : ""}`,
      beforeState,
      afterState: { status: "disabled", reason: args.reason ?? null },
    });
    return { success: true };
  },
});

export const reenableUser = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    const targetProfile = await readProfile(ctx, target._id);
    const beforeState = { status: targetProfile?.status ?? "active" };
    await upsertUserProfile(ctx, target._id, target.email, {
      status: "active",
      disabledAt: undefined,
      disabledBy: undefined,
      disabledReason: undefined,
      archivedAt: undefined,
      archivedBy: undefined,
    });
    await writeAdminAudit(ctx, caller, {
      action: "reenableUser",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Re-enabled user ${target.email}`,
      beforeState,
      afterState: { status: "active" },
    });
    return { success: true };
  },
});

export const archiveUser = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    await assertNotLastAdmin(
      ctx,
      target,
      "Cannot archive the last admin. Promote another user first.",
    );
    assertNotEnvManagedAdmin(target);
    const targetProfile = await readProfile(ctx, target._id);
    const beforeState = { status: targetProfile?.status ?? "active" };
    const now = Date.now();
    await upsertUserProfile(ctx, target._id, target.email, {
      status: "archived",
      archivedAt: now,
      archivedBy: caller.userId,
    });
    await deleteBetterAuthSessions(ctx, target._id);
    const legacy = await readLegacyUserByEmail(ctx, target.email);
    if (legacy) {
      await deleteLegacySessionsForUser(ctx, legacy._id);
    }
    await writeAdminAudit(ctx, caller, {
      action: "archiveUser",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Archived user ${target.email}`,
      beforeState,
      afterState: { status: "archived" },
    });
    return { success: true };
  },
});

export const purgeUser = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const target = await getTargetUser(ctx, args.userId);
    await assertNotLastAdmin(
      ctx,
      target,
      "Cannot purge the last admin. Promote another user first.",
    );
    assertNotEnvManagedAdmin(target);
    const targetProfile = await readProfile(ctx, target._id);
    const beforeState = {
      email: target.email,
      status: targetProfile?.status ?? "active",
      role: targetProfile?.role ?? "user",
    };
    await deleteBetterAuthUser(ctx, target._id);
    await cleanupLegacyUserRows(ctx, target.email);
    await deleteProfileRow(ctx, target._id);
    await writeAdminAudit(ctx, caller, {
      action: "purgeUser",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Permanently purged user ${target.email}`,
      beforeState,
      afterState: { purged: true },
    });
    await queueAdminAlert(ctx, {
      type: "purgeUser",
      subject: "User permanently purged",
      summary: `${caller.email} permanently purged ${target.email}`,
      details: JSON.stringify(beforeState),
    });
    return { success: true };
  },
});

const VALID_SUBSCRIPTION_STATUSES = ["none", "active", "trialing", "past_due", "cancelled", "expired", "local_test"];

export const updateSubscriptionStatus = mutation({
  args: {
    userId: v.string(),
    subscriptionStatus: v.string(),
    subscriptionEndsAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx);
    if (!VALID_SUBSCRIPTION_STATUSES.includes(args.subscriptionStatus)) {
      throw new Error(`Invalid subscription status. Must be one of: ${VALID_SUBSCRIPTION_STATUSES.join(", ")}`);
    }
    if (args.subscriptionEndsAt !== undefined && !Number.isFinite(args.subscriptionEndsAt)) {
      throw new Error("Subscription end date must be a valid timestamp.");
    }
    const target = await getTargetUser(ctx, args.userId);
    const targetProfile = await readProfile(ctx, target._id);
    const beforeState = {
      subscriptionStatus: targetProfile?.subscriptionStatus ?? "none",
      subscriptionEndsAt: targetProfile?.subscriptionEndsAt ?? null,
    };
    await upsertUserProfile(ctx, target._id, target.email, {
      subscriptionStatus: args.subscriptionStatus,
      subscriptionEndsAt: args.subscriptionEndsAt,
    });
    await writeAdminAudit(ctx, caller, {
      action: "updateSubscriptionStatus",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Set subscription for ${target.email} to ${args.subscriptionStatus}`,
      beforeState,
      afterState: {
        subscriptionStatus: args.subscriptionStatus,
        subscriptionEndsAt: args.subscriptionEndsAt ?? null,
      },
    });
    return { success: true };
  },
});

export const getStats = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await listBetterAuthUsers(ctx);
    const sessions = await listBetterAuthSessions(ctx);
    const profiles = await listProfileMap(ctx);
    const now = Date.now();
    const activeSessions = sessions.filter((session) => session.expiresAt > now);
    const admins = users.filter((user) =>
      isUsableAdmin(user, profiles.get(user._id)),
    );
    return {
      totalUsers: users.length,
      verifiedUsers: users.filter((user) => user.emailVerified === true).length,
      usersWith2FA: users.filter((user) => user.twoFactorEnabled === true).length,
      totalSessions: sessions.length,
      activeSessions: activeSessions.length,
      adminCount: admins.length,
    };
  },
});

export const getAuthSettings = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const settings = await ctx.db
      .query("authSettings")
      .filter((q) => q.eq(q.field("key"), "passwordPolicy"))
      .first();
    const defaults = {
      minLength: 8,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSymbol: false,
      minScore: 3,
      maxAttempts: 10,
      lockTimeMinutes: 15,
    };
    if (!settings) {
      return defaults;
    }
    const value = settings.value as Record<string, unknown>;
    return {
      minLength: typeof value.minLength === "number" ? value.minLength : defaults.minLength,
      requireUppercase: typeof value.requireUppercase === "boolean" ? value.requireUppercase : defaults.requireUppercase,
      requireLowercase: typeof value.requireLowercase === "boolean" ? value.requireLowercase : defaults.requireLowercase,
      requireNumber: typeof value.requireNumber === "boolean" ? value.requireNumber : defaults.requireNumber,
      requireSymbol: typeof value.requireSymbol === "boolean" ? value.requireSymbol : defaults.requireSymbol,
      minScore: typeof value.minScore === "number" ? value.minScore : defaults.minScore,
      maxAttempts: typeof value.maxAttempts === "number" ? value.maxAttempts : defaults.maxAttempts,
      lockTimeMinutes: typeof value.lockTimeMinutes === "number" ? value.lockTimeMinutes : defaults.lockTimeMinutes,
    };
  },
});

export const listSecurityEvents = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const limit = Math.min(args.limit ?? 50, 100);
    const events = await ctx.db
      .query("authSecurityEvents")
      .order("desc")
      .take(limit);
    return events.map((event) => ({
      _id: event._id,
      type: event.type,
      email: event.email,
      ip: event.ip ?? null,
      createdAt: event.createdAt,
    }));
  },
});

export const getSecurityStats = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const events = await ctx.db.query("authSecurityEvents").collect();
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const recentEvents = events.filter((event) => event.createdAt > dayAgo);
    return {
      totalEvents: events.length,
      recentEvents: recentEvents.length,
      resetRequests: events.filter((event) => event.type === "password_reset_request").length,
      passwordChanges: events.filter((event) => event.type === "password_changed").length,
      rateLimited: events.filter((event) => event.type === "reset_rate_limited").length,
      blockedLocked: events.filter((event) => event.type === "reset_blocked_locked").length,
      blockedTooSoon: events.filter((event) => event.type === "reset_blocked_too_soon").length,
    };
  },
});

export const updateAuthSettings = mutation({
  args: {
    minLength: v.number(),
    requireUppercase: v.boolean(),
    requireLowercase: v.boolean(),
    requireNumber: v.boolean(),
    requireSymbol: v.boolean(),
    minScore: v.number(),
    maxAttempts: v.number(),
    lockTimeMinutes: v.number(),
  },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    if (!Number.isInteger(args.minLength) || args.minLength < 1) {
      throw new Error("Minimum length must be a positive integer.");
    }
    if (!Number.isInteger(args.minScore) || args.minScore < 0 || args.minScore > 4) {
      throw new Error("Password score must be an integer between 0 and 4.");
    }
    if (!Number.isInteger(args.maxAttempts) || args.maxAttempts < 1) {
      throw new Error("Max attempts must be a positive integer.");
    }
    if (!Number.isInteger(args.lockTimeMinutes) || args.lockTimeMinutes < 1) {
      throw new Error("Lock time must be a positive integer (minutes).");
    }
    const policy = {
      minLength: args.minLength,
      requireUppercase: args.requireUppercase,
      requireLowercase: args.requireLowercase,
      requireNumber: args.requireNumber,
      requireSymbol: args.requireSymbol,
      minScore: args.minScore,
      maxAttempts: args.maxAttempts,
      lockTimeMinutes: args.lockTimeMinutes,
    };
    const existing = await ctx.db
      .query("authSettings")
      .filter((q) => q.eq(q.field("key"), "passwordPolicy"))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { value: policy, updatedAt: now });
    } else {
      await ctx.db.insert("authSettings", { key: "passwordPolicy", value: policy, updatedAt: now });
    }
    await writeAdminAudit(ctx, caller, {
      action: "updateAuthSettings",
      summary: "Updated password policy settings",
      beforeState: existing ? { value: existing.value } : null,
      afterState: { value: policy },
    });
    return { success: true };
  },
});

// --- OCR Quota Management ---


export const getOcrUsage = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();

    const users = await listBetterAuthUsers(ctx);
    const profiles = await listProfileMap(ctx);
    const usage: Array<{
      userId: string; email: string; name: string;
      scansThisMonth: number; overrideScans: number;
      totalAllowed: number; nearLimit: boolean;
    }> = [];

    for (const user of users) {
      const records = await ctx.db
        .query("emailRateLimits")
        .filter((q) => q.eq(q.field("userId"), user._id))
        .collect();
      const monthRecords = records.filter((record) => {
        const recordDate = new Date(record.date + "T00:00:00");
        return recordDate.getTime() >= monthStartMs;
      });
      const scansThisMonth = monthRecords.reduce((sum, record) => sum + record.count, 0);

      const override = await ctx.db
        .query("ocrQuotaOverrides")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();

      const profile = profiles.get(user._id);
      usage.push({
        userId: user._id,
        email: user.email,
        name: user.name || profile?.email || user.email,
        scansThisMonth,
        overrideScans: override?.additionalScans ?? 0,
        totalAllowed: DEFAULT_OCR_MONTHLY_LIMIT + (override?.additionalScans ?? 0),
        nearLimit: scansThisMonth >= OCR_ABUSE_THRESHOLD,
      });
    }

    return {
      usage: usage.sort((a, b) => b.scansThisMonth - a.scansThisMonth),
      defaultLimit: DEFAULT_OCR_MONTHLY_LIMIT,
      abuseThreshold: OCR_ABUSE_THRESHOLD,
    };
  },
});

export const grantOcrIncrease = mutation({
  args: {
    userId: v.string(),
    additionalScans: v.number(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx);
    if (!Number.isInteger(args.additionalScans) || args.additionalScans < 0 || args.additionalScans > 1000000) {
      throw new Error("Additional scans must be a positive integer up to 1,000,000");
    }
    const target = await getTargetUser(ctx, args.userId);
    const existing = await ctx.db
      .query("ocrQuotaOverrides")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    const now = Date.now();
    const previousScans = existing?.additionalScans ?? 0;
    if (existing) {
      await ctx.db.patch(existing._id, {
        additionalScans: existing.additionalScans + args.additionalScans,
        reason: args.reason,
      });
    } else {
      await ctx.db.insert("ocrQuotaOverrides", {
        orgId: "", userId: args.userId,
        additionalScans: args.additionalScans,
        grantedBy: "admin", reason: args.reason, createdAt: now,
      });
    }
    await writeAdminAudit(ctx, caller, {
      action: "grantOcrIncrease",
      targetUserId: target._id,
      targetEmail: target.email,
      summary: `Granted ${args.additionalScans} additional OCR scans to ${target.email}`,
      beforeState: { additionalScans: previousScans },
      afterState: {
        additionalScans: previousScans + args.additionalScans,
        reason: args.reason ?? null,
      },
    });
    return { success: true };
  },
});

export const getOcrAbuseAlerts = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const usage = await ctx.db.query("emailRateLimits").collect();
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();
    const byUser = new Map<string, number>();
    for (const record of usage) {
      const uid = record.userId as string;
      const recordDate = new Date(record.date + "T00:00:00");
      if (recordDate.getTime() >= monthStartMs) {
        const current = byUser.get(uid) ?? 0;
        byUser.set(uid, current + record.count);
      }
    }
    const alerts: Array<{ userId: string; scans: number }> = [];
    byUser.forEach((scans, userId) => {
      if (scans >= OCR_ABUSE_THRESHOLD) {
        alerts.push({ userId, scans });
      }
    });
    return alerts.sort((a, b) => b.scans - a.scans);
  },
});

// --- Invite Management ---

export const listInvites = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const invites = await ctx.db
      .query("inviteManagement")
      .order("desc")
      .take(50);
    return invites.map((invite) => ({
      _id: invite._id, orgId: invite.orgId, invitedBy: invite.invitedBy,
      invitedEmail: invite.invitedEmail, status: invite.status,
      attemptedEmail: invite.attemptedEmail ?? null,
      attemptedAt: invite.attemptedAt ?? null,
      expiresAt: invite.expiresAt, createdAt: invite.createdAt,
    }));
  },
});

export const cancelInvite = mutation({
  args: { inviteId: v.id("inviteManagement") },
  handler: async (ctx, args) => {
    const caller = await requireAdmin(ctx, { destructive: true });
    const invite = await ctx.db.get(args.inviteId);
    await ctx.db.patch(args.inviteId, {
      status: "cancelled",
      updatedAt: Date.now(),
    });
    if (invite?.token) {
      const liveInvite = await ctx.db
        .query("invites")
        .withIndex("by_token", (q) => q.eq("token", invite.token))
        .first();
      if (liveInvite) {
        await ctx.db.delete(liveInvite._id);
      }
    }
    await writeAdminAudit(ctx, caller, {
      action: "cancelInvite",
      targetEmail: invite?.invitedEmail,
      summary: `Cancelled invite ${args.inviteId}`,
      beforeState: invite ? { status: invite.status, invitedEmail: invite.invitedEmail } : null,
      afterState: { status: "cancelled" },
    });
    return { success: true };
  },
});

export const recordInviteAttempt = internalMutation({
  args: {
    token: v.string(),
    attemptedEmail: v.string(),
  },
  handler: async (ctx, args) => {
    const invite = await ctx.db
      .query("inviteManagement")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (!invite) return { success: false };
    const mismatch = invite.invitedEmail.toLowerCase() !== args.attemptedEmail.toLowerCase();
    await ctx.db.patch(invite._id, {
      attemptedEmail: args.attemptedEmail,
      attemptedAt: Date.now(),
      updatedAt: Date.now(),
    });
    if (mismatch) {
      await queueAdminAlert(ctx, {
        type: "inviteMismatch",
        subject: "Suspicious invite acceptance attempt",
        summary: `${args.attemptedEmail} tried to accept an invite sent to ${invite.invitedEmail}`,
      });
    }
    return { success: true };
  },
});

export const getSystemHealth = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);

    const now = Date.now();
    const start = now;

    const allExpenses = await ctx.db.query("expenses").collect();
    const expenseCount = allExpenses.filter((expense) => !expense.deletedAt).length;
    const elapsedMs = Date.now() - start;

    let indexAccessible = true;
    try {
      await ctx.db.query("expenses").withIndex("by_org", (q) => q.eq("orgId", "health-check")).take(1);
    } catch {
      indexAccessible = false;
    }

    const allUsers = await listBetterAuthUsers(ctx);
    const profiles = await listProfileMap(ctx);
    const activeUsers = allUsers.filter((user) => {
      const status = profiles.get(user._id)?.status;
      return status !== "archived" && status !== "disabled";
    }).length;
    const totalUsers = allUsers.length;
    const sessions = await listBetterAuthSessions(ctx);
    const activeSessions = sessions.filter((session) => session.expiresAt > now).length;

    const uploads = await ctx.db.query("receiptUploads").collect();
    const totalStorageBytes = uploads
      .filter((upload) => !upload.deletingAt)
      .reduce((sum, upload) => sum + (upload.sizeBytes ?? 0), 0);

    return {
      status: indexAccessible ? "healthy" as const : "degraded" as const,
      timestamp: now,
      metrics: {
        totalUsers,
        activeUsers,
        activeSessions,
        expenseCount,
        totalStorageBytes,
        indexAccessible,
      },
      benchmark: {
        elapsedMs,
        avgTimePerRecord: elapsedMs / Math.max(allExpenses.length, 1),
        recordCount: allExpenses.length,
      },
    };
  },
});
