import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

export const createUser = internalMutation({
  args: {
    email: v.string(),
    passwordHash: v.optional(v.string()),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    emailVerified: v.boolean(),
  },
  handler: async (ctx, args): Promise<string> => {
    const now = Date.now();
    const fullName = [args.firstName, args.lastName].filter(Boolean).join(" ") || undefined;
    const id = await ctx.db.insert("authUsers", {
      email: args.email,
      passwordHash: args.passwordHash,
      firstName: args.firstName,
      lastName: args.lastName,
      fullName,
      emailVerified: args.emailVerified,
      isAdmin: false,
      createdAt: now,
      updatedAt: now,
    });
    return id as string;
  },
});

export const createSession = internalMutation({
  args: {
    userId: v.id("authUsers"),
    token: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("authSessions", {
      userId: args.userId,
      token: args.token,
      expiresAt: args.expiresAt,
      createdAt: Date.now(),
    });
  },
});

export const deleteSession = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const session = await ctx.db
      .query("authSessions")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (session) {
      await ctx.db.delete(session._id);
    }
  },
});

export const updateUserPassword = internalMutation({
  args: {
    userId: v.id("authUsers"),
    passwordHash: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      passwordHash: args.passwordHash,
      updatedAt: Date.now(),
    });
  },
});