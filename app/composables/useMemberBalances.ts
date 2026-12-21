import { inject, provide, type InjectionKey } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export interface MemberBalanceEntry {
  userId: string;
  totalSpent: number;
  shareTotal: number;
  balance: number;
  expenseCount: number;
}

export type MemberBalancesQuery = ReturnType<typeof useMemberBalances>;

const dashboardMemberBalancesKey: InjectionKey<MemberBalancesQuery> = Symbol("dashboardMemberBalances");

export function useMemberBalances() {
  const result = useConvexQuery(api.functions.analytics.memberBalances, {});

  return {
    data: result.data,
    isLoading: result.isPending,
    error: result.error,
  };
}

export function provideDashboardMemberBalances(): MemberBalancesQuery {
  const query = useMemberBalances();
  provide(dashboardMemberBalancesKey, query);
  return query;
}

export function useDashboardMemberBalances(): MemberBalancesQuery | null {
  return inject(dashboardMemberBalancesKey, null);
}
