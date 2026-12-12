import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * Internal mutation to seed sample data for testing.
 * Call with: npx convex run seedData:seed '{"orgId": "YOUR_ORG_ID", "userId": "YOUR_USER_ID"}'
 *
 * Creates 20+ expenses across multiple categories, with line items,
 * tax info, receipt data, and settlements — enough to test analytics,
 * price trends, and the full UI.
 */
export const seed = internalMutation({
  args: {
    orgId: v.string(),
    userId: v.string(),
    partnerId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const day = 86400000;
    const partnerId = args.partnerId || args.userId + "_partner";

    const expenses: Array<Record<string, unknown>> = [];
    let counter = 0;

    function makeExpense(opts: {
      amount: number;
      date: string;
      category: string;
      store?: string;
      notes?: string;
      paidBy?: string;
      share?: number;
      lineItems?: Array<Record<string, unknown>>;
      taxTotal?: number;
      taxInclusive?: boolean;
      taxRate?: number;
      subtotal?: number;
      isPersonal?: boolean;
      status?: string;
      ocrSource?: string;
    }) {
      counter++;
      const paidBy = opts.paidBy ?? args.userId;
      const share = opts.share ?? 50;
      const ts = now - counter * 3600000;
      return {
        orgId: args.orgId,
        amount: opts.amount,
        date: opts.date,
        category: opts.category,
        enteredBy: paidBy,
        paidBy,
        share,
        status: opts.status ?? "approved",
        store: opts.store,
        notes: opts.notes,
        lineItems: opts.lineItems,
        taxTotal: opts.taxTotal,
        taxInclusive: opts.taxInclusive,
        taxRate: opts.taxRate,
        subtotal: opts.subtotal,
        isPersonal: opts.isPersonal ?? false,
        currency: "AUD",
        ocrSource: opts.ocrSource ?? "manual",
        ocrConfidence: 90,
        entryMethod: opts.ocrSource ? "ocr" as const : "manual" as const,
        userVerified: true,
        userEdited: false,
        autoApproved: false,
        updatedBy: undefined,
        createdAt: ts,
        updatedAt: ts,
      };
    }

    function dateOffset(daysAgo: number): string {
      const d = new Date(now - daysAgo * day);
      return d.toISOString().split("T")[0]!;
    }

    // Groceries — Woolworths with line items (for price trends)
    expenses.push(makeExpense({
      amount: 87.50,
      date: dateOffset(2),
      category: "Groceries",
      store: "Woolworths",
      notes: "Weekly grocery shop",
      taxTotal: 7.95,
      taxInclusive: true,
      taxRate: 10,
      subtotal: 79.55,
      lineItems: [
        { description: "Milk 2L", quantity: 1, unitPrice: 3.50, totalPrice: 3.50, categoryHint: "groceries" },
        { description: "Bread Wholemeal", quantity: 2, unitPrice: 2.80, totalPrice: 5.60, categoryHint: "groceries" },
        { description: "Bananas", quantity: 1, unitPrice: 4.20, totalPrice: 4.20, categoryHint: "groceries" },
        { description: "Chicken Breast", quantity: 1, unitPrice: 12.50, totalPrice: 12.50, categoryHint: "groceries" },
        { description: "Pasta Sauce", quantity: 2, unitPrice: 3.20, totalPrice: 6.40, categoryHint: "groceries" },
        { description: "Cheese tasty", quantity: 1, unitPrice: 8.90, totalPrice: 8.90, categoryHint: "groceries" },
        { description: "Eggs 12 pack", quantity: 1, unitPrice: 7.50, totalPrice: 7.50, categoryHint: "groceries" },
        { description: "Toilet Paper", quantity: 1, unitPrice: 12.00, totalPrice: 12.00, categoryHint: "household" },
        { description: "Coffee Beans", quantity: 1, unitPrice: 18.95, totalPrice: 18.95, categoryHint: "groceries" },
      ],
      ocrSource: "openrouter",
    }));

    expenses.push(makeExpense({
      amount: 72.30,
      date: dateOffset(9),
      category: "Groceries",
      store: "Woolworths",
      taxTotal: 6.57,
      taxInclusive: true,
      taxRate: 10,
      subtotal: 65.73,
      lineItems: [
        { description: "Milk 2L", quantity: 1, unitPrice: 3.50, totalPrice: 3.50, categoryHint: "groceries" },
        { description: "Bread Wholemeal", quantity: 1, unitPrice: 2.80, totalPrice: 2.80, categoryHint: "groceries" },
        { description: "Yoghurt Greek", quantity: 2, unitPrice: 5.50, totalPrice: 11.00, categoryHint: "groceries" },
        { description: "Rice Basmati", quantity: 1, unitPrice: 6.00, totalPrice: 6.00, categoryHint: "groceries" },
        { description: "Chicken Breast", quantity: 1, unitPrice: 12.50, totalPrice: 12.50, categoryHint: "groceries" },
        { description: "Avocado", quantity: 4, unitPrice: 1.50, totalPrice: 6.00, categoryHint: "groceries" },
        { description: "Salmon Fillet", quantity: 1, unitPrice: 15.90, totalPrice: 15.90, categoryHint: "groceries" },
      ],
      ocrSource: "openrouter",
    }));

    expenses.push(makeExpense({
      amount: 65.80,
      date: dateOffset(16),
      category: "Groceries",
      store: "Coles",
      lineItems: [
        { description: "Milk 2L", quantity: 1, unitPrice: 3.50, totalPrice: 3.50, categoryHint: "groceries" },
        { description: "Bread Wholemeal", quantity: 2, unitPrice: 2.50, totalPrice: 5.00, categoryHint: "groceries" },
        { description: "Apples Pink Lady", quantity: 1, unitPrice: 5.50, totalPrice: 5.50, categoryHint: "groceries" },
        { description: "Beef Mince", quantity: 1, unitPrice: 14.00, totalPrice: 14.00, categoryHint: "groceries" },
        { description: "Pasta", quantity: 3, unitPrice: 2.00, totalPrice: 6.00, categoryHint: "groceries" },
        { description: "Tomato Sauce", quantity: 2, unitPrice: 3.50, totalPrice: 7.00, categoryHint: "groceries" },
      ],
    }));

    expenses.push(makeExpense({
      amount: 58.90,
      date: dateOffset(23),
      category: "Groceries",
      store: "Woolworths",
      lineItems: [
        { description: "Milk 2L", quantity: 1, unitPrice: 3.50, totalPrice: 3.50, categoryHint: "groceries" },
        { description: "Bananas", quantity: 1, unitPrice: 4.00, totalPrice: 4.00, categoryHint: "groceries" },
        { description: "Cheese tasty", quantity: 1, unitPrice: 8.90, totalPrice: 8.90, categoryHint: "groceries" },
        { description: "Chicken Thigh", quantity: 1, unitPrice: 10.50, totalPrice: 10.50, categoryHint: "groceries" },
        { description: "Olive Oil", quantity: 1, unitPrice: 12.00, totalPrice: 12.00, categoryHint: "household" },
      ],
    }));

    // Dining
    expenses.push(makeExpense({
      amount: 45.00,
      date: dateOffset(1),
      category: "Dining",
      store: "Local Thai Restaurant",
      notes: "Dinner date night",
      lineItems: [
        { description: "Pad Thai", quantity: 2, unitPrice: 18.00, totalPrice: 36.00, categoryHint: "dining" },
        { description: "Spring Rolls", quantity: 1, unitPrice: 9.00, totalPrice: 9.00, categoryHint: "dining" },
      ],
    }));

    expenses.push(makeExpense({
      amount: 28.50,
      date: dateOffset(5),
      category: "Dining",
      store: "Domino's Pizza",
      notes: "Movie night pizza",
    }));

    expenses.push(makeExpense({
      amount: 16.80,
      date: dateOffset(8),
      category: "Dining",
      store: "Coffee Club",
      paidBy: partnerId,
      lineItems: [
        { description: "Flat White", quantity: 2, unitPrice: 5.50, totalPrice: 11.00, categoryHint: "dining" },
        { description: "Croissant", quantity: 1, unitPrice: 5.80, totalPrice: 5.80, categoryHint: "dining" },
      ],
    }));

    // Transport
    expenses.push(makeExpense({
      amount: 65.00,
      date: dateOffset(3),
      category: "Transport",
      store: "Shell",
      notes: "Fuel",
    }));

    expenses.push(makeExpense({
      amount: 32.50,
      date: dateOffset(10),
      category: "Transport",
      store: "Shell",
      notes: "Fuel top-up",
    }));

    expenses.push(makeExpense({
      amount: 15.20,
      date: dateOffset(6),
      category: "Transport",
      store: "Uber",
      paidBy: partnerId,
    }));

    // Utilities
    expenses.push(makeExpense({
      amount: 145.00,
      date: dateOffset(4),
      category: "Utilities",
      store: "Origin Energy",
      notes: "Electricity bill",
      taxTotal: 13.18,
      taxInclusive: true,
      taxRate: 10,
      subtotal: 131.82,
    }));

    expenses.push(makeExpense({
      amount: 89.00,
      date: dateOffset(12),
      category: "Utilities",
      store: "Telstra",
      notes: "Internet + phone",
      paidBy: partnerId,
    }));

    // Health
    expenses.push(makeExpense({
      amount: 54.00,
      date: dateOffset(7),
      category: "Health",
      store: "Chemist Warehouse",
      notes: "Vitamins and supplies",
    }));

    // Personal (marked as personal)
    expenses.push(makeExpense({
      amount: 89.00,
      date: dateOffset(3),
      category: "Shopping",
      store: "Myer",
      notes: "Birthday gift for friend",
      isPersonal: true,
      paidBy: args.userId,
      share: 100,
    }));

    expenses.push(makeExpense({
      amount: 35.00,
      date: dateOffset(11),
      category: "Personal Care",
      store: "Hairhouse Warehouse",
      notes: "Haircut",
      isPersonal: true,
      paidBy: partnerId,
    }));

    // Entertainment
    expenses.push(makeExpense({
      amount: 25.00,
      date: dateOffset(6),
      category: "Entertainment",
      store: "Netflix",
      notes: "Monthly subscription",
    }));

    expenses.push(makeExpense({
      amount: 18.99,
      date: dateOffset(14),
      category: "Entertainment",
      store: "Spotify",
      paidBy: partnerId,
    }));

    // Household
    expenses.push(makeExpense({
      amount: 42.00,
      date: dateOffset(9),
      category: "Household",
      store: "Bunnings",
      notes: "Cleaning supplies",
      lineItems: [
        { description: "Dish Soap", quantity: 2, unitPrice: 4.50, totalPrice: 9.00, categoryHint: "household" },
        { description: "Laundry Detergent", quantity: 1, unitPrice: 15.00, totalPrice: 15.00, categoryHint: "household" },
        { description: "Sponges Pack", quantity: 1, unitPrice: 6.00, totalPrice: 6.00, categoryHint: "household" },
        { description: "Mop Head", quantity: 1, unitPrice: 12.00, totalPrice: 12.00, categoryHint: "household" },
      ],
    }));

    // Insert all expenses
    for (const exp of expenses) {
      await ctx.db.insert("expenses", exp as never);
    }

    // Create a settled settlement
    await ctx.db.insert("settlements", {
      orgId: args.orgId,
      amount: 50.00,
      fromUser: partnerId,
      toUser: args.userId,
      date: dateOffset(15),
      status: "settled",
      confirmedBy: args.userId,
      confirmedAt: now - 15 * day,
      notes: "Bank transfer ref #4521",
      createdAt: now - 15 * day,
      updatedAt: now - 14 * day,
    });

    // Create a pending settlement
    await ctx.db.insert("settlements", {
      orgId: args.orgId,
      amount: 25.00,
      fromUser: args.userId,
      toUser: partnerId,
      date: dateOffset(1),
      status: "pending",
      notes: "Sent via Venmo",
      createdAt: now - day,
      updatedAt: now - day,
    });

    return { expensesCreated: expenses.length, settlementsCreated: 2 };
  },
});