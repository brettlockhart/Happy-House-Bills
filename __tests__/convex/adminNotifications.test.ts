import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  query: (config: unknown) => config,
  mutation: (config: unknown) => config,
  action: (config: unknown) => config,
  internalQuery: (config: unknown) => config,
  internalMutation: (config: unknown) => config,
  internalAction: (config: unknown) => config,
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: {
    functions: {
      adminNotifications: {
        listAdminRecipients: "internal.functions.adminNotifications.listAdminRecipients",
        buildAdminReportData: "internal.functions.adminNotifications.buildAdminReportData",
      },
    },
    admin: { recordAdminAuditInternal: "internal.admin.recordAdminAuditInternal" },
  },
  components: { betterAuth: { adapter: { findOne: "findOne", findMany: "findMany" } } },
}));

vi.mock("convex/values", () => ({
  v: {
    string: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
    boolean: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
  },
}));

const fetchMock = vi.fn();

describe("adminNotifications", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@tallyduo.com");
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: "email_1" }) });
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("sends an HTML-escaped alert email to every admin recipient", async () => {
    const { sendAdminAlert } = await import("../../convex/functions/adminNotifications");
    const ctx = {
      runQuery: vi.fn().mockResolvedValue(["admin@example.com", "second@example.com"]),
    };
    const result = await sendAdminAlert.handler(ctx as never, {
      type: "purgeUser",
      subject: "User <purged>",
      summary: "Admin & co purged <b>user</b>",
      details: "status: archived",
    });
    expect(result).toEqual({ sent: 2 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      subject: string;
      html: string;
      to: string;
    };
    expect(body.subject).toBe("[TallyDuo Admin] User <purged>");
    expect(body.html).toContain("User &lt;purged&gt;");
    expect(body.html).toContain("Admin &amp; co purged &lt;b&gt;user&lt;/b&gt;");
    expect(body.to).toBe("admin@example.com");
  });

  it("sends the weekly report with aggregated metrics", async () => {
    const { sendAdminReport } = await import("../../convex/functions/adminNotifications");
    const ctx = {
      runQuery: vi
        .fn()
        .mockResolvedValueOnce(["admin@example.com"])
        .mockResolvedValueOnce({
          generatedAt: Date.UTC(2026, 0, 5),
          totalUsers: 12,
          newUsersLast7Days: 3,
          verifiedUsers: 10,
          usersWith2FA: 2,
          activeUsers: 11,
          adminCount: 1,
          admins: ["admin@example.com"],
          activeSessions: 4,
          activeSubscriptions: 2,
          adminActionsLast7Days: 5,
          securityEventsLast7Days: 6,
          rateLimitedLast7Days: 1,
          blockedLockedLast7Days: 2,
        }),
    };
    const result = await sendAdminReport.handler(ctx as never, {});
    expect(result).toEqual({ sent: 1 });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      subject: string;
      html: string;
    };
    expect(body.subject).toBe("[TallyDuo Admin] Weekly admin report");
    expect(body.html).toContain("Total users");
    expect(body.html).toContain("12");
    expect(body.html).toContain("Password reset rate-limited (7 days)");
  });

  it("archives then prunes audit rows older than the configured retention window and logs the prune", async () => {
    const { pruneAdminAuditLog } = await import("../../convex/functions/adminNotifications");
    const deletedIds: string[] = [];
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            order: () => ({
              take: async () => [
                { _id: "old_1", adminUserId: "admin_1", adminEmail: "admin@example.com", action: "promoteAdmin", summary: "=cmd", createdAt: Date.now() - 400 * 24 * 60 * 60 * 1000 },
                { _id: "old_2", adminUserId: "admin_1", adminEmail: "admin@example.com", action: "demoteAdmin", summary: "Demoted", createdAt: Date.now() - 370 * 24 * 60 * 60 * 1000 },
              ],
            }),
          }),
        }),
        delete: async (id: string) => { deletedIds.push(id); },
        insert: vi.fn().mockResolvedValue("audit_prune"),
      },
      storage: {
        store: vi.fn().mockResolvedValue("storage_archive_1"),
      },
    };
    const result = await pruneAdminAuditLog.handler(ctx as never, {});
    expect(result).toEqual({ deleted: 2, archiveStorageId: "storage_archive_1" });
    expect(deletedIds).toEqual(["old_1", "old_2"]);
    expect(ctx.storage.store).toHaveBeenCalledTimes(1);
    const storedBlob = ctx.storage.store.mock.calls[0][0] as Blob;
    const csv = await storedBlob.text();
    expect(csv).toContain("createdAt,adminUserId,adminEmail,action");
    expect(csv).toContain("'=cmd");
    expect(ctx.db.insert).toHaveBeenCalledWith("adminAuditArchives", expect.objectContaining({
      storageId: "storage_archive_1",
      rowCount: 2,
      format: "csv",
    }));
    expect(ctx.db.insert).toHaveBeenCalledWith("adminAuditLog", expect.objectContaining({
      action: "pruneAdminAuditLog",
      outcome: "completed",
    }));
  });

  it("does nothing when there are no admin recipients", async () => {
    const { sendAdminAlert } = await import("../../convex/functions/adminNotifications");
    const ctx = { runQuery: vi.fn().mockResolvedValue([]) };
    const result = await sendAdminAlert.handler(ctx as never, {
      type: "test",
      subject: "Test",
      summary: "Test summary",
    });
    expect(result).toEqual({ sent: 0 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
