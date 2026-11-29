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

  it("returns userId and orgId when identity is present", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const result = await requireAuthenticatedOrg({
      auth: { getUserIdentity: async () => makeIdentity("user_test", "org_test") },
      db: {
        query: () => ({
          withIndex: () => ({
            first: () => ({
              orgId: "org_test",
              userId: "user_test",
              status: "active",
              deletedAt: undefined,
            }),
          }),
        }),
      },
    });
    expect(result).toEqual({ userId: "user_test", orgId: "org_test" });
  });

  it("throws when userId is empty (SEC-004)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => makeIdentity("", "org_test") } }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("throws when orgId is missing (SEC-004)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => makeIdentity("user_test") } }),
    ).rejects.toThrow("Unauthenticated or no organisation");
  });

  it("throws when orgId is empty string (SEC-004)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => makeIdentity("user_test", "") } }),
    ).rejects.toThrow("Unauthenticated or no organisation");
  });

  it("uses explicit dev bypass when HHB_DEV_BYPASS=1 on local backend", async () => {
    process.env.HHB_DEV_BYPASS = "1";
    process.env.HHB_DEV_BYPASS_USER_ID = "dev-user";
    process.env.HHB_DEV_BYPASS_ORG_ID = "dev-org";
    process.env.CONVEX_CLOUD_URL = "http://127.0.0.1:3210";
    const { requireAuthenticatedOrg, requireAuthenticatedUser } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }),
    ).resolves.toEqual({ userId: "dev-user", orgId: "dev-org" });
    await expect(
      requireAuthenticatedUser({ auth: { getUserIdentity: async () => null } }),
    ).resolves.toEqual({ userId: "dev-user" });
    delete process.env.CONVEX_CLOUD_URL;
  });

  it("bypass param short-circuits to dev identity when env + local backend", async () => {
    process.env.HHB_DEV_BYPASS = "1";
    process.env.CONVEX_CLOUD_URL = "http://localhost:3210";
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }, true),
    ).resolves.toEqual({ userId: "dev-user", orgId: "dev-org" });
    delete process.env.CONVEX_CLOUD_URL;
  });

  it("bypass param is rejected on cloud backend even with env var set", async () => {
    process.env.HHB_DEV_BYPASS = "1";
    process.env.CONVEX_CLOUD_URL = "https://example.convex.cloud";
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    await expect(
      requireAuthenticatedOrg({ auth: { getUserIdentity: async () => null } }, true),
    ).rejects.toThrow("Unauthenticated");
    delete process.env.CONVEX_CLOUD_URL;
  });
});
