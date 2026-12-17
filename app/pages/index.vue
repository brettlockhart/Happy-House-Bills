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
import Icon from "~/components/Icon.vue";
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
    <header class="hhb-page-header hhb-page-header--dashboard">
      <!-- Email verification nag banner -->
      <div v-if="showVerifyNag" class="verify-nag" role="status">
        <span class="verify-nag__icon" aria-hidden="true"><Icon name="mail" :size="16" /></span>
        <span class="verify-nag__text">Please verify your email to secure your account.</span>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm verify-nag__resend"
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
          <Icon name="x" :size="16" />
        </button>
      </div>

      <div class="hhb-page-header__nav">
        <h1>{{ householdName }}</h1>
      </div>
      <div v-if="balanceText" class="hhb-balance-banner" :class="balanceClass">
        <span class="hhb-balance-banner__text">{{ balanceText }}</span>
        <button v-if="Math.abs(balance) > 0.01" class="hhb-btn hhb-btn--primary hhb-btn--sm" @click="isSettleModalOpen = true">
          Settle Up
        </button>
      </div>
      <div class="hhb-actions">
        <button
          class="hhb-btn hhb-btn--primary"
          @click="isAddModalOpen = true"
        >
          <Icon name="plus" :size="16" /> Add Expense
        </button>
      </div>
    </header>

    <div v-if="pendingApprovalCount > 0" class="hhb-pending-banner" role="status">
      <span class="hhb-pending-banner__icon" aria-hidden="true"><Icon name="hourglass" :size="16" /></span>
      <span class="hhb-pending-banner__text">
        {{ pendingApprovalCount }} expense{{ pendingApprovalCount > 1 ? "s" : "" }} awaiting your approval
      </span>
      <button
        type="button"
        class="hhb-btn hhb-btn--primary hhb-btn--sm"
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
.hhb-page-header--dashboard {
  display: block;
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
  display: inline-flex;
  color: var(--hhb-color-warning);
  flex-shrink: 0;
}

.verify-nag__text {
  flex: 1;
  color: var(--hhb-color-text);
}

.verify-nag__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  padding: var(--hhb-space-1);
  min-height: 32px;
  min-width: 32px;
  border-radius: var(--hhb-radius-sm);
  transition: color var(--hhb-transition);
}

.verify-nag__close:hover {
  color: var(--hhb-color-text);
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
  background: var(--hhb-color-error-subtle);
  color: var(--hhb-color-error);
}
.hhb-balance-banner--owed {
  background: var(--hhb-color-success-subtle);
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
  display: inline-flex;
  color: var(--hhb-color-warning);
  flex-shrink: 0;
}
.hhb-pending-banner__text {
  flex: 1;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
}

@media (max-width: 640px) {
  .hhb-page {
    padding: var(--hhb-space-3);
  }
  .hhb-page-header--dashboard {
    padding: var(--hhb-space-3);
  }
  .verify-nag {
    flex-wrap: wrap;
    gap: var(--hhb-space-1);
  }
  .verify-nag__text {
    width: 100%;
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
