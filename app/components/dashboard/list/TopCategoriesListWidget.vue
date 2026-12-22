<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useTopCategoriesWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";
import type { DashboardTopCategoriesSettings } from "~~/convex/functions/dashboardWidgets";

const props = withDefaults(
  defineProps<{
    editMode?: boolean;
    settings?: DashboardTopCategoriesSettings | null;
  }>(),
  {
    editMode: false,
    settings: null,
  },
);

const { isLoading, selectedCategory, allCategories } = useTopCategoriesWidgetModel(
  () => props.settings,
);
const summaryCategories = computed(() => allCategories.value.slice(0, 3));
const detailCategories = computed(() => allCategories.value.slice(3));
</script>

<template>
  <DashboardListItem
    title="Top categories"
    size="large"
    link-to="/analytics"
    link-label="View analytics"
    :expandable="detailCategories.length > 0 && !isLoading"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading categories…
    </p>
    <p v-else-if="summaryCategories.length === 0" class="dashboard-list-item__meta">
      {{
        selectedCategory
          ? `No spending in ${selectedCategory} this month`
          : "No spending this month"
      }}
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="category in summaryCategories"
        :key="category.category"
        class="dashboard-list-item__row-item"
      >
        <span class="dashboard-list-item__row-name">{{ category.category }}</span>
        <span class="dashboard-list-item__row-meta">{{ category.percent }}%</span>
        <span class="dashboard-list-item__row-value">
          {{ formatCurrency(category.amount) }}
        </span>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="category in detailCategories"
          :key="category.category"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">{{ category.category }}</span>
          <span class="dashboard-list-item__row-meta">{{ category.percent }}%</span>
          <span class="dashboard-list-item__row-value">
            {{ formatCurrency(category.amount) }}
          </span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
