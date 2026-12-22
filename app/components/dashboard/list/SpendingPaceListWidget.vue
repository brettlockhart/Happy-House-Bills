<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useSpendingPaceWidgetModel } from "~/composables/dashboardWidgetViewModels";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, headline, hint } = useSpendingPaceWidgetModel();
</script>

<template>
  <DashboardListItem
    title="Spending pace"
    size="medium"
    link-to="/analytics"
    link-label="View trends"
    :edit-mode="props.editMode"
  >
    <template #value>
      <span :aria-busy="isLoading">{{ isLoading ? "Loading…" : headline }}</span>
    </template>
    <p class="dashboard-list-item__meta">
      {{ isLoading ? "Comparing monthly spending…" : hint }}
    </p>
  </DashboardListItem>
</template>
