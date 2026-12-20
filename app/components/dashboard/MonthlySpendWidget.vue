<script setup lang="ts">
import { computed } from "vue";
import { useExpenses } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";

const shared = useDashboardWidgetData();
const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

const isLoading = computed(() => Boolean(expensesLoading?.value));

function getLocalMonthKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

function getLocalMonthLabel(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(date);
}

const now = new Date();
const monthLabel = getLocalMonthLabel(now);
const monthKey = getLocalMonthKey(now);

const monthSpent = computed(() =>
  (expenses.value || [])
    .filter(
      (expense) => expense.status === "approved" && expense.date.startsWith(monthKey),
    )
    .reduce((sum, expense) => sum + expense.amount, 0),
);
</script>

<template>
  <NuxtLink
    to="/analytics"
    class="hhb-card hhb-card--pad dashboard-card dashboard-card--link"
    :aria-busy="isLoading"
  >
    <h2 class="dashboard-card__label">Spent this month</h2>
    <span v-if="isLoading" class="dashboard-card__loading">Loading monthly spend…</span>
    <template v-else>
      <span class="dashboard-card__value">{{ formatCurrency(monthSpent) }}</span>
      <span class="dashboard-card__hint">{{ monthLabel }} · approved expenses</span>
    </template>
    <span class="dashboard-card__link">
      View analytics <Icon name="arrow-right" :size="14" />
    </span>
  </NuxtLink>
</template>
