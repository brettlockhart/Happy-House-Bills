import { spellText } from "~/utils/spelling";
export interface DashboardExpenseLike {
  _id?: string;
  date: string;
  amount: number;
  status?: string;
  category?: string;
  deletedAt?: number;
  store?: string | null;
  notes?: string | null;
  ocrNeedsReview?: boolean;
  receiptImageId?: unknown;
  receiptImageIds?: unknown[];
}

export interface DashboardRecurringLike {
  amount: number;
  frequency?: string;
  active?: boolean;
  deletedAt?: number;
}

export function getMonthKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

export function getMonthLabel(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(date);
}

export function isApprovedExpense(expense: DashboardExpenseLike): boolean {
  return expense.status === "approved" && expense.deletedAt === undefined;
}

export function getMonthApprovedExpenses(
  expenses: readonly DashboardExpenseLike[],
  monthKey: string,
): DashboardExpenseLike[] {
  return expenses.filter(
    (expense) => isApprovedExpense(expense) && expense.date.startsWith(monthKey),
  );
}

export function getMonthlySpendingPace(
  expenses: readonly DashboardExpenseLike[],
  now: Date = new Date(),
): {
  currentTotal: number;
  previousTotal: number;
  changeAmount: number;
  changePercent: number | null;
  direction: "up" | "down" | "same";
} {
  const currentTotal = getMonthApprovedExpenses(expenses, getMonthKey(now)).reduce(
    (sum, expense) => sum + expense.amount,
    0,
  );
  const previousDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const previousTotal = getMonthApprovedExpenses(expenses, getMonthKey(previousDate)).reduce(
    (sum, expense) => sum + expense.amount,
    0,
  );
  const changeAmount = currentTotal - previousTotal;
  const changePercent =
    previousTotal > 0 ? Math.round((changeAmount / previousTotal) * 100) : null;
  const direction =
    Math.abs(changeAmount) < 0.01 ? "same" : changeAmount > 0 ? "up" : "down";
  return { currentTotal, previousTotal, changeAmount, changePercent, direction };
}

export function getMonthlyCategorySpending(
  expenses: readonly DashboardExpenseLike[],
  now: Date = new Date(),
): Array<{ category: string; amount: number; percent: number }> {
  const monthExpenses = getMonthApprovedExpenses(expenses, getMonthKey(now));
  const total = monthExpenses.reduce((sum, expense) => sum + expense.amount, 0);
  const byCategory = new Map<string, number>();
  for (const expense of monthExpenses) {
    const category = expense.category?.trim() || spellText("Uncategorised");
    byCategory.set(category, (byCategory.get(category) ?? 0) + expense.amount);
  }
  return [...byCategory.entries()]
    .map(([category, amount]) => ({
      category,
      amount,
      percent: total > 0 ? Math.round((amount / total) * 100) : 0,
    }))
    .sort((first, second) => second.amount - first.amount || first.category.localeCompare(second.category));
}

export function getTopSpendingCategories(
  expenses: readonly DashboardExpenseLike[],
  now: Date = new Date(),
  limit = 3,
): Array<{ category: string; amount: number; percent: number }> {
  return getMonthlyCategorySpending(expenses, now).slice(0, limit);
}

export function getUncategorisedExpenses(
  expenses: readonly DashboardExpenseLike[],
): DashboardExpenseLike[] {
  return expenses.filter((expense) => {
    if (expense.deletedAt !== undefined || expense.status === "rejected") return false;
    const category = expense.category?.trim().toLowerCase() ?? "";
    return (
      category === "" ||
      category === "uncategorised" ||
      category === "uncategorized"
    );
  });
}

export function getMonthlyRecurringTotal(items: readonly DashboardRecurringLike[]): {
  monthlyTotal: number;
  activeCount: number;
} {
  const active = items.filter((item) => item.active !== false && item.deletedAt === undefined);
  const monthlyTotal = active.reduce((sum, item) => {
    if (item.frequency === "weekly") return sum + (item.amount * 52) / 12;
    if (item.frequency === "fortnightly") return sum + (item.amount * 26) / 12;
    if (item.frequency === "yearly") return sum + item.amount / 12;
    return sum + item.amount;
  }, 0);
  return { monthlyTotal, activeCount: active.length };
}

export function formatSignedAmount(amount: number, formatter: (value: number) => string): string {
  if (Math.abs(amount) < 0.01) return formatter(0);
  return `${amount > 0 ? "+" : "−"}${formatter(Math.abs(amount))}`;
}