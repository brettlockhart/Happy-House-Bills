<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useRecurringTotalWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";

const { isLoading, totals } = useRecurringTotalWidgetModel();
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
