<script setup lang="ts">
import { ref, watch } from "vue";
import AddExpenseModal from "~/components/AddExpenseModal.vue";
import { useAuth } from "~/composables/useAuth";
import { useExpenses } from "~/composables/useExpenses";
import { useExpenseDialog } from "~/composables/useExpenseDialog";
import type { Id } from "~/convex/_generated/dataModel";

const { userId, orgId } = useAuth();
const { createExpense, updateExpense, deleteExpense } = useExpenses();
const { isOpen, editingExpense } = useExpenseDialog();
const submitError = ref<string | null>(null);

watch(isOpen, (open) => {
  if (open) submitError.value = null;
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
    isOpen.value = false;
  } catch (e: unknown) {
    submitError.value = (e as Error)?.message || "Failed to save expense. Please try again.";
  }
}

function handleModalClose() {
  isOpen.value = false;
  editingExpense.value = null;
  submitError.value = null;
}

async function handleExpenseDelete(expenseId: Id<"expenses">) {
  try {
    await deleteExpense({ expenseId });
    isOpen.value = false;
    editingExpense.value = null;
  } catch (e: unknown) {
    submitError.value = (e as Error)?.message || "Failed to delete expense. Please try again.";
  }
}

</script>

<template>
  <AddExpenseModal
    :is-open="isOpen"
    :current-user-id="userId ?? ''"
    :expense="editingExpense ?? undefined"
    :submit-error="submitError"
    @close="handleModalClose"
    @submit="handleExpenseSubmit"
    @delete="handleExpenseDelete"
  />
</template>
