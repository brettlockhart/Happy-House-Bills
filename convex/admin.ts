import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";

async function requireAdmin(ctx: { db: import("./_generated/server").DatabaseReader }, sessionToken?: string) {
  // Dev bypass — only works when HHB_DEV_BYPASS=1 is set server-side
  if (process.env.HHB_DEV_BYPASS === "1") return;

  // Resolve the caller via Better Auth session token
  if (!sessionToken) {
    throw new Error("Unauthorized — admin access requires a valid session");
  }

  const session = await ctx.db
    .query("authSessions")
    .withIndex("by_token", (q) => q.eq("token", sessionToken))
    .first();

  if (!session || session.expiresAt < Date.now()) {
    throw new Error("Unauthorized — session expired or invalid");
  }

  // Look up the user and verify admin flag
  const user = await ctx.db.get(session.userId);
  if (!user) {
    throw new Error("Unauthorized — user not found");
  }

  if (!user.isAdmin) {
    throw new Error("Unauthorized — admin access required");
  }
}

export const listUsers = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const users = await ctx.db.query("authUsers").order("desc").take(100);
    return users.map((u) => ({
      _id: u._id,
      email: u.email,
      firstName: u.firstName ?? null,
      lastName: u.lastName ?? null,
      fullName: u.fullName ?? null,
      emailVerified: u.emailVerified,
      has2FA: !!u.totpSecret,
      isAdmin: u.isAdmin ?? false,
      userStatus: (u.userStatus ?? "active") as string,
      subscriptionStatus: (u.subscriptionStatus ?? "none") as string,
      subscriptionEndsAt: u.subscriptionEndsAt ?? null,
      disabledAt: u.disabledAt ?? null,
      disabledReason: u.disabledReason ?? null,
      archivedAt: u.archivedAt ?? null,
      createdAt: u.createdAt,
    }));
  },
});

export const listSessions = query({
  args: { userId: v.optional(v.id("authUsers")), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    let sessions;
    if (args.userId) {
      sessions = await ctx.db
        .query("authSessions")
        .withIndex("by_userId", (q) => q.eq("userId", args.userId!))
        .take(50);
    } else {
      sessions = await ctx.db.query("authSessions").order("desc").take(50);
    }
    const now = Date.now();
    return sessions.map((s) => ({
      _id: s._id,
      userId: s.userId,
      token: s.token.slice(0, 8) + "...",
      expiresAt: s.expiresAt,
      expired: s.expiresAt < now,
      createdAt: s.createdAt,
    }));
  },
});

export const deleteUser = mutation({
  args: { userId: v.id("authUsers"), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    // Prevent deleting the last admin
    const target = await ctx.db.get(args.userId);
    if (target?.isAdmin) {
      const admins = await ctx.db
        .query("authUsers")
        .filter((q) => q.eq(q.field("isAdmin"), true))
        .collect();
      if (admins.length <= 1) {
        throw new Error("Cannot delete the last admin. Promote another user to admin first.");
      }
    }
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of sessions) {
      await ctx.db.delete(s._id);
    }
    const codes = await ctx.db
      .query("authBackupCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const c of codes) {
      await ctx.db.delete(c._id);
    }
    await ctx.db.delete(args.userId);
    return { success: true };
  },
});

export const deleteSession = mutation({
  args: { sessionId: v.id("authSessions"), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    await ctx.db.delete(args.sessionId);
    return { success: true };
  },
});

export const setUserEmailVerified = mutation({
  args: { userId: v.id("authUsers"), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    await ctx.db.patch(args.userId, {
      emailVerified: true,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const setUserAdmin = mutation({
  args: { userId: v.id("authUsers"), isAdmin: v.boolean(), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    // Prevent the last admin from removing their own admin privileges
    if (!args.isAdmin) {
      const admins = await ctx.db
        .query("authUsers")
        .filter((q) => q.eq(q.field("isAdmin"), true))
        .collect();
      if (admins.length <= 1) {
        throw new Error("Cannot remove admin privileges from the last admin. Promote another user first.");
      }
    }
    await ctx.db.patch(args.userId, {
      isAdmin: args.isAdmin,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

// --- User lifecycle management ---

export const disableUser = mutation({
  args: {
    userId: v.id("authUsers"),
    reason: v.optional(v.string()),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    // Prevent disabling the last admin
    const target = await ctx.db.get(args.userId);
    if (target?.isAdmin) {
      const admins = await ctx.db
        .query("authUsers")
        .filter((q) => q.eq(q.field("isAdmin"), true))
        .collect();
      if (admins.length <= 1) {
        throw new Error("Cannot disable the last admin. Promote another user first.");
      }
    }
    const now = Date.now();
    await ctx.db.patch(args.userId, {
      userStatus: "disabled",
      disabledAt: now,
      disabledReason: args.reason,
      updatedAt: now,
    });
    // Revoke all sessions for this user
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of sessions) {
      await ctx.db.delete(s._id);
    }
    return { success: true };
  },
});

export const reenableUser = mutation({
  args: {
    userId: v.id("authUsers"),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    await ctx.db.patch(args.userId, {
      userStatus: "active",
      disabledAt: undefined,
      disabledReason: undefined,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const archiveUser = mutation({
  args: {
    userId: v.id("authUsers"),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    // Prevent archiving the last admin
    const target = await ctx.db.get(args.userId);
    if (target?.isAdmin) {
      const admins = await ctx.db
        .query("authUsers")
        .filter((q) => q.eq(q.field("isAdmin"), true))
        .collect();
      if (admins.length <= 1) {
        throw new Error("Cannot archive the last admin. Promote another user first.");
      }
    }
    const now = Date.now();
    await ctx.db.patch(args.userId, {
      userStatus: "archived",
      archivedAt: now,
      updatedAt: now,
    });
    // Revoke all sessions
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of sessions) {
      await ctx.db.delete(s._id);
    }
    return { success: true };
  },
});

export const purgeUser = mutation({
  args: {
    userId: v.id("authUsers"),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    // Prevent purging the last admin
    const target = await ctx.db.get(args.userId);
    if (target?.isAdmin) {
      const admins = await ctx.db
        .query("authUsers")
        .filter((q) => q.eq(q.field("isAdmin"), true))
        .collect();
      if (admins.length <= 1) {
        throw new Error("Cannot purge the last admin. Promote another user first.");
      }
    }
    // Delete all sessions
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of sessions) {
      await ctx.db.delete(s._id);
    }
    // Delete all backup codes
    const codes = await ctx.db
      .query("authBackupCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const c of codes) {
      await ctx.db.delete(c._id);
    }
    // Delete all email tokens
    const tokens = await ctx.db
      .query("authEmailTokens")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const t of tokens) {
      await ctx.db.delete(t._id);
    }
    // Delete all password resets
    const resets = await ctx.db
      .query("authPasswordResets")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const r of resets) {
      await ctx.db.delete(r._id);
    }
    // Delete the user
    await ctx.db.delete(args.userId);
    return { success: true };
  },
});

const VALID_SUBSCRIPTION_STATUSES = ["none", "active", "trialing", "past_due", "cancelled", "expired", "local_test"];

export const updateSubscriptionStatus = mutation({
  args: {
    userId: v.id("authUsers"),
    subscriptionStatus: v.string(),
    subscriptionEndsAt: v.optional(v.number()),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    if (!VALID_SUBSCRIPTION_STATUSES.includes(args.subscriptionStatus)) {
      throw new Error(`Invalid subscription status. Must be one of: ${VALID_SUBSCRIPTION_STATUSES.join(", ")}`);
    }
    if (args.subscriptionEndsAt !== undefined && !Number.isFinite(args.subscriptionEndsAt)) {
      throw new Error("Subscription end date must be a valid timestamp.");
    }
    await ctx.db.patch(args.userId, {
      subscriptionStatus: args.subscriptionStatus,
      subscriptionEndsAt: args.subscriptionEndsAt,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const getStats = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const users = await ctx.db.query("authUsers").collect();
    const sessions = await ctx.db.query("authSessions").collect();
    const now = Date.now();
    const activeSessions = sessions.filter((s) => s.expiresAt > now);
    const admins = users.filter((u) => u.isAdmin);
    return {
      totalUsers: users.length,
      verifiedUsers: users.filter((u) => u.emailVerified).length,
      usersWith2FA: users.filter((u) => u.totpSecret).length,
      totalSessions: sessions.length,
      activeSessions: activeSessions.length,
      adminCount: admins.length,
    };
  },
});

export const getAuthSettings = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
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
    const v = settings.value as Record<string, unknown>;
    return {
      minLength: typeof v.minLength === "number" ? v.minLength : defaults.minLength,
      requireUppercase: typeof v.requireUppercase === "boolean" ? v.requireUppercase : defaults.requireUppercase,
      requireLowercase: typeof v.requireLowercase === "boolean" ? v.requireLowercase : defaults.requireLowercase,
      requireNumber: typeof v.requireNumber === "boolean" ? v.requireNumber : defaults.requireNumber,
      requireSymbol: typeof v.requireSymbol === "boolean" ? v.requireSymbol : defaults.requireSymbol,
      minScore: typeof v.minScore === "number" ? v.minScore : defaults.minScore,
      maxAttempts: typeof v.maxAttempts === "number" ? v.maxAttempts : defaults.maxAttempts,
      lockTimeMinutes: typeof v.lockTimeMinutes === "number" ? v.lockTimeMinutes : defaults.lockTimeMinutes,
    };
  },
});

export const listSecurityEvents = query({
  args: { limit: v.optional(v.number()), sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const limit = Math.min(args.limit ?? 50, 100);
    const events = await ctx.db
      .query("authSecurityEvents")
      .order("desc")
      .take(limit);
    return events.map((e) => ({
      _id: e._id,
      type: e.type,
      email: e.email,
      ip: e.ip ?? null,
      createdAt: e.createdAt,
    }));
  },
});

export const getSecurityStats = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const events = await ctx.db.query("authSecurityEvents").collect();
    const now = Date.now();
    const dayAgo = now - 24 * 60 * 60 * 1000;
    const recentEvents = events.filter((e) => e.createdAt > dayAgo);
    return {
      totalEvents: events.length,
      recentEvents: recentEvents.length,
      resetRequests: events.filter((e) => e.type === "password_reset_request").length,
      passwordChanges: events.filter((e) => e.type === "password_changed").length,
      rateLimited: events.filter((e) => e.type === "reset_rate_limited").length,
      blockedLocked: events.filter((e) => e.type === "reset_blocked_locked").length,
      blockedTooSoon: events.filter((e) => e.type === "reset_blocked_too_soon").length,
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
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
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
    return { success: true };
  },
});

// --- OCR Quota Management ---

const DEFAULT_OCR_MONTHLY_LIMIT = 500;
const OCR_ABUSE_THRESHOLD = 400;

export const getOcrUsage = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();

    const users = await ctx.db.query("authUsers").collect();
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
      const monthRecords = records.filter((r) => {
        const recordDate = new Date(r.date + "T00:00:00");
        return recordDate.getTime() >= monthStartMs;
      });
      const scansThisMonth = monthRecords.reduce((sum, r) => sum + r.count, 0);

      const override = await ctx.db
        .query("ocrQuotaOverrides")
        .withIndex("by_user", (q) => q.eq("userId", user._id))
        .first();

      usage.push({
        userId: user._id,
        email: user.email,
        name: user.fullName ?? user.email,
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
    userId: v.id("authUsers"),
    additionalScans: v.number(),
    reason: v.optional(v.string()),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    if (!Number.isInteger(args.additionalScans) || args.additionalScans < 0 || args.additionalScans > 1000000) {
      throw new Error("Additional scans must be a positive integer up to 1,000,000");
    }
    const existing = await ctx.db
      .query("ocrQuotaOverrides")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
    const now = Date.now();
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
    return { success: true };
  },
});

export const getOcrAbuseAlerts = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const usage = await ctx.db.query("emailRateLimits").collect();
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const monthStartMs = monthStart.getTime();
    const byUser = new Map<string, number>();
    for (const r of usage) {
      const uid = r.userId as string;
      const recordDate = new Date(r.date + "T00:00:00");
      if (recordDate.getTime() >= monthStartMs) {
        const current = byUser.get(uid) ?? 0;
        byUser.set(uid, current + r.count);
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
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    const invites = await ctx.db
      .query("inviteManagement")
      .order("desc")
      .take(50);
    return invites.map((i) => ({
      _id: i._id, orgId: i.orgId, invitedBy: i.invitedBy,
      invitedEmail: i.invitedEmail, status: i.status,
      attemptedEmail: i.attemptedEmail ?? null,
      attemptedAt: i.attemptedAt ?? null,
      expiresAt: i.expiresAt, createdAt: i.createdAt,
    }));
  },
});

export const cancelInvite = mutation({
  args: {
    inviteId: v.id("inviteManagement"),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
    await ctx.db.patch(args.inviteId, {
      status: "cancelled",
      updatedAt: Date.now(),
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
    await ctx.db.patch(invite._id, {
      attemptedEmail: args.attemptedEmail,
      attemptedAt: Date.now(),
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const getSystemHealth = query({
  args: { sessionToken: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);

    const now = Date.now();
    const start = now;

    // Total expense count (for benchmark)
    const allExpenses = await ctx.db.query("expenses").collect();
    const expenseCount = allExpenses.filter((e) => !e.deletedAt).length;
    const elapsedMs = Date.now() - start;

    // Index accessibility check
    let indexAccessible = true;
    try {
      await ctx.db.query("expenses").withIndex("by_org", (q) => q.eq("orgId", "health-check")).take(1);
    } catch {
      indexAccessible = false;
    }

    // Active users (non-archived, non-disabled)
    const allUsers = await ctx.db.query("authUsers").collect();
    const activeUsers = allUsers.filter((u) => !u.archivedAt && !u.disabledAt).length;
    const totalUsers = allUsers.length;

    // Active sessions
    const activeSessions = allUsers.length > 0
      ? (await ctx.db.query("authSessions").collect()).filter((s) => s.expiresAt > now).length
      : 0;

    // Storage usage
    const uploads = await ctx.db.query("receiptUploads").collect();
    const totalStorageBytes = uploads
      .filter((u) => !u.deletingAt)
      .reduce((sum, u) => sum + (u.sizeBytes ?? 0), 0);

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
