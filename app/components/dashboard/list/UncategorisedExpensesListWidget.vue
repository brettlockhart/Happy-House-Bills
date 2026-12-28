<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useUncategorisedExpensesWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";
import { useSpelling } from "~/utils/spelling";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });
const { spell } = useSpelling();

const { isLoading, uncategorised, total } = useUncategorisedExpensesWidgetModel();
</script>

<template>
  <DashboardListItem
    :title="spell('Uncategorised expenses')"
    size="compact"
    link-to="/expenses"
    link-label="Review expenses"
    :edit-mode="props.editMode"
  >
    <template #value>
      <span :aria-busy="isLoading">
        {{ isLoading ? "Loading…" : formatCurrency(total) }}
      </span>
    </template>
    <p v-if="!isLoading" class="dashboard-list-item__meta">
      {{
        uncategorised.length === 0
          ? spell("All expenses are categorised.")
          : `${uncategorised.length} expense${uncategorised.length === 1 ? "" : "s"} need${uncategorised.length === 1 ? "s" : ""} a category`
      }}
    </p>
  </DashboardListItem>
</template>
