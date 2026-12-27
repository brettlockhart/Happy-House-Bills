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
import { isAdminEmailInAllowlist } from "./authIdentity";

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
        ipAddressHeaders: ["cf-connecting-ip"],
        trustedProxies: [
          "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
          "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
          "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
          "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
          "2400:cb00::/32", "2606:4700::/32", "2803:f800::/32", "2405:b500::/32",
          "2405:8100::/32", "2a06:98c0::/29", "2c0f:f248::/32",
        ],
      },
    },
    disabledPaths: ["/is-username-available"],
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
    databaseHooks: {
      account: {
        update: {
          after: async (account) => {
            const updated = account as { userId?: string; password?: string | null };
            if (!updated.userId || !updated.password) return;
            const runMutation = (ctxWithDb as {
              runMutation?: (ref: unknown, args: unknown) => Promise<unknown>;
            }).runMutation;
            if (typeof runMutation !== "function") return;
            try {
              await runMutation(internal.admin.completeAdminSetupInternal, {
                userId: updated.userId,
              });
            } catch {
              // Best effort; setup completion will be retried on next password change.
            }
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      onPasswordReset: async ({ user }) => {
        await logBetterAuthSecurityEvent(ctxWithDb, {
          type: "password_changed",
          email: user.email,
          userId: user.id,
        });
        const runMutation = (ctxWithDb as {
          runMutation?: (ref: unknown, args: unknown) => Promise<unknown>;
        }).runMutation;
        if (typeof runMutation === "function") {
          try {
            await runMutation(internal.admin.completeAdminSetupInternal, {
              userId: user.id,
            });
          } catch {
            // Best effort; admin setup completion is retried on the next reset.
          }
        }
      },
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
      afterEmailVerification: async (user) => {
        const runAction = (ctxWithDb as {
          runAction?: (ref: unknown, args: unknown) => Promise<unknown>;
        }).runAction;
        if (typeof runAction !== "function") return;
        try {
          await runAction(internal.admin.sendAdminSetupLinkInternal, {
            userId: user.id,
            email: user.email,
          });
        } catch {
          // Setup link delivery can be retried by the admin via password reset.
        }
      },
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
        const updateBody = ctx.body as { username?: unknown; displayUsername?: unknown; email?: unknown } | undefined;
        if (ctx.path === "/sign-up/email") {
          if (updateBody?.username !== undefined || updateBody?.displayUsername !== undefined) {
            throw new APIError("BAD_REQUEST", {
              message: "Usernames can only be set by an administrator",
            });
          }
          const signupEmail = typeof updateBody?.email === "string"
            ? updateBody.email.trim().toLowerCase()
            : "";
          if (signupEmail && isAdminEmailInAllowlist(signupEmail)) {
            throw new APIError("BAD_REQUEST", {
              message: "Unable to create an account with this email",
            });
          }
          return;
        }
        if (ctx.path === "/update-user" && updateBody?.username !== undefined) {
          throw new APIError("BAD_REQUEST", {
            message: "Usernames can only be set by an administrator",
          });
        }
        if (ctx.path === "/sign-in/username") {
          const username = typeof updateBody?.username === "string"
            ? updateBody.username.trim().toLowerCase()
            : "";
          if (!username) return;
          const runMutation = (ctxWithDb as {
            runMutation?: (ref: unknown, args: unknown) => Promise<unknown>;
          }).runMutation;
          if (typeof runMutation !== "function") return;
          try {
            await runMutation(internal.admin.consumeAdminUsernameRateLimit, { username });
          } catch {
            throw new APIError("TOO_MANY_REQUESTS", {
              message: "Too many sign-in attempts. Please try again later.",
            });
          }
          return;
        }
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
        const adminAccount = await runQuery(
          internal.profileQueries.isAppAdminEmail,
          { email },
        )
          .then(Boolean)
          .catch(() => true);
        if (adminAccount) {
          throw new APIError("UNAUTHORIZED", {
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
