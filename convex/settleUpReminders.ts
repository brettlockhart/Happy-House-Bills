import { mutation, query, internalMutation, internalQuery, internalAction } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { requireAuthenticatedOrg } from "./auth";

function computeNextDate(frequency: string, from: Date): string {
  const next = new Date(from);
  switch (frequency) {
    case "weekly":
      next.setDate(next.getDate() + 7);
      break;
    case "fortnightly":
      next.setDate(next.getDate() + 14);
      break;
    case "monthly":
      next.setMonth(next.getMonth() + 1);
      break;
    case "1st":
      next.setMonth(next.getMonth() + 1, 1);
      break;
    case "15th":
      next.setMonth(next.getMonth() + 1, 15);
      break;
    default:
      next.setDate(next.getDate() + 30);
  }
  return next.toISOString().split("T")[0]!;
}

export const createReminder = mutation({
  args: {
    frequency: v.union(
      v.literal("weekly"),
      v.literal("fortnightly"),
      v.literal("monthly"),
      v.literal("1st"),
      v.literal("15th"),
    ),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    const now = Date.now();
    const today = new Date();
    const nextDate = computeNextDate(args.frequency, today);

    // Deactivate any existing reminder for this org
    const existing = await ctx.db
      .query("settleUpReminders")
      .withIndex("by_org_active", (q) => q.eq("orgId", orgId).eq("active", true))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, { active: false, updatedAt: now });
    }

    const id = await ctx.db.insert("settleUpReminders", {
      orgId,
      frequency: args.frequency,
      nextDate,
      active: true,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    return { id, nextDate };
  },
});

export const deleteReminder = mutation({
  args: {
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    const existing = await ctx.db
      .query("settleUpReminders")
      .withIndex("by_org_active", (q) => q.eq("orgId", orgId).eq("active", true))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, { active: false, updatedAt: Date.now() });
    }
    return { success: true };
  },
});

export const getReminder = query({
  args: {
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    const reminder = await ctx.db
      .query("settleUpReminders")
      .withIndex("by_org_active", (q) => q.eq("orgId", orgId).eq("active", true))
      .first();
    return reminder ?? null;
  },
});

/**
 * Internal query: get all reminders due today (for the cron job).
 */
export const getDueReminders = internalQuery({
  args: { today: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("settleUpReminders")
      .withIndex("by_nextDate", (q) => q.eq("nextDate", args.today))
      .filter((q) => q.eq(q.field("active"), true))
      .collect();
  },
});

/**
 * Internal mutation: mark a reminder as sent and compute next date.
 */
export const markSent = internalMutation({
  args: { reminderId: v.id("settleUpReminders") },
  handler: async (ctx, args) => {
    const reminder = await ctx.db.get(args.reminderId);
    if (!reminder) return;
    const nextDate = computeNextDate(reminder.frequency, new Date(reminder.nextDate));
    await ctx.db.patch(args.reminderId, {
      lastSentAt: Date.now(),
      nextDate,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Internal action: check for due reminders and send notifications.
 * Called daily by the cron job at 5:00 AM UTC.
 */
export const checkAndSend = internalAction({
  args: {},
  handler: async (ctx): Promise<void> => {
    const today = new Date().toISOString().split("T")[0]!;
    const dueReminders = await ctx.runQuery(internal.settleUpReminders.getDueReminders, {
      today,
    });
    for (const reminder of dueReminders) {
      try {
        const balance = await ctx.runQuery(internal.settleUpReminders.getOrgBalance, {
          orgId: reminder.orgId,
        });
        if (balance && Math.abs(balance.balance) > 0.01) {
          await ctx.runMutation(internal.settleUpReminders.sendNotifications, {
            orgId: reminder.orgId,
            amount: Math.abs(balance.balance),
            direction: balance.balance > 0 ? "you_owe" : "you_are_owed",
            reminderId: reminder._id,
          });
        }
        await ctx.runMutation(internal.settleUpReminders.markSent, {
          reminderId: reminder._id,
        });
      } catch {
        await ctx.runMutation(internal.settleUpReminders.markSent, {
          reminderId: reminder._id,
        });
      }
    }
  },
});

export const getOrgBalance = internalQuery({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const expenses = await ctx.db
      .query("expenses")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.eq(q.field("status"), "approved"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    const settlements = await ctx.db
      .query("settlements")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.eq(q.field("status"), "settled"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    let balance = 0;
    for (const exp of expenses) {
      if (exp.isPersonal) continue;
      balance += exp.amount;
    }
    for (const sett of settlements) {
      balance -= sett.amount;
    }
    return { orgId: args.orgId, balance: Math.round(balance * 100) / 100 };
  },
});

export const sendNotifications = internalMutation({
  args: {
    orgId: v.string(),
    amount: v.number(),
    direction: v.string(),
    reminderId: v.id("settleUpReminders"),
  },
  handler: async (ctx, args) => {
    const members = await ctx.db
      .query("memberships")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    const now = Date.now();
    for (const member of members) {
      await ctx.db.insert("auditLogs", {
        orgId: args.orgId,
        userId: member.userId,
        action: "settleUpReminder",
        resource: "reminder",
        resourceId: args.reminderId,
        metadata: { amount: args.amount, direction: args.direction },
        createdAt: now,
      });
    }
  },
});