import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const listUsers = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("authUsers").order("desc").take(100);
    return users.map((u) => ({
      _id: u._id,
      email: u.email,
      firstName: u.firstName ?? null,
      lastName: u.lastName ?? null,
      fullName: u.fullName ?? null,
      emailVerified: u.emailVerified,
      has2FA: !!u.totpSecret,
      createdAt: u.createdAt,
    }));
  },
});

export const listSessions = query({
  args: { userId: v.optional(v.id("authUsers")) },
  handler: async (ctx, args) => {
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
    // Delete all sessions for the user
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

    // Delete the user
    await ctx.db.delete(args.userId);

    return { success: true };
  },
});

export const deleteSession = mutation({
  args: { sessionId: v.id("authSessions") },
  handler: async (ctx, args) => {
    await ctx.db.delete(args.sessionId);
    return { success: true };
  },
});

export const setUserEmailVerified = mutation({
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      emailVerified: true,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const getStats = query({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("authUsers").collect();
    const sessions = await ctx.db.query("authSessions").collect();
    const now = Date.now();
    const activeSessions = sessions.filter((s) => s.expiresAt > now);
    return {
      totalUsers: users.length,
      verifiedUsers: users.filter((u) => u.emailVerified).length,
      usersWith2FA: users.filter((u) => u.totpSecret).length,
      totalSessions: sessions.length,
      activeSessions: activeSessions.length,
    };
  },
});