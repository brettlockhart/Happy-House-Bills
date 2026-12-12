"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";
import { internal, api } from "./_generated/api";
import { promisify } from "node:util";
import { randomBytes, scrypt as _scrypt, timingSafeEqual, createHash } from "node:crypto";

const scrypt = promisify(_scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;
const SCRYPT_KEYLEN = 64;
const MAX_ATTEMPTS = 10;
const LOCK_TIME_MS = 15 * 60 * 1000;

interface PasswordPolicy {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  minScore: number;
}

const DEFAULT_POLICY: PasswordPolicy = {
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSymbol: false,
  minScore: 3,
};

function checkPasswordStrength(password: string, policy: PasswordPolicy = DEFAULT_POLICY): {
  score: number;
  errors: string[];
} {
  const errors: string[] = [];
  if (password.length < policy.minLength) {
    errors.push(`Password must be at least ${policy.minLength} characters`);
  }
  if (policy.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push("Password must contain an uppercase letter");
  }
  if (policy.requireLowercase && !/[a-z]/.test(password)) {
    errors.push("Password must contain a lowercase letter");
  }
  if (policy.requireNumber && !/[0-9]/.test(password)) {
    errors.push("Password must contain a number");
  }
  if (policy.requireSymbol && !/[^a-zA-Z0-9]/.test(password)) {
    errors.push("Password must contain a symbol");
  }

  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^a-zA-Z0-9]/.test(password)) score++;

  return { score: Math.min(score, 4), errors };
}

interface AuthResult {
  userId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  emailVerified: boolean;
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
  emailVerified?: boolean;
}): Omit<AuthResult, "sessionToken"> {
  return {
    userId: user._id,
    email: user.email,
    firstName: user.firstName ?? null,
    lastName: user.lastName ?? null,
    fullName: user.fullName ?? null,
    emailVerified: user.emailVerified ?? false,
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

    const strength = checkPasswordStrength(args.password);
    if (strength.errors.length > 0) {
      throw new Error(strength.errors[0]!);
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
    const result = {
      ...extractUserInfo(user!),
      sessionToken,
    };

    // Send verification email
    await sendVerificationEmail(ctx, userId as never, email);

    return result;
  },
});

async function sendVerificationEmail(ctx: unknown, userId: string, email: string) {
  // Generate a secure token for the email verification link
  const token = randomBytes(32).toString("hex");
  await (ctx as { runMutation: (ref: unknown, args: unknown) => Promise<void> })
    .runMutation(internal.authMutations.createEmailToken, { userId: userId as never, token });

  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL || "noreply@tallyduo.com";
  const baseUrl = process.env.PUBLIC_URL || "https://tallyduo.com";
  const verifyUrl = `${baseUrl}/verify-email?token=${token}`;

  if (resendKey) {
    try {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: email,
          subject: "Verify your TallyDuo email",
          html: `<p>Welcome to TallyDuo!</p><p>Click the link below to verify your email:</p><p><a href="${verifyUrl}" style="display:inline-block;padding:12px 24px;background:#F97316;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Verify Email</a></p><p style="color:#999;font-size:12px;margin-top:16px;">Or paste this link: ${verifyUrl}</p><p style="color:#999;font-size:12px;">This link expires in 24 hours. If you didn't create a TallyDuo account, ignore this email.</p>`,
        }),
      });
    } catch {
      /* Non-critical — user can request a new link */
    }
  }
}

export const sendVerificationCode = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });
    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    const user = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: session.userId as never,
    });
    if (!user) throw new Error("User not found");
    if (user.emailVerified) throw new Error("Email already verified");

    await sendVerificationEmail(ctx, session.userId as never, user.email);
    return { success: true };
  },
});

export const verifyEmail = action({
  args: {
    sessionToken: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });
    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    const verified = await ctx.runMutation(internal.authMutations.verifyCode, {
      userId: session.userId as never,
      code: args.code,
    });

    if (!verified) {
      throw new Error("Invalid or expired verification code");
    }

    return { success: true };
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

    // Check if account is locked
    const lockStatus = await ctx.runMutation(internal.authMutations.checkAccountLock, { email });
    if (lockStatus.locked) {
      const minutesLeft = Math.ceil((lockStatus.lockedUntil! - Date.now()) / 60000);
      throw new Error(`Too many failed attempts. Please try again in ${minutesLeft} minute${minutesLeft > 1 ? "s" : ""}.`);
    }

    const user = await ctx.runQuery(internal.authQueries.findByEmail, { email });

    if (!user) {
      // Record failed attempt even for non-existent users (prevents enumeration)
      await ctx.runMutation(internal.authMutations.recordFailedAttempt, { email });
      throw new Error("Incorrect email or password");
    }

    // Check user status
    if (user.userStatus === "disabled" || user.userStatus === "archived") {
      throw new Error("This account has been disabled. Please contact support if you believe this is an error.");
    }

    if (!user.passwordHash) {
      throw new Error("This account was created with a social provider. Please set a password from Settings.");
    }

    const valid = await verifyPassword(args.password, user.passwordHash);
    if (!valid) {
      const result = await ctx.runMutation(internal.authMutations.recordFailedAttempt, { email });
      if (result.locked) {
        const minutesLeft = Math.ceil(LOCK_TIME_MS / 60000);
        throw new Error(`Account locked due to too many failed attempts. Please try again in ${minutesLeft} minutes.`);
      }
      const attemptsLeft = MAX_ATTEMPTS - result.attempts;
      throw new Error(`Incorrect email or password${attemptsLeft <= 3 ? `. ${attemptsLeft} attempt${attemptsLeft > 1 ? "s" : ""} remaining before lockout.` : "."}`);
    }

    // Clear failed attempts on success
    await ctx.runMutation(internal.authMutations.clearFailedAttempts, { email });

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
    currentPassword: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args): Promise<AuthResult> => {
    const strength = checkPasswordStrength(args.newPassword);
    if (strength.errors.length > 0) {
      throw new Error(strength.errors[0]!);
    }

    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });

    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    // Verify current password before allowing change
    const existingUser = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: session.userId as never,
    });

    if (!existingUser?.passwordHash) {
      throw new Error("This account doesn't have a password set. Please use the password reset flow.");
    }

    const currentValid = await verifyPassword(args.currentPassword, existingUser.passwordHash);
    if (!currentValid) {
      throw new Error("Current password is incorrect.");
    }

    const passwordHash = await hashPassword(args.newPassword);
    await ctx.runMutation(internal.authMutations.updateUserPassword, {
      userId: session.userId as never,
      passwordHash,
    });

    // Security: invalidate ALL existing sessions (including the current one).
    await ctx.runMutation(internal.authMutations.invalidateAllSessions, {
      userId: session.userId as never,
    });

    // Create a new session for the current user
    const newSessionToken = generateToken();
    await ctx.runMutation(internal.authMutations.createSession, {
      userId: session.userId as never,
      token: newSessionToken,
      expiresAt: Date.now() + SESSION_DURATION_MS,
    });

    const user = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: session.userId as never,
    });

    return {
      ...extractUserInfo(user!),
      sessionToken: newSessionToken,
    };
  },
});

/**
 * Request a password reset — generates a token and sends an email.
 */
export const requestPasswordReset = action({
  args: { email: v.string() },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    const email = args.email.trim().toLowerCase();

    // Security check 1: Rate limit (3 per email per hour)
    const rateLimit = await ctx.runMutation(internal.authMutations.checkResetRateLimit, { email });
    if (!rateLimit.allowed) {
      await ctx.runMutation(internal.authMutations.logSecurityEvent, {
        type: "reset_rate_limited",
        email,
      });
      return { success: true }; // Don't reveal rate limit to attacker
    }

    const user = await ctx.runQuery(internal.authQueries.findByEmail, { email });
    if (!user) {
      return { success: true }; // Don't reveal whether email exists
    }

    // Security check 2: Prevent reset for locked accounts
    const lockStatus = await ctx.runQuery(internal.authQueries.checkAccountLock, { email });
    if (lockStatus.locked) {
      await ctx.runMutation(internal.authMutations.logSecurityEvent, {
        type: "reset_blocked_locked",
        email,
        userId: user._id as never,
      });
      return { success: true }; // Don't reveal lock status
    }

    // Security check 3: Minimum 60 seconds between sign-up and reset
    const accountAge = Date.now() - user.createdAt;
    if (accountAge < 60 * 1000) {
      await ctx.runMutation(internal.authMutations.logSecurityEvent, {
        type: "reset_blocked_too_soon",
        email,
        userId: user._id as never,
      });
      return { success: true };
    }

    // All security checks passed — create reset token
    const token = generateToken();
    await ctx.runMutation(internal.authMutations.createPasswordReset, {
      userId: user._id as never,
      token,
    });

    // Log the reset request (for admin audit trail)
    await ctx.runMutation(internal.authMutations.logSecurityEvent, {
      type: "password_reset_request",
      email,
      userId: user._id as never,
    });

    // Send the reset email via Resend
    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || "noreply@tallyduo.com";
    const resetUrl = `${process.env.PUBLIC_URL || "https://tallyduo.com"}/reset-password?token=${token}`;

    if (resendKey) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: email,
            subject: "Reset your TallyDuo password",
            html: `<p>Click the link below to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>This link expires in 15 minutes. If you didn't request a reset, ignore this email.</p>`,
          }),
        });
      } catch {
        /* Non-critical — email send failure doesn't block reset token creation */
      }
    }

    return { success: true };
  },
});

/**
 * Reset password with a token from the email.
 */
export const resetPassword = action({
  args: {
    token: v.string(),
    newPassword: v.string(),
  },
  handler: async (ctx, args): Promise<AuthResult> => {
    const strength = checkPasswordStrength(args.newPassword);
    if (strength.errors.length > 0) {
      throw new Error(strength.errors[0]!);
    }

    const userId = await ctx.runMutation(internal.authMutations.verifyPasswordResetToken, {
      token: args.token,
    });

    if (!userId) {
      throw new Error("Invalid or expired reset link. Please request a new one.");
    }

    const passwordHash = await hashPassword(args.newPassword);
    await ctx.runMutation(internal.authMutations.updateUserPassword, {
      userId: userId as never,
      passwordHash,
    });

    // Security: invalidate ALL existing sessions for this user.
    // This ensures any stolen session tokens (from before the password
    // change) are no longer valid. Only the new session we're about to
    // create will be valid.
    await ctx.runMutation(internal.authMutations.invalidateAllSessions, {
      userId: userId as never,
    });

    const user = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: userId as never,
    });

    const sessionToken = generateToken();
    await ctx.runMutation(internal.authMutations.createSession, {
      userId: userId as never,
      token: sessionToken,
      expiresAt: Date.now() + SESSION_DURATION_MS,
    });

    // Log the password change for admin audit trail
    await ctx.runMutation(internal.authMutations.logSecurityEvent, {
      type: "password_changed",
      email: user!.email,
      userId: userId as never,
    });

    // Send "password changed" notification email
    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || "noreply@tallyduo.com";
    if (resendKey) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: user!.email,
            subject: "Your TallyDuo password was changed",
            html: `<p>Your TallyDuo password was just changed.</p><p>If this was you, no action is needed.</p><p>If this was <strong>not</strong> you, please reset your password immediately by going to TallyDuo and clicking "Forgot password".</p>`,
          }),
        });
      } catch {
        /* Non-critical */
      }
    }

    return {
      ...extractUserInfo(user!),
      sessionToken,
    };
  },
});

export const checkPassword = action({
  args: { password: v.string() },
  handler: async (_ctx, args): Promise<{ score: number; errors: string[] }> => {
    return checkPasswordStrength(args.password);
  },
});

export const verifyEmailByToken = action({
  args: { token: v.string() },
  handler: async (ctx, args): Promise<{ success: boolean; email?: string }> => {
    const userId = await ctx.runMutation(internal.authMutations.verifyEmailToken, {
      token: args.token,
    });
    if (!userId) {
      return { success: false };
    }
    const user = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: userId as never,
    });
    return { success: true, email: user?.email };
  },
});

// --- Export verification (SEC-009) ---
// Requires email verification code before allowing data export.
// Prevents compromised accounts from exfiltrating financial data.
// Codes are hashed at rest; unlock state is enforced server-side.

const EXPORT_CODE_RATE_LIMIT = 5;

function generateExportCode(): string {
  const digits = "0123456789";
  let code = "";
  const bytes = randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += digits[bytes[i]! % 10];
  }
  return code;
}

function hashExportCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

export const requestExportCode = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });
    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    const user = await ctx.runQuery(internal.authQueries.getUserById, {
      userId: session.userId as never,
    });
    if (!user) throw new Error("User not found");

    const recentCount = await ctx.runQuery(internal.authQueries.countRecentExportCodes, {
      userId: session.userId as never,
    });
    if (recentCount >= EXPORT_CODE_RATE_LIMIT) {
      throw new Error("Too many export code requests. Please try again later.");
    }

    const code = generateExportCode();
    const codeHash = hashExportCode(code);
    await ctx.runMutation(internal.authMutations.createExportCode, {
      userId: session.userId as never,
      codeHash,
    });

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || "noreply@tallyduo.com";

    if (resendKey) {
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: user.email,
            subject: "Your TallyDuo export verification code",
            html: `<p>You requested a data export from TallyDuo.</p><p>Your verification code is: <strong style="font-size:24px;letter-spacing:4px;">${code}</strong></p><p>This code expires in 15 minutes. If you didn't request this export, please ignore this email and consider changing your password.</p>`,
          }),
        });
      } catch {
        /* Non-critical — user can retry */
      }
    }

    return { success: true };
  },
});

export const verifyExportCode = action({
  args: {
    sessionToken: v.string(),
    code: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean }> => {
    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });
    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    const codeHash = hashExportCode(args.code);
    const verified = await ctx.runMutation(internal.authMutations.verifyExportCode, {
      userId: session.userId as never,
      codeHash,
    });

    if (!verified) {
      throw new Error("Invalid or expired export code");
    }

    await ctx.runMutation(internal.authMutations.createExportUnlock, {
      userId: session.userId as never,
    });

    return { success: true };
  },
});

export const exportData = action({
  args: {
    sessionToken: v.string(),
  },
  handler: async (ctx, args): Promise<{ expenses: unknown[]; settlements: unknown[] }> => {
    const session = await ctx.runQuery(internal.authQueries.findSession, {
      token: args.sessionToken,
    });
    if (!session || session.expiresAt < Date.now()) {
      throw new Error("Session expired. Please sign in again.");
    }

    const unlocked = await ctx.runQuery(internal.authMutations.checkExportUnlock, {
      userId: session.userId as never,
    });
    if (!unlocked) {
      throw new Error("Export not unlocked. Please verify your email first.");
    }

    const { requireAuthenticatedOrg } = await import("./auth");
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);

    const expenses = await ctx.runQuery(api.functions.expenses.list, {});
    const settlements = await ctx.runQuery(api.functions.settlements.list, {});

    void userId;
    void orgId;

    return { expenses, settlements };
  },
});