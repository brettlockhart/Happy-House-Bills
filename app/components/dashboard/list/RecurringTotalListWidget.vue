<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useRecurringTotalWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, totals } = useRecurringTotalWidgetModel();
</script>

<template>
  <DashboardListItem
    title="Recurring bills"
    size="compact"
    link-to="/recurring"
    link-label="Manage recurring"
    :edit-mode="props.editMode"
  >
    <template #value>
      <span :aria-busy="isLoading">
        {{ isLoading ? "Loading…" : formatCurrency(totals.monthlyTotal) }}
      </span>
    </template>
    <p v-if="!isLoading" class="dashboard-list-item__meta">
      {{ totals.activeCount }} active recurring bill{{ totals.activeCount === 1 ? "" : "s" }} per month
    </p>
  </DashboardListItem>
</template>
