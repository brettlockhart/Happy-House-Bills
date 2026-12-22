<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { receiptTitle, useReceiptInboxWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";

const { isLoading, errorMessage, receipts: recentReceipts } = useReceiptInboxWidgetModel(3);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Receipt inbox</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading receipts…</p>
      <div v-else-if="errorMessage" class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">Unable to load receipts</p>
        <p>Please try again in a moment.</p>
      </div>
      <ul v-else-if="recentReceipts.length > 0" class="dashboard-card__list" role="list">
        <li v-for="receipt in recentReceipts" :key="receipt.expenseId" class="dashboard-card__row">
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="receipt" :size="16" />
          </span>
          <div class="dashboard-card__row-main">
            <div class="dashboard-card__row-topline">
              <span class="dashboard-card__row-title">{{ receiptTitle(receipt) }}</span>
              <span class="dashboard-card__row-value">{{ formatCurrency(receipt.amount) }}</span>
            </div>
            <div class="dashboard-card__row-meta">
              <span>{{ formatRelativeDate(receipt.date) }}</span>
              <span v-if="receipt.ocrNeedsReview">Needs review</span>
            </div>
          </div>
        </li>
      </ul>
      <div v-else class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">No receipts yet</p>
        <p>Attach receipts to expenses to see them here.</p>
      </div>
    </div>
    <NuxtLink to="/receipts" class="dashboard-card__link">
      View receipts <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
