<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useStorageUsageWidgetModel } from "~/composables/dashboardWidgetViewModels";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, errorMessage, usage } = useStorageUsageWidgetModel();
</script>

<template>
  <DashboardListItem
    title="Storage usage"
    size="medium"
    link-to="/settings"
    link-label="Manage storage"
    :edit-mode="props.editMode"
  >
    <template v-if="!errorMessage" #value>
      <span :aria-busy="isLoading">
        {{ isLoading ? "Loading…" : `${usage.percent}% used` }}
      </span>
    </template>
    <p v-if="errorMessage" class="dashboard-list-item__meta">
      Unable to load storage usage.
    </p>
    <template v-else-if="!isLoading">
      <div class="dashboard-list-item__progress">
        <div
          class="dashboard-list-item__progress-fill"
          :style="{ width: `${usage.percent}%` }"
        />
      </div>
      <p class="dashboard-list-item__meta">{{ usage.label }}</p>
    </template>
  </DashboardListItem>
</template>
