export interface ActivityExpense {
  _id: string;
  date: string;
  amount: number;
  category?: string;
  categoryColor?: string;
  categoryIcon?: string;
  notes?: string;
  status?: string;
}

export interface ActivitySettlement {
  _id: string;
  date: string;
  amount: number;
  fromUser: string;
  status?: string;
}

export interface RecentActivityEntry {
  type: "expense" | "settlement";
  id: string;
  date: string;
  amount: number;
  description: string;
  category?: string;
  categoryColor?: string;
  categoryIcon?: string;
  isPending?: boolean;
}

export function buildRecentActivity(
  expenses: ActivityExpense[],
  settlements: ActivitySettlement[],
  currentUserId: string,
  limit = 5,
): RecentActivityEntry[] {
  const entries: RecentActivityEntry[] = [];

  for (const expense of expenses) {
    entries.push({
      type: "expense",
      id: expense._id,
      date: expense.date,
      amount: expense.amount,
      description: expense.notes || expense.category || "Expense",
      category: expense.category,
      categoryColor: expense.categoryColor,
      categoryIcon: expense.categoryIcon,
      isPending: expense.status === "pending",
    });
  }

  for (const settlement of settlements) {
    entries.push({
      type: "settlement",
      id: settlement._id,
      date: settlement.date,
      amount: settlement.amount,
      description: settlement.fromUser === currentUserId ? "You paid" : "You received",
      isPending: settlement.status === "pending",
    });
  }

  return entries
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, limit);
}
