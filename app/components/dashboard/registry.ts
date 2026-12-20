import type { Component } from "vue";
import {
  getDashboardWidgetDefault,
  type DashboardWidgetId,
  type DashboardWidgetSpan,
} from "~~/convex/functions/dashboardWidgets";
import BalanceWidget from "~/components/dashboard/BalanceWidget.vue";
import MonthlySpendWidget from "~/components/dashboard/MonthlySpendWidget.vue";
import NeedsAttentionWidget from "~/components/dashboard/NeedsAttentionWidget.vue";
import RecentActivityWidget from "~/components/dashboard/RecentActivityWidget.vue";
import UpcomingBillsWidget from "~/components/dashboard/UpcomingBillsWidget.vue";

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultSpan: DashboardWidgetSpan;
  defaultVisible: boolean;
  component: Component;
}

function defineWidget(
  id: DashboardWidgetId,
  title: string,
  description: string,
  component: Component,
): DashboardWidgetDefinition {
  const defaults = getDashboardWidgetDefault(id);
  return {
    id,
    title,
    description,
    defaultSpan: defaults.defaultSpan,
    defaultVisible: defaults.defaultVisible,
    component,
  };
}

export const DASHBOARD_WIDGET_REGISTRY: readonly DashboardWidgetDefinition[] = [
  defineWidget(
    "balance",
    "Household balance",
    "Who owes what across your household.",
    BalanceWidget,
  ),
  defineWidget(
    "monthly-spend",
    "Spent this month",
    "Approved household spending for the current month.",
    MonthlySpendWidget,
  ),
  defineWidget(
    "needs-attention",
    "Needs attention",
    "Expenses awaiting approval and receipts to verify.",
    NeedsAttentionWidget,
  ),
  defineWidget(
    "recent-activity",
    "Recent activity",
    "The latest expenses and settlements.",
    RecentActivityWidget,
  ),
  defineWidget(
    "upcoming-bills",
    "Upcoming bills",
    "The next recurring expenses due.",
    UpcomingBillsWidget,
  ),
];

const DEFINITIONS_BY_ID = DASHBOARD_WIDGET_REGISTRY.reduce<
  Partial<Record<DashboardWidgetId, DashboardWidgetDefinition>>
>((definitions, definition) => {
  definitions[definition.id] = definition;
  return definitions;
}, {});

export function getDashboardWidgetDefinition(widgetId: DashboardWidgetId): DashboardWidgetDefinition {
  const definition = DEFINITIONS_BY_ID[widgetId];
  if (!definition) {
    throw new Error(`Unknown dashboard widget: ${widgetId}`);
  }
  return definition;
}
