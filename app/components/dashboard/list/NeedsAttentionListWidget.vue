<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useNeedsAttentionWidgetModel } from "~/composables/dashboardWidgetViewModels";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const {
  isLoading,
  pendingApprovalCount,
  needsReviewCount,
  hasNeedsAttention,
  summaryText,
} = useNeedsAttentionWidgetModel();
</script>

<template>
  <DashboardListItem
    title="Needs attention"
    size="medium"
    link-to="/expenses"
    link-label="View expenses"
    :expandable="hasNeedsAttention && !isLoading"
    :edit-mode="props.editMode"
  >
    <p class="dashboard-list-item__meta" :aria-busy="isLoading">{{ summaryText }}</p>
    <template #details>
      <div class="dashboard-list-item__actions">
        <NuxtLink
          v-if="pendingApprovalCount > 0"
          :to="{ path: '/expenses', query: { filter: 'pending' } }"
          class="dashboard-list-item__action-link"
        >
          Review {{ pendingApprovalCount }} pending expense{{ pendingApprovalCount > 1 ? "s" : "" }}
        </NuxtLink>
        <NuxtLink
          v-if="needsReviewCount > 0"
          to="/receipts"
          class="dashboard-list-item__action-link"
        >
          Verify {{ needsReviewCount }} receipt{{ needsReviewCount > 1 ? "s" : "" }}
        </NuxtLink>
      </div>
    </template>
  </DashboardListItem>
</template>
