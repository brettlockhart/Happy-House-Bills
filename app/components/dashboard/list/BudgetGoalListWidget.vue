<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import {
  goalStatusLabel as statusLabel,
  goalTypeLabel as typeLabel,
  progressLabel,
  progressWidth,
  useBudgetGoalWidgetModel,
} from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";
import type { DashboardBudgetGoalSettings } from "~~/convex/functions/dashboardWidgets";

const props = withDefaults(
  defineProps<{
    editMode?: boolean;
    settings?: DashboardBudgetGoalSettings | null;
  }>(),
  {
    editMode: false,
    settings: null,
  },
);

const { isLoading, goals } = useBudgetGoalWidgetModel(() => props.settings);
const summaryGoals = computed(() => goals.value.slice(0, 2));
const detailGoals = computed(() => goals.value);
</script>

<template>
  <DashboardListItem
    title="Goal progress"
    size="large"
    link-to="/analytics"
    link-label="View goals"
    :expandable="goals.length > 0 && !isLoading"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading goals…
    </p>
    <p v-else-if="summaryGoals.length === 0" class="dashboard-list-item__meta">
      No active goals.
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="goal in summaryGoals"
        :key="goal._id"
        class="dashboard-list-item__goal"
      >
        <div class="dashboard-list-item__row-item">
          <span class="dashboard-list-item__row-name">{{ goal.name }}</span>
          <span class="dashboard-list-item__row-value">
            {{ progressLabel(goal.progressPercent) }}
          </span>
        </div>
        <div class="dashboard-list-item__progress" aria-hidden="true">
          <div
            class="dashboard-list-item__progress-fill"
            :style="{ width: progressWidth(goal.progressPercent) }"
          />
        </div>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="goal in detailGoals"
          :key="goal._id"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">{{ goal.name }}</span>
          <span class="dashboard-list-item__row-meta">
            {{ typeLabel(goal.type) }} · {{ statusLabel(goal.status) }} · Target
            {{ formatCurrency(goal.targetAmount ?? 0) }}
          </span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
