<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { receiptTitle, useReceiptInboxWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, errorMessage, receipts: allReceipts } = useReceiptInboxWidgetModel(6);
const summaryReceipts = computed(() => allReceipts.value.slice(0, 2));
const detailReceipts = computed(() => allReceipts.value.slice(2));
</script>

<template>
  <DashboardListItem
    title="Receipt inbox"
    size="large"
    link-to="/receipts"
    link-label="View receipts"
    :expandable="detailReceipts.length > 0 && !isLoading && !errorMessage"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading receipts…
    </p>
    <p v-else-if="errorMessage" class="dashboard-list-item__meta">
      Unable to load receipts.
    </p>
    <p v-else-if="summaryReceipts.length === 0" class="dashboard-list-item__meta">
      No receipts yet.
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="receipt in summaryReceipts"
        :key="receipt.expenseId"
        class="dashboard-list-item__row-item"
      >
        <span class="dashboard-list-item__row-name">{{ receiptTitle(receipt) }}</span>
        <span
          v-if="receipt.ocrNeedsReview"
          class="dashboard-list-item__row-meta dashboard-list-item__review"
        >
          Needs review
        </span>
        <span v-else class="dashboard-list-item__row-meta">
          {{ formatRelativeDate(receipt.date) }}
        </span>
        <span class="dashboard-list-item__row-value">
          {{ formatCurrency(receipt.amount) }}
        </span>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="receipt in detailReceipts"
          :key="receipt.expenseId"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">{{ receiptTitle(receipt) }}</span>
          <span
            v-if="receipt.ocrNeedsReview"
            class="dashboard-list-item__row-meta dashboard-list-item__review"
          >
            Needs review
          </span>
          <span v-else class="dashboard-list-item__row-meta">
            {{ formatRelativeDate(receipt.date) }}
          </span>
          <span class="dashboard-list-item__row-value">
            {{ formatCurrency(receipt.amount) }}
          </span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
