<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import {
  progressLabel,
  progressWidth,
  useBudgetGoalWidgetModel,
} from "~/composables/dashboardWidgetViewModels";
import type { DashboardBudgetGoalSettings } from "~~/convex/functions/dashboardWidgets";

const props = defineProps<{
  settings?: DashboardBudgetGoalSettings | null;
}>();

const { isLoading, goals } = useBudgetGoalWidgetModel(() => props.settings);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Goal progress</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading goals…</p>
      <ul v-else-if="goals.length > 0" class="dashboard-card__list" role="list">
        <li v-for="goal in goals" :key="goal._id" class="dashboard-card__row">
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="target" :size="16" />
          </span>
          <div class="dashboard-card__row-main">
            <div class="dashboard-card__row-topline">
              <span class="dashboard-card__row-title">{{ goal.name }}</span>
              <span class="dashboard-card__row-value">{{ progressLabel(goal.progressPercent) }}</span>
            </div>
            <div class="hhb-progress dashboard-card__progress">
              <div
                class="hhb-progress-fill"
                :style="{ width: progressWidth(goal.progressPercent) }"
              />
            </div>
          </div>
        </li>
      </ul>
      <div v-else class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">No active goals</p>
        <p>Set a goal to track progress here.</p>
      </div>
    </div>
    <NuxtLink to="/analytics" class="dashboard-card__link">
      View goals <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
