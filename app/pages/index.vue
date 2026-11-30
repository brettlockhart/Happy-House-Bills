<script setup lang="ts">
import { useAuth } from "~/composables/useAuth";
import { useMembers } from "~/composables/useTeams";
import { useBalance } from "~/composables/useExpenses";
import { useReceiptAI } from "~/composables/useReceiptAI";
import AddExpenseModal from "~/components/AddExpenseModal.vue";
import EntryList from "~/components/EntryList.vue";
import SettleUpModal from "~/components/SettleUpModal.vue";
import AIReviewModal from "~/components/AIReviewModal.vue";
import NotificationPreferencesModal from "~/components/NotificationPreferencesModal.vue";
import { useDateFormat } from "~/composables/useDateFormat";
import { useCurrency, formatCurrencyAmount } from "~/composables/useCurrency";
import type { Id } from "~/convex/_generated/dataModel";

const { userId, orgId } = useAuth();
const { createExpense, updateExpense, deleteExpense } = useExpenses();
const { balance, owesWhom } = useBalance();
const { createSettlement } = useSettlements();
const { data: members } = useMembers();
const { pendingUpgrades, isUpgrading, syncWhenOnline, upgradeReceipt, dismissReceipt } = useReceiptAI();

const balanceText = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "You're all settled up!";
  if (bal > 0) return `You owe ${formatCurrencyAmount(Math.abs(bal))}`;
  return `${owesWhom.value === userId.value ? "Your partner" : "Your partner"} owes you ${formatCurrencyAmount(Math.abs(bal))}`;
});

const balanceClass = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "hhb-balance-banner--settled";
  return bal > 0 ? "hhb-balance-banner--owe" : "hhb-balance-banner--owed";
});

const isAddModalOpen = ref(false);
const editingExpense = ref<{
  id: Id<"expenses">;
  amount: number;
  date: string;
  category: string;
  categoryId?: Id<"categories">;
  notes?: string;
  store?: string;
  share?: number;
  isPersonal?: boolean;
  lineItems?: Array<{
    description: string;
    quantity?: number;
    unitPrice?: number;
    totalPrice?: number;
    categoryHint?: string;
    isPersonal?: boolean;
  }>;
} | null>(null);
const isSettleModalOpen = ref(false);
const isNotificationPreferencesOpen = ref(false);
const isAIReviewModalOpen = ref(false);
const { format: dateFormat, setFormat, availableFormats } = useDateFormat();
const { orgCurrency, setOrgCurrency, currencies, currencyMeta } = useCurrency();

const formatLabels: Record<string, string> = {
  "dd/mm/yyyy": "25/12/2025",
  "mm/dd/yyyy": "12/25/2025",
  "yyyy-mm-dd": "2025-12-25",
  "dd-mm-yyyy": "25-12-2025",
  "dd.mm.yyyy": "25.12.2025",
  "dd mmm yyyy": "25 Dec 2025",
  "mmm dd, yyyy": "December 25, 2025",
};

const partnerUserId = computed(() => {
  const other = (members.value || []).find((m) => m.userId !== userId.value);
  return other?.userId ?? "";
});

async function handleExpenseSubmit(expense: {
  id?: Id<"expenses">;
  amount: number;
  date: string;
  category: string;
  categoryId?: Id<"categories">;
  notes?: string;
  paidBy: string;
  share?: number;
  isPersonal?: boolean;
  store?: string;
  taxTotal?: number;
  taxInclusive?: boolean;
  taxRate?: number;
  subtotal?: number;
  currency?: string;
  receiptImageId?: Id<"_storage">;
  receiptImageIds?: Id<"_storage">[];
  receiptPHash?: string;
  receiptFingerprint?: string;
  ocrSource?: string;
  ocrConfidence?: number;
  ocrRawText?: string;
  ocrNeedsReview?: boolean;
  clientRequestId?: string;
  lineItems?: Array<{
    description: string;
    quantity?: number;
    unitPrice?: number;
    totalPrice?: number;
    categoryHint?: string;
  }>;
}) {
  if (!orgId.value || !userId.value) return;

  try {
    if (editingExpense.value) {
      await updateExpense({
        expenseId: editingExpense.value.id,
        amount: expense.amount,
        date: expense.date,
        category: expense.category,
        categoryId: expense.categoryId,
        notes: expense.notes,
        store: expense.store,
        share: expense.share,
        isPersonal: expense.isPersonal,
        taxTotal: expense.taxTotal,
        taxInclusive: expense.taxInclusive,
        taxRate: expense.taxRate,
        subtotal: expense.subtotal,
        currency: expense.currency,
        lineItems: expense.lineItems,
      });
      editingExpense.value = null;
    } else {
      await createExpense({
        ...expense,
      });
    }
    isAddModalOpen.value = false;
  } catch (e: unknown) {
    submitError.value = (e as Error)?.message || "Failed to save expense. Please try again.";
  }
}

const submitError = ref<string | null>(null);

function handleEditExpense(expense: {
  id: Id<"expenses">;
  amount: number;
  date: string;
  category: string;
  categoryId?: Id<"categories">;
  notes?: string;
  store?: string;
  share?: number;
  lineItems?: Array<{
    description: string;
    quantity?: number;
    unitPrice?: number;
    totalPrice?: number;
    categoryHint?: string;
  }>;
}) {
  editingExpense.value = expense;
  isAddModalOpen.value = true;
}

function handleModalClose() {
  isAddModalOpen.value = false;
  editingExpense.value = null;
  submitError.value = null;
}

async function handleExpenseDelete(expenseId: Id<"expenses">) {
  try {
    await deleteExpense({ expenseId });
    isAddModalOpen.value = false;
    editingExpense.value = null;
  } catch (e: unknown) {
    submitError.value = (e as Error)?.message || "Failed to delete expense. Please try again.";
  }
}

async function handleSettleSubmit(settlement: {
  amount: number;
  fromUser: string;
  toUser: string;
}) {
  if (!orgId.value) return;

  await createSettlement({
    ...settlement,
    date: new Date().toISOString(),
  });
  isSettleModalOpen.value = false;
}

async function handleAIReviewApply(id: string) {
  isAIReviewModalOpen.value = false;
  await upgradeReceipt(id as Id<"expenses">);
  await syncWhenOnline();
}

async function handleAIReviewDismiss(id: string) {
  isAIReviewModalOpen.value = false;
  await dismissReceipt(id as Id<"expenses">);
  await syncWhenOnline();
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-header">
      <div class="flex items-center justify-between">
        <h1>Happy House Bills</h1>
      </div>
      <div v-if="balanceText" class="hhb-balance-banner" :class="balanceClass">
        <span class="hhb-balance-banner__text">{{ balanceText }}</span>
        <button v-if="Math.abs(balance) > 0.01" class="hhb-btn hhb-btn--sm hhb-btn--primary" @click="isSettleModalOpen = true">
          Settle Up
        </button>
      </div>
      <div class="hhb-actions">
        <button
          class="hhb-btn hhb-btn--primary"
          @click="isAddModalOpen = true"
        >
          Add Expense
        </button>
        <button
          v-if="userId"
          class="hhb-btn hhb-btn--secondary"
          @click="isSettleModalOpen = true"
        >
          Settle Up
        </button>
        <NuxtLink to="/analytics" class="hhb-btn hhb-btn--secondary">
          Analytics
        </NuxtLink>
        <label class="hhb-date-format-selector">
          <span class="hhb-date-format-icon" aria-hidden="true">&#128197;</span>
          <select
            v-model="dateFormat"
            class="hhb-input hhb-date-format-select"
            title="Date format preference"
            @change="setFormat(dateFormat)"
          >
            <option v-for="fmt in availableFormats" :key="fmt" :value="fmt">{{ formatLabels[fmt] }}</option>
          </select>
        </label>
        <label class="hhb-currency-selector">
          <select
            v-model="orgCurrency"
            class="hhb-input hhb-currency-select"
            title="Currency"
            @change="setOrgCurrency(orgCurrency)"
          >
            <option v-for="cur in currencies" :key="cur" :value="cur">{{ cur }} {{ currencyMeta[cur]?.name }}</option>
          </select>
        </label>
      </div>
    </header>

    <div class="hhb-entry-list-container">
      <EntryList :current-user-id="userId ?? ''" @edit="handleEditExpense" />
    </div>

    <AddExpenseModal
      :is-open="isAddModalOpen"
      :current-user-id="userId ?? ''"
      :expense="editingExpense"
      :submit-error="submitError"
      @close="handleModalClose"
      @submit="handleExpenseSubmit"
      @delete="handleExpenseDelete"
    />

    <SettleUpModal
      v-if="userId"
      :is-open="isSettleModalOpen"
      :current-user-id="userId"
      :partner-user-id="partnerUserId"
      @close="isSettleModalOpen = false"
      @submit="handleSettleSubmit"
    />

    <AIReviewModal
      :is-open="isAIReviewModalOpen"
      :reviews="pendingUpgrades"
      :busy-ids="isUpgrading ? [pendingUpgrades[0]?._id || ''] : []"
      @close="isAIReviewModalOpen = false"
      @apply="async (id: string) => {
        isAIReviewModalOpen = false;
        await handleAIReviewApply(id);
      }"
      @dismiss="async (id: string) => {
        isAIReviewModalOpen = false;
        await handleAIReviewDismiss(id);
      }"
    />

    <NotificationPreferencesModal
      :is-open="isNotificationPreferencesOpen"
      @close="isNotificationPreferencesOpen = false"
    />
  </div>
</template>

<style scoped>
.hhb-page {
  max-width: 800px;
  margin: 0 auto;
  padding: var(--hhb-space-4);
}

.hhb-header {
  padding: var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
}
.hhb-balance-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  margin: var(--hhb-space-3) 0;
  border-radius: var(--hhb-radius);
}
.hhb-balance-banner__text {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-medium);
}
.hhb-balance-banner--owe {
  background: rgba(239, 68, 68, 0.1);
  color: var(--hhb-color-error);
}
.hhb-balance-banner--owed {
  background: rgba(34, 197, 94, 0.1);
  color: var(--hhb-color-success);
}
.hhb-balance-banner--settled {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
}

.hhb-actions {
  display: flex;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-4);
  align-items: center;
  flex-wrap: wrap;
}
.hhb-date-format-selector {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
}
.hhb-date-format-icon { font-size: var(--hhb-text-base); }
.hhb-date-format-select {
  width: auto;
  min-width: 7rem;
  font-size: var(--hhb-text-sm);
  padding: 4px 8px;
}
.hhb-currency-selector {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.hhb-currency-select {
  width: auto;
  min-width: 6rem;
  font-size: var(--hhb-text-sm);
  padding: 4px 8px;
}

.hhb-entry-list-container {
  margin-top: var(--hhb-space-4);
}
</style>
