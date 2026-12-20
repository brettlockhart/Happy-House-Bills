<script setup lang="ts">
import { computed, ref } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";
import AppTabs from "~/components/AppTabs.vue";
import Icon from "~/components/Icon.vue";
import ReceiptViewer from "~/components/ReceiptViewer.vue";
import type { Id } from "~~/convex/_generated/dataModel";

interface ReceiptRecord {
  expenseId: Id<"expenses">;
  date: string;
  amount: number;
  store: string | null;
  notes: string | null;
  category: string;
  status: string;
  ocrNeedsReview: boolean;
  ocrSource: string | null;
  receipts: Array<{ storageId: string; url: string }>;
}

const receiptsQuery = useConvexQuery(api.functions.expenses.listReceipts, {});
const receipts = computed(() => (receiptsQuery.data.value as ReceiptRecord[] | undefined) ?? []);
const loading = computed(() => receiptsQuery.isPending.value);

const activeFilter = ref("all");
const searchQuery = ref("");
const filterTabs = [
  { id: "all", label: "All receipts" },
  { id: "review", label: "Needs review" },
] as const;

const filteredReceipts = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return receipts.value.filter((item) => {
    if (activeFilter.value === "review" && !item.ocrNeedsReview) return false;
    if (!q) return true;
    return [item.store, item.notes, item.category, item.date, String(item.amount)]
      .some((value) => (value ?? "").toLowerCase().includes(q));
  });
});

const viewerOpen = ref(false);
const viewerExpenseId = ref<Id<"expenses"> | null>(null);

function openReceipt(item: ReceiptRecord) {
  viewerExpenseId.value = item.expenseId;
  viewerOpen.value = true;
}

function setFilterTab(value: string) {
  activeFilter.value = value;
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Receipts</h1>
      </div>
    </header>

    <p class="receipts-intro">
      All receipt images attached to expenses, including OCR status. Select a receipt to view it full-size.
    </p>

    <div class="receipts-toolbar">
      <div class="receipts-toolbar__search">
        <input
          v-model="searchQuery"
          type="search"
          class="hhb-input"
          placeholder="Search receipts by store, category or amount…"
          aria-label="Search receipts"
        >
      </div>
      <AppTabs
        :model-value="activeFilter"
        :tabs="filterTabs"
        variant="segmented"
        aria-label="Receipt filters"
        @update:model-value="setFilterTab"
      />
    </div>

    <p v-if="loading" class="receipts-hint">Loading receipts…</p>

    <div v-else-if="filteredReceipts.length === 0" class="hhb-empty">
      <span class="hhb-empty__icon" aria-hidden="true"><Icon name="image" :size="32" /></span>
      <p class="hhb-empty__title">No receipts found</p>
      <p class="hhb-empty__hint">
        Attach receipt photos when adding an expense and they will appear here.
      </p>
    </div>

    <ul v-else class="receipts-grid" role="list">
      <li v-for="item in filteredReceipts" :key="item.expenseId" class="receipt-card">
        <button
          type="button"
          class="receipt-card__button"
          :aria-label="`View receipt${item.store ? ` for ${item.store}` : ''}`"
          @click="openReceipt(item)"
        >
          <span class="receipt-card__thumb">
            <img
              :src="item.receipts[0]?.url"
              :alt="item.store || item.notes || 'Receipt'"
              loading="lazy"
            >
            <span v-if="item.receipts.length > 1" class="receipt-card__count">+{{ item.receipts.length - 1 }}</span>
          </span>
          <span class="receipt-card__body">
            <span class="receipt-card__top">
              <span class="receipt-card__store">{{ item.store || item.notes || item.category }}</span>
              <span class="receipt-card__amount">{{ formatCurrency(item.amount) }}</span>
            </span>
            <span class="receipt-card__meta">
              <span>{{ item.category }}</span>
              <span>·</span>
              <span>{{ formatRelativeDate(item.date) }}</span>
            </span>
            <span v-if="item.ocrNeedsReview" class="hhb-badge hhb-badge--warning">
              Needs review
            </span>
          </span>
        </button>
      </li>
    </ul>

    <ReceiptViewer v-model="viewerOpen" :expense-id="viewerExpenseId" />
  </div>
</template>

<style scoped>
.receipts-intro {
  margin: 0 0 var(--hhb-space-4);
  max-width: 62ch;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.receipts-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-5);
}

.receipts-toolbar__search {
  flex: 1 1 16rem;
  max-width: 26rem;
}

.receipts-hint {
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
}

.receipts-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: var(--hhb-space-4);
}

.receipt-card {
  min-width: 0;
}

.receipt-card__button {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text);
  text-align: left;
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: border-color var(--hhb-transition), box-shadow var(--hhb-transition);
}

.receipt-card__button:hover,
.receipt-card__button:focus-visible {
  border-color: var(--hhb-color-primary);
}

.receipt-card__thumb {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 4 / 3;
  background: var(--hhb-color-bg-sunken);
  overflow: hidden;
}

.receipt-card__thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.receipt-card__count {
  position: absolute;
  right: var(--hhb-space-2);
  bottom: var(--hhb-space-2);
  padding: 0.125rem 0.45rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-scrim);
  color: var(--hhb-color-primary-contrast);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}

.receipt-card__body {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--hhb-space-1);
  padding: var(--hhb-space-3);
}

.receipt-card__top {
  display: flex;
  width: 100%;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--hhb-space-2);
}

.receipt-card__store {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.receipt-card__amount {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
  white-space: nowrap;
}

.receipt-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-1);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}
</style>
