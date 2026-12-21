<script setup lang="ts">
import { computed } from "vue";
import { useExpenses } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";
import { getMonthlySpendingPace } from "~/utils/dashboardMetrics";

const shared = useDashboardWidgetData();
const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

const isLoading = computed(() => Boolean(expensesLoading?.value));
const pace = computed(() =>
  getMonthlySpendingPace((expenses.value || []) as Array<{ date: string; amount: number; status?: string }>),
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
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Spending pace</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Comparing monthly spending…</p>
      <template v-else>
        <p class="dashboard-card__value">{{ headline }}</p>
        <p class="dashboard-card__hint">{{ hint }}</p>
      </template>
    </div>
    <NuxtLink to="/analytics" class="dashboard-card__link">
      View trends <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
