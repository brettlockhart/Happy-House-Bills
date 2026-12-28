import { describe, it, expect, vi, beforeEach } from "vitest";

const { requireAuthenticatedUser, requireAuthenticatedOrg, requireAuthenticatedOrgFor } = vi.hoisted(() => ({
  requireAuthenticatedUser: vi.fn(),
  requireAuthenticatedOrg: vi.fn(),
  requireAuthenticatedOrgFor: vi.fn(),
}));

vi.mock("../../convex/_generated/server", () => ({
  action: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  query: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  mutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalAction: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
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
  internal: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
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
    null: () => ({ _isValidator: true }),
  },
}));

vi.mock("../../convex/auth", () => ({
  requireAuthenticatedUser,
  requireAuthenticatedOrg,
  requireAuthenticatedOrgFor,
}));

vi.mock("../../convex/functions/permissions", () => ({
  assertOrgAdminAccess: vi.fn().mockResolvedValue(undefined),
}));

const mockFetch = vi.fn();
global.fetch = mockFetch as unknown as typeof fetch;

function makeCtx() {
  const mockQuery = vi.fn().mockReturnValue({
    withIndex: vi.fn().mockReturnValue({
      first: vi.fn().mockResolvedValue(null),
      filter: vi.fn().mockReturnValue({
        order: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue([]) }),
        collect: vi.fn().mockResolvedValue([]),
      }),
      collect: vi.fn().mockResolvedValue([]),
    }),
    filter: vi.fn().mockReturnValue({
      order: vi.fn().mockReturnValue({
        collect: vi.fn().mockResolvedValue([]),
      }),
      first: vi.fn().mockResolvedValue(null),
      collect: vi.fn().mockResolvedValue([]),
    }),
    order: vi.fn().mockReturnValue({
      collect: vi.fn().mockResolvedValue([]),
    }),
    take: vi.fn().mockReturnValue({
      collect: vi.fn().mockResolvedValue([]),
    }),
    collect: vi.fn().mockResolvedValue([]),
  });

  return {
    auth: { getUserIdentity: async () => null },
    db: {
      insert: vi.fn().mockResolvedValue("invite_id"),
      query: mockQuery,
      withIndex: vi.fn(),
      filter: vi.fn(),
      first: vi.fn(),
      order: vi.fn(),
      collect: vi.fn(),
      patch: vi.fn(),
      get: vi.fn(),
    },
    runQuery: vi.fn().mockResolvedValue(null),
    runMutation: vi.fn().mockResolvedValue(undefined),
    runAction: vi.fn().mockResolvedValue(undefined),
  };
}

describe("orgs:create", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test_secret_key");
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] }),
    });
  });

  it("requires userId in args", async () => {
    const { create } = await import("../../convex/functions/orgs");
    await expect(
      create.handler({ auth: { getUserIdentity: async () => null } }, { name: "Test" }),
    ).rejects.toThrow();
  });

  it("creates an org", async () => {
    const ctx = makeCtx();
    ctx.db.insert
      .mockResolvedValueOnce("org_id")
      .mockResolvedValueOnce("membership_id");
    const { create } = await import("../../convex/functions/orgs");
    const result = await create.handler(ctx, { name: "Test", userId: "user_test" });

    expect(result).toEqual({ orgId: "org_id" });
  });
});

describe("orgs:invite", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test_secret_key");
    vi.stubEnv("RESEND_API_KEY", "test_resend_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@test.com");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.test.com");
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({ data: [] }),
    });
  });

  it("requires authentication", async () => {
    requireAuthenticatedOrg.mockRejectedValue(new Error("Unauthenticated or no organisation"));

    const { invite } = await import("../../convex/functions/orgs");
    await expect(
      invite.handler({ auth: { getUserIdentity: async () => null } }, { email: "test@example.com", orgId: "org_test" }),
    ).rejects.toThrow("Unauthenticated or no organisation");
  });

  it("rejects cross-tenant org mismatch (SEC-007)", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_attacker" });

    const { invite } = await import("../../convex/functions/orgs");
    await expect(
      invite.handler({ auth: { getUserIdentity: async () => null } }, { email: "victim@example.com", orgId: "org_victim" }),
    ).rejects.toThrow("Org ID mismatch");
  });

  it("validates email format (SEC-008)", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const { invite } = await import("../../convex/functions/orgs");
    await expect(
      invite.handler({ auth: { getUserIdentity: async () => null } }, { email: "invalid-email", orgId: "org_test" }),
    ).rejects.toThrow("Invalid email address");
  });

  it("creates an invite", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.runQuery.mockResolvedValueOnce({
      _id: "membership_1",
      orgId: "org_test",
      userId: "user_test",
      role: "admin",
    });

    mockFetch
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: [] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "user_test",
          email_addresses: [{ email_address: "alice@example.com" }],
        }),
      });

    const { invite } = await import("../../convex/functions/orgs");
    const result = await invite.handler(ctx, { email: "test@example.com", orgId: "org_test" });

    expect(result).toHaveProperty("token");
    expect(typeof result.token).toBe("string");
    expect(result.token).toHaveLength(36);
  });
});

describe("orgs:acceptInvite", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test_secret_key");
  });

  it("requires authentication", async () => {
    requireAuthenticatedUser.mockRejectedValue(new Error("Unauthenticated"));

    const { acceptInvite } = await import("../../convex/functions/orgs");
    await expect(
      acceptInvite.handler({ auth: { getUserIdentity: async () => null } }, { token: "token_123" }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("rejects invalid token (SEC-008)", async () => {
    requireAuthenticatedUser.mockResolvedValue({ userId: "user_test" });

    const ctx = makeCtx();
    ctx.runQuery.mockResolvedValue(null);

    const { acceptInvite } = await import("../../convex/functions/orgs");
    await expect(
      acceptInvite.handler(ctx, { token: "invalid_token" }),
    ).rejects.toThrow("Invalid invite token");
  });

  it("rejects expired invite (SEC-008)", async () => {
    requireAuthenticatedUser.mockResolvedValue({ userId: "user_test" });

    const ctx = makeCtx();
    ctx.runQuery.mockResolvedValueOnce({
      _id: "invite_123",
      token: "expired_token",
      orgId: "org_test",
      orgName: "Test",
      email: "test@example.com",
      expiresAt: Date.now() - 1000,
      createdAt: 0,
      updatedAt: 0,
      createdBy: "user_a",
    });

    const { acceptInvite } = await import("../../convex/functions/orgs");
    await expect(
      acceptInvite.handler(ctx, { token: "expired_token" }),
    ).rejects.toThrow("Invite has expired");
  });

  it("accepts invite when household has existing members (cap removed)", async () => {
    requireAuthenticatedUser.mockResolvedValue({ userId: "user_test" });

    const ctx = makeCtx();
    ctx.runQuery.mockResolvedValueOnce({
      _id: "invite_123",
      token: "valid_token",
      orgId: "org_test",
      orgName: "Test",
      email: "newuser@example.com",
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000,
      createdAt: 0,
      updatedAt: 0,
      createdBy: "user_a",
      inviteeUserId: undefined,
    });

    ctx.runMutation.mockResolvedValueOnce({ membershipId: "membership_1" });

    const { acceptInvite } = await import("../../convex/functions/orgs");
    const result = await acceptInvite.handler(ctx, { token: "valid_token" }) as Record<string, unknown>;
    expect(result.orgId).toBe("org_test");
    expect(result.orgName).toBe("Test");
    expect(result.role).toBe("member");
    expect(result.membershipId).toBe("membership_1");
    expect(ctx.runMutation).toHaveBeenCalledWith(
      expect.anything(),
      { inviteId: "invite_123", userId: "user_test" },
    );
  });
});

describe("orgs:createOrg", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("HHB_DEV_BYPASS", "");
    requireAuthenticatedUser.mockResolvedValue({ userId: "user_new" });
  });

  it("creates org, membership and categories against the canonical userId org ID", async () => {
    const ctx = makeCtx();
    const { createOrg } = await import("../../convex/functions/orgs");
    const result = await createOrg.handler(ctx, {
      name: "  Our Home  ",
      baseCurrency: "aud",
      householdType: "couples",
      householdDescription: " Shared costs ",
    });

    expect(result).toEqual({ orgId: "user_new" });
    expect(ctx.db.insert).toHaveBeenNthCalledWith(
      1,
      "orgs",
      expect.objectContaining({
        name: "Our Home",
        slug: "user_new",
        createdBy: "user_new",
        baseCurrency: "AUD",
        householdType: "couples",
        householdDescription: "Shared costs",
      }),
    );
    expect(ctx.db.insert).toHaveBeenNthCalledWith(
      2,
      "memberships",
      expect.objectContaining({
        orgId: "user_new",
        userId: "user_new",
        role: "admin",
        status: "active",
      }),
    );
  });

  it("is idempotent when an org already exists for the user", async () => {
    const ctx = makeCtx();
    const existingOrg = {
      _id: "user_new",
      name: "Existing",
      slug: "user_new",
      createdBy: "user_new",
    };
    const existingMembership = { _id: "existing_membership", status: "active" };
    const membershipQuery = {
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(existingMembership),
        filter: vi.fn().mockReturnValue({
          collect: vi.fn().mockResolvedValue([{ _id: "existing_category" }]),
        }),
      }),
    };
    ctx.db.query = vi
      .fn()
      .mockReturnValueOnce({
        withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(existingOrg) }),
      })
      .mockReturnValue(membershipQuery) as unknown as typeof ctx.db.query;

    const { createOrg } = await import("../../convex/functions/orgs");
    const result = await createOrg.handler(ctx, { name: "Another name" });
    expect(result).toEqual({ orgId: "user_new" });
    expect(ctx.db.insert).not.toHaveBeenCalled();
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("rejects invalid names, types, descriptions and currencies", async () => {
    const { createOrg } = await import("../../convex/functions/orgs");
    await expect(createOrg.handler(makeCtx(), { name: "   " })).rejects.toThrow(
      "Group name must be 1-100 characters",
    );
    await expect(
      createOrg.handler(makeCtx(), { name: "Home", householdType: "unknown" }),
    ).rejects.toThrow("Invalid group type");
    await expect(
      createOrg.handler(makeCtx(), { name: "Home", householdDescription: "x".repeat(201) }),
    ).rejects.toThrow("Group description must be 200 characters or fewer");
    await expect(
      createOrg.handler(makeCtx(), { name: "Home", baseCurrency: "US" }),
    ).rejects.toThrow("Currency must be a 3-letter ISO 4217 code");
  });
});

describe("orgs:listPendingInvites", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test_secret_key");
  });

  it("requires authentication", async () => {
    requireAuthenticatedOrg.mockRejectedValue(new Error("Unauthenticated or no organisation"));

    const { listPendingInvites } = await import("../../convex/functions/orgs");
    await expect(
      listPendingInvites.handler({ auth: { getUserIdentity: async () => null } }),
    ).rejects.toThrow("Unauthenticated or no organisation");
  });

  it("lists pending invites without tokens for admins", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query
      .mockReturnValueOnce({
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({
            _id: "m1",
            orgId: "org_test",
            userId: "user_test",
            role: "admin",
            status: "active",
            deletedAt: undefined,
          }),
        }),
      })
      .mockReturnValue({
        withIndex: vi.fn().mockReturnValue({
          filter: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              collect: vi.fn().mockResolvedValue([
                {
                  _id: "invite_1",
                  token: "token_1",
                  email: "a@test.com",
                  role: "member",
                  orgName: "Home",
                  orgId: "org_test",
                  expiresAt: 123,
                  createdAt: 1,
                },
                {
                  _id: "invite_2",
                  token: "token_2",
                  email: "b@test.com",
                  role: "viewer",
                  orgName: "Home",
                  orgId: "org_test",
                  expiresAt: 456,
                  createdAt: 2,
                },
              ]),
            }),
          }),
        }),
      });

    const { listPendingInvites } = await import("../../convex/functions/orgs");
    const result = await listPendingInvites.handler(ctx) as Array<Record<string, unknown>>;

    expect(result).toEqual([
      { _id: "invite_1", email: "a@test.com", role: "member", orgName: "Home", expiresAt: 123, createdAt: 1 },
      { _id: "invite_2", email: "b@test.com", role: "viewer", orgName: "Home", expiresAt: 456, createdAt: 2 },
    ]);
    expect(result.some((invite) => "token" in invite)).toBe(false);
  });

  it("denies pending invites to members without invite:create permission", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValueOnce({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({
          _id: "m1",
          orgId: "org_test",
          userId: "user_test",
          role: "member",
          status: "active",
          deletedAt: undefined,
        }),
      }),
    });

    const { listPendingInvites } = await import("../../convex/functions/orgs");
    await expect(listPendingInvites.handler(ctx)).rejects.toThrow(
      "Insufficient permissions to view pending invites",
    );
  });
});

describe("orgs:transferOwnership", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test_secret_key");
  });

  it("throws when unauthenticated", async () => {
    requireAuthenticatedOrg.mockRejectedValue(new Error("Unauthenticated or no organisation"));

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(
        { auth: { getUserIdentity: async () => null } },
        { orgId: "org_test", targetUserId: "target_user", transferType: "full" },
      ),
    ).rejects.toThrow("Unauthenticated or no organisation");
  });

  it("throws when orgId mismatch", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_attacker" });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(
        { auth: { getUserIdentity: async () => null } },
        { orgId: "org_victim", targetUserId: "target_user", transferType: "full" },
      ),
    ).rejects.toThrow("Org ID mismatch");
  });

  it("throws when caller membership not active", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(null),
      }),
    });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "target_user", transferType: "full" }),
    ).rejects.toThrow("Your membership is not active");
  });

  it("throws when caller is not admin", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn()
          .mockResolvedValueOnce({ _id: "m1", orgId: "org_test", userId: "user_test", role: "member", status: "active", deletedAt: undefined, subscriptionRole: "paying" })
          .mockResolvedValueOnce(null),
      }),
    });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "target_user", transferType: "full" }),
    ).rejects.toThrow("Only admins can transfer ownership");
  });

  it("throws when caller is not paying subscriber", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn()
          .mockResolvedValueOnce({ _id: "m1", orgId: "org_test", userId: "user_test", role: "admin", status: "active", deletedAt: undefined, subscriptionRole: "free" })
          .mockResolvedValueOnce(null),
      }),
    });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "target_user", transferType: "full" }),
    ).rejects.toThrow("Only paying subscribers can transfer ownership");
  });

  it("throws when target user is not active member", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn()
          .mockResolvedValueOnce({ _id: "m1", orgId: "org_test", userId: "user_test", role: "admin", status: "active", deletedAt: undefined, subscriptionRole: "paying" })
          .mockResolvedValueOnce(null),
      }),
    });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "target_user", transferType: "full" }),
    ).rejects.toThrow("Target user 'target_user' is not an active member of group 'org_test'");
  });

  it("succeeds with full transfer when target membership exists", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn()
          .mockResolvedValueOnce({ _id: "m1", orgId: "org_test", userId: "user_test", role: "admin", status: "active", deletedAt: undefined, subscriptionRole: "paying" })
          .mockResolvedValueOnce({ _id: "m2", orgId: "org_test", userId: "target_user", role: "member", status: "active", deletedAt: undefined, subscriptionRole: "free" }),
      }),
    });
    ctx.db.patch.mockResolvedValue(undefined);
    ctx.db.insert.mockResolvedValue("audit_log_id");

    const { transferOwnership } = await import("../../convex/functions/orgs");
    const result = await transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "target_user", transferType: "full" });

    expect(result).toEqual({ success: true, transferType: "full", targetUserId: "target_user" });
    expect(ctx.db.patch).toHaveBeenCalledTimes(2);
    expect(ctx.db.insert).toHaveBeenCalledWith("auditLogs", expect.objectContaining({ action: "transferOwnership" }));
  });

  it("succeeds with member-only transfer", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn()
          .mockResolvedValueOnce({ _id: "m1", orgId: "org_test", userId: "user_test", role: "admin", status: "active", deletedAt: undefined, subscriptionRole: "paying" })
          .mockResolvedValueOnce({ _id: "m2", orgId: "org_test", userId: "target_user", role: "member", status: "active", deletedAt: undefined, subscriptionRole: "free" }),
      }),
    });
    ctx.db.patch.mockResolvedValue(undefined);
    ctx.db.insert.mockResolvedValue("audit_log_id");

    const { transferOwnership } = await import("../../convex/functions/orgs");
    const result = await transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "target_user", transferType: "member-only" });

    expect(result).toEqual({ success: true, transferType: "member-only", targetUserId: "target_user" });
  });

  it("throws when target userId is empty", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "m1", orgId: "org_test", userId: "user_test", role: "admin", status: "active", deletedAt: undefined, subscriptionRole: "paying" }),
      }),
    });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "  ", transferType: "full" }),
    ).rejects.toThrow("Target user is required");
  });

  it("throws when transferring to yourself", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "m1", orgId: "org_test", userId: "user_test", role: "admin", status: "active", deletedAt: undefined, subscriptionRole: "paying" }),
      }),
    });

    const { transferOwnership } = await import("../../convex/functions/orgs");
    await expect(
      transferOwnership.handler(ctx, { orgId: "org_test", targetUserId: "user_test", transferType: "full" }),
    ).rejects.toThrow("Cannot transfer ownership to yourself");
  });
});

describe("orgs:deleteAccount", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("CLERK_SECRET_KEY", "test_secret_key");
  });

  it("throws when unauthenticated", async () => {
    requireAuthenticatedOrg.mockRejectedValue(new Error("Unauthenticated or no organisation"));

    const { deleteAccount } = await import("../../convex/functions/orgs");
    await expect(
      deleteAccount.handler({ auth: { getUserIdentity: async () => null } }, { orgId: "org_test" }),
    ).rejects.toThrow("Unauthenticated or no organisation");
  });

  it("throws when orgId mismatch", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_attacker" });

    const { deleteAccount } = await import("../../convex/functions/orgs");
    await expect(
      deleteAccount.handler({ auth: { getUserIdentity: async () => null } }, { orgId: "org_victim" }),
    ).rejects.toThrow("Org ID mismatch");
  });

  it("throws when caller membership not active", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const ctx = makeCtx();
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(null),
      }),
    });

    const { deleteAccount } = await import("../../convex/functions/orgs");
    await expect(
      deleteAccount.handler(ctx, { orgId: "org_test" }),
    ).rejects.toThrow("Your membership is not active");
  });

  it("succeeds and returns export payload with expenses and settlements", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });

    const mockExpense = { _id: "exp_1", orgId: "org_test", enteredBy: "user_test", amount: 100, date: "2024-01-01", category: "groceries", paidBy: "user_test", share: 100, status: "approved", notes: "test" };
    const mockSettlementFrom = { _id: "set_1", orgId: "org_test", fromUser: "user_test", toUser: "user_2", amount: 50, date: "2024-01-01" };
    const mockSettlementTo = { _id: "set_2", orgId: "org_test", fromUser: "user_3", toUser: "user_test", amount: 30, date: "2024-01-02" };

    const ctx = makeCtx();
    let queryCallCount = 0;
    ctx.db.query.mockImplementation((table) => {
      queryCallCount++;
      if (table === "memberships") {
        return {
          withIndex: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue({ _id: "m1", orgId: "org_test", userId: "user_test", status: "active", deletedAt: undefined }),
          }),
        };
      }
      if (table === "sensitiveRateLimits") {
        return {
          withIndex: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue(null),
          }),
        };
      }
      if (table === "expenses") {
        return {
          withIndex: vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({
              collect: vi.fn().mockResolvedValue([mockExpense]),
            }),
          }),
        };
      }
      if (table === "settlements") {
        if (queryCallCount === 4) {
          return {
            withIndex: vi.fn().mockReturnValue({
              filter: vi.fn().mockReturnValue({
                collect: vi.fn().mockResolvedValue([mockSettlementFrom]),
              }),
            }),
          };
        }
        return {
          withIndex: vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({
              collect: vi.fn().mockResolvedValue([mockSettlementTo]),
            }),
          }),
        };
      }
      return {
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue(null),
          filter: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue([]) }),
          collect: vi.fn().mockResolvedValue([]),
        }),
        filter: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue([]) }),
        collect: vi.fn().mockResolvedValue([]),
      };
    });

    ctx.db.patch.mockResolvedValue(undefined);
    ctx.db.insert.mockResolvedValue("audit_log_id");

    const { deleteAccount } = await import("../../convex/functions/orgs");
    const result = await deleteAccount.handler(ctx, { orgId: "org_test" });

    expect(result.success).toBe(true);
    expect(result.export).toBeDefined();
    expect(result.export.orgId).toBe("org_test");
    expect(result.export.userId).toBe("user_test");
    expect(result.export.retentionDays).toBe(90);
    expect(result.export.expenses).toHaveLength(1);
    expect(result.export.expenses[0].id).toBe("exp_1");
    expect(result.export.expenses[0].amount).toBe(100);
    expect(result.export.settlements).toHaveLength(2);
    expect(result.export.settlements[0].id).toBe("set_1");
    expect(result.export.settlements[1].id).toBe("set_2");
    expect(ctx.db.patch).toHaveBeenCalledTimes(4); // 1 expense + 2 settlements + 1 membership
    expect(ctx.db.insert).toHaveBeenCalledWith("auditLogs", expect.objectContaining({ action: "deleteAccount" }));
  });
});

describe("orgs:updateBaseCurrency", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
  });

  it("validates currency is 3-letter ISO code", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
    const { updateBaseCurrency } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    await expect(
      updateBaseCurrency.handler(ctx, { baseCurrency: "US" }),
    ).rejects.toThrow("Currency must be a 3-letter");
  });

  it("uppercases the currency code and patches the org", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
    const { updateBaseCurrency } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_doc_1", slug: "org_1" }),
      }),
    });
    const result = await updateBaseCurrency.handler(ctx, { baseCurrency: "aud" });
    expect(result).toEqual({ baseCurrency: "AUD" });
    expect(ctx.db.patch).toHaveBeenCalledWith("org_doc_1", expect.objectContaining({
      baseCurrency: "AUD",
    }));
  });

  it("throws when org not found", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
    const { updateBaseCurrency } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
  ctx.db.query = vi.fn().mockReturnValue({
    withIndex: vi.fn().mockReturnValue({
      first: vi.fn().mockResolvedValue(null),
    }),
    filter: vi.fn().mockReturnValue({
      first: vi.fn().mockResolvedValue(null),
    }),
  });
    await expect(
      updateBaseCurrency.handler(ctx, { baseCurrency: "AUD" }),
    ).rejects.toThrow("Group not found");
  });
});

describe("orgs:getOrgCurrency", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
  });

  it("returns the org baseCurrency", async () => {
    const { getOrgCurrency } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", baseCurrency: "AUD" }),
      }),
    });
    const result = await getOrgCurrency.handler(ctx, {});
    expect(result).toBe("AUD");
  });

  it("defaults to USD when org has no baseCurrency", async () => {
    const { getOrgCurrency } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1" }),
      }),
    });
    const result = await getOrgCurrency.handler(ctx, {});
    expect(result).toBe("USD");
  });

  it("defaults to USD when org not found", async () => {
    const { getOrgCurrency } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
  ctx.db.query = vi.fn().mockReturnValue({
    withIndex: vi.fn().mockReturnValue({
      first: vi.fn().mockResolvedValue(null),
    }),
    filter: vi.fn().mockReturnValue({
      first: vi.fn().mockResolvedValue(null),
    }),
  });
    const result = await getOrgCurrency.handler(ctx, {});
    expect(result).toBe("USD");
  });
});

describe("orgs:updateApprovalSettings", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
  });

  it("patches requireApproval on the org", async () => {
    const { updateApprovalSettings } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "expenses") {
        return {
          withIndex: vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue([]) }),
            collect: vi.fn().mockResolvedValue([]),
          }),
        };
      }
      return {
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
        }),
      };
    });
    await updateApprovalSettings.handler(ctx, { requireApproval: false, bypass: true });
    expect(ctx.db.patch).toHaveBeenCalledWith("org_1", expect.objectContaining({ requireApproval: false }));
  });

  it("backfills pending expenses to approved when requireApproval=false", async () => {
    const { updateApprovalSettings } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    const pendingExpenses = [
      { _id: "exp_1", status: "pending", orgId: "org_1", deletedAt: undefined },
      { _id: "exp_2", status: "pending", orgId: "org_1", deletedAt: undefined },
    ];
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "expenses") {
        return {
          withIndex: vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue(pendingExpenses) }),
            collect: vi.fn().mockResolvedValue(pendingExpenses),
          }),
        };
      }
      return {
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
        }),
      };
    });
    await updateApprovalSettings.handler(ctx, { requireApproval: false, bypass: true });
    expect(ctx.db.patch).toHaveBeenCalledWith("exp_1", expect.objectContaining({ status: "approved", autoApproved: true, approvedBy: "user_1", approvedAt: expect.any(Number) }));
    expect(ctx.db.patch).toHaveBeenCalledWith("exp_2", expect.objectContaining({ status: "approved", autoApproved: true, approvedBy: "user_1", approvedAt: expect.any(Number) }));
  });

  it("does not backfill when requireApproval=true", async () => {
    const { updateApprovalSettings } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    const pendingExpenses = [
      { _id: "exp_1", status: "pending", orgId: "org_1", deletedAt: undefined },
      { _id: "exp_2", status: "pending", orgId: "org_1", deletedAt: undefined },
    ];
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "expenses") {
        return {
          withIndex: vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue(pendingExpenses) }),
            collect: vi.fn().mockResolvedValue(pendingExpenses),
          }),
        };
      }
      return {
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
        }),
      };
    });
    await updateApprovalSettings.handler(ctx, { requireApproval: true, bypass: true });
    const patchCalls = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls;
    const expensePatches = patchCalls.filter((c: unknown[]) => c[0] === "exp_1" || c[0] === "exp_2");
    expect(expensePatches.length).toBe(0);
  });

  it("writes an audit log entry", async () => {
    const { updateApprovalSettings } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "expenses") {
        return {
          withIndex: vi.fn().mockReturnValue({
            filter: vi.fn().mockReturnValue({ collect: vi.fn().mockResolvedValue([]) }),
            collect: vi.fn().mockResolvedValue([]),
          }),
        };
      }
      return {
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
        }),
      };
    });
    await updateApprovalSettings.handler(ctx, { requireApproval: false, bypass: true });
    const insertCalls = (ctx.db.insert as ReturnType<typeof vi.fn>).mock.calls;
    const auditInsert = insertCalls.find((c: unknown[]) => c[0] === "auditLogs");
    expect(auditInsert).toBeDefined();
    expect(auditInsert![1]).toMatchObject({ action: "updateApprovalSettings", orgId: "org_1", userId: "user_1", resource: "org", createdAt: expect.any(Number) });
  });
});

describe("orgs:updateBudgetPeriod", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
  });

  it("patches budgetPeriodType and budgetPeriodStartDay on the org", async () => {
    const { updateBudgetPeriod } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(null),
      }),
    });
    await updateBudgetPeriod.handler(ctx, { budgetPeriodType: "rolling_30", bypass: true });
    expect(ctx.db.patch).toHaveBeenCalledWith("org_1", expect.objectContaining({ budgetPeriodType: "rolling_30" }));
  });

  it("writes an audit log entry", async () => {
    const { updateBudgetPeriod } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(null),
      }),
    });
    await updateBudgetPeriod.handler(ctx, { budgetPeriodType: "infinite", bypass: true });
    const insertCalls = (ctx.db.insert as ReturnType<typeof vi.fn>).mock.calls;
    const auditInsert = insertCalls.find((c: unknown[]) => c[0] === "auditLogs");
    expect(auditInsert).toBeDefined();
    expect(auditInsert![1]).toMatchObject({ action: "updateBudgetPeriod", orgId: "org_1" });
  });

  it("rejects startDay of 0", async () => {
    const { updateBudgetPeriod } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    await expect(
      updateBudgetPeriod.handler(ctx, { budgetPeriodStartDay: 0, bypass: true }),
    ).rejects.toThrow("must be an integer between 1 and 28");
  });

  it("rejects startDay of 29", async () => {
    const { updateBudgetPeriod } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    await expect(
      updateBudgetPeriod.handler(ctx, { budgetPeriodStartDay: 29, bypass: true }),
    ).rejects.toThrow("must be an integer between 1 and 28");
  });

  it("rejects non-integer startDay", async () => {
    const { updateBudgetPeriod } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    await expect(
      updateBudgetPeriod.handler(ctx, { budgetPeriodStartDay: 1.5, bypass: true }),
    ).rejects.toThrow("must be an integer between 1 and 28");
  });

  it("only patches provided fields (does not clear unspecified ones)", async () => {
    const { updateBudgetPeriod } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1", budgetPeriodStartDay: 15 }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    await updateBudgetPeriod.handler(ctx, { budgetPeriodType: "rolling_30", bypass: true });
    const patchArg = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls[0][1] as Record<string, unknown>;
    expect(patchArg.budgetPeriodType).toBe("rolling_30");
    expect(patchArg.budgetPeriodStartDay).toBeUndefined();
  });
});

describe("orgs:getOrgDetails new fields", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
  });

  it("returns requireApproval, budgetPeriodType, budgetPeriodStartDay with defaults", async () => {
    const { getOrgDetails } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", name: "Test", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    const result = await getOrgDetails.handler(ctx, { bypass: true });
    expect(result).toMatchObject({
      requireApproval: true,
      budgetPeriodType: "calendar_month",
      budgetPeriodStartDay: 1,
    });
  });

  it("returns explicit org values when set", async () => {
    const { getOrgDetails } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({
          _id: "org_1", name: "Test", slug: "org_1", createdBy: "user_1",
          requireApproval: false, budgetPeriodType: "rolling_30", budgetPeriodStartDay: 15,
        }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    const result = await getOrgDetails.handler(ctx, { bypass: true });
    expect(result).toMatchObject({
      requireApproval: false,
      budgetPeriodType: "rolling_30",
      budgetPeriodStartDay: 15,
    });
  });
});

describe("orgs:invite hardening", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("RESEND_API_KEY", "test_resend_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@test.com");
    mockFetch.mockResolvedValue({ ok: true, json: async () => ({ id: "email_1" }) });
  });

  it("rate limits invites per caller and derives the stored org name and role", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });
    const ctx = makeCtx();
    ctx.runQuery
      .mockResolvedValueOnce({ role: "admin" })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ name: "Stored Household" });

    const { invite } = await import("../../convex/functions/orgs");
    const result = await invite.handler(ctx, {
      email: "new@example.com",
      orgId: "org_test",
      orgName: "Ignored Fallback",
      role: "viewer",
    });

    expect(result).toHaveProperty("token");
    expect(ctx.runMutation).toHaveBeenCalledWith(
      expect.anything(),
      { orgId: "org_test", userId: "user_test" },
    );
    const inviteInsertCall = ctx.runMutation.mock.calls.find(
      (call: unknown[]) => {
        const args = call[1] as Record<string, unknown> | undefined;
        return args && "token" in args && "orgName" in args;
      },
    );
    expect(inviteInsertCall?.[1]).toMatchObject({
      orgName: "Stored Household",
      role: "viewer",
      email: "new@example.com",
    });
  });

  it("rejects an overlong org name fallback", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });
    const ctx = makeCtx();
    ctx.runQuery
      .mockResolvedValueOnce({ role: "admin" })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const { invite } = await import("../../convex/functions/orgs");
    await expect(
      invite.handler(ctx, {
        email: "new@example.com",
        orgId: "org_test",
        orgName: "x".repeat(101),
      }),
    ).rejects.toThrow("Group name must be 1-100 characters");
  });

  it("propagates the per-caller rate limit error without inserting an invite", async () => {
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_test", orgId: "org_test" });
    const ctx = makeCtx();
    ctx.runQuery
      .mockResolvedValueOnce({ role: "admin", status: "active" })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    ctx.runMutation.mockRejectedValueOnce(
      new Error("Sensitive operation rate limit exceeded for user user_test in org org_test (5/hour)"),
    );

    const { invite } = await import("../../convex/functions/orgs");
    await expect(
      invite.handler(ctx, { email: "new@example.com", orgId: "org_test" }),
    ).rejects.toThrow("Sensitive operation rate limit exceeded");
    expect(ctx.runMutation).toHaveBeenCalledTimes(1);
  });
});

describe("orgs:acceptInviteDb atomic acceptance", () => {
  function inviteRow(overrides: Record<string, unknown> = {}) {
    return {
      _id: "invite_1",
      token: "token_1",
      orgId: "org_test",
      orgName: "Home",
      email: "invitee@example.com",
      role: "member",
      createdBy: "inviter_1",
      expiresAt: Date.now() + 60000,
      createdAt: 1,
      updatedAt: 1,
      inviteeUserId: undefined,
      ...overrides,
    };
  }

  function betterAuthUser(emailVerified: boolean, email = "invitee@example.com") {
    return { _id: "user_ba", email, name: "Invitee", emailVerified };
  }

  function setupAcceptCtx(user: unknown, invite = inviteRow()) {
    const ctx = makeCtx();
    ctx.db.get = vi.fn().mockResolvedValueOnce(invite).mockResolvedValue(null);
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    ctx.runQuery.mockImplementation(async (_ref: unknown, args: Record<string, unknown>) => {
      if (args?.model === "user") return user;
      return null;
    });
    return ctx;
  }

  it("rejects unverified Better Auth accounts", async () => {
    const ctx = setupAcceptCtx(betterAuthUser(false));
    const { acceptInviteDb } = await import("../../convex/functions/orgs");
    await expect(
      acceptInviteDb.handler(ctx, { inviteId: "invite_1" as never, userId: "user_ba" }),
    ).rejects.toThrow("Please verify your email address before accepting this invite");
  });

  it("rejects invites bound to a different email address", async () => {
    const ctx = setupAcceptCtx(betterAuthUser(true, "someone-else@example.com"));
    const { acceptInviteDb } = await import("../../convex/functions/orgs");
    await expect(
      acceptInviteDb.handler(ctx, { inviteId: "invite_1" as never, userId: "user_ba" }),
    ).rejects.toThrow("Invite was sent to a different email address");
  });

  it("accepts atomically using the stored invite's org and role", async () => {
    const ctx = setupAcceptCtx(betterAuthUser(true));
    const { acceptInviteDb } = await import("../../convex/functions/orgs");
    const result = await acceptInviteDb.handler(ctx, {
      inviteId: "invite_1" as never,
      userId: "user_ba",
    });
    expect(result).toEqual({ membershipId: "invite_id" });
    expect(ctx.db.insert).toHaveBeenCalledWith(
      "memberships",
      expect.objectContaining({
        orgId: "org_test",
        userId: "user_ba",
        role: "member",
        status: "active",
        invitedBy: "inviter_1",
      }),
    );
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "invite_1",
      expect.objectContaining({ inviteeUserId: "user_ba" }),
    );
  });

  it("rejects already consumed or expired invites on the mutation path", async () => {
    const { acceptInviteDb } = await import("../../convex/functions/orgs");
    const consumed = setupAcceptCtx(betterAuthUser(true), inviteRow({ inviteeUserId: "other" }));
    await expect(
      acceptInviteDb.handler(consumed, { inviteId: "invite_1" as never, userId: "user_ba" }),
    ).rejects.toThrow("Invite already consumed");
    const expired = setupAcceptCtx(betterAuthUser(true), inviteRow({ expiresAt: Date.now() - 1 }));
    await expect(
      acceptInviteDb.handler(expired, { inviteId: "invite_1" as never, userId: "user_ba" }),
    ).rejects.toThrow("Invite has expired");
  });

  it("rejects an invite when no Better Auth or legacy account resolves", async () => {
    const ctx = setupAcceptCtx(null);
    const { acceptInviteDb } = await import("../../convex/functions/orgs");
    await expect(
      acceptInviteDb.handler(ctx, { inviteId: "invite_1" as never, userId: "user_ba" }),
    ).rejects.toThrow("Unable to verify the invited account");
  });

  it("reactivates an inactive membership using the stored invite role", async () => {
    const ctx = setupAcceptCtx(betterAuthUser(true), inviteRow({ role: "viewer" }));
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({
          _id: "membership_existing",
          orgId: "org_test",
          userId: "user_ba",
          role: "member",
          status: "removed",
          deletedAt: 123,
        }),
      }),
    });
    const { acceptInviteDb } = await import("../../convex/functions/orgs");
    const result = await acceptInviteDb.handler(ctx, {
      inviteId: "invite_1" as never,
      userId: "user_ba",
    });
    expect(result).toEqual({ membershipId: "membership_existing" });
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "membership_existing",
      expect.objectContaining({
        role: "viewer",
        status: "active",
        invitedBy: "inviter_1",
      }),
    );
  });
});

describe("orgs:findMemberByEmail Better Auth lookup", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("finds Better Auth users and checks active membership", async () => {
    const ctx = makeCtx();
    ctx.runQuery.mockImplementation(async (_ref: unknown, args: Record<string, unknown>) => {
      if (args?.model === "user") {
        return { _id: "user_ba", email: "member@example.com", name: "Member", emailVerified: true };
      }
      return null;
    });
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({
          orgId: "org_test",
          userId: "user_ba",
          status: "active",
          deletedAt: undefined,
        }),
      }),
    });
    const { findMemberByEmail } = await import("../../convex/functions/orgs");
    await expect(
      findMemberByEmail.handler(ctx, { email: "Member@Example.com", orgId: "org_test" }),
    ).resolves.toBe("user_ba");
  });

  it("returns null when the Better Auth user has no active membership", async () => {
    const ctx = makeCtx();
    ctx.runQuery.mockImplementation(async (_ref: unknown, args: Record<string, unknown>) => {
      if (args?.model === "user") {
        return { _id: "user_ba", email: "member@example.com", name: "Member", emailVerified: true };
      }
      return null;
    });
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(null),
      }),
    });
    const { findMemberByEmail } = await import("../../convex/functions/orgs");
    await expect(
      findMemberByEmail.handler(ctx, { email: "member@example.com", orgId: "org_test" }),
    ).resolves.toBeNull();
  });
});

describe("orgs:Better Auth preference defaults", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("reads preference defaults from userProfiles for Better Auth users", async () => {
    requireAuthenticatedUser.mockResolvedValue({ userId: "user_ba" });
    const ctx = makeCtx();
    ctx.runQuery.mockImplementation(async (_ref: unknown, args: Record<string, unknown>) => {
      if (args?.model === "user") {
        return { _id: "user_ba", email: "user@example.com", name: "User", emailVerified: true };
      }
      return null;
    });
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({
          userId: "user_ba",
          preferenceDefaults: { dateFormat: "dd/mm/yyyy", autoCategorise: true },
        }),
      }),
    });
    const { getMyPreferenceDefaults } = await import("../../convex/functions/orgs");
    await expect(getMyPreferenceDefaults.handler(ctx, {})).resolves.toEqual({
      dateFormat: "dd/mm/yyyy",
      autoCategorise: true,
    });
  });

  it("writes preference defaults to userProfiles for Better Auth users", async () => {
    requireAuthenticatedUser.mockResolvedValue({ userId: "user_ba" });
    const ctx = makeCtx();
    ctx.runQuery.mockImplementation(async (_ref: unknown, args: Record<string, unknown>) => {
      if (args?.model === "user") {
        return { _id: "user_ba", email: "user@example.com", name: "User", emailVerified: true };
      }
      return null;
    });
    ctx.db.query.mockReturnValue({
      withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    const { updateMyPreferenceDefaults } = await import("../../convex/functions/orgs");
    await expect(
      updateMyPreferenceDefaults.handler(ctx, { dateFormat: "yyyy-mm-dd" }),
    ).resolves.toEqual({ success: true });
    expect(ctx.db.insert).toHaveBeenCalledWith(
      "userProfiles",
      expect.objectContaining({
        userId: "user_ba",
        email: "user@example.com",
        preferenceDefaults: { dateFormat: "yyyy-mm-dd" },
      }),
    );
  });

  it("seeds membership preferences from Better Auth profile defaults", async () => {
    requireAuthenticatedOrgFor.mockResolvedValue({ userId: "user_ba", orgId: "org_test" });
    const ctx = makeCtx();
    ctx.runQuery.mockImplementation(async (_ref: unknown, args: Record<string, unknown>) => {
      if (args?.model === "user") {
        return { _id: "user_ba", email: "user@example.com", name: "User", emailVerified: true };
      }
      return null;
    });
    ctx.db.query
      .mockReturnValueOnce({
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({
            userId: "user_ba",
            preferenceDefaults: { dateFormat: "dd/mm/yyyy", autoCategorise: true },
          }),
        }),
      })
      .mockReturnValueOnce({
        withIndex: vi.fn().mockReturnValue({
          first: vi.fn().mockResolvedValue({ _id: "membership_1", preferences: undefined }),
        }),
      });
    const { seedMembershipPreferences } = await import("../../convex/functions/orgs");
    await expect(
      seedMembershipPreferences.handler(ctx, { orgId: "org_test" }),
    ).resolves.toEqual({ seeded: true });
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "membership_1",
      expect.objectContaining({
        preferences: { dateFormat: "dd/mm/yyyy", autoCategorise: true },
      }),
    );
  });
});

describe("orgs:getOrgs invitee access", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns the inviter's org for an invited member", async () => {
    requireAuthenticatedUser.mockResolvedValue({ userId: "invitee_1" });
    const ctx = makeCtx();
    const memberships = [
      {
        _id: "m1",
        orgId: "inviter_org",
        userId: "invitee_1",
        role: "member",
        status: "active",
        createdAt: 1,
      },
    ];
    const membershipChain = {
      filter: vi.fn(),
      collect: vi.fn().mockResolvedValue(memberships),
    };
    membershipChain.filter.mockReturnValue(membershipChain);
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "memberships") return membershipChain;
      if (table === "orgs") {
        return {
          withIndex: vi.fn().mockReturnValue({
            first: vi.fn().mockResolvedValue({
              _id: "org_doc_1",
              slug: "inviter_org",
              name: "Inviter Household",
              householdType: "couples",
              householdDescription: null,
            }),
          }),
          filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
        };
      }
      return { withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }) };
    });

    const { getOrgs } = await import("../../convex/functions/orgs");
    const result = await getOrgs.handler(ctx, {});
    expect(result).toEqual([
      {
        _id: "inviter_org",
        name: "Inviter Household",
        householdType: "couples",
        householdDescription: null,
        role: "member",
      },
    ]);
  });
});

describe("orgs:accent colours", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
  });

  it("updates the group accent colour with validation and an audit entry", async () => {
    const { updateOrgAccent } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "org_1", slug: "org_1", createdBy: "user_1" }),
      }),
      filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
    });
    const result = await updateOrgAccent.handler(ctx, { accentColor: "#1d4ed8" });
    expect(result).toEqual({
      accentColor: "#1D4ED8",
      accentName: null,
      customAccentColor: null,
      customAccentName: null,
    });
    await updateOrgAccent.handler(ctx, { accentColor: "#4D7C0F", accentName: "  Garden  " });
    expect(ctx.db.patch).toHaveBeenLastCalledWith("org_1", expect.objectContaining({ accentColor: "#4D7C0F", accentName: "Garden" }));
    await updateOrgAccent.handler(ctx, {
      accentColor: "#2563EB",
      accentName: null,
      customAccentColor: "#4D7C0F",
      customAccentName: "Garden",
    });
    expect(ctx.db.patch).toHaveBeenLastCalledWith("org_1", expect.objectContaining({
      accentColor: "#2563EB",
      customAccentColor: "#4D7C0F",
      customAccentName: "Garden",
    }));
    await expect(updateOrgAccent.handler(ctx, { accentColor: "#4D7C0F", accentName: "x".repeat(41) })).rejects.toThrow("Accent name must be 40 characters or fewer");
    expect(ctx.db.patch).toHaveBeenCalledWith("org_1", expect.objectContaining({ accentColor: "#1D4ED8" }));
    const audit = (ctx.db.insert as ReturnType<typeof vi.fn>).mock.calls.find((call: unknown[]) => call[0] === "auditLogs");
    expect(audit?.[1]).toMatchObject({ action: "updateOrgAccent", metadata: { accentColor: "#1D4ED8" } });
    await expect(updateOrgAccent.handler(ctx, { accentColor: "blue" })).rejects.toThrow("Accent color must be a valid hex color");
  });

  it("resolves personal accent over group accent and falls back to group", async () => {
    const { getActiveAccentTheme } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    const makeQuery = (org: Record<string, unknown> | null, membership: Record<string, unknown> | null) => ({
      withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(membership ?? org) }),
      filter: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue(org),
        collect: vi.fn().mockResolvedValue(membership ? [membership] : []),
      }),
    });
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "orgs") return makeQuery({ _id: "org_1", slug: "org_1", accentColor: "#15803D" }, null);
      if (table === "memberships") {
        return makeQuery(null, { preferences: { accentColor: "#7C3AED" } });
      }
      return makeQuery(null, null);
    });
    const personal = await getActiveAccentTheme.handler(ctx, {});
    expect(personal).toMatchObject({
      orgAccentColor: "#15803D",
      personalAccentColor: "#7C3AED",
      effectiveAccentColor: "#7C3AED",
    });
    ctx.db.query = vi.fn().mockImplementation((table: string) => {
      if (table === "orgs") return makeQuery({ _id: "org_1", slug: "org_1", accentColor: "#15803D" }, null);
      return makeQuery(null, { preferences: {} });
    });
    const groupOnly = await getActiveAccentTheme.handler(ctx, {});
    expect(groupOnly.effectiveAccentColor).toBe("#15803D");
    expect(groupOnly.personalAccentColor).toBeNull();
  });

  it("validates and clears personal accent in membership preferences", async () => {
    requireAuthenticatedOrgFor.mockResolvedValue({ userId: "user_1", orgId: "org_1" });
    const { updateMyMembershipPreferences } = await import("../../convex/functions/orgs");
    const ctx = makeCtx();
    ctx.db.query = vi.fn().mockReturnValue({
      withIndex: vi.fn().mockReturnValue({
        first: vi.fn().mockResolvedValue({ _id: "m1", preferences: { accentColor: "#2563EB" } }),
      }),
    });
    await updateMyMembershipPreferences.handler(ctx, { orgId: "org_1", accentColor: null });
    expect(ctx.db.patch).toHaveBeenCalledWith("m1", expect.objectContaining({ preferences: {} }));
    await expect(
      updateMyMembershipPreferences.handler(ctx, { orgId: "org_1", accentColor: "not-a-colour" }),
    ).rejects.toThrow("Accent color must be a valid hex color");
  });
});
