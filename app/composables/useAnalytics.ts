import { computed, ref } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export interface CategorySpending {
  category: string;
  amount: number;
}

export interface DailyTotal {
  date: string;
  amount: number;
}

export interface AnalyticsSummary {
  period: string;
  totalSpent: number;
  averagePerExpense: number;
  expenseCount: number;
  categories: CategorySpending[];
  topCategory: { category: string; amount: number } | null;
  dailyTotals: DailyTotal[];
}

export interface ForecastResult {
  forecast: number;
  confidence: string;
  period: string;
  historicalTotal: number;
  dataPoints: number;
}

export interface InsightItem {
  type: string;
  severity: string;
  message: string;
}

export interface InsightsResult {
  insights: InsightItem[];
}

export interface PriceTrend {
  description: string;
  store?: string;
  purchaseCount: number;
  firstPrice: number;
  latestPrice: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  priceChangePct: number;
  firstDate: string;
  latestDate: string;
  prices: Array<{ date: string; price: number; store?: string }>;
}

export interface GroupSpendingByRole {
  byRole: { admin: number; paying: number; free: number };
  roleCounts: Record<string, number>;
  totalExpenses: number;
  totalAmount: number;
}

export interface RoleEfficiency {
  count: number;
  total: number;
  avg: number;
  shareTotal: number;
  coverage: number;
}

export interface ShareEfficiencyResult {
  efficiency: Record<string, RoleEfficiency>;
  totalMembers: number;
  totalExpenses: number;
  totalAmount: number;
  totalShares: number;
  shareCoverage: number;
}

export interface MemberBalance {
  userId: string;
  totalSpent: number;
  shareTotal: number;
  balance: number;
  expenseCount: number;
}

export interface MemberBalancesResult {
  balances: MemberBalance[];
  totalMembers: number;
  callerRole: string;
}

export function useAnalytics() {
  const period = ref<"week" | "month" | "quarter" | "year">("month");
  const forecastPeriod = computed(() => (period.value === "week" ? "month" : period.value));

  const summary = useConvexQuery(api.functions.analytics.summary, () => ({ period: period.value }));

  const forecast = useConvexQuery(api.functions.predictions.forecast, () => ({ period: forecastPeriod.value }));

  const insights = useConvexQuery(api.functions.insights.insights, {});
  const trends = useConvexQuery(api.functions.analytics.priceTrends, () => ({
    limit: 15,
    bypass: import.meta.dev,
  }));

  const groupRoleSpending = useConvexQuery(api.functions.analytics.groupSpendingByRole, {});
  const shareEfficiency = useConvexQuery(api.functions.analytics.shareEfficiency, {});
  const memberBalances = useConvexQuery(api.functions.analytics.memberBalances, {});

  const totalSpent = computed(() => summary.data.value?.totalSpent ?? 0);
  const averagePerExpense = computed(() => summary.data.value?.averagePerExpense ?? 0);
  const expenseCount = computed(() => summary.data.value?.expenseCount ?? 0);
  const categories = computed<CategorySpending[]>(
    () => summary.data.value?.categories ?? [],
  );
  const topCategory = computed(() => summary.data.value?.topCategory ?? null);
  const dailyTotals = computed<DailyTotal[]>(
    () => summary.data.value?.dailyTotals ?? [],
  );

  const forecastAmount = computed(() => forecast.data.value?.forecast ?? 0);
  const forecastConfidence = computed(() => forecast.data.value?.confidence ?? "low");

  const insightsList = computed<InsightItem[]>(
    () => insights.data.value?.insights ?? [],
  );

  const priceTrends = computed<PriceTrend[]>(
    () => (trends.data.value as PriceTrend[] | undefined) ?? [],
  );

  const groupRoleData = computed<GroupSpendingByRole | undefined>(
    () => groupRoleSpending.data.value as GroupSpendingByRole | undefined,
  );
  const shareEfficiencyData = computed<ShareEfficiencyResult | undefined>(
    () => shareEfficiency.data.value as ShareEfficiencyResult | undefined,
  );
  const memberBalancesData = computed<MemberBalancesResult | undefined>(
    () => memberBalances.data.value as MemberBalancesResult | undefined,
  );
  const groupError = computed(
    () =>
      groupRoleSpending.error.value ??
      shareEfficiency.error.value ??
      memberBalances.error.value,
  );
  const isGroupAnalyticsBlocked = computed(() => {
    const msg = (groupError.value as Error | undefined)?.message ?? "";
    return /paid subscription/i.test(msg);
  });

  const isPending = computed(
    () => summary.isPending.value || forecast.isPending.value || insights.isPending.value || trends.isPending.value,
  );

  const groupIsPending = computed(
    () => groupRoleSpending.isPending.value || shareEfficiency.isPending.value || memberBalances.isPending.value,
  );

  const error = computed(() => summary.error.value ?? forecast.error.value ?? insights.error.value);

  const setPeriod = (newPeriod: "week" | "month" | "quarter" | "year") => {
    period.value = newPeriod;
  };

  return {
    period,
    totalSpent,
    averagePerExpense,
    expenseCount,
    categories,
    topCategory,
    dailyTotals,
    forecastAmount,
    forecastConfidence,
    insightsList,
    priceTrends,
    groupRoleData,
    shareEfficiencyData,
    memberBalancesData,
    isGroupAnalyticsBlocked,
    groupIsPending,
    isPending,
    error,
    setPeriod,
  };
}
