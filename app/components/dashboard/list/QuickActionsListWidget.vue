<script setup lang="ts">
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import Icon from "~/components/Icon.vue";
import { useExpenseDialog } from "~/composables/useExpenseDialog";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { openAdd } = useExpenseDialog();
</script>

<template>
  <DashboardListItem
    title="Quick actions"
    size="large"
    link-to="/expenses"
    link-label="Open expenses"
    :edit-mode="props.editMode"
  >
    <div class="dashboard-list-item__actions dashboard-list-item__actions--grid">
      <button
        type="button"
        class="dashboard-list-item__action-button"
        @click="openAdd()"
      >
        <Icon name="plus" :size="16" />
        Add expense
      </button>
      <NuxtLink to="/receipts" class="dashboard-list-item__action-button">
        <Icon name="receipt" :size="16" />
        Scan a receipt
      </NuxtLink>
      <NuxtLink to="/expenses?settle=1" class="dashboard-list-item__action-button">
        <Icon name="banknote" :size="16" />
        Settle up
      </NuxtLink>
    </div>
  </DashboardListItem>
</template>
