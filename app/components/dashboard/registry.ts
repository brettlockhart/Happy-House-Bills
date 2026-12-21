import type { Component } from "vue";
import type { DashboardWidgetId } from "~~/convex/functions/dashboardWidgets";
import BalanceWidget from "~/components/dashboard/BalanceWidget.vue";
import MonthlySpendWidget from "~/components/dashboard/MonthlySpendWidget.vue";
import NeedsAttentionWidget from "~/components/dashboard/NeedsAttentionWidget.vue";
import RecentActivityWidget from "~/components/dashboard/RecentActivityWidget.vue";
import UpcomingBillsWidget from "~/components/dashboard/UpcomingBillsWidget.vue";
import BudgetGoalWidget from "~/components/dashboard/BudgetGoalWidget.vue";
import TopCategoriesWidget from "~/components/dashboard/TopCategoriesWidget.vue";
import MemberBalancesWidget from "~/components/dashboard/MemberBalancesWidget.vue";
import SpendingPaceWidget from "~/components/dashboard/SpendingPaceWidget.vue";
import QuickActionsWidget from "~/components/dashboard/QuickActionsWidget.vue";
import ReceiptInboxWidget from "~/components/dashboard/ReceiptInboxWidget.vue";
import RecurringTotalWidget from "~/components/dashboard/RecurringTotalWidget.vue";
import MemberContributionsWidget from "~/components/dashboard/MemberContributionsWidget.vue";
import UncategorisedExpensesWidget from "~/components/dashboard/UncategorisedExpensesWidget.vue";
import StorageUsageWidget from "~/components/dashboard/StorageUsageWidget.vue";

export type DashboardWidgetCategory =
  | "overview"
  | "spending"
  | "household"
  | "planning"
  | "receipts"
  | "actions";

export interface DashboardWidgetCategoryDefinition {
  id: DashboardWidgetCategory;
  label: string;
  description: string;
}

export const DASHBOARD_WIDGET_CATEGORIES: readonly DashboardWidgetCategoryDefinition[] = [
  {
    id: "overview",
    label: "Overview",
    description: "Household summary and recent activity.",
  },
  {
    id: "spending",
    label: "Spending",
    description: "Category, pace and cleanup insights.",
  },
  {
    id: "household",
    label: "Household",
    description: "Member balances and contributions.",
  },
  {
    id: "planning",
    label: "Planning",
    description: "Goals and recurring commitments.",
  },
  {
    id: "receipts",
    label: "Receipts & storage",
    description: "Receipt inbox and storage usage.",
  },
  {
    id: "actions",
    label: "Actions",
    description: "Shortcuts to common household tasks.",
  },
];

export type DashboardWidgetSettingsKind = "goal" | "category";

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  category: DashboardWidgetCategory;
  component: Component;
  settingsKind?: DashboardWidgetSettingsKind;
}

function defineWidget(
  id: DashboardWidgetId,
  title: string,
  description: string,
  category: DashboardWidgetCategory,
  component: Component,
  settingsKind?: DashboardWidgetSettingsKind,
): DashboardWidgetDefinition {
  return { id, title, description, category, component, settingsKind };
}

export const DASHBOARD_WIDGET_REGISTRY: readonly DashboardWidgetDefinition[] = [
  defineWidget(
    "balance",
    "Household balance",
    "Who owes what across your household.",
    "overview",
    BalanceWidget,
  ),
  defineWidget(
    "monthly-spend",
    "Spent this month",
    "Approved household spending for the current month.",
    "overview",
    MonthlySpendWidget,
  ),
  defineWidget(
    "needs-attention",
    "Needs attention",
    "Expenses awaiting approval and receipts to verify.",
    "overview",
    NeedsAttentionWidget,
  ),
  defineWidget(
    "recent-activity",
    "Recent activity",
    "The latest expenses and settlements.",
    "overview",
    RecentActivityWidget,
  ),
  defineWidget(
    "upcoming-bills",
    "Upcoming bills",
    "The next recurring expenses due.",
    "overview",
    UpcomingBillsWidget,
  ),
  defineWidget(
    "budget-goal",
    "Goal progress",
    "Progress on active household saving or spending goals.",
    "planning",
    BudgetGoalWidget,
    "goal",
  ),
  defineWidget(
    "top-categories",
    "Top categories",
    "The largest spending categories this month.",
    "spending",
    TopCategoriesWidget,
    "category",
  ),
  defineWidget(
    "member-balances",
    "Member balances",
    "Individual member balances across shared expenses.",
    "household",
    MemberBalancesWidget,
  ),
  defineWidget(
    "spending-pace",
    "Spending pace",
    "This month's approved spending compared with last month.",
    "spending",
    SpendingPaceWidget,
  ),
  defineWidget(
    "quick-actions",
    "Quick actions",
    "Shortcuts to add expenses, scan receipts and settle up.",
    "actions",
    QuickActionsWidget,
  ),
  defineWidget(
    "receipt-inbox",
    "Receipt inbox",
    "Recent receipts and those needing review.",
    "receipts",
    ReceiptInboxWidget,
  ),
  defineWidget(
    "recurring-total",
    "Recurring bills",
    "Estimated monthly total of active recurring expenses.",
    "planning",
    RecurringTotalWidget,
  ),
  defineWidget(
    "member-contributions",
    "Member contributions",
    "How much each household member has paid in shared expenses.",
    "household",
    MemberContributionsWidget,
  ),
  defineWidget(
    "uncategorised-expenses",
    "Uncategorised expenses",
    "Expenses that still need a category.",
    "spending",
    UncategorisedExpensesWidget,
  ),
  defineWidget(
    "storage-usage",
    "Storage usage",
    "Receipt storage used against the household quota.",
    "receipts",
    StorageUsageWidget,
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

export function getDashboardWidgetCategory(
  categoryId: DashboardWidgetCategory,
): DashboardWidgetCategoryDefinition {
  const category = DASHBOARD_WIDGET_CATEGORIES.find((item) => item.id === categoryId);
  if (!category) {
    throw new Error(`Unknown dashboard widget category: ${categoryId}`);
  }
  return category;
}
