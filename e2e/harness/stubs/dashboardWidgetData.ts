import { computed, ref } from "vue";

const now = new Date();
const month = String(now.getMonth() + 1).padStart(2, "0");
const today = `${now.getFullYear()}-${month}-10`;

const expenses = ref([
  { _id: "exp-1", date: today, amount: 60, status: "approved", category: "Groceries" },
  { _id: "exp-2", date: today, amount: 40, status: "approved", category: "Rent" },
  { _id: "exp-3", date: today, amount: 15, status: "pending", category: "Travel" },
]);

export const stubDashboardData = {
  balance: { balance: computed(() => 25), isPending: ref(false) },
  expenses: { data: expenses, isLoading: ref(false) },
  pendingExpenses: {
    data: computed(() => expenses.value.filter((expense) => expense.status === "pending")),
    isLoading: ref(false),
  },
  settlements: { data: ref([]), isLoading: ref(false) },
  recurring: { items: ref([]), isLoading: ref(false) },
};

export function useDashboardWidgetData() {
  return stubDashboardData;
}

export function provideDashboardWidgetData() {
  return stubDashboardData;
}
