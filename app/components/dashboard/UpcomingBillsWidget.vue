<script setup lang="ts">
import { computed } from "vue";
import { useRecurring } from "~/composables/useRecurring";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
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
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Upcoming bills</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading upcoming bills…</p>
      <ul v-else-if="upcomingRecurring.length > 0" class="dashboard-card__list" role="list">
        <li v-for="item in upcomingRecurring" :key="item._id" class="dashboard-card__row">
          <span class="dashboard-card__row-title dashboard-upcoming__name">
            {{ item.name }}
          </span>
          <span class="dashboard-card__row-value">{{ formatCurrency(item.amount) }}</span>
          <span class="dashboard-card__row-extra">{{ formatDate(item.nextDue) }}</span>
        </li>
      </ul>
      <div v-else class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">No upcoming bills</p>
        <p>Add a recurring expense to see it here.</p>
      </div>
    </div>
    <NuxtLink to="/recurring" class="dashboard-card__link">
      Manage recurring <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
