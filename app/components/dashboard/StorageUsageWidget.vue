<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useStorageUsageWidgetModel } from "~/composables/dashboardWidgetViewModels";

const { isLoading, errorMessage, usage } = useStorageUsageWidgetModel();
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Storage usage</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading storage usage…</p>
      <div v-else-if="errorMessage" class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">Unable to load storage usage</p>
        <p>Please try again in a moment.</p>
      </div>
      <template v-else>
        <p class="dashboard-card__value">{{ usage.percent }}% used</p>
        <div class="hhb-progress dashboard-card__progress">
          <div class="hhb-progress-fill" :style="{ width: `${usage.percent}%` }" />
        </div>
        <p class="dashboard-card__hint">{{ usage.label }}</p>
      </template>
    </div>
    <NuxtLink to="/settings" class="dashboard-card__link">
      Manage storage <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
