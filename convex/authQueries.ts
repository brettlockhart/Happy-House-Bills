import { internalQuery } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";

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
  args: { userId: v.string() },
  handler: async (ctx, args): Promise<Doc<"authUsers"> | null> => {
    const normalize = (ctx.db as unknown as {
      normalizeId?: (table: string, value: string) => Id<"authUsers"> | null;
    }).normalizeId;
    if (typeof normalize === "function") {
      const id = normalize("authUsers", args.userId);
      if (!id) return null;
      return await ctx.db.get(id);
    }
    try {
      return await ctx.db.get(args.userId as Id<"authUsers">);
    } catch {
      return null;
    }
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
  args: { userId: v.string() },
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