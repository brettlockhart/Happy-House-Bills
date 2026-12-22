<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useUpcomingBillsWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency, formatDate } from "~/utils/formatting";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, items: allUpcoming } = useUpcomingBillsWidgetModel(6);
const summaryItems = computed(() => allUpcoming.value.slice(0, 2));
const detailItems = computed(() => allUpcoming.value.slice(2));
</script>

<template>
  <DashboardListItem
    title="Upcoming bills"
    size="large"
    link-to="/recurring"
    link-label="Manage recurring"
    :expandable="detailItems.length > 0 && !isLoading"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading upcoming bills…
    </p>
    <p v-else-if="summaryItems.length === 0" class="dashboard-list-item__meta">
      No upcoming bills.
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="item in summaryItems"
        :key="item._id"
        class="dashboard-list-item__row-item"
      >
        <span class="dashboard-list-item__row-name">{{ item.name }}</span>
        <span class="dashboard-list-item__row-meta">{{ formatDate(item.nextDue) }}</span>
        <span class="dashboard-list-item__row-value">{{ formatCurrency(item.amount) }}</span>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="item in detailItems"
          :key="item._id"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">{{ item.name }}</span>
          <span class="dashboard-list-item__row-meta">{{ formatDate(item.nextDue) }}</span>
          <span class="dashboard-list-item__row-value">{{ formatCurrency(item.amount) }}</span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
