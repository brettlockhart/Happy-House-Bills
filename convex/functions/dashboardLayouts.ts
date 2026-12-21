import { query, mutation } from "../_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";
import { assertOrgWriteAccess } from "./permissions";
import {
  DASHBOARD_LAYOUT_VERSION,
  DEFAULT_DASHBOARD_VIEW,
  DEFAULT_HYBRID_SECTION_ORDER,
  createDefaultDashboardWidgets,
  createDefaultDashboardWidgetSettings,
  isDashboardView,
  mergeDashboardWidgets,
  normalizeDashboardWidgetSettings,
  normalizeHybridSectionOrder,
  serializeDashboardWidgetSettings,
  validateDashboardView,
  validateDashboardWidgets,
  validateDashboardWidgetSettings,
  validateHybridSectionOrder,
  type DashboardView,
} from "./dashboardWidgets";

const widgetValidator = v.object({
  widgetId: v.string(),
  visible: v.boolean(),
  section: v.union(v.literal("grid"), v.literal("list")),
});

const viewValidator = v.union(v.literal("grid"), v.literal("list"), v.literal("hybrid"));

const hybridSectionsValidator = v.array(v.union(v.literal("grid"), v.literal("list")));

const widgetSettingsValidator = v.record(
  v.string(),
  v.union(
    v.object({
      goalId: v.union(v.string(), v.null()),
    }),
    v.object({
      category: v.union(v.string(), v.null()),
    }),
  ),
);

function resolveStoredView(value: unknown): DashboardView {
  return isDashboardView(value) ? value : DEFAULT_DASHBOARD_VIEW;
}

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
      view: resolveStoredView(existing?.view),
      hybridSections: normalizeHybridSectionOrder(existing?.hybridSections),
      widgetSettings: normalizeDashboardWidgetSettings(existing?.widgetSettings),
      layoutVersion: existing?.layoutVersion ?? DASHBOARD_LAYOUT_VERSION,
      updatedAt: existing?.updatedAt ?? 0,
    };
  },
});

export const save = mutation({
  args: {
    widgets: v.array(widgetValidator),
    view: v.optional(viewValidator),
    hybridSections: v.optional(hybridSectionsValidator),
    widgetSettings: v.optional(widgetSettingsValidator),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const widgets = validateDashboardWidgets(args.widgets);
    const existing = await ctx.db
      .query("dashboardLayouts")
      .withIndex("by_user_org", (q) => q.eq("userId", userId).eq("orgId", orgId))
      .first();
    const view =
      args.view === undefined
        ? resolveStoredView(existing?.view)
        : validateDashboardView(args.view);
    const hybridSections =
      args.hybridSections === undefined
        ? normalizeHybridSectionOrder(existing?.hybridSections)
        : validateHybridSectionOrder(args.hybridSections);
    const widgetSettings =
      args.widgetSettings === undefined
        ? normalizeDashboardWidgetSettings(existing?.widgetSettings)
        : validateDashboardWidgetSettings(args.widgetSettings);
    const storedWidgetSettings = serializeDashboardWidgetSettings(widgetSettings);
    const updatedAt = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        widgets,
        view,
        hybridSections,
        widgetSettings: storedWidgetSettings,
        layoutVersion: DASHBOARD_LAYOUT_VERSION,
        updatedAt,
      });
      return { id: existing._id };
    }

    const id = await ctx.db.insert("dashboardLayouts", {
      userId,
      orgId,
      widgets,
      view,
      hybridSections,
      widgetSettings: storedWidgetSettings,
      layoutVersion: DASHBOARD_LAYOUT_VERSION,
      updatedAt,
    });
    return { id };
  },
});

export const setView = mutation({
  args: {
    view: viewValidator,
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const view = validateDashboardView(args.view);
    const existing = await ctx.db
      .query("dashboardLayouts")
      .withIndex("by_user_org", (q) => q.eq("userId", userId).eq("orgId", orgId))
      .first();
    const updatedAt = Date.now();

    if (existing) {
      await ctx.db.patch(existing._id, {
        view,
        layoutVersion: DASHBOARD_LAYOUT_VERSION,
        updatedAt,
      });
      return { id: existing._id, view };
    }

    const id = await ctx.db.insert("dashboardLayouts", {
      userId,
      orgId,
      widgets: createDefaultDashboardWidgets(),
      view,
      hybridSections: [...DEFAULT_HYBRID_SECTION_ORDER],
      widgetSettings: serializeDashboardWidgetSettings(createDefaultDashboardWidgetSettings()),
      layoutVersion: DASHBOARD_LAYOUT_VERSION,
      updatedAt,
    });
    return { id, view };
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
      await ctx.db.patch(existing._id, {
        widgets: createDefaultDashboardWidgets(),
        view: resolveStoredView(existing.view),
        hybridSections: [...DEFAULT_HYBRID_SECTION_ORDER],
        widgetSettings: serializeDashboardWidgetSettings(createDefaultDashboardWidgetSettings()),
        layoutVersion: DASHBOARD_LAYOUT_VERSION,
        updatedAt: Date.now(),
      });
    }

    return { reset: true };
  },
});
