import { query, mutation } from "../_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";
import { assertOrgWriteAccess } from "./permissions";
import {
  DASHBOARD_LAYOUT_VERSION,
  mergeDashboardWidgets,
  validateDashboardWidgets,
} from "./dashboardWidgets";

const widgetValidator = v.object({
  widgetId: v.string(),
  visible: v.boolean(),
  span: v.union(v.literal(1), v.literal(2), v.literal(3)),
});

export const get = query({
  args: {},
  handler: async (ctx) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    const existing = await ctx.db
      .query("dashboardLayouts")
      .withIndex("by_user_org", (q) => q.eq("userId", userId).eq("orgId", orgId))
      .first();

    return {
      widgets: mergeDashboardWidgets(existing?.widgets),
      layoutVersion: existing?.layoutVersion ?? DASHBOARD_LAYOUT_VERSION,
      updatedAt: existing?.updatedAt ?? 0,
    };
  },
});

export const save = mutation({
  args: {
    widgets: v.array(widgetValidator),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const widgets = validateDashboardWidgets(args.widgets);
    const existing = await ctx.db
      .query("dashboardLayouts")
      .withIndex("by_user_org", (q) => q.eq("userId", userId).eq("orgId", orgId))
      .first();
    const updatedAt = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        widgets,
        layoutVersion: DASHBOARD_LAYOUT_VERSION,
        updatedAt,
      });
      return { id: existing._id };
    }

    const id = await ctx.db.insert("dashboardLayouts", {
      userId,
      orgId,
      widgets,
      layoutVersion: DASHBOARD_LAYOUT_VERSION,
      updatedAt,
    });
    return { id };
  },
});

export const reset = mutation({
  args: {},
  handler: async (ctx) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const existing = await ctx.db
      .query("dashboardLayouts")
      .withIndex("by_user_org", (q) => q.eq("userId", userId).eq("orgId", orgId))
      .first();

    if (existing) {
      await ctx.db.delete(existing._id);
    }

    return { reset: true };
  },
});
