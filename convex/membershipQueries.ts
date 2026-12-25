import { internalQuery } from "./_generated/server";
import { v } from "convex/values";

export const getMembership = internalQuery({
  args: { orgId: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) =>
        q.eq("orgId", args.orgId).eq("userId", args.userId),
      )
      .first();
  },
});

export const listActiveMemberships = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();
    return memberships
      .filter((item) => item.status === "active" && item.deletedAt === undefined)
      .sort((first, second) => first.createdAt - second.createdAt);
  },
});
