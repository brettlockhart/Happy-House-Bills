import { internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { isAdminEmailInAllowlist } from "./authIdentity";

export const isAppAdminEmail = internalQuery({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (!email) return false;
    if (isAdminEmailInAllowlist(email)) return true;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_email", (q) => q.eq("email", email))
      .first();
    return profile?.role === "admin";
  },
});

export const getProfile = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .first();
  },
});
