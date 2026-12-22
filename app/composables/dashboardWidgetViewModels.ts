import { computed } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import { useBalance, useExpenses, usePendingExpenses } from "~/composables/useExpenses";
import { useGoals } from "~/composables/useGoals";
import { useRecurring } from "~/composables/useRecurring";
import { useSettlements } from "~/composables/useSettlements";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import {
  useDashboardMemberBalances,
  useMemberBalances,
  type MemberBalanceEntry,
} from "~/composables/useMemberBalances";
import { formatCurrency } from "~/utils/formatting";
import { buildRecentActivity } from "~/utils/recentActivity";
import {
  getMonthApprovedExpenses,
  getMonthKey,
  getMonthLabel,
  getMonthlyCategorySpending,
  getMonthlyRecurringTotal,
  getMonthlySpendingPace,
  getTopSpendingCategories,
  getUncategorisedExpenses,
  type DashboardExpenseLike,
  type DashboardRecurringLike,
} from "~/utils/dashboardMetrics";
import type {
  DashboardBudgetGoalSettings,
  DashboardTopCategoriesSettings,
} from "~~/convex/functions/dashboardWidgets";

export interface DashboardRecurringRecord extends DashboardRecurringLike {
  _id: string;
  name: string;
  nextDue: string;
}

export interface DashboardReceiptRecord {
  expenseId: string;
  date: string;
  amount: number;
  store: string | null;
  notes: string | null;
  category: string;
  ocrNeedsReview: boolean;
}

export type DashboardGoalRecord = ReturnType<typeof useGoals>["activeGoals"]["value"][number];

export function receiptTitle(receipt: DashboardReceiptRecord): string {
  return receipt.store || receipt.notes || receipt.category || "Receipt";
}

export function progressLabel(progress: number): string {
  if (progress >= 100) return "100%";
  if (progress >= 1) return `${Math.round(progress)}%`;
  return "<1%";
}

export function progressWidth(progress: number): string {
  return `${Math.max(0, Math.min(100, progress))}%`;
}

export function goalTypeLabel(type: string | undefined): string {
  const labels: Record<string, string> = {
    savings_target: "Savings target",
    monthly_spending_limit: "Monthly spending limit",
    debt_payoff: "Debt payoff",
  };
  return labels[type ?? ""] ?? "Goal";
}

export function goalStatusLabel(status: string | undefined): string {
  const labels: Record<string, string> = {
    active: "On track",
    achieved: "Achieved",
    at_risk: "At risk",
    paused: "Paused",
  };
  return labels[status ?? ""] ?? status ?? "";
}

export function useBalanceWidgetModel() {
  const shared = useDashboardWidgetData();
  const { balance, isPending } = shared?.balance ?? useBalance();
  const isLoading = computed(() => Boolean(isPending?.value));

  const balanceText = computed(() => {
    const value = balance.value ?? 0;
    if (Math.abs(value) < 0.01) return "You're all settled up!";
    if (value > 0) return `You owe ${formatCurrency(Math.abs(value))}`;
    return `You are owed ${formatCurrency(Math.abs(value))}`;
  });

  const balanceListValue = computed(() => {
    const value = balance.value ?? 0;
    if (Math.abs(value) < 0.01) return "Settled";
    if (value > 0) return `Owe ${formatCurrency(Math.abs(value))}`;
    return `Owed ${formatCurrency(Math.abs(value))}`;
  });

  const balanceClass = computed(() => {
    const value = balance.value ?? 0;
    if (Math.abs(value) < 0.01) return "dashboard-card--settled";
    return value > 0 ? "dashboard-card--owe" : "dashboard-card--owed";
  });

  return { isLoading, balanceText, balanceListValue, balanceClass };
}

export function useMonthlySpendWidgetModel() {
  const shared = useDashboardWidgetData();
  const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();
  const isLoading = computed(() => Boolean(expensesLoading?.value));
  const now = new Date();
  const monthKey = getMonthKey(now);
  const monthLabel = getMonthLabel(now);

  const monthSpent = computed(() =>
    getMonthApprovedExpenses(
      (expenses.value || []) as DashboardExpenseLike[],
      monthKey,
    ).reduce((sum, expense) => sum + expense.amount, 0),
  );

  return { isLoading, monthSpent, monthLabel };
}

export function useNeedsAttentionWidgetModel() {
  const shared = useDashboardWidgetData();
  const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();
  const { data: pendingExpenses, isLoading: pendingLoading } =
    shared?.pendingExpenses ?? usePendingExpenses();

  const isLoading = computed(
    () => Boolean(expensesLoading?.value) || Boolean(pendingLoading?.value),
  );
  const pendingApprovalCount = computed(() => (pendingExpenses.value || []).length);
  const needsReviewCount = computed(
    () =>
      (expenses.value || []).filter((expense) =>
        Boolean((expense as Record<string, unknown>).ocrNeedsReview),
      ).length,
  );
  const hasNeedsAttention = computed(
    () => pendingApprovalCount.value > 0 || needsReviewCount.value > 0,
  );

  const summaryText = computed(() => {
    if (isLoading.value) return "Checking for items to review…";
    if (!hasNeedsAttention.value) return "You're all caught up.";
    const parts: string[] = [];
    if (pendingApprovalCount.value > 0) {
      parts.push(
        `${pendingApprovalCount.value} expense${pendingApprovalCount.value > 1 ? "s" : ""} awaiting approval`,
      );
    }
    if (needsReviewCount.value > 0) {
      parts.push(
        `${needsReviewCount.value} receipt${needsReviewCount.value > 1 ? "s" : ""} to verify`,
      );
    }
    return parts.join(" · ");
  });

  return {
    isLoading,
    pendingApprovalCount,
    needsReviewCount,
    hasNeedsAttention,
    summaryText,
  };
}

export function useRecentActivityWidgetModel(limit: number) {
  const shared = useDashboardWidgetData();
  const { userId } = useAuth();
  const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();
  const { data: settlements, isLoading: settlementsLoading } =
    shared?.settlements ?? useSettlements();

  const isLoading = computed(
    () => Boolean(expensesLoading?.value) || Boolean(settlementsLoading?.value),
  );
  const entries = computed(() =>
    buildRecentActivity(
      expenses.value || [],
      settlements.value || [],
      userId?.value ?? "",
      limit,
    ),
  );

  return { isLoading, entries };
}

export function useUpcomingBillsWidgetModel(limit: number) {
  const shared = useDashboardWidgetData();
  const { items: recurringItems, isLoading: recurringLoading } =
    shared?.recurring ?? useRecurring();

  const isLoading = computed(() => Boolean(recurringLoading?.value));
  const items = computed(() =>
    ((recurringItems.value || []) as unknown as DashboardRecurringRecord[])
      .filter((item) => item.active && !item.deletedAt)
      .slice()
      .sort((a, b) => a.nextDue.localeCompare(b.nextDue))
      .slice(0, limit),
  );

  return { isLoading, items };
}

export function useBudgetGoalWidgetModel(
  settings: () => DashboardBudgetGoalSettings | null | undefined,
) {
  const { activeGoals, isLoading: goalsLoading } = useGoals();
  const isLoading = computed(() => Boolean(goalsLoading.value));

  const automaticGoals = computed(() =>
    [...activeGoals.value]
      .sort((first, second) => second.progressPercent - first.progressPercent)
      .slice(0, 3),
  );

  const selectedGoal = computed(() => {
    const goalId = settings()?.goalId;
    if (!goalId) return null;
    return activeGoals.value.find((goal) => goal._id === goalId) ?? null;
  });

  const goals = computed(() =>
    selectedGoal.value ? [selectedGoal.value] : automaticGoals.value,
  );

  return { isLoading, automaticGoals, selectedGoal, goals };
}

export function useTopCategoriesWidgetModel(
  settings: () => DashboardTopCategoriesSettings | null | undefined,
) {
  const shared = useDashboardWidgetData();
  const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

  const isLoading = computed(() => Boolean(expensesLoading?.value));
  const expenseList = computed(() => (expenses.value || []) as DashboardExpenseLike[]);
  const selectedCategory = computed(() => settings()?.category?.trim() ?? "");

  const allCategories = computed(() => {
    if (!selectedCategory.value) {
      return getMonthlyCategorySpending(expenseList.value);
    }
    const selected = selectedCategory.value.toLowerCase();
    const match = getMonthlyCategorySpending(expenseList.value).find(
      (category) => category.category.toLowerCase() === selected,
    );
    return match ? [match] : [];
  });

  const categories = computed(() =>
    selectedCategory.value ? allCategories.value : getTopSpendingCategories(expenseList.value),
  );

  return { isLoading, selectedCategory, categories, allCategories };
}

export function useMemberBalancesWidgetModel() {
  const balancesQuery = useDashboardMemberBalances() ?? useMemberBalances();
  const isLoading = computed(() => balancesQuery.isLoading.value);
  const errorMessage = computed(() => balancesQuery.error.value?.message ?? null);
  const isPaidPlanError = computed(() => /paid subscription/i.test(errorMessage.value ?? ""));

  const entries = computed<MemberBalanceEntry[]>(() => {
    const data = balancesQuery.data.value as { balances?: unknown } | null | undefined;
    if (!data || !Array.isArray(data.balances)) return [];
    return data.balances as MemberBalanceEntry[];
  });

  const balances = computed(() => entries.value.slice(0, 3));
  const contributions = computed(() =>
    entries.value
      .slice()
      .sort((first, second) => second.totalSpent - first.totalSpent)
      .slice(0, 3),
  );

  return { isLoading, errorMessage, isPaidPlanError, balances, contributions };
}

export function useSpendingPaceWidgetModel() {
  const shared = useDashboardWidgetData();
  const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

  const isLoading = computed(() => Boolean(expensesLoading?.value));
  const pace = computed(() =>
    getMonthlySpendingPace((expenses.value || []) as DashboardExpenseLike[]),
  );

  const headline = computed(() => {
    if (pace.value.previousTotal <= 0) return formatCurrency(pace.value.currentTotal);
    if (pace.value.changePercent === null) return formatCurrency(pace.value.currentTotal);
    const sign = pace.value.changePercent > 0 ? "+" : "";
    return `${sign}${pace.value.changePercent}%`;
  });

  const hint = computed(() => {
    if (pace.value.currentTotal === 0 && pace.value.previousTotal === 0) {
      return "No approved spending yet.";
    }
    if (pace.value.previousTotal <= 0) return "No approved spending last month.";
    return `This month ${formatCurrency(pace.value.currentTotal)} · Last month ${formatCurrency(pace.value.previousTotal)}`;
  });

  return { isLoading, pace, headline, hint };
}

export function useReceiptInboxWidgetModel(limit: number) {
  const receiptsQuery = useConvexQuery(api.functions.expenses.listReceipts, {});
  const isLoading = computed(() => receiptsQuery.isPending.value);
  const errorMessage = computed(() => receiptsQuery.error.value?.message ?? null);

  const receipts = computed<DashboardReceiptRecord[]>(() => {
    const raw = receiptsQuery.data.value;
    if (!Array.isArray(raw)) return [];
    return (raw as DashboardReceiptRecord[])
      .slice()
      .sort((first, second) => {
        if (first.ocrNeedsReview !== second.ocrNeedsReview) {
          return first.ocrNeedsReview ? -1 : 1;
        }
        return second.date.localeCompare(first.date);
      })
      .slice(0, limit);
  });

  return { isLoading, errorMessage, receipts };
}

export function useRecurringTotalWidgetModel() {
  const shared = useDashboardWidgetData();
  const { items: recurringItems, isLoading: recurringLoading } =
    shared?.recurring ?? useRecurring();

  const isLoading = computed(() => Boolean(recurringLoading?.value));
  const totals = computed(() =>
    getMonthlyRecurringTotal(
      (recurringItems.value || []) as unknown as DashboardRecurringLike[],
    ),
  );

  return { isLoading, totals };
}

export function useUncategorisedExpensesWidgetModel() {
  const shared = useDashboardWidgetData();
  const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

  const isLoading = computed(() => Boolean(expensesLoading?.value));
  const uncategorised = computed(() =>
    getUncategorisedExpenses((expenses.value || []) as DashboardExpenseLike[]),
  );
  const total = computed(() =>
    uncategorised.value.reduce((sum, expense) => sum + expense.amount, 0),
  );

  return { isLoading, uncategorised, total };
}

export function useStorageUsageWidgetModel() {
  const { orgId } = useAuth();
  const storageQuery = useConvexQuery(api.functions.orgs.getStorageUsage, () => ({
    orgId: orgId?.value ?? "",
    bypass: import.meta.dev,
  }));

  const isLoading = computed(() => storageQuery.isPending.value);
  const errorMessage = computed(() => storageQuery.error.value?.message ?? null);

  const usage = computed(() => {
    const data = storageQuery.data.value as
      | { usedBytes?: number; quotaBytes?: number; percent?: number }
      | null
      | undefined;
    const usedBytes = data?.usedBytes ?? 0;
    const quotaBytes = data?.quotaBytes ?? 0;
    const percent = data?.percent ?? 0;
    const usedMb = Math.round(usedBytes / (1024 * 1024));
    const quotaMb = Math.round(quotaBytes / (1024 * 1024));
    return {
      usedBytes,
      quotaBytes,
      percent: Math.max(0, Math.min(100, percent)),
      label: quotaBytes > 0 ? `${usedMb} MB of ${quotaMb} MB used` : "Storage quota unavailable",
    };
  });

  return { isLoading, errorMessage, usage };
}
