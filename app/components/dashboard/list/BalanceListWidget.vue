<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useBalanceWidgetModel } from "~/composables/dashboardWidgetViewModels";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, balanceListValue } = useBalanceWidgetModel();
</script>

<template>
  <DashboardListItem
    title="Household balance"
    size="compact"
    link-to="/expenses"
    link-label="View expenses"
    :edit-mode="props.editMode"
  >
    <template #value>
      <span :aria-busy="isLoading">
        {{ isLoading ? "Loading…" : balanceListValue }}
      </span>
    </template>
  </DashboardListItem>
</template>
