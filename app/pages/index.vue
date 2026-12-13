<script setup lang="ts">
import { useAuth } from "~/composables/useAuth";
import { useMembers } from "~/composables/useTeams";
import { useBalance, usePendingExpenses } from "~/composables/useExpenses";
import { useReceiptAI } from "~/composables/useReceiptAI";
import { useConvexQuery, useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import AddExpenseModal from "~/components/AddExpenseModal.vue";
import EntryList from "~/components/EntryList.vue";
import SettleUpModal from "~/components/SettleUpModal.vue";
import AIReviewModal from "~/components/AIReviewModal.vue";
import NotificationPreferencesModal from "~/components/NotificationPreferencesModal.vue";
import { formatCurrencyAmount } from "~/composables/useCurrency";
import type { Id } from "~/convex/_generated/dataModel";

const { userId, orgId, emailVerified, sessionToken } = useAuth();
const { createExpense, updateExpense, deleteExpense } = useExpenses();
const { balance, owesWhom } = useBalance();
const { createSettlement } = useSettlements();
const { data: pendingExpenses } = usePendingExpenses();
const { data: members } = useMembers();
const { pendingUpgrades, isUpgrading, syncWhenOnline, upgradeReceipt, dismissReceipt } = useReceiptAI();

const showVerifyNag = ref(false);
const verifyDismissed = ref(false);
const resendingCode = ref(false);
const resendError = ref<string | null>(null);
const resendSent = ref(false);

watchEffect(() => {
  showVerifyNag.value = !emailVerified.value && !verifyDismissed.value;
});

const convexClient = useConvexClient();

async function handleResendCode() {
  if (!sessionToken.value) return;
  resendingCode.value = true;
  resendError.value = null;
  try {
    await convexClient.action(api.authAuth.sendVerificationCode, { sessionToken: sessionToken.value });
    resendSent.value = true;
    setTimeout(() => { resendSent.value = false; }, 3000);
  } catch (e: unknown) {
    resendError.value = (e as Error)?.message || "Failed to send verification code";
  } finally {
    resendingCode.value = false;
  }
}

const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({
  bypass: import.meta.dev,
}));
const householdName = computed(() => {
  const details = orgDetails.data.value as { name?: string } | null;
  return details?.name || "TallyDuo";
});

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

const entryFilter = ref<"all" | "expenses" | "settlements" | "pending">("all");
const pendingApprovalCount = computed(() => (pendingExpenses.value || []).length);

function focusPendingApprovals() {
  entryFilter.value = "pending";
}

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
      <!-- Email verification nag banner -->
      <div v-if="showVerifyNag" class="verify-nag" role="status">
        <span class="verify-nag__icon" aria-hidden="true">&#9993;</span>
        <span class="verify-nag__text">Please verify your email to secure your account.</span>
        <button
          type="button"
          class="verify-nag__resend"
          :disabled="resendingCode"
          @click="handleResendCode"
        >
          {{ resendingCode ? "Sending..." : resendSent ? "Email sent!" : "Send verification email" }}
        </button>
        <button
          type="button"
          class="verify-nag__close"
          aria-label="Dismiss verification reminder"
          @click="verifyDismissed = true"
        >
          &#10005;
        </button>
      </div>

      <div class="flex items-center justify-between">
        <h1>{{ householdName }}</h1>
      </div>
      <div v-if="balanceText" class="hhb-balance-banner" :class="balanceClass">
        <span class="hhb-balance-banner__text">{{ balanceText }}</span>
        <button v-if="Math.abs(balance) > 0.01" class="hhb-balance-banner__btn" @click="isSettleModalOpen = true">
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
      </div>
    </header>

    <div v-if="pendingApprovalCount > 0" class="hhb-pending-banner" role="status">
      <span class="hhb-pending-banner__icon" aria-hidden="true">&#9203;</span>
      <span class="hhb-pending-banner__text">
        {{ pendingApprovalCount }} expense{{ pendingApprovalCount > 1 ? "s" : "" }} awaiting your approval
      </span>
      <button
        type="button"
        class="hhb-pending-banner__btn"
        @click="focusPendingApprovals"
      >
        Review pending
      </button>
    </div>

    <div class="hhb-entry-list-container">
      <EntryList
        v-model:filter-type="entryFilter"
        :current-user-id="userId ?? ''"
        @edit="handleEditExpense"
      />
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
  width: 100%;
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
.hhb-balance-banner__btn {
  padding: var(--hhb-space-2) var(--hhb-space-4);
  background: var(--hhb-color-primary);
  color: white;
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: background var(--hhb-transition);
}
.hhb-balance-banner__btn:hover {
  background: var(--hhb-color-primary-dark);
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

.hhb-pending-banner {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  margin-top: var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius);
}
.hhb-pending-banner__icon {
  font-size: 1rem;
  color: var(--hhb-color-warning);
}
.hhb-pending-banner__text {
  flex: 1;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
}
.hhb-pending-banner__btn {
  padding: var(--hhb-space-2) var(--hhb-space-4);
  background: var(--hhb-color-primary);
  color: white;
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: background var(--hhb-transition);
}
.hhb-pending-banner__btn:hover {
  background: var(--hhb-color-primary-dark);
}

@media (max-width: 640px) {
  .hhb-page {
    padding: var(--hhb-space-3);
  }
.verify-nag {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
}

.verify-nag__icon {
  font-size: 1rem;
  color: var(--hhb-color-warning);
}

.verify-nag__text {
  flex: 1;
  color: var(--hhb-color-text);
}

.verify-nag__resend {
  padding: var(--hhb-space-1) var(--hhb-space-3);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
  border: none;
  border-radius: var(--hhb-radius-sm);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  min-height: 32px;
  white-space: nowrap;
}

.verify-nag__resend:hover:not(:disabled) {
  background: var(--hhb-color-primary-dark);
}

.verify-nag__resend:disabled {
  opacity: 0.6;
}

.verify-nag__close {
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
  min-height: 32px;
  min-width: 32px;
}

.verify-nag__close:hover {
  color: var(--hhb-color-text);
}

@media (max-width: 640px) {
  .verify-nag {
    flex-wrap: wrap;
    gap: var(--hhb-space-1);
  }
  .verify-nag__text {
    width: 100%;
  }
}

.hhb-header {
    padding: var(--hhb-space-3);
  }
  .hhb-balance-banner {
    padding: var(--hhb-space-2) var(--hhb-space-3);
    margin: var(--hhb-space-2) 0;
  }
  .hhb-balance-banner__text {
    font-size: var(--hhb-text-sm);
  }
  .hhb-actions {
    gap: var(--hhb-space-2);
    margin-top: var(--hhb-space-3);
  }
}
</style>
