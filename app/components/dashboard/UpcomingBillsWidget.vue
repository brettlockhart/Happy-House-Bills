<script setup lang="ts">
import { computed } from "vue";
import { useRecurring } from "~/composables/useRecurring";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import { formatCurrency, formatDate } from "~/utils/formatting";

const shared = useDashboardWidgetData();
const { items: recurringItems, isLoading: recurringLoading } =
  shared?.recurring ?? useRecurring();

const isLoading = computed(() => Boolean(recurringLoading?.value));

const upcomingRecurring = computed(() =>
  (recurringItems.value || [])
    .filter((item) => item.active && !item.deletedAt)
    .slice()
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))
    .slice(0, 3),
);
</script>

<template>
  <section class="hhb-card hhb-card--pad dashboard-section" :aria-busy="isLoading">
    <div class="dashboard-section__header">
      <h2 class="dashboard-section__title">Upcoming bills</h2>
      <NuxtLink to="/recurring" class="dashboard-section__link">Manage recurring</NuxtLink>
    </div>
    <p v-if="isLoading" class="dashboard-card__loading">Loading upcoming bills…</p>
    <ul v-else-if="upcomingRecurring.length > 0" class="dashboard-upcoming" role="list">
      <li v-for="item in upcomingRecurring" :key="item._id" class="dashboard-upcoming__item">
        <span class="dashboard-upcoming__name">{{ item.name }}</span>
        <span class="dashboard-upcoming__amount">{{ formatCurrency(item.amount) }}</span>
        <span class="dashboard-upcoming__date">{{ formatDate(item.nextDue) }}</span>
      </li>
    </ul>
    <div v-else class="dashboard-widget-empty">
      <p class="dashboard-widget-empty__title">No upcoming bills</p>
      <p>Add a recurring expense to see it here.</p>
    </div>
  </section>
</template>
