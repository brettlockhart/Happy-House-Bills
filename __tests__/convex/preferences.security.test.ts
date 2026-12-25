import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  action: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
  query: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
  mutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
  internalAction: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
  internalMutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
  internalQuery: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
  internal: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({ ...config, handler: config.handler.bind(config) }),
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
    any: () => ({ _isValidator: true }),
    null: () => ({ _isValidator: true }),
  },
}));

const mockRequireAuthenticatedUser = vi.fn();
const mockRequireAuthenticatedOrgFor = vi.fn();

vi.mock("../../convex/auth", () => ({
  requireAuthenticatedUser: mockRequireAuthenticatedUser,
  requireAuthenticatedOrg: vi.fn(),
  requireAuthenticatedOrgFor: mockRequireAuthenticatedOrgFor,
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: { functions: { orgs: {} } },
}));

vi.mock("../../convex/betterAuth", () => ({
  authComponent: { getAnyUserById: vi.fn().mockResolvedValue(null) },
}));

vi.mock("../../convex/functions/email", () => ({ renderInviteEmail: vi.fn(), checkSensitiveOpRateLimit: vi.fn() }));
vi.mock("../../convex/functions/clerk", () => ({ clerkRequest: vi.fn(), isClerkConfigured: vi.fn() }));
vi.mock("../../convex/functions/shared_constants", () => ({ ROLES: { ADMIN: "admin", MEMBER: "member", VIEWER: "viewer" }, INVITE_TOKEN_TTL_MS: 604800000, RETENTION_DAYS: 90, checkPermission: vi.fn() }));
vi.mock("../../convex/functions/permissions", () => ({ assertOrgAdminAccess: vi.fn() }));
vi.mock("../../convex/functions/categories", () => ({ seedDefaultCategories: vi.fn() }));
vi.mock("../../convex/functions/directory", () => ({ displayNameForUserId: vi.fn() }));

const { getMyMembershipPreferences, updateMyMembershipPreferences, getMyPreferenceDefaults, updateMyPreferenceDefaults, seedMembershipPreferences } = await import("../../convex/functions/orgs");

const CALLER_USER = "user-caller-1";
const CALLER_ORG = "org-doc-1";

function makeCtx(membership: unknown, user: unknown) {
  const patch = vi.fn().mockResolvedValue(undefined);
  const mockQ = { eq: vi.fn().mockReturnThis(), field: vi.fn().mockReturnThis() };
  return {
    db: {
      patch,
      get: vi.fn().mockResolvedValue(user),
      query: vi.fn().mockImplementation((table: string) => {
        if (table === "memberships") {
          return {
            withIndex: vi.fn().mockImplementation((_name: string, cb: (q: typeof mockQ) => unknown) => {
              cb(mockQ);
              return { first: vi.fn().mockResolvedValue(membership) };
            }),
          };
        }
        return {
          withIndex: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
          filter: vi.fn().mockReturnValue({ first: vi.fn().mockResolvedValue(null) }),
        };
      }),
    },
    auth: { getUserIdentity: vi.fn().mockResolvedValue({ subject: CALLER_USER }) },
  };
}

describe("D30 Security: Per-membership preferences — no cross-account leakage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockRequireAuthenticatedUser.mockResolvedValue({ userId: CALLER_USER });
    mockRequireAuthenticatedOrgFor.mockResolvedValue({ userId: CALLER_USER, orgId: CALLER_ORG });
  });

  it("REQUIRES caller-own-row-only for getMyMembershipPreferences — returns only the caller's membership preferences, never another member's (SEC-1)", async () => {
    const callerPrefs = { dateFormat: "dd/mm/yyyy", autoCategorise: true };
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: callerPrefs, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    const result = await getMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(result).toEqual(callerPrefs);
    expect(mockRequireAuthenticatedOrgFor).toHaveBeenCalledWith(ctx, CALLER_ORG, undefined);
  });

  it("REQUIRES active-org resolution — requireAuthenticatedOrgFor verifies membership against the resolved org, not the user's own household (SEC-2)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: null, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    await getMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(mockRequireAuthenticatedOrgFor).toHaveBeenCalledWith(ctx, CALLER_ORG, undefined);
  });

  it("REQUIRES membership-ownership — throws when no membership found for the resolved org (SEC-2)", async () => {
    mockRequireAuthenticatedOrgFor.mockRejectedValue(new Error("Membership not active for this organisation"));
    const ctx = makeCtx(null, null);

    await expect(getMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG }))
      .rejects.toThrow("Membership not active for this organisation");
  });

  it("REQUIRES caller-own-row patch — updateMyMembershipPreferences patches only the caller's own membership _id (SEC-3)", async () => {
    const callerMembership = { _id: "membership-id-own", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: { dateFormat: "dd/mm/yyyy" }, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    await updateMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG, autoCategorise: false });

    expect(ctx.db.patch).toHaveBeenCalledWith("membership-id-own", expect.objectContaining({
      preferences: expect.objectContaining({ autoCategorise: false }),
    }));
  });

  it("REQUIRES user-scoped defaults — getMyPreferenceDefaults reads only the caller's authUsers row (SEC-4)", async () => {
    const callerUser = { _id: CALLER_USER, preferenceDefaults: { dateFormat: "mm/dd/yyyy", autoCategorise: true } };
    const ctx = makeCtx(null, callerUser);

    const result = await getMyPreferenceDefaults.handler(ctx, {});

    expect(result).toEqual({ dateFormat: "mm/dd/yyyy", autoCategorise: true });
    expect(mockRequireAuthenticatedUser).toHaveBeenCalledWith(ctx);
  });

  it("REQUIRES user-scoped defaults — updateMyPreferenceDefaults patches only the caller's authUsers row (SEC-4)", async () => {
    const callerUser = { _id: CALLER_USER, preferenceDefaults: { dateFormat: "dd mmm yyyy", autoCategorise: true } };
    const ctx = makeCtx(null, callerUser);

    await updateMyPreferenceDefaults.handler(ctx, { dateFormat: "yyyy-mm-dd" });

    expect(ctx.db.patch).toHaveBeenCalledWith(CALLER_USER, expect.objectContaining({
      preferenceDefaults: expect.objectContaining({ dateFormat: "yyyy-mm-dd", autoCategorise: true }),
    }));
  });

  it("REQUIRES field-explicit whitelist — seedMembershipPreferences copies only { dateFormat, autoCategorise }, no orgId/orgName/invitedBy/updatedAt embedded (SEC-5)", async () => {
    const callerUser = { _id: CALLER_USER, preferenceDefaults: { dateFormat: "dd.mm.yyyy", autoCategorise: false } };
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: null, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, callerUser);

    const result = await seedMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(result).toEqual({ seeded: true });
    expect(ctx.db.patch).toHaveBeenCalledWith("m1", expect.objectContaining({
      preferences: { dateFormat: "dd.mm.yyyy", autoCategorise: false },
    }));
    const patchedPrefs = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls[0][1].preferences;
    expect(patchedPrefs).not.toHaveProperty("orgId");
    expect(patchedPrefs).not.toHaveProperty("orgName");
    expect(patchedPrefs).not.toHaveProperty("invitedBy");
    expect(Object.keys(patchedPrefs).sort()).toEqual(["autoCategorise", "dateFormat"]);
  });

  it("REQUIRES no-live-link — updateMyMembershipPreferences does not call getMyPreferenceDefaults or updateMyPreferenceDefaults (SEC-8)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: {}, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    await updateMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG, dateFormat: "dd/mm/yyyy" });

    expect(mockRequireAuthenticatedUser).not.toHaveBeenCalled();
    const patchCall = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(patchCall[0]).toBe("m1");
  });

  it("REQUIRES no-enumeration — getMyMembershipPreferences returns a single preference object or null, never an array of all members (SEC-6)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: { dateFormat: "dd mmm yyyy" }, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    const result = await getMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(Array.isArray(result)).toBe(false);
  });

  it("REQUIRES receipt-retention boundary — preferences object contains only dateFormat and autoCategorise keys (SEC-9)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: {}, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    await updateMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG, dateFormat: "dd/mm/yyyy", autoCategorise: true });

    const patchedPrefs = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls[0][1].preferences;
    expect(Object.keys(patchedPrefs).sort()).toEqual(["autoCategorise", "dateFormat"]);
  });

  it("REQUIRES no-cross-account-write — seedMembershipPreferences does not seed when membership already has preferences (SEC-8)", async () => {
    const callerUser = { _id: CALLER_USER, preferenceDefaults: { dateFormat: "dd.mm.yyyy" } };
    const existingMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: { dateFormat: "yyyy-mm-dd" }, deletedAt: undefined };
    const ctx = makeCtx(existingMembership, callerUser);

    const result = await seedMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(result).toEqual({ seeded: false });
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("REQUIRES non-distinguishing defaults — returns null when user has no preferenceDefaults, so existence is not a multi-account signal (SEC-7)", async () => {
    const userNoDefaults = { _id: CALLER_USER, preferenceDefaults: null };
    const ctx = makeCtx(null, userNoDefaults);

    const result = await getMyPreferenceDefaults.handler(ctx, {});

    expect(result).toBeNull();
  });

  it("REQUIRES reject-if-absent — getMyPreferenceDefaults returns null when authUsers row is missing (SEC-4, SEC-7)", async () => {
    const ctx = makeCtx(null, null);

    const result = await getMyPreferenceDefaults.handler(ctx, {});

    expect(result).toBeNull();
  });

  it("REQUIRES reject-if-absent — updateMyPreferenceDefaults throws when authUsers row is missing (SEC-4)", async () => {
    const ctx = makeCtx(null, null);

    await expect(updateMyPreferenceDefaults.handler(ctx, { dateFormat: "dd/mm/yyyy" }))
      .rejects.toThrow("User not found");
  });

  it("REQUIRES no-defaults no-seed — seedMembershipPreferences returns { seeded: false } when user has no preferenceDefaults (SEC-7, SEC-8)", async () => {
    const userNoDefaults = { _id: CALLER_USER, preferenceDefaults: null };
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: null, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, userNoDefaults);

    const result = await seedMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(result).toEqual({ seeded: false });
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("REQUIRES no-defaults no-seed — seedMembershipPreferences returns { seeded: false } when user is missing (SEC-7)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: null, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    const result = await seedMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(result).toEqual({ seeded: false });
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("REQUIRES defense-in-depth — getMyMembershipPreferences returns null when membership lookup returns null after auth (SEC-1)", async () => {
    const ctx = makeCtx(null, null);

    const result = await getMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG });

    expect(result).toBeNull();
  });

  it("REQUIRES server-side dateFormat validation — rejects invalid format strings (#3)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: {}, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    await expect(updateMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG, dateFormat: "<script>alert(1)</script>" }))
      .rejects.toThrow("Invalid date format");
  });

  it("REQUIRES clearing support — passing null for dateFormat removes the key (#8)", async () => {
    const callerMembership = { _id: "m1", orgId: CALLER_ORG, userId: CALLER_USER, status: "active", preferences: { dateFormat: "dd/mm/yyyy", autoCategorise: true }, deletedAt: undefined };
    const ctx = makeCtx(callerMembership, null);

    await updateMyMembershipPreferences.handler(ctx, { orgId: CALLER_ORG, dateFormat: null });

    const patchedPrefs = (ctx.db.patch as ReturnType<typeof vi.fn>).mock.calls[0][1].preferences;
    expect(patchedPrefs).not.toHaveProperty("dateFormat");
    expect(patchedPrefs).toHaveProperty("autoCategorise", true);
  });

  it("REQUIRES empty orgId short-circuit — getMyMembershipPreferences returns null without auth (#10)", async () => {
    const ctx = makeCtx(null, null);

    const result = await getMyMembershipPreferences.handler(ctx, { orgId: "" });

    expect(result).toBeNull();
    expect(mockRequireAuthenticatedOrgFor).not.toHaveBeenCalled();
  });
});