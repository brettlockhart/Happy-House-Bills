import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

async function requireAdmin(ctx: { db: import("./_generated/server").DatabaseReader; auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) {
  // Dev bypass — only works when HHB_DEV_BYPASS=1 is set server-side
  if (process.env.HHB_DEV_BYPASS === "1") return;

  // Verify the caller has a valid session
  const identity = await ctx.auth.getUserIdentity();
  if (!identity?.subject) {
    throw new Error("Unauthorized — admin access requires authentication");
  }

  // Look up the user and check isAdmin flag
  const user = await ctx.db
    .query("authUsers")
    .withIndex("by_email", (q) => q.eq("email", identity.subject))
    .first();

  // If user not found by email, try by Clerk subject ID
  // (the subject might be the Clerk user ID, not the email)
  if (!user) {
    // During migration, the user ID might be the Clerk subject
    // For now, check if any admin exists — if no admins, allow (bootstrap mode)
    const admins = await ctx.db
      .query("authUsers")
      .filter((q) => q.eq(q.field("isAdmin"), true))
      .take(10);
    if (admins.length === 0) return; // Bootstrap: no admins yet
    throw new Error("Unauthorized — admin access required");
  }

  if (!user.isAdmin) {
    throw new Error("Unauthorized — admin access required");
  }
}

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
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
      createdAt: u.createdAt,
    }));
  },
});

export const listSessions = query({
  args: { userId: v.optional(v.id("authUsers")) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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
  args: { sessionId: v.id("authSessions") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.delete(args.sessionId);
    return { success: true };
  },
});

export const setUserEmailVerified = mutation({
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    await ctx.db.patch(args.userId, {
      emailVerified: true,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const setUserAdmin = mutation({
  args: { userId: v.id("authUsers"), isAdmin: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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

export const getStats = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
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
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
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
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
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
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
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