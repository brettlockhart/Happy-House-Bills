<script setup lang="ts">
import { computed } from "vue";
import { useExpenses } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";
import { getUncategorisedExpenses } from "~/utils/dashboardMetrics";

const shared = useDashboardWidgetData();
const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

const isLoading = computed(() => Boolean(expensesLoading?.value));
const uncategorised = computed(() =>
  getUncategorisedExpenses(
    (expenses.value || []) as Array<{
      date: string;
      amount: number;
      category?: string;
      deletedAt?: number;
    }>,
  ),
);
const total = computed(() =>
  uncategorised.value.reduce((sum, expense) => sum + expense.amount, 0),
);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Uncategorised expenses</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Checking uncategorised expenses…</p>
      <template v-else>
        <p class="dashboard-card__value">{{ formatCurrency(total) }}</p>
        <p class="dashboard-card__hint">
          {{
            uncategorised.length === 0
              ? "All expenses are categorised."
              : `${uncategorised.length} expense${uncategorised.length === 1 ? "" : "s"} need${uncategorised.length === 1 ? "s" : ""} a category`
          }}
        </p>
      </template>
    </div>
    <NuxtLink to="/expenses" class="dashboard-card__link">
      Review expenses <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
