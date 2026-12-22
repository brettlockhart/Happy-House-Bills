<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useMonthlySpendWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";

const { isLoading, monthSpent, monthLabel } = useMonthlySpendWidgetModel();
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
