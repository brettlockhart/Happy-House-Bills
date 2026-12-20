import { mutation, query } from "../_generated/server";
import type { MutationCtx } from "../_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";
import { assertOrgWriteAccess } from "./permissions";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";

async function assertCategoryInOrg(
  ctx: MutationCtx,
  orgId: string,
  categoryId: Id<"categories"> | undefined,
) {
  if (!categoryId) return;
  const category = await ctx.db.get(categoryId);
  if (!category || category.orgId !== orgId) {
    throw new Error("Category not found in this organisation");
  }
}

type RecurringDoc = Doc<"recurringExpenses"> & { _id: Id<"recurringExpenses"> };
type RecurringFrequency = "weekly" | "fortnightly" | "monthly" | "yearly";

const frequencyValidator = v.union(
  v.literal("weekly"),
  v.literal("fortnightly"),
  v.literal("monthly"),
  v.literal("yearly"),
);

function parseDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function formatDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function advanceDueDate(date: string, frequency: RecurringFrequency): string {
  const d = parseDate(date);
  const originalDay = d.getUTCDate();
  const originalMonth = d.getUTCMonth();
  switch (frequency) {
    case "weekly":
      d.setUTCDate(originalDay + 7);
      break;
    case "fortnightly":
      d.setUTCDate(originalDay + 14);
      break;
    case "monthly": {
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + 1);
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(originalDay, lastDay));
      break;
    }
    case "yearly": {
      d.setUTCDate(1);
      d.setUTCFullYear(d.getUTCFullYear() + 1);
      d.setUTCMonth(originalMonth);
      const lastDay = new Date(Date.UTC(d.getUTCFullYear(), originalMonth + 1, 0)).getUTCDate();
      d.setUTCDate(Math.min(originalDay, lastDay));
      break;
    }
  }
  return formatDate(d);
}

function validateRecurringInput(input: {
  name?: string;
  amount?: number;
  nextDue?: string;
  frequency?: string;
}) {
  if (input.name !== undefined && !input.name.trim()) {
    throw new Error("Name is required");
  }
  if (input.amount !== undefined && (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1_000_000)) {
    throw new Error("Amount must be a positive number up to 1,000,000");
  }
  if (input.nextDue !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextDue) || Number.isNaN(Date.parse(`${input.nextDue}T00:00:00Z`)))) {
    throw new Error("Next due date must be a valid YYYY-MM-DD value");
  }
  if (input.frequency !== undefined && !["weekly", "fortnightly", "monthly", "yearly"].includes(input.frequency)) {
    throw new Error("Invalid frequency");
  }
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    const items = await ctx.db
      .query("recurringExpenses")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .collect();
    return items
      .filter((item) => item.deletedAt === undefined)
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.nextDue.localeCompare(b.nextDue);
      });
  },
});

export const create = mutation({
  args: {
    name: v.string(),
    amount: v.number(),
    category: v.string(),
    categoryId: v.optional(v.id("categories")),
    store: v.optional(v.string()),
    notes: v.optional(v.string()),
    share: v.optional(v.number()),
    isPersonal: v.optional(v.boolean()),
    frequency: frequencyValidator,
    nextDue: v.string(),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    validateRecurringInput(args);
    await assertCategoryInOrg(ctx, orgId, args.categoryId);
    if (args.share !== undefined && (!Number.isInteger(args.share) || args.share < 0 || args.share > 100)) {
      throw new Error("Share must be an integer between 0 and 100");
    }
    const now = Date.now();
    const id = await ctx.db.insert("recurringExpenses", {
      orgId,
      name: args.name.trim(),
      amount: args.amount,
      category: args.category,
      categoryId: args.categoryId,
      store: args.store?.trim() || undefined,
      notes: args.notes?.trim() || undefined,
      share: args.share,
      isPersonal: args.isPersonal,
      frequency: args.frequency,
      nextDue: args.nextDue,
      active: true,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });
    return { id };
  },
});

export const update = mutation({
  args: {
    id: v.id("recurringExpenses"),
    name: v.optional(v.string()),
    amount: v.optional(v.number()),
    category: v.optional(v.string()),
    categoryId: v.optional(v.id("categories")),
    store: v.optional(v.string()),
    notes: v.optional(v.string()),
    share: v.optional(v.number()),
    isPersonal: v.optional(v.boolean()),
    frequency: v.optional(frequencyValidator),
    nextDue: v.optional(v.string()),
    active: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const item = (await ctx.db.get(args.id)) as RecurringDoc | null;
    if (!item || item.orgId !== orgId || item.deletedAt !== undefined) {
      throw new Error("Recurring expense not found");
    }
    validateRecurringInput(args);
    await assertCategoryInOrg(ctx, orgId, args.categoryId);
    if (args.share !== undefined && (!Number.isInteger(args.share) || args.share < 0 || args.share > 100)) {
      throw new Error("Share must be an integer between 0 and 100");
    }
    const patch: Partial<RecurringDoc> = { updatedAt: Date.now() };
    if (args.name !== undefined) patch.name = args.name.trim();
    if (args.amount !== undefined) patch.amount = args.amount;
    if (args.category !== undefined) patch.category = args.category;
    if (args.categoryId !== undefined) patch.categoryId = args.categoryId;
    if (args.store !== undefined) patch.store = args.store.trim() || undefined;
    if (args.notes !== undefined) patch.notes = args.notes.trim() || undefined;
    if (args.share !== undefined) patch.share = args.share;
    if (args.isPersonal !== undefined) patch.isPersonal = args.isPersonal;
    if (args.frequency !== undefined) patch.frequency = args.frequency;
    if (args.nextDue !== undefined) patch.nextDue = args.nextDue;
    if (args.active !== undefined) patch.active = args.active;
    await ctx.db.patch(args.id, patch);
    return { id: args.id };
  },
});

export const remove = mutation({
  args: { id: v.id("recurringExpenses") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const item = (await ctx.db.get(args.id)) as RecurringDoc | null;
    if (!item || item.orgId !== orgId || item.deletedAt !== undefined) {
      throw new Error("Recurring expense not found");
    }
    await ctx.db.patch(args.id, { deletedAt: Date.now(), active: false, updatedAt: Date.now() });
    return { id: args.id };
  },
});

export const createOccurrence = mutation({
  args: { id: v.id("recurringExpenses") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const item = (await ctx.db.get(args.id)) as RecurringDoc | null;
    if (!item || item.orgId !== orgId || item.deletedAt !== undefined) {
      throw new Error("Recurring expense not found");
    }
    if (!item.active) {
      throw new Error("Recurring expense is paused");
    }
    validateRecurringInput({ amount: item.amount, nextDue: item.nextDue, frequency: item.frequency });

    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), orgId))
        .first();
    }

    const now = Date.now();
    const today = new Date(now).toISOString().slice(0, 10);
    let autoStatus: "pending" | "approved" = "pending";
    let autoApprovedBy: string | undefined;
    let autoApprovedAt: number | undefined;
    if (org?.requireApproval === false) {
      autoStatus = "approved";
      autoApprovedBy = userId;
      autoApprovedAt = now;
    } else if (org?.approvalThreshold && item.amount < org.approvalThreshold) {
      autoStatus = "approved";
      autoApprovedBy = userId;
      autoApprovedAt = now;
    }

    const expenseId = await ctx.db.insert("expenses", {
      orgId,
      amount: item.amount,
      date: today,
      category: item.category,
      categoryId: item.categoryId,
      paidBy: userId,
      notes: item.notes ?? item.name,
      share: item.share,
      isPersonal: item.isPersonal,
      store: item.store,
      status: autoStatus,
      enteredBy: userId,
      approvedBy: autoApprovedBy,
      approvedAt: autoApprovedAt,
      rejectReason: undefined,
      autoApproved: autoStatus === "approved",
      entryMethod: "manual",
      currency: org?.baseCurrency,
      createdAt: now,
      updatedAt: now,
      deletedAt: undefined,
    });

    if (autoStatus === "pending" && ctx.scheduler) {
      ctx.scheduler.runAfter(0, internal.functions.expenses.notifyExpensePending, { expenseId });
    }

    const nextDue = advanceDueDate(item.nextDue, item.frequency);
    await ctx.db.patch(args.id, { nextDue, lastPaidAt: now, updatedAt: now });
    return { expenseId, nextDue };
  },
});

export const recordOccurrence = mutation({
  args: { id: v.id("recurringExpenses") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const item = (await ctx.db.get(args.id)) as RecurringDoc | null;
    if (!item || item.orgId !== orgId || item.deletedAt !== undefined) {
      throw new Error("Recurring expense not found");
    }
    const nextDue = advanceDueDate(item.nextDue, item.frequency);
    const now = Date.now();
    await ctx.db.patch(args.id, { nextDue, lastPaidAt: now, updatedAt: now });
    return { id: args.id, nextDue };
  },
});
