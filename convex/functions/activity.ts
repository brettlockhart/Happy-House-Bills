import { query } from "../_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";
import { isDevBypassEnabled } from "../devBypass";
import { checkPermission } from "./shared_constants";

export const list = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    const limit = Math.min(Math.max(Math.round(args.limit ?? 100), 1), 200);

    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
      .first();
    const canReadAudit = isDevBypassEnabled()
      || (!!membership && checkPermission(membership.role, "audit:read"));

    const [auditLogs, expenses, settlements] = await Promise.all([
      canReadAudit
        ? ctx.db
          .query("auditLogs")
          .withIndex("by_org", (q) => q.eq("orgId", orgId))
          .order("desc")
          .take(limit)
        : Promise.resolve([]),
      ctx.db
        .query("expenses")
        .withIndex("by_org_date", (q) => q.eq("orgId", orgId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .order("desc")
        .take(limit),
      ctx.db
        .query("settlements")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .order("desc")
        .take(limit),
    ]);

    const events: Array<{
      id: string;
      action: string;
      resource: string;
      resourceId?: string;
      userId: string;
      metadata: Record<string, unknown>;
      createdAt: number;
    }> = [];

    for (const log of auditLogs) {
      events.push({
        id: `audit-${log._id}`,
        action: log.action,
        resource: log.resource,
        resourceId: log.resourceId as string | undefined,
        userId: log.userId,
        metadata: (log.metadata as Record<string, unknown> | undefined) ?? {},
        createdAt: log.createdAt,
      });
    }

    for (const expense of expenses) {
      events.push({
        id: `expense-${expense._id}`,
        action: "createExpense",
        resource: "expense",
        resourceId: expense._id as string,
        userId: expense.enteredBy,
        metadata: {
          amount: expense.amount,
          category: expense.category,
          store: expense.store,
          notes: expense.notes,
        },
        createdAt: expense.createdAt,
      });
    }

    for (const settlement of settlements) {
      events.push({
        id: `settlement-${settlement._id}`,
        action: "createSettlement",
        resource: "settlement",
        resourceId: settlement._id as string,
        userId: settlement.fromUser,
        metadata: {
          amount: settlement.amount,
          fromUser: settlement.fromUser,
          toUser: settlement.toUser,
          status: settlement.status,
        },
        createdAt: settlement.createdAt,
      });
    }

    return events
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  },
});
