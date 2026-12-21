<script setup lang="ts">
import { computed } from "vue";
import { useRecurring } from "~/composables/useRecurring";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";
import { getMonthlyRecurringTotal } from "~/utils/dashboardMetrics";

const shared = useDashboardWidgetData();
const { items: recurringItems, isLoading: recurringLoading } =
  shared?.recurring ?? useRecurring();

const isLoading = computed(() => Boolean(recurringLoading?.value));
const totals = computed(() =>
  getMonthlyRecurringTotal(
    (recurringItems.value || []) as Array<{
      amount: number;
      frequency?: string;
      active?: boolean;
      deletedAt?: number;
    }>,
  ),
);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Recurring bills</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading recurring bills…</p>
      <template v-else>
        <p class="dashboard-card__value">{{ formatCurrency(totals.monthlyTotal) }}</p>
        <p class="dashboard-card__hint">
          {{ totals.activeCount }} active recurring bill{{ totals.activeCount === 1 ? "" : "s" }} per month
        </p>
      </template>
    </div>
    <NuxtLink to="/recurring" class="dashboard-card__link">
      Manage recurring <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
