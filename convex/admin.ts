import { query, mutation } from "./_generated/server";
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

export const updateSubscriptionStatus = mutation({
  args: {
    userId: v.id("authUsers"),
    subscriptionStatus: v.string(),
    subscriptionEndsAt: v.optional(v.number()),
    sessionToken: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx, args.sessionToken);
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
    if (!settings) {
      return {
        minLength: 8,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: false,
        minScore: 3,
        maxAttempts: 10,
        lockTimeMinutes: 15,
      };
    }
    return settings.value;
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
    const existing = await ctx.db
      .query("authSettings")
      .filter((q) => q.eq(q.field("key"), "passwordPolicy"))
      .first();
    const now = Date.now();
    if (existing) {
      await ctx.db.patch(existing._id, { value: args, updatedAt: now });
    } else {
      await ctx.db.insert("authSettings", { key: "passwordPolicy", value: args, updatedAt: now });
    }
    return { success: true };
  },
});
