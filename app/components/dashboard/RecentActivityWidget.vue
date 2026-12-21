<script setup lang="ts">
import { computed } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useExpenses } from "~/composables/useExpenses";
import { useSettlements } from "~/composables/useSettlements";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import RecentActivity from "~/components/RecentActivity.vue";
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
  <section class="hhb-card hhb-card--pad dashboard-section" :aria-busy="isLoading">
    <div class="dashboard-section__header">
      <h2 class="dashboard-section__title">Recent activity</h2>
      <NuxtLink to="/expenses" class="dashboard-section__link">View all</NuxtLink>
    </div>
    <p v-if="isLoading" class="dashboard-card__loading">Loading recent activity…</p>
    <RecentActivity v-else :entries="recentEntries" />
  </section>
</template>
