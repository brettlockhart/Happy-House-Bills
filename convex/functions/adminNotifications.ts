import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import {
  isAdminEmailInAllowlist,
  listBetterAuthSessions,
  listBetterAuthUsers,
} from "../authIdentity";
import type { Id } from "../_generated/dataModel";
import { escapeHtml } from "../lib/html";
import { logResendFailure, sendResendEmail } from "../lib/resend";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_AUDIT_RETENTION_DAYS = 365;

function auditRetentionMs(): number {
  const raw = process.env.ADMIN_AUDIT_RETENTION_DAYS;
  const parsed = raw ? Number.parseInt(raw, 10) : DEFAULT_AUDIT_RETENTION_DAYS;
  const days = Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_AUDIT_RETENTION_DAYS;
  return days * 24 * 60 * 60 * 1000;
}

export const listAdminRecipients = internalQuery({
  args: {},
  handler: async (ctx) => {
    const users = await listBetterAuthUsers(ctx);
    const profiles = await ctx.db.query("userProfiles").collect();
    const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
    const emails = new Set<string>();
    for (const user of users) {
      if (user.emailVerified !== true || user.twoFactorEnabled !== true) continue;
      const profile = profileByUser.get(user._id);
      if (profile?.status === "disabled" || profile?.status === "archived") continue;
      if (isAdminEmailInAllowlist(user.email) || profile?.role === "admin") {
        emails.add(user.email.trim().toLowerCase());
      }
    }
    return Array.from(emails);
  },
});

export async function sendAdminEmails(
  recipients: string[],
  subject: string,
  html: string,
  alertType: string,
): Promise<{ sent: number }> {
  let sent = 0;
  for (const to of recipients) {
    const result = await sendResendEmail({
      to,
      subject: `[TallyDuo Admin] ${subject}`,
      html,
    });
    if (result.ok) {
      sent += 1;
    } else {
      logResendFailure(`admin_${alertType}`, result, { email: to });
    }
  }
  return { sent };
}

export const sendAdminAlert = internalAction({
  args: {
    type: v.string(),
    subject: v.string(),
    summary: v.string(),
    details: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const recipients = (await ctx.runQuery(
      internal.functions.adminNotifications.listAdminRecipients,
      {},
    )) as string[];
    if (recipients.length === 0) {
      console.warn("Admin alert skipped: no eligible admin recipients", { type: args.type });
      return { sent: 0 };
    }
    const safeSubject = escapeHtml(args.subject);
    const safeSummary = escapeHtml(args.summary);
    const safeDetails = args.details ? escapeHtml(args.details) : null;
    const html = [
      `<h2>${safeSubject}</h2>`,
      `<p>${safeSummary}</p>`,
      safeDetails ? `<pre style="white-space:pre-wrap">${safeDetails}</pre>` : "",
      `<p style="color:#666;font-size:12px">Alert type: ${escapeHtml(args.type)}</p>`,
    ].join("");
    return await sendAdminEmails(recipients, args.subject, html, args.type);
  },
});

export const buildAdminReportData = internalQuery({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const weekAgo = now - WEEK_MS;
    const users = await listBetterAuthUsers(ctx);
    const profiles = await ctx.db.query("userProfiles").collect();
    const profileByUser = new Map(profiles.map((profile) => [profile.userId, profile]));
    const admins = users.filter((user) => {
      if (user.emailVerified !== true || user.twoFactorEnabled !== true) return false;
      const profile = profileByUser.get(user._id);
      if (profile?.status === "disabled" || profile?.status === "archived") return false;
      return isAdminEmailInAllowlist(user.email) || profile?.role === "admin";
    });
    const activeUsers = users.filter((user) => {
      const status = profileByUser.get(user._id)?.status;
      return status !== "disabled" && status !== "archived";
    });
    const sessions = await listBetterAuthSessions(ctx);
    const activeSessions = sessions.filter((session) => session.expiresAt > now);
    const auditRows = await ctx.db
      .query("adminAuditLog")
      .withIndex("by_createdAt")
      .order("desc")
      .take(1000);
    const weekAudit = auditRows.filter((row) => row.createdAt >= weekAgo);
    const securityRows = await ctx.db
      .query("authSecurityEvents")
      .order("desc")
      .take(1000);
    const weekSecurity = securityRows.filter((event) => event.createdAt >= weekAgo);
    const activeSubscriptions = profiles.filter(
      (profile) => profile.subscriptionStatus === "active",
    ).length;
    return {
      generatedAt: now,
      totalUsers: users.length,
      newUsersLast7Days: users.filter((user) => (user.createdAt ?? 0) >= weekAgo).length,
      verifiedUsers: users.filter((user) => user.emailVerified === true).length,
      usersWith2FA: users.filter((user) => user.twoFactorEnabled === true).length,
      activeUsers: activeUsers.length,
      adminCount: admins.length,
      admins: admins.map((user) => user.email),
      activeSessions: activeSessions.length,
      activeSubscriptions,
      adminActionsLast7Days: weekAudit.length,
      securityEventsLast7Days: weekSecurity.length,
      rateLimitedLast7Days: weekSecurity.filter((event) => event.type === "reset_rate_limited").length,
      blockedLockedLast7Days: weekSecurity.filter((event) => event.type === "reset_blocked_locked").length,
    };
  },
});

export const sendAdminReport = internalAction({
  args: {},
  handler: async (ctx) => {
    const recipients = (await ctx.runQuery(
      internal.functions.adminNotifications.listAdminRecipients,
      {},
    )) as string[];
    if (recipients.length === 0) {
      console.warn("Admin report skipped: no eligible admin recipients");
      return { sent: 0 };
    }
    const data = (await ctx.runQuery(
      internal.functions.adminNotifications.buildAdminReportData,
      {},
    )) as {
      generatedAt: number;
      totalUsers: number;
      newUsersLast7Days: number;
      verifiedUsers: number;
      usersWith2FA: number;
      activeUsers: number;
      adminCount: number;
      admins: string[];
      activeSessions: number;
      activeSubscriptions: number;
      adminActionsLast7Days: number;
      securityEventsLast7Days: number;
      rateLimitedLast7Days: number;
      blockedLockedLast7Days: number;
    };
    const rows: Array<[string, string | number]> = [
      ["Total users", data.totalUsers],
      ["New users (7 days)", data.newUsersLast7Days],
      ["Active users", data.activeUsers],
      ["Verified users", data.verifiedUsers],
      ["Users with 2FA", data.usersWith2FA],
      ["App admins", data.adminCount],
      ["Active subscriptions", data.activeSubscriptions],
      ["Active sessions", data.activeSessions],
      ["Admin actions (7 days)", data.adminActionsLast7Days],
      ["Security events (7 days)", data.securityEventsLast7Days],
      ["Password reset rate-limited (7 days)", data.rateLimitedLast7Days],
      ["Password reset blocked/locked (7 days)", data.blockedLockedLast7Days],
    ];
    const tableRows = rows
      .map(
        ([label, value]) =>
          `<tr><td style="padding:4px 12px 4px 0">${escapeHtml(label)}</td><td><strong>${escapeHtml(String(value))}</strong></td></tr>`,
      )
      .join("");
    const html = [
      `<h2>TallyDuo weekly admin report</h2>`,
      `<p>Generated ${escapeHtml(new Date(data.generatedAt).toISOString())}</p>`,
      `<table>${tableRows}</table>`,
      `<p style="color:#666;font-size:12px">Admins: ${escapeHtml(data.admins.join(", "))}</p>`,
    ].join("");
    return await sendAdminEmails(recipients, "Weekly admin report", html, "report");
  },
});

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  const neutralised = /^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return /[",\r\n\t]/.test(neutralised)
    ? `"${neutralised.replace(/"/g, '""')}"`
    : neutralised;
}

function buildAuditArchiveCsv(
  rows: Array<{
    createdAt: number;
    adminUserId: string;
    adminEmail: string;
    action: string;
    targetUserId?: string;
    targetEmail?: string;
    summary: string;
    beforeState?: string;
    afterState?: string;
    outcome?: string;
  }>,
): string {
  const lines = [
    "createdAt,adminUserId,adminEmail,action,targetUserId,targetEmail,summary,beforeState,afterState,outcome",
  ];
  for (const row of rows) {
    lines.push(
      [
        new Date(row.createdAt).toISOString(),
        row.adminUserId,
        row.adminEmail,
        row.action,
        row.targetUserId ?? "",
        row.targetEmail ?? "",
        row.summary,
        row.beforeState ?? "",
        row.afterState ?? "",
        (row as { outcome?: string }).outcome ?? "completed",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

export const pruneAdminAuditLog = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - auditRetentionMs();
    const rows = await ctx.db
      .query("adminAuditLog")
      .withIndex("by_createdAt")
      .order("asc")
      .take(2000);
    const expired = rows.filter((row) => row.createdAt < cutoff);
    let archiveStorageId: Id<"_storage"> | null = null;
    if (expired.length > 0) {
      const csv = buildAuditArchiveCsv(expired);
      archiveStorageId = await ctx.storage.store(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      await ctx.db.insert("adminAuditArchives", {
        storageId: archiveStorageId,
        rowCount: expired.length,
        format: "csv",
        fromCreatedAt: Math.min(...expired.map((row) => row.createdAt)),
        toCreatedAt: Math.max(...expired.map((row) => row.createdAt)),
        createdAt: Date.now(),
      });
      for (const row of expired) {
        await ctx.db.delete(row._id);
      }
    }
    if (expired.length > 0) {
      await ctx.db.insert("adminAuditLog", {
        adminUserId: "system",
        adminEmail: "system",
        action: "pruneAdminAuditLog",
        summary: `Archived and pruned ${expired.length} admin audit entries older than the retention window`,
        afterState: JSON.stringify({ deleted: expired.length, archiveStorageId }),
        outcome: "completed",
        createdAt: Date.now(),
      });
    }
    return { deleted: expired.length, archiveStorageId };
  },
});
