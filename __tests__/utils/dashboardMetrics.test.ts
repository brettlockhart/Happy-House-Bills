import { describe, it, expect } from "vitest";
import {
  formatSignedAmount,
  getMonthApprovedExpenses,
  getMonthKey,
  getMonthLabel,
  getMonthlyRecurringTotal,
  getMonthlySpendingPace,
  getTopSpendingCategories,
  getUncategorisedExpenses,
  isApprovedExpense,
} from "../../app/utils/dashboardMetrics";

describe("dashboard metric helpers", () => {
  it("filters approved expenses by month and excludes deleted or pending items", () => {
    const now = new Date(2026, 11, 15);
    const monthKey = getMonthKey(now);
    expect(monthKey).toBe("2026-12");
    expect(
      getMonthApprovedExpenses(
        [
          { date: "2026-12-01", amount: 10, status: "approved" },
          { date: "2026-12-02", amount: 20, status: "pending" },
          { date: "2026-12-03", amount: 30, status: "approved", deletedAt: 1 },
          { date: "2026-11-30", amount: 40, status: "approved" },
        ],
        monthKey,
      ),
    ).toEqual([{ date: "2026-12-01", amount: 10, status: "approved" }]);
    expect(isApprovedExpense({ date: "2026-12-01", amount: 5, status: "approved" })).toBe(true);
    expect(isApprovedExpense({ date: "2026-12-01", amount: 5, status: "approved", deletedAt: 0 })).toBe(false);
  });

  it("formats month labels", () => {
    expect(getMonthLabel(new Date(2026, 11, 1))).toMatch(/2026/);
  });

  it("calculates monthly spending pace and direction", () => {
    const now = new Date(2026, 11, 15);
    const expenses = [
      { date: "2026-12-02", amount: 150, status: "approved" },
      { date: "2026-11-02", amount: 100, status: "approved" },
      { date: "2026-12-03", amount: 999, status: "pending" },
    ];

    expect(getMonthlySpendingPace(expenses, now)).toEqual({
      currentTotal: 150,
      previousTotal: 100,
      changeAmount: 50,
      changePercent: 50,
      direction: "up",
    });
    expect(
      getMonthlySpendingPace(
        [
          { date: "2026-12-02", amount: 50, status: "approved" },
          { date: "2026-11-02", amount: 100, status: "approved" },
        ],
        now,
      ).direction,
    ).toBe("down");
    expect(
      getMonthlySpendingPace([{ date: "2026-12-02", amount: 50, status: "approved" }], now),
    ).toEqual({
      currentTotal: 50,
      previousTotal: 0,
      changeAmount: 50,
      changePercent: null,
      direction: "up",
    });
  });

  it("ranks top categories from current-month approved spending", () => {
    const now = new Date(2026, 11, 15);
    const categories = getTopSpendingCategories(
      [
        { date: "2026-12-01", amount: 60, status: "approved", category: "Groceries" },
        { date: "2026-12-02", amount: 30, status: "approved", category: "Rent" },
        { date: "2026-12-03", amount: 10, status: "approved", category: "Groceries" },
        { date: "2026-12-05", amount: 999, status: "pending", category: "Travel" },
      ],
      now,
      2,
    );

    expect(categories).toEqual([
      { category: "Groceries", amount: 70, percent: 70 },
      { category: "Rent", amount: 30, percent: 30 },
    ]);
  });

  it("finds uncategorised expenses and ignores deleted and categorised items", () => {
    const items = getUncategorisedExpenses([
      { date: "2026-12-01", amount: 10, category: "" },
      { date: "2026-12-02", amount: 20, category: "Uncategorised" },
      { date: "2026-12-03", amount: 30, category: "Uncategorized" },
      { date: "2026-12-04", amount: 40, category: "Other" },
      { date: "2026-12-05", amount: 50 },
      { date: "2026-12-06", amount: 60, category: "", deletedAt: 1 },
      { date: "2026-12-07", amount: 70, category: "", status: "rejected" },
    ]);
    expect(items.map((item) => item.amount)).toEqual([10, 20, 30, 50]);
  });

  it("normalises active recurring bills to a monthly total", () => {
    expect(
      getMonthlyRecurringTotal([
        { amount: 100, active: true },
        { amount: 12, frequency: "weekly", active: true },
        { amount: 24, frequency: "fortnightly", active: true },
        { amount: 120, frequency: "yearly", active: true },
        { amount: 50, active: false },
        { amount: 80, active: true, deletedAt: 1 },
      ]),
    ).toEqual({ monthlyTotal: 214, activeCount: 4 });
  });

  it("formats signed amounts", () => {
    const formatter = (amount: number) => `$${amount.toFixed(2)}`;
    expect(formatSignedAmount(0, formatter)).toBe("$0.00");
    expect(formatSignedAmount(25, formatter)).toBe("+$25.00");
    expect(formatSignedAmount(-25, formatter)).toBe("−$25.00");
  });
});
