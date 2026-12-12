import { internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const findByEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("authUsers")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
  },
});

export const getUserById = internalQuery({
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.userId);
  },
});

export const findSession = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
  },
});

export const checkAccountLock = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("authFailedAttempts")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
    if (!record) return { locked: false };
    const now = Date.now();
    if (record.lockedUntil && record.lockedUntil > now) {
      return { locked: true, lockedUntil: record.lockedUntil };
    }
    return { locked: false };
  },
});

export const countRecentExportCodes = internalQuery({
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    const oneHourAgo = Date.now() - 60 * 60 * 1000;
    const recent = await ctx.db
      .query("authExportCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.gt(q.field("createdAt"), oneHourAgo))
      .collect();
    return recent.length;
  },
});