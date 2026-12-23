import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  action: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  query: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  mutationGeneric: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  queryGeneric: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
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
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
  },
}));

function makeIdentity(subject: string, orgId?: string): Record<string, unknown> {
  const identity: Record<string, unknown> = { subject };
  if (orgId !== undefined) {
    identity.org_id = orgId;
  }
  return identity;
}

describe("auth:requireAuthenticatedUser (SEC-001)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.HHB_DEV_BYPASS;
    delete process.env.CONVEX_CLOUD_URL;
  });

  it("throws when identity is null", async () => {
    const { requireAuthenticatedUser } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedUser({ auth: { getUserIdentity: async () => null } }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("returns userId when identity is present", async () => {
    const { requireAuthenticatedUser } = await import("../../convex/auth");
    const result = await requireAuthenticatedUser({
      auth: { getUserIdentity: async () => makeIdentity("user_test") },
    });
    expect(result).toEqual({ userId: "user_test" });
  });

  it("throws when userId is empty (SEC-004)", async () => {
    const { requireAuthenticatedUser } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedUser({ auth: { getUserIdentity: async () => makeIdentity("") } }),
    ).rejects.toThrow("Unauthenticated");
  });
});

describe("auth:requireAuthenticatedOrg (SEC-001)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("throws when identity is null", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("returns userId and orgId (orgId = userId) when identity is present", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const result = await requireAuthenticatedOrg({
      auth: { getUserIdentity: async () => makeIdentity("user_test", "org_test") },
      db: {
        query: () => ({
          withIndex: () => ({
            first: () => ({
              orgId: "user_test",
              userId: "user_test",
              status: "active",
              deletedAt: undefined,
            }),
          }),
        }),
      },
    });
    expect(result).toEqual({ userId: "user_test", orgId: "user_test" });
  });

  it("throws when userId is empty (SEC-004)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => makeIdentity("", "org_test") } }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("returns orgId = userId when identity has no org_id (one household per user)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const result = await requireAuthenticatedOrg({
      auth: { getUserIdentity: async () => makeIdentity("user_test") },
      db: {
        query: () => ({
          withIndex: () => ({
            first: () => ({
              orgId: "user_test",
              userId: "user_test",
              status: "active",
              deletedAt: undefined,
            }),
          }),
        }),
      },
    });
    expect(result).toEqual({ userId: "user_test", orgId: "user_test" });
  });

  it("returns orgId = userId when org_id is empty string (one household per user)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const result = await requireAuthenticatedOrg({
      auth: { getUserIdentity: async () => makeIdentity("user_test", "") },
      db: {
        query: () => ({
          withIndex: () => ({
            first: () => ({
              orgId: "user_test",
              userId: "user_test",
              status: "active",
              deletedAt: undefined,
            }),
          }),
        }),
      },
    });
    expect(result).toEqual({ userId: "user_test", orgId: "user_test" });
  });

  it("uses explicit dev bypass when HHB_DEV_BYPASS=1 on a local backend", async () => {
    process.env.HHB_DEV_BYPASS = "1";
    process.env.CONVEX_CLOUD_URL = "http://127.0.0.1:3210";
    process.env.HHB_DEV_BYPASS_USER_ID = "dev-user";
    process.env.HHB_DEV_BYPASS_ORG_ID = "dev-org";
    const { requireAuthenticatedOrg, requireAuthenticatedUser } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }),
    ).resolves.toEqual({ userId: "dev-user", orgId: "dev-org" });
    await expect(
      requireAuthenticatedUser({ auth: { getUserIdentity: async () => null } }),
    ).resolves.toEqual({ userId: "dev-user" });
  });

  it("bypass param short-circuits to dev identity when env var is set on a local backend", async () => {
    process.env.HHB_DEV_BYPASS = "1";
    process.env.CONVEX_CLOUD_URL = "http://127.0.0.1:3210";
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }, true),
    ).resolves.toEqual({ userId: "dev-user", orgId: "dev-org" });
  });

  it("ignores dev bypass on cloud deployments even when HHB_DEV_BYPASS=1", async () => {
    process.env.HHB_DEV_BYPASS = "1";
    process.env.CONVEX_CLOUD_URL = "https://marvelous-sparrow-497.convex.cloud";
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }),
    ).rejects.toThrow("Unauthenticated");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }, true),
    ).rejects.toThrow("Unauthenticated");
  });

  it("bypass param is rejected when env var is not set", async () => {
    delete process.env.HHB_DEV_BYPASS;
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }, true),
    ).rejects.toThrow("Unauthenticated");
  });
});

describe("auth:requireAuthenticatedOrgFor (SEC-2)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.HHB_DEV_BYPASS;
    delete process.env.CONVEX_CLOUD_URL;
  });

  function makeOrgForCtx(subject: string, membership: unknown) {
    const mockQ = { eq: vi.fn().mockReturnThis() };
    return {
      auth: { getUserIdentity: async () => makeIdentity(subject) },
      db: {
        query: vi.fn().mockImplementation((table: string) => {
          if (table === "memberships") {
            return {
              withIndex: vi.fn().mockImplementation((_name: string, cb: (q: typeof mockQ) => void) => {
                cb(mockQ);
                return { first: vi.fn().mockResolvedValue(membership) };
              }),
            };
          }
          return { withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }) };
        }),
      },
    };
  }

  it("returns { userId, orgId: clientOrgId } when membership is active (SEC-2)", async () => {
    const { requireAuthenticatedOrgFor } = await import("../../convex/auth");
    const ctx = makeOrgForCtx("user_test", {
      orgId: "org_test", userId: "user_test", status: "active", deletedAt: undefined,
    });
    const result = await requireAuthenticatedOrgFor(ctx, "org_test");
    expect(result).toEqual({ userId: "user_test", orgId: "org_test" });
  });

  it("throws when no membership found for the client org (SEC-2)", async () => {
    const { requireAuthenticatedOrgFor } = await import("../../convex/auth");
    const ctx = makeOrgForCtx("user_test", null);
    await expect(requireAuthenticatedOrgFor(ctx, "org_test")).rejects.toThrow("Membership not active");
  });

  it("throws when membership status is not active (SEC-2)", async () => {
    const { requireAuthenticatedOrgFor } = await import("../../convex/auth");
    const ctx = makeOrgForCtx("user_test", {
      orgId: "org_test", userId: "user_test", status: "invited", deletedAt: undefined,
    });
    await expect(requireAuthenticatedOrgFor(ctx, "org_test")).rejects.toThrow("Membership not active");
  });

  it("throws when membership is soft-deleted (deletedAt set) (SEC-2)", async () => {
    const { requireAuthenticatedOrgFor } = await import("../../convex/auth");
    const ctx = makeOrgForCtx("user_test", {
      orgId: "org_test", userId: "user_test", status: "active", deletedAt: Date.now(),
    });
    await expect(requireAuthenticatedOrgFor(ctx, "org_test")).rejects.toThrow("Membership not active");
  });

  it("throws when identity is null (SEC-2)", async () => {
    const { requireAuthenticatedOrgFor } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrgFor({ auth: { getUserIdentity: async () => null }, db: {} }, "org_test"),
    ).rejects.toThrow("Unauthenticated");
  });
});
