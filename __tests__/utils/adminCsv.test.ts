import { describe, it, expect } from "vitest";
import { buildAuditCsv, buildUsersCsv, csvEscape } from "../../app/utils/adminCsv";

describe("admin CSV export", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(csvEscape("plain")).toBe("plain");
    expect(csvEscape('Doe, "Jane"')).toBe('"Doe, ""Jane"""');
    expect(csvEscape("line1\nline2")).toBe('"line1\nline2"');
    expect(csvEscape(true)).toBe("yes");
    expect(csvEscape(false)).toBe("no");
    expect(csvEscape(null)).toBe("");
    expect(csvEscape('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvEscape("+1234")).toBe("'+1234");
    expect(csvEscape("-cmd")).toBe("'-cmd");
    expect(csvEscape("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvEscape("\t=cmd")).toBe("\"'\t=cmd\"");
    expect(csvEscape("\r=cmd")).toBe("\"'\r=cmd\"");
  });

  it("builds a users CSV with a header and row values", () => {
    const csv = buildUsersCsv([
      {
        email: "alice@example.com",
        fullName: "Alice",
        emailVerified: true,
        has2FA: false,
        isAdmin: false,
        adminSource: null,
        userStatus: "active",
        subscriptionStatus: "none",
        subscriptionEndsAt: null,
        createdAt: Date.UTC(2026, 0, 2),
      },
      {
        email: "bob@example.com",
        fullName: "Bob, Admin",
        emailVerified: true,
        has2FA: true,
        isAdmin: true,
        adminSource: "env",
        userStatus: "active",
        subscriptionStatus: "active",
        subscriptionEndsAt: Date.UTC(2026, 5, 1),
        createdAt: Date.UTC(2026, 0, 3),
      },
    ]);
    const lines = csv.trim().split("\r\n");
    expect(lines[0]).toBe(
      "email,name,emailVerified,twoFactorEnabled,appAdmin,adminSource,status,subscriptionStatus,subscriptionEndsAt,createdAt",
    );
    expect(lines[1]).toContain("alice@example.com,Alice,yes,no,no,,active,none,");
    expect(lines[2]).toContain('bob@example.com,"Bob, Admin",yes,yes,yes,env,active,active,');
    expect(lines[2]).toContain("2026-06-01T00:00:00.000Z");
  });

  it("returns only the header for no rows", () => {
    expect(buildUsersCsv([])).toBe(
      "email,name,emailVerified,twoFactorEnabled,appAdmin,adminSource,status,subscriptionStatus,subscriptionEndsAt,createdAt\r\n",
    );
  });

  it("builds an audit CSV with state details", () => {
    const csv = buildAuditCsv([
      {
        createdAt: Date.UTC(2026, 0, 2, 10, 0, 0),
        adminEmail: "admin@example.com",
        action: "purgeUser",
        targetEmail: "gone@example.com",
        targetUserId: "u1",
        summary: "Permanently purged user gone@example.com",
        beforeState: JSON.stringify({ status: "archived" }),
        afterState: JSON.stringify({ purged: true }),
      },
    ]);
    const [header, row] = csv.trim().split("\r\n");
    expect(header).toBe(
      "createdAt,adminEmail,action,targetEmail,targetUserId,summary,beforeState,afterState,outcome",
    );
    expect(row).toContain("2026-01-02T10:00:00.000Z,admin@example.com,purgeUser,gone@example.com,u1,");
    expect(row).toContain('"{""status"":""archived""}"');
  });
});
