<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useMonthlySpendWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, monthSpent, monthLabel } = useMonthlySpendWidgetModel();
</script>

<template>
  <DashboardListItem
    title="Spent this month"
    size="medium"
    link-to="/analytics"
    link-label="View analytics"
    :edit-mode="props.editMode"
  >
    <template #value>
      <span :aria-busy="isLoading">
        {{ isLoading ? "Loading…" : formatCurrency(monthSpent) }}
      </span>
    </template>
    <p class="dashboard-list-item__meta">{{ monthLabel }} · approved expenses</p>
  </DashboardListItem>
</template>
