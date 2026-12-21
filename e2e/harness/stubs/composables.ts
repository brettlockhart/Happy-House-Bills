import { computed, ref } from "vue";
import { stubDashboardData } from "./dashboardWidgetData";

export function useBalance() {
  return stubDashboardData.balance;
}

export function useExpenses() {
  return stubDashboardData.expenses;
}

export function usePendingExpenses() {
  return stubDashboardData.pendingExpenses;
}

export function useGoals() {
  return {
    activeGoals: computed(() => [
      { _id: "goal-1", name: "Holiday fund", progressPercent: 50, status: "active" },
      { _id: "goal-2", name: "Rainy day", progressPercent: 20, status: "active" },
    ]),
    isLoading: ref(false),
  };
}

export function useSettlements() {
  return stubDashboardData.settlements;
}

export function useRecurring() {
  return stubDashboardData.recurring;
}

export function useExpenseDialog() {
  return { openAdd: () => undefined };
}

export function useAuth() {
  return { userId: ref("user-1"), orgId: ref("org-1") };
}

export function useMemberBalances() {
  return { data: ref({ balances: [] }), isLoading: ref(false), error: ref(null) };
}

export function useDashboardMemberBalances() {
  return null;
}
