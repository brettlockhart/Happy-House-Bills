<script setup lang="ts">
import { computed } from "vue";
import { useExpenses } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";
import { getTopSpendingCategories } from "~/utils/dashboardMetrics";

const shared = useDashboardWidgetData();
const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();

const isLoading = computed(() => Boolean(expensesLoading?.value));
const categories = computed(() =>
  getTopSpendingCategories((expenses.value || []) as Array<{ date: string; amount: number; status?: string; category?: string }>),
);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Top categories</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading categories…</p>
      <ul v-else-if="categories.length > 0" class="dashboard-card__list" role="list">
        <li v-for="category in categories" :key="category.category" class="dashboard-card__row">
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="bar-chart" :size="16" />
          </span>
          <div class="dashboard-card__row-main">
            <div class="dashboard-card__row-topline">
              <span class="dashboard-card__row-title">{{ category.category }}</span>
              <span class="dashboard-card__row-value">{{ formatCurrency(category.amount) }}</span>
            </div>
            <div class="dashboard-card__row-meta">{{ category.percent }}% of monthly spending</div>
          </div>
        </li>
      </ul>
      <div v-else class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">No spending this month</p>
        <p>Approved expenses will appear here.</p>
      </div>
    </div>
    <NuxtLink to="/analytics" class="dashboard-card__link">
      View analytics <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
