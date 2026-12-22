<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useRecentActivityWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, entries: allEntries } = useRecentActivityWidgetModel(6);
const summaryEntries = computed(() => allEntries.value.slice(0, 2));
const detailEntries = computed(() => allEntries.value.slice(2));
</script>

<template>
  <DashboardListItem
    title="Recent activity"
    size="large"
    link-to="/expenses"
    link-label="View all activity"
    :expandable="detailEntries.length > 0 && !isLoading"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading recent activity…
    </p>
    <p v-else-if="summaryEntries.length === 0" class="dashboard-list-item__meta">
      No activity yet.
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="entry in summaryEntries"
        :key="`${entry.type}-${entry.id}`"
        class="dashboard-list-item__row-item"
      >
        <span class="dashboard-list-item__row-name">
          {{ entry.description || entry.category || "Expense" }}
        </span>
        <span class="dashboard-list-item__row-meta">
          {{ formatRelativeDate(entry.date) }}
        </span>
        <span class="dashboard-list-item__row-value">
          {{ formatCurrency(entry.amount) }}
        </span>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="entry in detailEntries"
          :key="`${entry.type}-${entry.id}`"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">
            {{ entry.description || entry.category || "Expense" }}
          </span>
          <span class="dashboard-list-item__row-meta">
            {{ formatRelativeDate(entry.date) }}
          </span>
          <span class="dashboard-list-item__row-value">
            {{ formatCurrency(entry.amount) }}
          </span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
