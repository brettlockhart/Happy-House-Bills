import { mutation, query } from "../_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";
import { assertOrgWriteAccess } from "./permissions";
import { checkPermission } from "./shared_constants";

export const listMembers = query({
  args: {},
  handler: async (ctx) => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.db
      .query("memberships")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .collect();
  },
});

export const updateMemberRole = mutation({
  args: {
    userId: v.string(),
    role: v.union(v.literal("admin"), v.literal("member"), v.literal("viewer")),
  },
  handler: async (ctx, args) => {
    const { orgId, userId: callerId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, callerId);

    if (callerId === args.userId) {
      throw new Error("Cannot change your own role");
    }

    const callerMembership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", callerId))
      .first();

    if (!callerMembership) {
      throw new Error("You are not a member of this organization");
    }

    if (!checkPermission(callerMembership.role, "team:manage")) {
      throw new Error("Insufficient permissions to manage team");
    }

    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", args.userId))
      .first();

    if (!membership) {
      throw new Error("Member not found");
    }

    await ctx.db.patch(membership._id, {
      role: args.role,
      updatedAt: Date.now(),
    });

    return { userId: args.userId, role: args.role };
  },
});

export const removeMember = mutation({
  args: { userId: v.string() },
  handler: async (ctx, args) => {
    const { orgId, userId: callerId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, callerId);

    if (callerId === args.userId) {
      throw new Error("Cannot remove yourself");
    }

    const callerMembership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", callerId))
      .first();

    if (!callerMembership) {
      throw new Error("You are not a member of this organization");
    }

    if (!checkPermission(callerMembership.role, "team:manage")) {
      throw new Error("Insufficient permissions to manage team");
    }

    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", args.userId))
      .first();

    if (!membership) {
      throw new Error("Member not found");
    }

    await ctx.db.delete(membership._id);

    return { userId: args.userId };
  },
});

export const listAuditLogs = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { orgId, userId } = await requireAuthenticatedOrg(ctx);

    const callerMembership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
      .first();

    if (callerMembership && !checkPermission(callerMembership.role, "audit:read")) {
      throw new Error("Insufficient permissions to view audit logs");
    }

    const limit = args.limit ?? 50;

    return ctx.db
      .query("auditLogs")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .order("desc")
      .take(limit);
  },
});

