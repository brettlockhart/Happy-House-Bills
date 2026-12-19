import { ref } from "vue";
import type { Id } from "~/convex/_generated/dataModel";

export interface ExpenseDraft {
  id: Id<"expenses">;
  amount: number;
  date: string;
  category: string;
  categoryId?: Id<"categories">;
  notes?: string;
  store?: string;
  share?: number;
  isPersonal?: boolean;
  taxTotal?: number;
  taxInclusive?: boolean;
  taxRate?: number;
  subtotal?: number;
  currency?: string;
  lineItems?: Array<{
    description: string;
    quantity?: number;
    unitPrice?: number;
    totalPrice?: number;
    categoryHint?: string;
  }>;
}

const isOpen = ref(false);
const editingExpense = ref<ExpenseDraft | null>(null);

export function useExpenseDialog() {
  function openAdd() {
    editingExpense.value = null;
    isOpen.value = true;
  }

  function openEdit(expense: ExpenseDraft) {
    editingExpense.value = expense;
    isOpen.value = true;
  }

  function close() {
    isOpen.value = false;
    editingExpense.value = null;
  }

  return {
    isOpen,
    editingExpense,
    openAdd,
    openEdit,
    close,
  };
}
