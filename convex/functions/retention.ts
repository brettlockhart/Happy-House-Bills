import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { RETENTION_DAYS, STORAGE_QUOTA_PAYING_BYTES, STORAGE_WARNING_THRESHOLDS } from "./shared_constants";
import { renderStorageWarningEmail, sendEmail } from "./email";
import { clerkRequest } from "./clerk";

const DAY_MS = 24 * 60 * 60 * 1000;
const RETENTION_THRESHOLD_MS = RETENTION_DAYS * DAY_MS;

export const purgeExpiredExpenses = internalMutation({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const { orgId } = args;
    const now = Date.now();
    const cutoff = now - RETENTION_THRESHOLD_MS;

    const expired = await ctx.db
      .query("expenses")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.neq(q.field("deletedAt"), undefined))
      .collect();

    let purgedExpenses = 0;
    for (const expense of expired) {
      const deletedAt = expense.deletedAt;
      if (deletedAt === undefined || deletedAt >= cutoff) continue;

      const storageIds = expense.receiptImageIds?.length
        ? expense.receiptImageIds
        : expense.receiptImageId
          ? [expense.receiptImageId]
          : [];
      for (const storageId of storageIds) {
        try {
          await ctx.storage.delete(storageId);
        } catch {
          // Storage deletion is best-effort; record claim keeps references safe.
        }
        const upload = await ctx.db
          .query("receiptUploads")
          .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
          .first();
        if (upload) {
          await ctx.db.delete(upload._id);
        }
      }

      await ctx.db.delete(expense._id);
      purgedExpenses += 1;
    }

    const expiredSettlements = await ctx.db
      .query("settlements")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.neq(q.field("deletedAt"), undefined))
      .collect();

    let purgedSettlements = 0;
    for (const settlement of expiredSettlements) {
      const deletedAt = settlement.deletedAt;
      if (deletedAt === undefined || deletedAt >= cutoff) continue;
      await ctx.db.delete(settlement._id);
      purgedSettlements += 1;
    }

    return { purgedExpenses, purgedSettlements };
  },
});

export const getExpiredExpensesCount = internalQuery({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const now = Date.now();
    const cutoff = now - RETENTION_THRESHOLD_MS;
    const expired = await ctx.db
      .query("expenses")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.neq(q.field("deletedAt"), undefined))
      .collect();
    const expiredNow = expired.filter((e) => e.deletedAt !== undefined && e.deletedAt < cutoff).length;
    return { expiredNow };
  },
});

export const purgeAllExpiredExpenses = internalMutation({
  args: {},
  handler: async (ctx) => {
    const orgs = await ctx.db.query("orgs").collect();
    for (const org of orgs) {
      await ctx.runMutation(internal.functions.retention.purgeExpiredExpenses, { orgId: org.slug });
    }
    return { ok: true };
  },
});

export const scheduleRetention = internalAction({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(internal.functions.retention.purgeAllExpiredExpenses, {});
    await ctx.scheduler.runAfter(24 * 60 * 60 * 1000, internal.functions.retention.scheduleRetention);
    return { ok: true };
  },
});

export const checkOrgStorageWarning = internalMutation({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const uploads = await ctx.db
      .query("receiptUploads")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.eq(q.field("deletingAt"), undefined))
      .collect();
    const usedBytes = uploads.reduce((sum, u) => sum + (u.sizeBytes ?? 0), 0);
    const org = await ctx.db
      .query("orgs")
      .filter((q) => q.eq(q.field("slug"), args.orgId))
      .first();
    if (!org) return { sent: false };
    const quotaBytes = org.storageQuotaBytes ?? STORAGE_QUOTA_PAYING_BYTES;
    if (quotaBytes <= 0) return { sent: false };
    const percent = usedBytes / quotaBytes;
    const shouldWarn = STORAGE_WARNING_THRESHOLDS.some((t) => percent >= t);
    if (!shouldWarn) return { sent: false };

    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .collect();
    const admins = memberships.filter((m) => m.status === "active" && m.role === "admin");

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://app.happyhousebills.com";
    const orgName = org.name ?? "your household";
    const html = renderStorageWarningEmail(Math.round(percent * 100), usedBytes, quotaBytes, orgName, appUrl);
    const subject = `Storage ${Math.round(percent * 100)}% full — manage your receipts`;

    for (const admin of admins) {
      if (!admin.userId) continue;
      if (org.emailSettings?.securityAlerts === false) continue;
      try {
        const userRes = (await clerkRequest(`/users/${admin.userId}`)) as { data?: { email_addresses?: Array<{ email_address: string }> } } | null;
        const adminEmail = userRes?.data?.email_addresses?.[0]?.email_address;
        if (!adminEmail) continue;
        await sendEmail({ to: [adminEmail], subject, html, orgId: args.orgId, userId: admin.userId }, ctx);
      } catch {
        // Rate limit or missing email — skip silently
      }
    }
    return { sent: true };
  },
});

export const scheduleStorageWarning = internalAction({
  args: {},
  handler: async (ctx) => {
    const orgs = await ctx.runQuery(internal.functions.retention.getAllOrgSlugs, {});
    for (const orgId of orgs) {
      await ctx.runMutation(internal.functions.retention.checkOrgStorageWarning, { orgId });
    }
    return { ok: true };
  },
});

export const getAllOrgSlugs = internalQuery({
  args: {},
  handler: async (ctx) => {
    const orgs = await ctx.db.query("orgs").collect();
    return orgs.map((o) => o.slug);
  },
});
