import { internalMutation, internalQuery } from "./_generated/server";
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
      userStatus: "active",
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

export const invalidateAllSessions = internalMutation({
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    const sessions = await ctx.db
      .query("authSessions")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .collect();
    for (const s of sessions) {
      await ctx.db.delete(s._id);
    }
  },
});

export const logSecurityEvent = internalMutation({
  args: {
    type: v.string(),
    email: v.string(),
    ip: v.optional(v.string()),
    userId: v.optional(v.id("authUsers")),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("authSecurityEvents", {
      type: args.type,
      email: args.email,
      ip: args.ip,
      userId: args.userId,
      createdAt: Date.now(),
    });
  },
});

export const checkResetRateLimit = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const hour = new Date(now).toISOString().slice(0, 13);
    const existing = await ctx.db
      .query("authResetRateLimits")
      .withIndex("by_email_hour", (q) => q.eq("email", args.email).eq("hour", hour))
      .first();

    if (existing) {
      if (existing.count >= 3) {
        return { allowed: false, remaining: 0 };
      }
      await ctx.db.patch(existing._id, { count: existing.count + 1 });
      return { allowed: true, remaining: 3 - (existing.count + 1) };
    }

    await ctx.db.insert("authResetRateLimits", {
      email: args.email,
      count: 1,
      hour,
    });
    return { allowed: true, remaining: 2 };
  },
});

export const createPasswordReset = internalMutation({
  args: {
    userId: v.id("authUsers"),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("authPasswordResets")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("used"), false))
      .collect();
    for (const r of existing) {
      await ctx.db.patch(r._id, { used: true });
    }
    await ctx.db.insert("authPasswordResets", {
      userId: args.userId,
      token: args.token,
      used: false,
      expiresAt: Date.now() + 15 * 60 * 1000,
      createdAt: Date.now(),
    });
  },
});

export const verifyPasswordResetToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const reset = await ctx.db
      .query("authPasswordResets")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (!reset || reset.used || reset.expiresAt < Date.now()) {
      return null;
    }
    await ctx.db.patch(reset._id, { used: true });
    return reset.userId;
  },
});

export const updateUserEmailVerified = internalMutation({
  args: { userId: v.id("authUsers") },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, {
      emailVerified: true,
      updatedAt: Date.now(),
    });
  },
});

export const recordFailedAttempt = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("authFailedAttempts")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();

    const now = Date.now();
    const LOCK_TIME_MS = 15 * 60 * 1000;
    const MAX_ATTEMPTS = 10;

    if (existing) {
      // Check if lockout has expired
      if (existing.lockedUntil && existing.lockedUntil < now) {
        // Reset after lockout expires
        await ctx.db.patch(existing._id, {
          attempts: 1,
          lockedUntil: undefined,
          lastAttemptAt: now,
        });
        return { locked: false, attempts: 1 };
      }

      const newAttempts = existing.attempts + 1;
      const locked = newAttempts >= MAX_ATTEMPTS;
      await ctx.db.patch(existing._id, {
        attempts: newAttempts,
        lockedUntil: locked ? now + LOCK_TIME_MS : existing.lockedUntil,
        lastAttemptAt: now,
      });
      return { locked, attempts: newAttempts };
    }

    await ctx.db.insert("authFailedAttempts", {
      email: args.email,
      attempts: 1,
      lastAttemptAt: now,
    });
    return { locked: false, attempts: 1 };
  },
});

export const checkAccountLock = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("authFailedAttempts")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();

    if (!record) return { locked: false, attempts: 0 };

    const now = Date.now();
    if (record.lockedUntil && record.lockedUntil > now) {
      return { locked: true, attempts: record.attempts, lockedUntil: record.lockedUntil };
    }

    // Reset after lockout expires
    if (record.lockedUntil && record.lockedUntil <= now) {
      await ctx.db.patch(record._id, {
        attempts: 0,
        lockedUntil: undefined,
        lastAttemptAt: now,
      });
      return { locked: false, attempts: 0 };
    }

    return { locked: false, attempts: record.attempts };
  },
});

export const clearFailedAttempts = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("authFailedAttempts")
      .withIndex("by_email", (q) => q.eq("email", args.email))
      .first();
    if (record) {
      await ctx.db.patch(record._id, {
        attempts: 0,
        lockedUntil: undefined,
        lastAttemptAt: Date.now(),
      });
    }
  },
});

export const createVerificationCode = internalMutation({
  args: {
    userId: v.id("authUsers"),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    // Invalidate all prior unused codes for this user
    const existing = await ctx.db
      .query("authVerificationCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("used"), false))
      .collect();
    for (const c of existing) {
      await ctx.db.patch(c._id, { used: true });
    }
    await ctx.db.insert("authVerificationCodes", {
      userId: args.userId,
      code: args.code,
      used: false,
      attempts: 0,
      expiresAt: Date.now() + 10 * 60 * 1000,
      createdAt: Date.now(),
    });
  },
});

export const verifyCode = internalMutation({
  args: {
    userId: v.id("authUsers"),
    code: v.string(),
  },
  handler: async (ctx, args) => {
    // Find the most recent unused, non-expired code for this user
    const record = await ctx.db
      .query("authVerificationCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("used"), false))
      .filter((q) => q.gt(q.field("expiresAt"), Date.now()))
      .first();

    if (!record) {
      return false;
    }

    // Check attempt limit (5 max)
    if (record.attempts >= 5) {
      await ctx.db.patch(record._id, { used: true });
      return false;
    }

    // Increment attempts
    await ctx.db.patch(record._id, { attempts: record.attempts + 1 });

    if (record.code !== args.code) {
      return false;
    }

    // Correct code — mark as used and verify email
    await ctx.db.patch(record._id, { used: true });
    await ctx.db.patch(args.userId, {
      emailVerified: true,
      updatedAt: Date.now(),
    });
    return true;
  },
});

export const createEmailToken = internalMutation({
  args: {
    userId: v.id("authUsers"),
    token: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("authEmailTokens", {
      userId: args.userId,
      token: args.token,
      used: false,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      createdAt: Date.now(),
    });
  },
});

export const verifyEmailToken = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("authEmailTokens")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
    if (!record || record.used || record.expiresAt < Date.now()) {
      return null;
    }
    await ctx.db.patch(record._id, { used: true });
    await ctx.db.patch(record.userId, {
      emailVerified: true,
      updatedAt: Date.now(),
    });
    return record.userId;
  },
});

// --- Export verification (SEC-009) ---

export const createExportCode = internalMutation({
  args: {
    userId: v.id("authUsers"),
    codeHash: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("authExportCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("used"), false))
      .collect();
    for (const c of existing) {
      await ctx.db.patch(c._id, { used: true });
    }
    await ctx.db.insert("authExportCodes", {
      userId: args.userId,
      codeHash: args.codeHash,
      used: false,
      attempts: 0,
      expiresAt: Date.now() + 15 * 60 * 1000,
      createdAt: Date.now(),
    });
  },
});

export const verifyExportCode = internalMutation({
  args: {
    userId: v.id("authUsers"),
    codeHash: v.string(),
  },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("authExportCodes")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.eq(q.field("used"), false))
      .filter((q) => q.gt(q.field("expiresAt"), Date.now()))
      .first();

    if (!record) {
      return false;
    }

    if (record.attempts >= 5) {
      await ctx.db.patch(record._id, { used: true });
      return false;
    }

    await ctx.db.patch(record._id, { attempts: record.attempts + 1 });

    if (record.codeHash !== args.codeHash) {
      return false;
    }

    await ctx.db.patch(record._id, { used: true });
    return true;
  },
});

export const createExportUnlock = internalMutation({
  args: {
    userId: v.id("authUsers"),
  },
  handler: async (ctx, args) => {
    await ctx.db.insert("authExportUnlocks", {
      userId: args.userId,
      expiresAt: Date.now() + 15 * 60 * 1000,
      createdAt: Date.now(),
    });
  },
});

export const checkExportUnlock = internalQuery({
  args: {
    userId: v.id("authUsers"),
  },
  handler: async (ctx, args) => {
    const record = await ctx.db
      .query("authExportUnlocks")
      .withIndex("by_userId", (q) => q.eq("userId", args.userId))
      .filter((q) => q.gt(q.field("expiresAt"), Date.now()))
      .first();
    return record !== null;
  },
});