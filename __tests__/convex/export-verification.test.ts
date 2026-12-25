import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "node:crypto";

vi.mock("../../convex/_generated/server", () => ({
  action: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalMutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalQuery: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: {
    authQueries: {
      findSession: "internal.authQueries.findSession",
      getUserById: "internal.authQueries.getUserById",
      countRecentExportCodes: "internal.authQueries.countRecentExportCodes",
    },
    authMutations: {
      createExportCode: "internal.authMutations.createExportCode",
      verifyExportCode: "internal.authMutations.verifyExportCode",
      createExportUnlock: "internal.authMutations.createExportUnlock",
      checkExportUnlock: "internal.authMutations.checkExportUnlock",
    },
    profileQueries: {
      getProfile: "internal.profileQueries.getProfile",
    },
    membershipQueries: {
      getMembership: "internal.membershipQueries.getMembership",
      listActiveMemberships: "internal.membershipQueries.listActiveMemberships",
    },
  },
  api: {
    functions: {
      expenses: { list: "api.functions.expenses.list" },
      settlements: { list: "api.functions.settlements.list" },
    },
  },
  components: {
    betterAuth: {
      adapter: { findOne: "components.betterAuth.adapter.findOne" },
    },
  },
}));

vi.mock("convex/values", () => ({
  v: {
    object: () => ({ _isValidator: true }),
    string: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
    union: () => ({ _isValidator: true }),
    literal: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
    boolean: () => ({ _isValidator: true }),
  },
}));

function hashCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

interface MockUser {
  _id: string;
  email: string;
  emailVerified: boolean;
}

interface MockExportCode {
  _id: string;
  userId: string;
  codeHash: string;
  used: boolean;
  attempts: number;
  expiresAt: number;
}

function createMockCtx(options?: {
  identity?: { subject: string } | null;
  user?: MockUser | null;
  betterAuthUser?: MockUser | null;
  exportCode?: MockExportCode | null;
  recentCodeCount?: number;
  unlocked?: boolean;
  membership?: Record<string, unknown> | null;
  profile?: Record<string, unknown> | null;
}) {
  const defaultUser: MockUser = {
    _id: "user_1",
    email: "test@example.com",
    emailVerified: true,
  };
  const identity =
    options && options.identity !== undefined
      ? options.identity
      : { subject: "user_1" };
  const user = options && options.user !== undefined ? options.user : defaultUser;
  const betterAuthUser =
    options && options.betterAuthUser !== undefined
      ? options.betterAuthUser
      : defaultUser;
  const exportCode = options && options.exportCode !== undefined ? options.exportCode : null;
  const recentCodeCount = options?.recentCodeCount ?? 0;
  const unlocked = options?.unlocked ?? false;
  const defaultMembership = {
    _id: "membership_1",
    orgId: "user_1",
    userId: "user_1",
    role: "admin",
    status: "active",
    createdAt: 1,
    deletedAt: undefined,
  };
  const membership =
    options && options.membership !== undefined ? options.membership : defaultMembership;

  return {
    auth: { getUserIdentity: async () => identity },
    runQuery: vi.fn(async (ref: unknown, args: unknown) => {
      if (ref === "components.betterAuth.adapter.findOne") {
        const where = (args as { where?: Array<{ field: string; value: unknown }> })?.where;
        if (where?.some((clause) => clause.field === "_id" && clause.value === "user_1")) {
          return betterAuthUser;
        }
        return null;
      }
      if (ref === "internal.profileQueries.getProfile") {
        return options?.profile ?? null;
      }
      if (ref === "internal.membershipQueries.getMembership") {
        const query = args as { orgId?: string; userId?: string };
        if (
          membership &&
          membership.orgId === query.orgId &&
          membership.userId === query.userId
        ) {
          return membership;
        }
        return null;
      }
      if (ref === "internal.membershipQueries.listActiveMemberships") {
        return membership ? [membership] : [];
      }
      if (ref === "internal.authQueries.findSession") return null;
      if (ref === "internal.authQueries.getUserById") return user;
      if (ref === "internal.authQueries.countRecentExportCodes") return recentCodeCount;
      if (ref === "internal.authMutations.checkExportUnlock") return unlocked;
      if (ref === "api.functions.expenses.list") return [];
      if (ref === "api.functions.settlements.list") return [];
      return null;
    }),
    runMutation: vi.fn(async (ref: string, args: unknown) => {
      if (ref === "internal.authMutations.createExportCode") {
        return "mock_export_code_id";
      }
      if (ref === "internal.authMutations.verifyExportCode") {
        if (!exportCode) return false;
        const a = args as { codeHash: string };
        if (exportCode.used || exportCode.expiresAt < Date.now()) return false;
        if (exportCode.attempts >= 5) return false;
        if (exportCode.codeHash !== a.codeHash) return false;
        return true;
      }
      if (ref === "internal.authMutations.createExportUnlock") {
        return "mock_unlock_id";
      }
      return undefined;
    }),
  };
}

describe("SEC-009: Export verification — requestExportCode", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.RESEND_API_KEY;
  });

  it("rejects unauthenticated callers", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ identity: null });
    await expect(requestExportCode.handler(ctx as never, {})).rejects.toThrow("Unauthenticated");
  });

  it("rejects unverified emails", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    const unverified = { _id: "user_1", email: "test@example.com", emailVerified: false };
    const ctx = createMockCtx({ user: unverified, betterAuthUser: unverified });
    await expect(requestExportCode.handler(ctx as never, {})).rejects.toThrow(
      "Please verify your email address",
    );
  });

  it("throws when user not found", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ user: null, betterAuthUser: null });
    await expect(requestExportCode.handler(ctx as never, {})).rejects.toThrow("User not found");
  });

  it("throws when rate limit exceeded", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ recentCodeCount: 5 });
    await expect(
      requestExportCode.handler(ctx as never, {}),
    ).rejects.toThrow("Too many export code requests");
  });

  it("allows request when under rate limit", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    process.env.RESEND_API_KEY = "test_key";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    } as Response);
    const ctx = createMockCtx({ recentCodeCount: 4 });
    const result = await requestExportCode.handler(ctx as never, {});
    expect(result).toEqual({ success: true });
    fetchSpy.mockRestore();
  });

  it("creates export code with hashed code and returns success", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    process.env.RESEND_API_KEY = "test_key";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    } as Response);
    const ctx = createMockCtx();
    const result = await requestExportCode.handler(ctx as never, {});
    expect(result).toEqual({ success: true });
    expect(ctx.runMutation).toHaveBeenCalledWith(
      "internal.authMutations.createExportCode",
      expect.objectContaining({
        userId: "user_1",
        codeHash: expect.any(String),
      }),
    );
    const callArgs = ctx.runMutation.mock.calls[0]![1] as { codeHash: string };
    expect(callArgs.codeHash).toHaveLength(64);
    fetchSpy.mockRestore();
  });

  it("sends email via Resend when API key is configured", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    process.env.RESEND_API_KEY = "test_key";
    process.env.RESEND_FROM_EMAIL = "noreply@tallyduo.com";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    } as Response);
    const ctx = createMockCtx();
    await requestExportCode.handler(ctx as never, {});
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test_key",
        }),
      }),
    );
    const callBody = JSON.parse(fetchSpy.mock.calls[0]![1].body as string);
    expect(callBody.to).toBe("test@example.com");
    expect(callBody.subject).toContain("export verification");
    expect(callBody.html).toMatch(/<strong[^>]*>\d{6}<\/strong>/);
    fetchSpy.mockRestore();
  });

  it("throws and does not call Resend when RESEND_API_KEY is unset", async () => {
    const { requestExportCode } = await import("../../convex/authAuth");
    delete process.env.RESEND_API_KEY;
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue({} as Response);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const ctx = createMockCtx();
    await expect(
      requestExportCode.handler(ctx as never, {}),
    ).rejects.toThrow("Could not send export verification code. Please try again.");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
    errorSpy.mockRestore();
  });
});

describe("SEC-009: Export verification — verifyExportCode", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("rejects unauthenticated callers", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ identity: null });
    await expect(
      verifyExportCode.handler(ctx as never, { code: "123456" }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("rejects unverified emails", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const unverified = { _id: "user_1", email: "test@example.com", emailVerified: false };
    const ctx = createMockCtx({ user: unverified, betterAuthUser: unverified });
    await expect(
      verifyExportCode.handler(ctx as never, { code: "123456" }),
    ).rejects.toThrow("Please verify your email address");
  });

  it("returns success and creates unlock when code matches", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({
      exportCode: {
        _id: "code_1",
        userId: "user_1",
        codeHash: hashCode("123456"),
        used: false,
        attempts: 0,
        expiresAt: Date.now() + 600000,
      },
    });
    const result = await verifyExportCode.handler(ctx as never, { code: "123456" });
    expect(result).toEqual({ success: true });
    expect(ctx.runMutation).toHaveBeenCalledWith(
      "internal.authMutations.createExportUnlock",
      expect.objectContaining({ userId: "user_1" }),
    );
  });

  it("throws when code does not match", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({
      exportCode: {
        _id: "code_1",
        userId: "user_1",
        codeHash: hashCode("123456"),
        used: false,
        attempts: 0,
        expiresAt: Date.now() + 600000,
      },
    });
    await expect(
      verifyExportCode.handler(ctx as never, { code: "999999" }),
    ).rejects.toThrow("Invalid or expired export code");
  });

  it("throws when code is expired", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({
      exportCode: {
        _id: "code_1",
        userId: "user_1",
        codeHash: hashCode("123456"),
        used: false,
        attempts: 0,
        expiresAt: Date.now() - 1000,
      },
    });
    await expect(
      verifyExportCode.handler(ctx as never, { code: "123456" }),
    ).rejects.toThrow("Invalid or expired export code");
  });

  it("throws when no export code exists", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ exportCode: null });
    await expect(
      verifyExportCode.handler(ctx as never, { code: "123456" }),
    ).rejects.toThrow("Invalid or expired export code");
  });

  it("does not create unlock when verification fails", async () => {
    const { verifyExportCode } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ exportCode: null });
    try {
      await verifyExportCode.handler(ctx as never, { code: "123456" });
    } catch {
      /* expected */
    }
    expect(ctx.runMutation).not.toHaveBeenCalledWith(
      "internal.authMutations.createExportUnlock",
      expect.anything(),
    );
  });
});

describe("SEC-009: Export verification — exportData action", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("rejects unauthenticated callers", async () => {
    const { exportData } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ identity: null });
    await expect(
      exportData.handler(ctx as never, {}),
    ).rejects.toThrow("Unauthenticated");
  });

  it("rejects unverified Better Auth callers", async () => {
    const { exportData } = await import("../../convex/authAuth");
    const unverified = { _id: "user_1", email: "test@example.com", emailVerified: false };
    const ctx = createMockCtx({ user: unverified, betterAuthUser: unverified, unlocked: true });
    await expect(
      exportData.handler(ctx as never, {}),
    ).rejects.toThrow("Please verify your email address");
  });

  it("rejects verified users without an active membership", async () => {
    const { exportData } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ unlocked: true, membership: null });
    await expect(
      exportData.handler(ctx as never, {}),
    ).rejects.toThrow("Membership not active");
  });

  it("throws when not unlocked", async () => {
    const { exportData } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ unlocked: false });
    await expect(
      exportData.handler(ctx as never, {}),
    ).rejects.toThrow("Export not unlocked");
  });

  it("returns expenses and settlements when unlocked", async () => {
    const { exportData } = await import("../../convex/authAuth");
    const ctx = createMockCtx({ unlocked: true });
    (ctx as unknown as { auth: unknown }).auth = {
      getUserIdentity: async () => ({ subject: "user_1", org_id: "user_1" }),
    };
    const result = await exportData.handler(ctx as never, {});
    expect(result).toEqual({ expenses: [], settlements: [] });
  });
});

describe("SEC-009: Export verification — internal mutations", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("createExportCode invalidates prior unused codes and inserts new one with codeHash", async () => {
    const { createExportCode } = await import("../../convex/authMutations");
    const existingCodes = [
      { _id: "code_old1", userId: "user_1", codeHash: "h1", used: false, attempts: 0, expiresAt: Date.now() + 1000 },
      { _id: "code_old2", userId: "user_1", codeHash: "h2", used: false, attempts: 0, expiresAt: Date.now() + 1000 },
    ];
    const patched: Array<{ id: string; data: Record<string, unknown> }> = [];
    const inserted: Array<Record<string, unknown>> = [];
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              collect: () => Promise.resolve(existingCodes),
            }),
          }),
        }),
        patch: (id: string, data: Record<string, unknown>) => {
          patched.push({ id, data });
          return Promise.resolve();
        },
        insert: (table: string, data: Record<string, unknown>) => {
          if (table === "authExportCodes") inserted.push(data);
          return Promise.resolve("new_code_id");
        },
      },
    };
    await createExportCode.handler(ctx as never, {
      userId: "user_1" as never,
      codeHash: hashCode("654321"),
    });
    expect(patched).toHaveLength(2);
    expect(patched[0].data.used).toBe(true);
    expect(patched[1].data.used).toBe(true);
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({
      userId: "user_1",
      codeHash: hashCode("654321"),
      used: false,
      attempts: 0,
    });
    expect(inserted[0].expiresAt).toBeGreaterThan(Date.now());
    expect(inserted[0].expiresAt).toBeLessThanOrEqual(Date.now() + 16 * 60 * 1000);
  });

  it("verifyExportCode returns false when no unused non-expired code exists", async () => {
    const { verifyExportCode } = await import("../../convex/authMutations");
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              filter: () => ({
                first: () => Promise.resolve(null),
              }),
            }),
          }),
        }),
        patch: () => Promise.resolve(),
      },
    };
    const result = await verifyExportCode.handler(ctx as never, {
      userId: "user_1" as never,
      codeHash: hashCode("123456"),
    });
    expect(result).toBe(false);
  });

  it("verifyExportCode returns true and marks code used when codeHash matches", async () => {
    const { verifyExportCode } = await import("../../convex/authMutations");
    const mockRecord = {
      _id: "code_1",
      userId: "user_1",
      codeHash: hashCode("123456"),
      used: false,
      attempts: 0,
      expiresAt: Date.now() + 600000,
    };
    const patched: Array<{ id: string; data: Record<string, unknown> }> = [];
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              filter: () => ({
                first: () => Promise.resolve(mockRecord),
              }),
            }),
          }),
        }),
        patch: (id: string, data: Record<string, unknown>) => {
          patched.push({ id, data });
          return Promise.resolve();
        },
      },
    };
    const result = await verifyExportCode.handler(ctx as never, {
      userId: "user_1" as never,
      codeHash: hashCode("123456"),
    });
    expect(result).toBe(true);
    expect(patched.some((p) => p.data.used === true)).toBe(true);
    expect(patched.some((p) => p.data.attempts === 1)).toBe(true);
  });

  it("verifyExportCode increments attempts and returns false on mismatch", async () => {
    const { verifyExportCode } = await import("../../convex/authMutations");
    const mockRecord = {
      _id: "code_1",
      userId: "user_1",
      codeHash: hashCode("123456"),
      used: false,
      attempts: 0,
      expiresAt: Date.now() + 600000,
    };
    const patched: Array<{ id: string; data: Record<string, unknown> }> = [];
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              filter: () => ({
                first: () => Promise.resolve(mockRecord),
              }),
            }),
          }),
        }),
        patch: (id: string, data: Record<string, unknown>) => {
          patched.push({ id, data });
          return Promise.resolve();
        },
      },
    };
    const result = await verifyExportCode.handler(ctx as never, {
      userId: "user_1" as never,
      codeHash: hashCode("999999"),
    });
    expect(result).toBe(false);
    expect(patched.some((p) => p.data.attempts === 1)).toBe(true);
    expect(patched.some((p) => p.data.used === true)).toBe(false);
  });

  it("verifyExportCode returns false when max attempts exceeded and marks used", async () => {
    const { verifyExportCode } = await import("../../convex/authMutations");
    const mockRecord = {
      _id: "code_1",
      userId: "user_1",
      codeHash: hashCode("123456"),
      used: false,
      attempts: 5,
      expiresAt: Date.now() + 600000,
    };
    const patched: Array<{ id: string; data: Record<string, unknown> }> = [];
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              filter: () => ({
                first: () => Promise.resolve(mockRecord),
              }),
            }),
          }),
        }),
        patch: (id: string, data: Record<string, unknown>) => {
          patched.push({ id, data });
          return Promise.resolve();
        },
      },
    };
    const result = await verifyExportCode.handler(ctx as never, {
      userId: "user_1" as never,
      codeHash: hashCode("123456"),
    });
    expect(result).toBe(false);
    expect(patched.some((p) => p.data.used === true)).toBe(true);
  });

  it("createExportUnlock inserts an unlock record with 15-min expiry", async () => {
    const { createExportUnlock } = await import("../../convex/authMutations");
    const inserted: Array<Record<string, unknown>> = [];
    const ctx = {
      db: {
        insert: (table: string, data: Record<string, unknown>) => {
          if (table === "authExportUnlocks") inserted.push(data);
          return Promise.resolve("unlock_id");
        },
      },
    };
    await createExportUnlock.handler(ctx as never, {
      userId: "user_1" as never,
    });
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toMatchObject({ userId: "user_1" });
    expect(inserted[0].expiresAt).toBeGreaterThan(Date.now());
    expect(inserted[0].expiresAt).toBeLessThanOrEqual(Date.now() + 16 * 60 * 1000);
  });

  it("checkExportUnlock returns true when active unlock exists", async () => {
    const { checkExportUnlock } = await import("../../convex/authMutations");
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              first: () => Promise.resolve({ _id: "unlock_1", expiresAt: Date.now() + 600000 }),
            }),
          }),
        }),
      },
    };
    const result = await checkExportUnlock.handler(ctx as never, {
      userId: "user_1" as never,
    });
    expect(result).toBe(true);
  });

  it("checkExportUnlock returns false when no active unlock", async () => {
    const { checkExportUnlock } = await import("../../convex/authMutations");
    const ctx = {
      db: {
        query: () => ({
          withIndex: () => ({
            filter: () => ({
              first: () => Promise.resolve(null),
            }),
          }),
        }),
      },
    };
    const result = await checkExportUnlock.handler(ctx as never, {
      userId: "user_1" as never,
    });
    expect(result).toBe(false);
  });
});