import { internalMutation, mutation, query } from "../_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "../auth";
import { assertOrgWriteAccess } from "./permissions";
import { sendEmail, renderSettlementNotificationEmail } from "./email";
import { internal } from "../_generated/api";
import { clerkRequest } from "./clerk";

interface ClerkUser {
  id: string;
  first_name: string;
  last_name: string;
  email_addresses: Array<{ email_address: string }>;
}

interface ClerkOrgMembership {
  user: ClerkUser;
}

export const create = mutation({
  args: {
    amount: v.number(),
    fromUser: v.string(),
    toUser: v.string(),
    date: v.string(),
    notes: v.optional(v.string()),
    status: v.optional(v.union(v.literal("pending"), v.literal("settled"), v.literal("canceled"))),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const now = Date.now();

    if (args.fromUser !== userId) {
      throw new Error("Can only record settlement from yourself");
    }

    if (args.amount <= 0) {
      throw new Error("Settlement amount must be positive");
    }

    if (args.fromUser === args.toUser) {
      throw new Error("Cannot record settlement to yourself");
    }

    const settlementStatus = args.status ?? "pending";

    const id = await ctx.db.insert("settlements", {
      orgId,
      amount: args.amount,
      fromUser: args.fromUser,
      toUser: args.toUser,
      date: args.date,
      notes: args.notes?.trim().slice(0, 1000) || undefined,
      status: settlementStatus,
      createdAt: now,
      updatedAt: now,
    });

    ctx.scheduler.runAfter(0, internal.functions.settlements.notifySettlementCreated, {
      settlementId: id,
    });

    return { id };
  },
});

export const notifySettlementCreated = internalMutation({
  args: { settlementId: v.id("settlements") },
  handler: async (ctx, args) => {
    const settlement = await ctx.db.get(args.settlementId);
    if (!settlement || !settlement.orgId) {
      throw new Error("Settlement not found");
    }

    const org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", settlement.orgId))
      .first();

    if (org && org.emailSettings && org.emailSettings.settlementNotifications === false) {
      return { sent: false, reason: "User has opted out of settlement notifications" };
    }

    const membershipsRes = (await clerkRequest(
      `/organizations/${settlement.orgId}/memberships`,
    )) as { data: ClerkOrgMembership[] };

    const members = membershipsRes.data || [];

    const fromMember = members.find((m) => m.user.id === settlement.fromUser);
    const toMember = members.find((m) => m.user.id === settlement.toUser);

    if (!fromMember || !toMember) {
      return { sent: false, reason: "Member not found" };
    }

    const fromEmail = fromMember.user.email_addresses[0]?.email_address;
    const toEmail = toMember.user.email_addresses[0]?.email_address;

    if (!fromEmail || !toEmail) {
      return { sent: false, reason: "Missing email address" };
    }

    function _getUserName(user: ClerkUser): string {
      const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
      if (fullName) {
        return fullName;
      }
      return (
        user.email_addresses[0]?.email_address?.split("@")[0]?.replace("user_", "") ?? "Partner"
      );
    }

    void sendEmail;
    void renderSettlementNotificationEmail;

    return { sent: false, reason: "Notification delivery not wired to Convex action" };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.db
      .query("settlements")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .order("desc")
      .collect();
  },
});

export const confirm = mutation({
  args: { settlementId: v.id("settlements") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);

    const settlement = await ctx.db.get(args.settlementId);
    if (!settlement) throw new Error("Settlement not found");
    if (settlement.orgId !== orgId) throw new Error("Access denied");
    if (settlement.deletedAt !== undefined) throw new Error("Settlement is deleted");
    if (settlement.status === "settled") throw new Error("Settlement is already settled");
    if (settlement.status === "canceled") throw new Error("Settlement is canceled");

    // Only the recipient (toUser) can confirm — they're acknowledging they received the payment
    if (settlement.toUser !== userId) {
      throw new Error("Only the recipient can confirm a settlement");
    }

    await ctx.db.patch(args.settlementId, {
      status: "settled",
      confirmedBy: userId,
      confirmedAt: Date.now(),
      updatedAt: Date.now(),
    });

    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "confirmSettlement",
      resource: "settlement",
      resourceId: args.settlementId,
      metadata: { amount: settlement.amount },
      createdAt: Date.now(),
    });

    return { id: args.settlementId };
  },
});

export const cancel = mutation({
  args: { settlementId: v.id("settlements") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);

    const settlement = await ctx.db.get(args.settlementId);
    if (!settlement) throw new Error("Settlement not found");
    if (settlement.orgId !== orgId) throw new Error("Access denied");
    if (settlement.deletedAt !== undefined) throw new Error("Settlement is deleted");
    if (settlement.status === "settled") throw new Error("Cannot cancel a settled settlement");

    // Either the sender or recipient can cancel a pending settlement
    if (settlement.fromUser !== userId && settlement.toUser !== userId) {
      throw new Error("Only settlement participants can cancel");
    }

    await ctx.db.patch(args.settlementId, {
      status: "canceled",
      updatedAt: Date.now(),
    });

    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "cancelSettlement",
      resource: "settlement",
      resourceId: args.settlementId,
      metadata: {},
      createdAt: Date.now(),
    });

    return { id: args.settlementId };
  },
});
