<script setup lang="ts">
import RecentActivity from "~/components/RecentActivity.vue";
import Icon from "~/components/Icon.vue";
import { useRecentActivityWidgetModel } from "~/composables/dashboardWidgetViewModels";

const { isLoading, entries: recentEntries } = useRecentActivityWidgetModel(3);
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
