import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex, crossDomain } from "@convex-dev/better-auth/plugins";
import { betterAuth } from "better-auth/minimal";
import authConfig from "./auth.config";
import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { sendResendEmail } from "./lib/resend";

const siteUrl = process.env.SITE_URL || "https://tallyduo.com";

export const authComponent = createClient<DataModel>(components.betterAuth);

export const createAuth = (ctx: GenericCtx<DataModel>) => {
  return betterAuth({
    baseURL: process.env.CONVEX_SITE_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: [siteUrl, "http://localhost:3000"],
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      sendResetPassword: async ({ user, token }) => {
        const resetUrl = `${siteUrl}/reset-password?token=${encodeURIComponent(token)}`;
        await sendResendEmail({
          to: user.email,
          subject: "Reset your TallyDuo password",
          html: `<p>Hi ${user.name || "there"},</p><p>Reset your TallyDuo password using the link below:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, you can ignore this email.</p>`,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, token }) => {
        const verifyUrl = `${siteUrl}/verify-email?token=${encodeURIComponent(token)}`;
        await sendResendEmail({
          to: user.email,
          subject: "Verify your TallyDuo email",
          html: `<p>Hi ${user.name || "there"},</p><p>Please verify your TallyDuo email address:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
        });
      },
    },
    plugins: [
      crossDomain({ siteUrl }),
      convex({ authConfig }),
    ],
  });
};
