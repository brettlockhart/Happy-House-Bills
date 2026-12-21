<script setup lang="ts">
import { computed } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useExpenses } from "~/composables/useExpenses";
import { useSettlements } from "~/composables/useSettlements";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import RecentActivity from "~/components/RecentActivity.vue";
import Icon from "~/components/Icon.vue";
import { buildRecentActivity } from "~/utils/recentActivity";

const shared = useDashboardWidgetData();
const { userId } = useAuth();
const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();
const { data: settlements, isLoading: settlementsLoading } =
  shared?.settlements ?? useSettlements();

const isLoading = computed(
  () => Boolean(expensesLoading?.value) || Boolean(settlementsLoading?.value),
);

const recentEntries = computed(() =>
  buildRecentActivity(
    expenses.value || [],
    settlements.value || [],
    userId?.value ?? "",
    3,
  ),
);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Recent activity</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading recent activity…</p>
      <RecentActivity v-else :entries="recentEntries" />
    </div>
    <NuxtLink to="/expenses" class="dashboard-card__link">
      View all activity <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
