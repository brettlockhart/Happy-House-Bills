import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import { twoFactor } from "better-auth/plugins/two-factor";
import { username } from "better-auth/plugins/username";
import { APIError, createAuthMiddleware } from "better-auth/api";
import authConfig from "./auth.config";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { sendResendEmail } from "./lib/resend";
import { escapeHtml } from "./lib/html";

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is not configured`);
  }
  return value;
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}

function requireHttpUrl(name: string, value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${name} must be a valid absolute URL`);
  }
  if (parsed.username || parsed.password) {
    throw new Error(`${name} must not include credentials`);
  }
  const isLocalHttp = parsed.protocol === "http:" && isLocalHostname(parsed.hostname);
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error(`${name} must use HTTPS`);
  }
  return trimmed;
}

export function resolveTrustedOrigins(siteUrl: string): string[] {
  const origins = [siteUrl];
  if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/i.test(siteUrl)) {
    if (siteUrl !== "http://localhost:3000") {
      origins.push("http://localhost:3000");
    }
  }
  return origins;
}

export const authComponent = createClient<DataModel>(components.betterAuth);

type MutationRunner = {
  runMutation?: (ref: unknown, args: unknown) => Promise<unknown>;
};

async function logBetterAuthSecurityEvent(
  ctx: unknown,
  args: { type: string; email: string; userId?: string },
): Promise<void> {
  const runMutation = (ctx as MutationRunner).runMutation;
  if (typeof runMutation !== "function") return;
  try {
    await runMutation(internal.authMutations.logSecurityEvent, args);
  } catch {
    // Security-event logging must not block password reset emails.
  }
}

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  const ctxWithDb = ctx;
  const siteUrl = requireHttpUrl("SITE_URL", requireEnv("SITE_URL"));
  const secret = requireEnv("BETTER_AUTH_SECRET");
  const baseURL = requireHttpUrl("CONVEX_SITE_URL", requireEnv("CONVEX_SITE_URL"));

  return betterAuth({
    baseURL,
    secret,
    trustedOrigins: resolveTrustedOrigins(siteUrl),
    advanced: {
      ipAddress: {
        ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"],
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-in/username": { window: 60, max: 5 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
        "/two-factor/verify-backup-code": { window: 60, max: 5 },
      },
    },
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      sendResetPassword: async ({ user, token }) => {
        await logBetterAuthSecurityEvent(ctx, {
          type: "password_reset_request",
          email: user.email,
          userId: user.id,
        });
        const resetUrl = `${siteUrl}/reset-password?token=${encodeURIComponent(token)}`;
        const safeResetUrl = escapeHtml(resetUrl);
        const name = escapeHtml(user.name || "there");
        await sendResendEmail({
          to: user.email,
          subject: "Reset your TallyDuo password",
          html: `<p>Hi ${name},</p><p>Reset your TallyDuo password using the link below:</p><p><a href="${safeResetUrl}">${safeResetUrl}</a></p><p>If you did not request this, you can ignore this email.</p>`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, token }) => {
        const verifyUrl = `${siteUrl}/verify-email?token=${encodeURIComponent(token)}`;
        const safeVerifyUrl = escapeHtml(verifyUrl);
        const name = escapeHtml(user.name || "there");
        await sendResendEmail({
          to: user.email,
          subject: "Verify your TallyDuo email",
          html: `<p>Hi ${name},</p><p>Please verify your TallyDuo email address:</p><p><a href="${safeVerifyUrl}">${safeVerifyUrl}</a></p>`,
        });
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-in/email") return;
        const body = ctx.body as { email?: unknown } | undefined;
        const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
        if (!email) return;
        const found = await ctx.context.internalAdapter.findUserByEmail(email);
        const accountUsername = (found?.user as { username?: string | null } | undefined)?.username;
        if (!accountUsername) return;
        const runQuery = (ctxWithDb as {
          runQuery?: (ref: unknown, args: unknown) => Promise<unknown>;
        }).runQuery;
        if (typeof runQuery !== "function") return;
        let adminAccount = false;
        try {
          adminAccount = Boolean(
            await runQuery(internal.profileQueries.isAppAdminEmail, { email }),
          );
        } catch {
          adminAccount = false;
        }
        if (adminAccount) {
          throw new APIError("BAD_REQUEST", {
            message: "Invalid email or password",
          });
        }
      }),
    },
    plugins: [
      twoFactor({ issuer: "TallyDuo" }),
      username({
        minUsernameLength: 6,
        maxUsernameLength: 24,
        immutableUsername: true,
        usernameValidator: (value) => /^[a-zA-Z0-9]+$/.test(value),
      }),
      crossDomain({ siteUrl }),
      convex({ authConfig }),
    ],
  });
};
