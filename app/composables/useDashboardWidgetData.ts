import { inject, provide, type InjectionKey } from "vue";
import { useBalance, useExpenses, usePendingExpenses } from "~/composables/useExpenses";
import { useRecurring } from "~/composables/useRecurring";
import { useSettlements } from "~/composables/useSettlements";

export interface DashboardWidgetData {
  balance: ReturnType<typeof useBalance>;
  expenses: ReturnType<typeof useExpenses>;
  pendingExpenses: ReturnType<typeof usePendingExpenses>;
  settlements: ReturnType<typeof useSettlements>;
  recurring: ReturnType<typeof useRecurring>;
}

const dashboardWidgetDataKey: InjectionKey<DashboardWidgetData> = Symbol("dashboardWidgetData");

export function provideDashboardWidgetData(): DashboardWidgetData {
  const data: DashboardWidgetData = {
    balance: useBalance(),
    expenses: useExpenses(),
    pendingExpenses: usePendingExpenses(),
    settlements: useSettlements(),
    recurring: useRecurring(),
  };
  provide(dashboardWidgetDataKey, data);
  return data;
}

export function useDashboardWidgetData(): DashboardWidgetData | null {
  return inject(dashboardWidgetDataKey, null);
}
