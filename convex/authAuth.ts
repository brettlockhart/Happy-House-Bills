"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { promisify } from "node:util";
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";

const scrypt = promisify(_scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const SCRYPT_KEYLEN = 64;

interface AuthResult {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  sessionToken: string;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, SCRYPT_KEYLEN);
  return `scrypt:${salt.toString("hex")}:${derived.toString("hex")}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, saltHex, hashHex] = stored.split(":");
  if (algorithm !== "scrypt" || !saltHex || !hashHex) return false;
  const salt = Buffer.from(saltHex, "hex");
  const storedHash = Buffer.from(hashHex, "hex");
  const derived = await scrypt(password, salt, SCRYPT_KEYLEN);
  if (derived.length !== storedHash.length) return false;
  return timingSafeEqual(derived, storedHash);
}

function generateToken(): string {
  return randomBytes(32).toString("hex");
}

function extractUserInfo(user: {
  _id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  fullName?: string;
}): Omit<AuthResult, "sessionToken"> {
  return {
    userId: user._id,
    email: user.email,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    fullName: user.fullName ?? null,
  };
}

export const signUp = action({
  args: {
    email: v.string(),
    password: v.string(),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<AuthResult> => {
    if (!args.email.includes("@")) {
      throw new Error("Please enter a valid email address");
    }
    if (args.password.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }

    const email = args.email.trim().toLowerCase();
    const existing = await ctx.runQuery(internal.authQueries.findByEmail, { email });
    if (existing) {
      throw new Error("An account with this email already exists. Please sign in instead.");
    }

    const passwordHash = await hashPassword(args.password);
    const userId = await ctx.runMutation(internal.authMutations.createUser, {
      email,
      passwordHash,
      firstName: args.firstName?.trim() || undefined,
      lastName: args.lastName?.trim() || undefined,
      emailVerified: false,
    });

    const sessionToken = generateToken();
    await ctx.runMutation(internal.authMutations.createSession, {
      userId: userId as never,
      token: sessionToken,
      expiresAt: Date.now() + SESSION_DURATION_MS,
    });

    const user = await ctx.runQuery(internal.authQueries.getUserById, { userId: userId as never });
    return {
      ...extractUserInfo(user!),
      sessionToken,
    };
  },
});

export const signIn = action({
  args: {
    email: v.string(),
    password: v.string(),
  },
  handler: async (ctx, args): Promise<AuthResult> => {
    if (!args.email.includes("@")) {
      throw new Error("Please enter a valid email address");
    }

    const email = args.email.trim().toLowerCase();
    const user = await ctx.runQuery(internal.authQueries.findByEmail, { email });

    if (!user) {
      throw new Error("No account found with that email. Please sign up first.");
    }

    if (!user.passwordHash) {
      throw new Error("This account was created with a social provider. Please set a password from Settings.");
    }

    const valid = await verifyPassword(args.password, user.passwordHash);
    if (!valid) {
      throw new Error("Incorrect email or password");
    }

    const sessionToken = generateToken();
    await ctx.runMutation(internal.authMutations.createSession, {
      userId: user._id as never,
      token: sessionToken,
      expiresAt: Date.now() + SESSION_DURATION_MS,
    });

    return {
      ...extractUserInfo(user),
      sessionToken,
    };
  },
});

export const signOut = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    await ctx.runMutation(internal.authMutations.deleteSession, {
      token: args.sessionToken,
    });
    return { success: true };
  },
});

export const getSession = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<AuthResult | null> => {
    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });

    if (!session || session.expiresAt < Date.now()) {
      if (session) {
        await ctx.runMutation(internal.authMutations.deleteSession, {
          token: args.sessionToken,
        });
      }
      return null;
    }

    const user = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: session.userId as never,
    });

    if (!user) return null;

    return {
      ...extractUserInfo(user),
      sessionToken: args.sessionToken,
    };
  },
});

export const setPassword = action({
  args: {
    sessionToken: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    if (args.newPassword.length < 8) {
      throw new Error("Password must be at least 8 characters");
    }

    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });

    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    const passwordHash = await hashPassword(args.newPassword);
    await ctx.runMutation(internal.authMutations.updateUserPassword, {
      userId: session.userId as never,
      passwordHash,
    });

    return { success: true };
  },
});