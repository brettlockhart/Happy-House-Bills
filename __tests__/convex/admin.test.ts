import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  query: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  mutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalMutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
}));

vi.mock("convex/values", () => ({
  v: {
    object: () => ({ _isValidator: true }),
    string: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
    union: () => ({ _isValidator: true }),
    literal: () => ({ _isValidator: true }),
    boolean: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
    any: () => ({ _isValidator: true }),
  },
}));

interface QueryChain {
  withIndex: (name: string, fn?: (q: { eq: (field: string, value: unknown) => QueryChain }) => QueryChain) => QueryChain;
  filter: (fn: unknown) => QueryChain;
  order: (direction: string) => QueryChain;
  collect: () => Promise<unknown[]>;
  first: () => Promise<unknown | null>;
  take: (n: number) => Promise<unknown[]>;
}

function makeChain(results: unknown[] = []): QueryChain {
  const filtered = results.slice();
  const chain: QueryChain = {
    withIndex: () => chain,
    filter: () => chain,
    order: () => chain,
    collect: () => Promise.resolve(filtered),
    first: () => Promise.resolve(filtered[0] || null),
    take: (n: number) => Promise.resolve(filtered.slice(0, n)),
  };
  return chain;
}

type TableMap = Record<string, unknown[]>;

interface CapturedPatch {
  id: string;
  data: Record<string, unknown>;
}
interface CapturedInsert {
  table: string;
  data: Record<string, unknown>;
  returnedId: string;
}
interface CapturedDelete {
  id: string;
}

function makeCtx(tables: TableMap, opts?: {
  sessionToken?: string;
}) {
  const token = opts?.sessionToken ?? ADMIN_SESSION_TOKEN;
  const patchCalls: CapturedPatch[] = [];
  const insertCalls: CapturedInsert[] = [];
  const deleteCalls: CapturedDelete[] = [];

  const queryFn = (table: string): QueryChain => {
    if (table === "authSessions" && tables.authSessions) {
      const sessions = tables.authSessions as Array<{ token?: string; userId?: string; expiresAt?: number }>;
      const chain = makeChain();
      const byTokenChain = makeChain(
        sessions.filter((s) => s.token === token),
      );
      const wrapped: QueryChain = {
        withIndex: (name: string, fn?: (q: { eq: (field: string, value: unknown) => QueryChain }) => QueryChain) => {
          if (name === "by_token") {
            if (fn) {
              const q = {
                eq: (_field: string, _value: unknown) => byTokenChain,
              };
              return fn(q);
            }
            return byTokenChain;
          }
          if (name === "by_userId") {
            return {
              ...chain,
              collect: () => Promise.resolve(sessions),
              first: () => Promise.resolve(sessions[0] || null),
            } as QueryChain;
          }
          return chain;
        },
        filter: () => wrapped,
        order: () => wrapped,
        collect: () => Promise.resolve(sessions),
        first: () => Promise.resolve(sessions[0] || null),
        take: (n: number) => Promise.resolve(sessions.slice(0, n)),
      };
      return wrapped;
    }
    if (table === "authUsers") {
      const users = tables.authUsers ?? [];
      return makeChain(users);
    }
    if (table === "authBackupCodes") {
      const codes = tables.authBackupCodes ?? [];
      const byUserChain = makeChain(codes);
      const wrapped: QueryChain = {
        ...byUserChain,
        withIndex: () => wrapped,
        collect: () => Promise.resolve(codes),
      };
      return wrapped;
    }
    if (table === "authEmailTokens") {
      return makeChain(tables.authEmailTokens ?? []);
    }
    if (table === "authPasswordResets") {
      return makeChain(tables.authPasswordResets ?? []);
    }
    if (table === "authSettings") {
      return makeChain(tables.authSettings ?? []);
    }
    if (table === "emailRateLimits") {
      return makeChain(tables.emailRateLimits ?? []);
    }
    if (table === "ocrQuotaOverrides") {
      return makeChain(tables.ocrQuotaOverrides ?? []);
    }
    if (table === "inviteManagement") {
      return makeChain(tables.inviteManagement ?? []);
    }
    if (table === "authSecurityEvents") {
      return makeChain(tables.authSecurityEvents ?? []);
    }
    return makeChain(tables[table] ?? []);
  };

  const ctx = {
    _patchCalls: patchCalls,
    _insertCalls: insertCalls,
    _deleteCalls: deleteCalls,
    db: {
      query: queryFn,
      get: async (id: string) => {
        for (const table of ["authUsers", "authSessions", "authBackupCodes", "authEmailTokens", "authPasswordResets", "authSettings", "ocrQuotaOverrides", "inviteManagement", "emailRateLimits", "authSecurityEvents"] as const) {
          const rows = (tables[table] ?? []) as Array<{ _id?: string }>;
          const found = rows.find((r) => r._id === id);
          if (found) return found;
        }
        return null;
      },
      patch: (id: string, data: Record<string, unknown>) => {
        patchCalls.push({ id, data });
        return Promise.resolve();
      },
      insert: (table: string, data: Record<string, unknown>) => {
        const id = `mock_${table}_id_${insertCalls.length + 1}`;
        insertCalls.push({ table, data, returnedId: id });
        return Promise.resolve(id);
      },
      delete: (id: string) => {
        deleteCalls.push({ id });
        return Promise.resolve();
      },
    },
  };
  return ctx;
}

function makeSessionRow(overrides: Partial<{ _id: string; token: string; userId: string; expiresAt: number }> = {}) {
  return {
    _id: overrides._id ?? "sess_1",
    token: overrides.token ?? "valid-token",
    userId: overrides.userId ?? "user_admin",
    expiresAt: overrides.expiresAt ?? Date.now() + 86400000,
  };
}

function makeUserRow(overrides: Partial<{ _id: string; email: string; isAdmin: boolean; userStatus: string; subscriptionStatus: string; subscriptionEndsAt: number | null }> = {}) {
  return {
    _id: overrides._id ?? "user_admin",
    email: overrides.email ?? "admin@example.com",
    isAdmin: overrides.isAdmin ?? true,
    userStatus: overrides.userStatus ?? "active",
    subscriptionStatus: overrides.subscriptionStatus ?? "none",
    subscriptionEndsAt: overrides.subscriptionEndsAt ?? null,
  };
}

const ADMIN_SESSION_TOKEN = "admin-session-token";

function adminTables(tables: TableMap = {}, opts: { moreAdmins?: number } = {}): TableMap {
  const baseAdmins = [{ _id: "user_admin", email: "admin@example.com", isAdmin: true }];
  const admins = opts.moreAdmins ? [...baseAdmins, ...Array.from({ length: opts.moreAdmins }, (_, i) => ({ _id: `user_admin_${i + 2}`, email: `admin${i + 2}@example.com`, isAdmin: true }))] : baseAdmins;
  return {
    ...tables,
    authSessions: [makeSessionRow({ token: ADMIN_SESSION_TOKEN, userId: "user_admin" })],
    authUsers: [...admins, ...(tables.authUsers ?? [])],
  };
}

describe("admin.requireAdmin (SEC-001)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("throws when sessionToken is missing", async () => {
    const { listUsers } = await import("../../convex/admin");
    const ctx = makeCtx({ authSessions: [], authUsers: [] });
    await expect(
      (listUsers as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {}),
    ).rejects.toThrow("Unauthorized");
  });

  it("throws when session is expired", async () => {
    const { listUsers } = await import("../../convex/admin");
    const ctx = makeCtx({
      authSessions: [makeSessionRow({ token: "expired", expiresAt: Date.now() - 1000 })],
      authUsers: [makeUserRow()],
    });
    await expect(
      (listUsers as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: "expired" }),
    ).rejects.toThrow("session expired");
  });

  it("throws when user is not an admin", async () => {
    const { listUsers } = await import("../../convex/admin");
    const ctx = makeCtx({
      authSessions: [makeSessionRow({ token: "non-admin-token", userId: "user_normal" })],
      authUsers: [makeUserRow({ _id: "user_normal", email: "user@example.com", isAdmin: false })],
    }, { sessionToken: "non-admin-token" });
    await expect(
      (listUsers as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: "non-admin-token" }),
    ).rejects.toThrow("admin access required");
  });

  it("resolves when user is an admin", async () => {
    const { listUsers } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables());
    const result = await (listUsers as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN });
    expect(Array.isArray(result)).toBe(true);
  });

  it("dev bypass short-circuits requireAdmin on a local backend", async () => {
    vi.stubEnv("HHB_DEV_BYPASS", "1");
    vi.stubEnv("CONVEX_CLOUD_URL", "http://127.0.0.1:3210");
    const { listUsers } = await import("../../convex/admin");
    const ctx = makeCtx({ authSessions: [], authUsers: [makeUserRow()] });
    const result = await (listUsers as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {});
    expect(Array.isArray(result)).toBe(true);
    vi.unstubAllEnvs();
  });

  it("does not bypass requireAdmin on a cloud deployment", async () => {
    vi.stubEnv("HHB_DEV_BYPASS", "1");
    vi.stubEnv("CONVEX_CLOUD_URL", "https://marvelous-sparrow-497.convex.cloud");
    const { listUsers } = await import("../../convex/admin");
    const ctx = makeCtx({ authSessions: [], authUsers: [makeUserRow()] });
    await expect(
      (listUsers as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {}),
    ).rejects.toThrow("Unauthorized");
    vi.unstubAllEnvs();
  });
});

describe("admin.deleteUser (SEC-001 last-admin)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("deletes the user and their sessions + backup codes for a non-admin target", async () => {
    const { deleteUser } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({
      authBackupCodes: [{ _id: "code_1", userId: "user_target" }],
    }));
    const result = await (deleteUser as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { userId: "user_target", sessionToken: ADMIN_SESSION_TOKEN });
    expect(result).toEqual({ success: true });
    const deletes = (ctx as { _deleteCalls: CapturedDelete[] })._deleteCalls.map((d) => d.id);
    expect(deletes).toContain("code_1");
    expect(deletes).toContain("user_target");
  });

  it("throws when deleting the last admin", async () => {
    const { deleteUser } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({}));
    await expect(
      (deleteUser as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { userId: "user_admin", sessionToken: ADMIN_SESSION_TOKEN }),
    ).rejects.toThrow("Cannot delete the last admin");
    const deletes = (ctx as { _deleteCalls: CapturedDelete[] })._deleteCalls;
    expect(deletes.find((d) => d.id === "user_admin")).toBeUndefined();
  });

  it("succeeds when target is admin but there are multiple admins", async () => {
    const { deleteUser } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({
      authUsers: [
        { _id: "user_admin", email: "admin@example.com", isAdmin: true },
        { _id: "user_admin_2", email: "admin2@example.com", isAdmin: true },
        { _id: "user_target", email: "target@example.com", isAdmin: true },
      ],
    }, { moreAdmins: 2 }));
    const result = await (deleteUser as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { userId: "user_target", sessionToken: ADMIN_SESSION_TOKEN });
    expect(result).toEqual({ success: true });
    const deletes = (ctx as { _deleteCalls: CapturedDelete[] })._deleteCalls.map((d) => d.id);
    expect(deletes).toContain("user_target");
  });
});

describe("admin.updateSubscriptionStatus (SEC-004 enum validation)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("accepts each valid status and patches the user", async () => {
    const { updateSubscriptionStatus } = await import("../../convex/admin");
    for (const status of ["none", "active", "trialing", "past_due", "cancelled", "expired", "local_test"]) {
      const ctx = makeCtx(adminTables({ authUsers: [makeUserRow({ _id: "user_target", subscriptionStatus: "none" })] }));
      await (updateSubscriptionStatus as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
        userId: "user_target",
        subscriptionStatus: status,
        sessionToken: ADMIN_SESSION_TOKEN,
      });
      const patches = (ctx as { _patchCalls: CapturedPatch[] })._patchCalls;
      expect(patches.length).toBe(1);
      expect(patches[0].data.subscriptionStatus).toBe(status);
    }
  });

  it("rejects an invalid status string", async () => {
    const { updateSubscriptionStatus } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authUsers: [makeUserRow({ _id: "user_target" })] }));
    await expect(
      (updateSubscriptionStatus as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
        userId: "user_target",
        subscriptionStatus: "bogus",
        sessionToken: ADMIN_SESSION_TOKEN,
      }),
    ).rejects.toThrow("Invalid subscription status");
    const patches = (ctx as { _patchCalls: CapturedPatch[] })._patchCalls;
    expect(patches.length).toBe(0);
  });

  it("accepts omitted subscriptionEndsAt (patches undefined)", async () => {
    const { updateSubscriptionStatus } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authUsers: [makeUserRow({ _id: "user_target" })] }));
    await (updateSubscriptionStatus as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      userId: "user_target",
      subscriptionStatus: "active",
      sessionToken: ADMIN_SESSION_TOKEN,
    });
    const patches = (ctx as { _patchCalls: CapturedPatch[] })._patchCalls;
    expect(patches[0].data.subscriptionEndsAt).toBeUndefined();
  });

  it("accepts a finite timestamp for subscriptionEndsAt", async () => {
    const { updateSubscriptionStatus } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authUsers: [makeUserRow({ _id: "user_target" })] }));
    const endsAt = Date.now() + 30 * 86400000;
    await (updateSubscriptionStatus as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      userId: "user_target",
      subscriptionStatus: "active",
      subscriptionEndsAt: endsAt,
      sessionToken: ADMIN_SESSION_TOKEN,
    });
    const patches = (ctx as { _patchCalls: CapturedPatch[] })._patchCalls;
    expect(patches[0].data.subscriptionEndsAt).toBe(endsAt);
  });
});

describe("admin.updateAuthSettings (SEC-001 sessionToken stripping + SEC-003 range validation)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("patches an existing doc and does NOT persist sessionToken in value", async () => {
    const { updateAuthSettings } = await import("../../convex/admin");
    const existingId = "settings_existing";
    const ctx = makeCtx(adminTables({
      authSettings: [{ _id: existingId, key: "passwordPolicy", value: { minLength: 8 }, updatedAt: 1 }],
    }));
    await (updateAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      minLength: 10,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSymbol: false,
      minScore: 3,
      maxAttempts: 5,
      lockTimeMinutes: 30,
      sessionToken: ADMIN_SESSION_TOKEN,
    });
    const patches = (ctx as { _patchCalls: CapturedPatch[] })._patchCalls;
    expect(patches.length).toBe(1);
    expect(patches[0].id).toBe(existingId);
    const value = patches[0].data.value as Record<string, unknown>;
    expect(value).toBeDefined();
    expect("sessionToken" in value).toBe(false);
    expect(value.minLength).toBe(10);
    expect(value.maxAttempts).toBe(5);
  });

  it("inserts a new doc when none exists and does NOT persist sessionToken in value", async () => {
    const { updateAuthSettings } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authSettings: [] }));
    await (updateAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      minLength: 12,
      requireUppercase: true,
      requireLowercase: false,
      requireNumber: true,
      requireSymbol: true,
      minScore: 4,
      maxAttempts: 3,
      lockTimeMinutes: 60,
      sessionToken: ADMIN_SESSION_TOKEN,
    });
    const inserts = (ctx as { _insertCalls: CapturedInsert[] })._insertCalls;
    expect(inserts.length).toBe(1);
    expect(inserts[0].table).toBe("authSettings");
    const value = inserts[0].data.value as Record<string, unknown>;
    expect("sessionToken" in value).toBe(false);
    expect(value.minLength).toBe(12);
  });

  it("rejects minLength < 1 without persisting", async () => {
    const { updateAuthSettings } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authSettings: [] }));
    await expect(
      (updateAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
        minLength: 0,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: false,
        minScore: 3,
        maxAttempts: 10,
        lockTimeMinutes: 15,
        sessionToken: ADMIN_SESSION_TOKEN,
      }),
    ).rejects.toThrow("Minimum length");
    expect((ctx as { _patchCalls: CapturedPatch[] })._patchCalls.length).toBe(0);
    expect((ctx as { _insertCalls: CapturedInsert[] })._insertCalls.length).toBe(0);
  });

  it("rejects minScore out of range (0-4) without persisting", async () => {
    const { updateAuthSettings } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authSettings: [] }));
    await expect(
      (updateAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
        minLength: 8,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: false,
        minScore: 5,
        maxAttempts: 10,
        lockTimeMinutes: 15,
        sessionToken: ADMIN_SESSION_TOKEN,
      }),
    ).rejects.toThrow("Password score");
    expect((ctx as { _patchCalls: CapturedPatch[] })._patchCalls.length).toBe(0);
  });

  it("rejects maxAttempts < 1 without persisting", async () => {
    const { updateAuthSettings } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authSettings: [] }));
    await expect(
      (updateAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
        minLength: 8,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: false,
        minScore: 3,
        maxAttempts: 0,
        lockTimeMinutes: 15,
        sessionToken: ADMIN_SESSION_TOKEN,
      }),
    ).rejects.toThrow("Max attempts");
    expect((ctx as { _patchCalls: CapturedPatch[] })._patchCalls.length).toBe(0);
  });

  it("rejects lockTimeMinutes < 1 without persisting", async () => {
    const { updateAuthSettings } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authSettings: [] }));
    await expect(
      (updateAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
        minLength: 8,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: false,
        minScore: 3,
        maxAttempts: 10,
        lockTimeMinutes: 0,
        sessionToken: ADMIN_SESSION_TOKEN,
      }),
    ).rejects.toThrow("Lock time");
    expect((ctx as { _patchCalls: CapturedPatch[] })._patchCalls.length).toBe(0);
  });
});

describe("admin.getAuthSettings (SEC-001 read-path projection)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns the documented defaults when no authSettings doc exists", async () => {
    const { getAuthSettings } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ authSettings: [] }));
    const result = await (getAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }) as Record<string, unknown>;
    expect(result.minLength).toBe(8);
    expect(result.requireUppercase).toBe(true);
    expect(result.requireLowercase).toBe(true);
    expect(result.requireNumber).toBe(true);
    expect(result.requireSymbol).toBe(false);
    expect(result.minScore).toBe(3);
    expect(result.maxAttempts).toBe(10);
    expect(result.lockTimeMinutes).toBe(15);
    expect("sessionToken" in result).toBe(false);
  });

  it("projects only the known policy fields from a stored value (no sessionToken leak)", async () => {
    const { getAuthSettings } = await import("../../convex/admin");
    const leakedValue = {
      minLength: 20,
      requireUppercase: false,
      requireLowercase: true,
      requireNumber: false,
      requireSymbol: true,
      minScore: 4,
      maxAttempts: 2,
      lockTimeMinutes: 45,
      sessionToken: ADMIN_SESSION_TOKEN,
    };
    const ctx = makeCtx(adminTables({
      authSettings: [{ _id: "settings_1", key: "passwordPolicy", value: leakedValue, updatedAt: 1 }],
    }));
    const result = await (getAuthSettings as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }) as Record<string, unknown>;
    expect(result.minLength).toBe(20);
    expect(result.minScore).toBe(4);
    expect(result.maxAttempts).toBe(2);
    expect("sessionToken" in result).toBe(false);
  });
});

describe("admin.getOcrAbuseAlerts (month bucketing + threshold)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns [] when there are no emailRateLimits rows", async () => {
    const { getOcrAbuseAlerts } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({ emailRateLimits: [] }));
    const result = await (getOcrAbuseAlerts as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }) as unknown[];
    expect(result).toEqual([]);
  });

  it("includes only users with scans >= 400 this month, sorted desc", async () => {
    const { getOcrAbuseAlerts } = await import("../../convex/admin");
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const thisMonthDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const lastMonth = new Date(monthStart);
    lastMonth.setDate(lastMonth.getDate() - 5);
    const lastMonthDate = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, "0")}-${String(lastMonth.getDate()).padStart(2, "0")}`;
    const ctx = makeCtx(adminTables({
      emailRateLimits: [
        { userId: "user_low", date: thisMonthDate, count: 100 },
        { userId: "user_high_1", date: thisMonthDate, count: 300 },
        { userId: "user_high_1", date: thisMonthDate, count: 200 },
        { userId: "user_high_2", date: thisMonthDate, count: 500 },
        { userId: "user_last_month", date: lastMonthDate, count: 800 },
      ],
    }));
    const result = await (getOcrAbuseAlerts as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }) as Array<{ userId: string; scans: number }>;
    const userIds = result.map((r) => r.userId);
    expect(userIds).toContain("user_high_1");
    expect(userIds).toContain("user_high_2");
    expect(userIds).not.toContain("user_low");
    expect(userIds).not.toContain("user_last_month");
    expect(result[0].scans).toBeGreaterThanOrEqual(result[1].scans);
    const high1 = result.find((r) => r.userId === "user_high_1");
    expect(high1?.scans).toBe(500);
  });

  it("returns only { userId, scans } shape — no email/PII", async () => {
    const { getOcrAbuseAlerts } = await import("../../convex/admin");
    const now = new Date();
    const thisMonthDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const ctx = makeCtx(adminTables({
      emailRateLimits: [{ userId: "user_a", date: thisMonthDate, count: 600 }],
    }));
    const result = await (getOcrAbuseAlerts as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }) as Array<Record<string, unknown>>;
    expect(result.length).toBe(1);
    expect(Object.keys(result[0]).sort()).toEqual(["scans", "userId"]);
  });
});

describe("admin.deleteSession (SEC-002 requireAdmin enforcement)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("deletes the session when admin is authenticated", async () => {
    const { deleteSession } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({}));
    const result = await (deleteSession as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      sessionId: "sess_target",
      sessionToken: ADMIN_SESSION_TOKEN,
    });
    expect(result).toEqual({ success: true });
    const deletes = (ctx as { _deleteCalls: CapturedDelete[] })._deleteCalls.map((d) => d.id);
    expect(deletes).toContain("sess_target");
  });

  it("throws when sessionToken is missing (requireAdmin enforced)", async () => {
    const { deleteSession } = await import("../../convex/admin");
    const ctx = makeCtx({ authSessions: [], authUsers: [] });
    await expect(
      (deleteSession as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionId: "sess_target" }),
    ).rejects.toThrow("Unauthorized");
    expect((ctx as { _deleteCalls: CapturedDelete[] })._deleteCalls.length).toBe(0);
  });
});

describe("admin.getSystemHealth", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.unstubAllEnvs();
  });

  it("returns health status with metrics and benchmark when admin is authorised", async () => {
    const { getSystemHealth } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({
      expenses: [
        { _id: "exp1", orgId: "org1", deletedAt: undefined, status: "approved" },
        { _id: "exp2", orgId: "org2", deletedAt: undefined, status: "pending" },
      ],
      authUsers: [
        makeUserRow({ _id: "user1", archivedAt: null, disabledAt: null }),
      ],
      authSessions: [{ _id: "sess1", token: "valid-token", userId: "user_admin", expiresAt: Date.now() + 86400000 }],
      receiptUploads: [
        { _id: "up1", orgId: "org1", sizeBytes: 1024, deletingAt: undefined },
        { _id: "up2", orgId: "org2", sizeBytes: 2048, deletingAt: undefined },
      ],
    }));

    const result = await (getSystemHealth as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      sessionToken: ADMIN_SESSION_TOKEN,
    }) as {
      status: string;
      metrics: { totalUsers: number; activeUsers: number; activeSessions: number; expenseCount: number; totalStorageBytes: number; indexAccessible: boolean };
      benchmark: { elapsedMs: number; avgTimePerRecord: number; recordCount: number };
    };

    expect(result.status).toBe("healthy");
    expect(result.metrics.totalUsers).toBe(2);
    expect(result.metrics.activeUsers).toBe(2);
    expect(result.metrics.activeSessions).toBeGreaterThanOrEqual(1);
    expect(result.metrics.expenseCount).toBe(2);
    expect(result.metrics.totalStorageBytes).toBe(3072);
    expect(result.metrics.indexAccessible).toBe(true);
    expect(result.benchmark.recordCount).toBe(2);
    expect(typeof result.benchmark.elapsedMs).toBe("number");
    expect(typeof result.benchmark.avgTimePerRecord).toBe("number");
    expect(typeof result.timestamp).toBe("number");
  });

  it("returns degraded status when index probe throws", async () => {
    const { getSystemHealth } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({
      expenses: [{ _id: "exp1", orgId: "org1", deletedAt: undefined, status: "approved" }],
    }));
    const origQuery = ctx.db.query;
    ctx.db.query = vi.fn((table: string) => {
      if (table === "expenses") {
        const chain = makeChain([{ _id: "exp1", orgId: "org1", deletedAt: undefined }]);
        const wrapped: QueryChain = {
          ...chain,
          withIndex: (name: string) => {
            if (name === "by_org") throw new Error("Index not found");
            return chain;
          },
        };
        return wrapped;
      }
      return origQuery.call(ctx.db, table);
    });

    const result = await (getSystemHealth as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      sessionToken: ADMIN_SESSION_TOKEN,
    }) as { status: string; metrics: { indexAccessible: boolean } };

    expect(result.status).toBe("degraded");
    expect(result.metrics.indexAccessible).toBe(false);
  });

  it("excludes soft-deleted expenses, archived/disabled users, and deleting uploads", async () => {
    const { getSystemHealth } = await import("../../convex/admin");
    const ctx = makeCtx(adminTables({
      expenses: [
        { _id: "exp1", orgId: "org1", deletedAt: undefined, status: "approved" },
        { _id: "exp2", orgId: "org1", deletedAt: Date.now(), status: "approved" },
      ],
      authUsers: [
        { _id: "user_archived", email: "archived@test.com", emailVerified: true, archivedAt: Date.now(), disabledAt: undefined },
        { _id: "user_disabled", email: "disabled@test.com", emailVerified: true, archivedAt: undefined, disabledAt: Date.now() },
      ],
      receiptUploads: [
        { _id: "up1", orgId: "org1", sizeBytes: 1024, deletingAt: undefined },
        { _id: "up2", orgId: "org1", sizeBytes: 512, deletingAt: Date.now() },
      ],
    }));

    const result = await (getSystemHealth as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {
      sessionToken: ADMIN_SESSION_TOKEN,
    }) as {
      status: string;
      metrics: { totalUsers: number; activeUsers: number; expenseCount: number; totalStorageBytes: number };
    };

    expect(result.metrics.expenseCount).toBe(1);
    expect(result.metrics.totalUsers).toBe(3);
    expect(result.metrics.activeUsers).toBe(1);
    expect(result.metrics.totalStorageBytes).toBe(1024);
  });

  it("throws when sessionToken is missing (requireAdmin enforced)", async () => {
    const { getSystemHealth } = await import("../../convex/admin");
    const ctx = makeCtx({ authSessions: [], authUsers: [] });
    await expect(
      (getSystemHealth as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, {}),
    ).rejects.toThrow("Unauthorized");
  });

  it("throws when session is expired", async () => {
    const { getSystemHealth } = await import("../../convex/admin");
    const ctx = makeCtx({
      authSessions: [makeSessionRow({ token: ADMIN_SESSION_TOKEN, userId: "user_admin", expiresAt: Date.now() - 1000 })],
      authUsers: [makeUserRow()],
    });
    await expect(
      (getSystemHealth as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }),
    ).rejects.toThrow("Unauthorized");
  });

  it("throws when user is not admin", async () => {
    const { getSystemHealth } = await import("../../convex/admin");
    const ctx = makeCtx({
      authSessions: [makeSessionRow({ token: ADMIN_SESSION_TOKEN, userId: "user_nonadmin" })],
      authUsers: [makeUserRow({ _id: "user_nonadmin", isAdmin: false })],
    });
    await expect(
      (getSystemHealth as { handler: (ctx: unknown, args: unknown) => Promise<unknown> }).handler(ctx, { sessionToken: ADMIN_SESSION_TOKEN }),
    ).rejects.toThrow("admin access required");
  });
});