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
import BalanceListWidget from "~/components/dashboard/list/BalanceListWidget.vue";
import MonthlySpendListWidget from "~/components/dashboard/list/MonthlySpendListWidget.vue";
import NeedsAttentionListWidget from "~/components/dashboard/list/NeedsAttentionListWidget.vue";
import RecentActivityListWidget from "~/components/dashboard/list/RecentActivityListWidget.vue";
import UpcomingBillsListWidget from "~/components/dashboard/list/UpcomingBillsListWidget.vue";
import BudgetGoalListWidget from "~/components/dashboard/list/BudgetGoalListWidget.vue";
import TopCategoriesListWidget from "~/components/dashboard/list/TopCategoriesListWidget.vue";
import MemberBalancesListWidget from "~/components/dashboard/list/MemberBalancesListWidget.vue";
import SpendingPaceListWidget from "~/components/dashboard/list/SpendingPaceListWidget.vue";
import QuickActionsListWidget from "~/components/dashboard/list/QuickActionsListWidget.vue";
import ReceiptInboxListWidget from "~/components/dashboard/list/ReceiptInboxListWidget.vue";
import RecurringTotalListWidget from "~/components/dashboard/list/RecurringTotalListWidget.vue";
import MemberContributionsListWidget from "~/components/dashboard/list/MemberContributionsListWidget.vue";
import UncategorisedExpensesListWidget from "~/components/dashboard/list/UncategorisedExpensesListWidget.vue";
import StorageUsageListWidget from "~/components/dashboard/list/StorageUsageListWidget.vue";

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

export type DashboardListSize = "compact" | "medium" | "large";

export interface DashboardWidgetDefinition {
  id: DashboardWidgetId;
  title: string;
  description: string;
  category: DashboardWidgetCategory;
  component: Component;
  listComponent: Component;
  listSize: DashboardListSize;
  settingsKind?: DashboardWidgetSettingsKind;
}

function defineWidget(
  id: DashboardWidgetId,
  title: string,
  description: string,
  category: DashboardWidgetCategory,
  component: Component,
  listComponent: Component,
  listSize: DashboardListSize,
  settingsKind?: DashboardWidgetSettingsKind,
): DashboardWidgetDefinition {
  return {
    id,
    title,
    description,
    category,
    component,
    listComponent,
    listSize,
    settingsKind,
  };
}

export const DASHBOARD_WIDGET_REGISTRY: readonly DashboardWidgetDefinition[] = [
  defineWidget(
    "balance",
    "Household balance",
    "Who owes what across your household.",
    "overview",
    BalanceWidget,
    BalanceListWidget,
    "compact",
  ),
  defineWidget(
    "monthly-spend",
    "Spent this month",
    "Approved household spending for the current month.",
    "overview",
    MonthlySpendWidget,
    MonthlySpendListWidget,
    "medium",
  ),
  defineWidget(
    "needs-attention",
    "Needs attention",
    "Expenses awaiting approval and receipts to verify.",
    "overview",
    NeedsAttentionWidget,
    NeedsAttentionListWidget,
    "medium",
  ),
  defineWidget(
    "recent-activity",
    "Recent activity",
    "The latest expenses and settlements.",
    "overview",
    RecentActivityWidget,
    RecentActivityListWidget,
    "large",
  ),
  defineWidget(
    "upcoming-bills",
    "Upcoming bills",
    "The next recurring expenses due.",
    "overview",
    UpcomingBillsWidget,
    UpcomingBillsListWidget,
    "large",
  ),
  defineWidget(
    "budget-goal",
    "Goal progress",
    "Progress on active household saving or spending goals.",
    "planning",
    BudgetGoalWidget,
    BudgetGoalListWidget,
    "large",
    "goal",
  ),
  defineWidget(
    "top-categories",
    "Top categories",
    "The largest spending categories this month.",
    "spending",
    TopCategoriesWidget,
    TopCategoriesListWidget,
    "large",
    "category",
  ),
  defineWidget(
    "member-balances",
    "Member balances",
    "Individual member balances across shared expenses.",
    "household",
    MemberBalancesWidget,
    MemberBalancesListWidget,
    "medium",
  ),
  defineWidget(
    "spending-pace",
    "Spending pace",
    "This month's approved spending compared with last month.",
    "spending",
    SpendingPaceWidget,
    SpendingPaceListWidget,
    "medium",
  ),
  defineWidget(
    "quick-actions",
    "Quick actions",
    "Shortcuts to add expenses, scan receipts and settle up.",
    "actions",
    QuickActionsWidget,
    QuickActionsListWidget,
    "large",
  ),
  defineWidget(
    "receipt-inbox",
    "Receipt inbox",
    "Recent receipts and those needing review.",
    "receipts",
    ReceiptInboxWidget,
    ReceiptInboxListWidget,
    "large",
  ),
  defineWidget(
    "recurring-total",
    "Recurring bills",
    "Estimated monthly total of active recurring expenses.",
    "planning",
    RecurringTotalWidget,
    RecurringTotalListWidget,
    "compact",
  ),
  defineWidget(
    "member-contributions",
    "Member contributions",
    "How much each household member has paid in shared expenses.",
    "household",
    MemberContributionsWidget,
    MemberContributionsListWidget,
    "medium",
  ),
  defineWidget(
    "uncategorised-expenses",
    "Uncategorised expenses",
    "Expenses that still need a category.",
    "spending",
    UncategorisedExpensesWidget,
    UncategorisedExpensesListWidget,
    "compact",
  ),
  defineWidget(
    "storage-usage",
    "Storage usage",
    "Receipt storage used against the household quota.",
    "receipts",
    StorageUsageWidget,
    StorageUsageListWidget,
    "medium",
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
