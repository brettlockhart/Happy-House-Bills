import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { requireAuthenticatedOrg, requireAuthenticatedOrgFor, requireAuthenticatedUser } from "../../convex/auth";

type Row = Record<string, unknown>;

function makeMembershipDb(tables: { memberships?: Row[]; userProfiles?: Row[] }) {
  const query = (table: string) => {
    const initial = table === "memberships"
      ? tables.memberships ?? []
      : table === "userProfiles"
        ? tables.userProfiles ?? []
        : [];

    const build = (rows: Row[]) => {
      const chain = {
        withIndex: (
          _name: string,
          cb?: (q: { eq: (left: unknown, right: unknown) => unknown }) => unknown,
        ) => {
          const conditions: Array<{ field: string; value: unknown }> = [];
          const q = {
            eq: (left: unknown, right: unknown) => {
              if (typeof left === "string") {
                conditions.push({ field: left, value: right });
                return q;
              }
              return { op: "eq", left, right };
            },
          };
          if (cb) cb(q);
          return build(rows.filter((row) =>
            conditions.every((condition) => row[condition.field] === condition.value),
          ));
        },
        filter: (predicate: (helpers: {
          field: (name: string) => { __field: string };
          eq: (left: unknown, right: unknown) => { op: "eq"; left: unknown; right: unknown };
        }) => { op: "eq"; left: unknown; right: unknown }) => {
          const expression = predicate({
            field: (name) => ({ __field: name }),
            eq: (left, right) => ({ op: "eq", left, right }),
          });
          const resolve = (value: unknown, row: Row) =>
            value && typeof value === "object" && "__field" in value
              ? row[(value as { __field: string }).__field]
              : value;
          return build(rows.filter((row) => resolve(expression.left, row) === resolve(expression.right, row)));
        },
        first: () => Promise.resolve(rows[0] ?? null),
        collect: () => Promise.resolve(rows.slice()),
      };
      return chain;
    };
    return build(initial);
  };
  return { query } as never;
}

function makeCtx(options: {
  user?: { _id: string; email: string; name: string; emailVerified: boolean } | null;
  memberships?: Row[];
  userProfiles?: Row[];
  profile?: Record<string, unknown> | null;
  identity?: { subject: string; issuer?: string; tokenIdentifier?: string } | null;
}) {
  const user = options.user === undefined
    ? { _id: "invitee_1", email: "invitee@example.com", name: "Invitee", emailVerified: true }
    : options.user;
  const identity = options.identity === undefined
    ? { subject: user?._id ?? "invitee_1" }
    : options.identity;
  return {
    auth: { getUserIdentity: async () => identity },
    runQuery: vi.fn(async (ref: unknown, args: { model?: string; where?: Array<{ field: string; value: unknown }>; userId?: string }) => {
      if (args?.model === "user") {
        if (!user) return null;
        const where = args.where ?? [];
        return where.every((clause) => user[clause.field as keyof typeof user] === clause.value)
          ? user
          : null;
      }
      if (args && "userId" in args && !("model" in args)) {
        if (options.profile !== undefined) return options.profile;
        return (options.userProfiles ?? []).find((profile) => profile.userId === args.userId) ?? null;
      }
      return null;
    }),
    db: makeMembershipDb({
      memberships: options.memberships,
      userProfiles: options.userProfiles,
    }),
  };
}

describe("invitee membership resolution", () => {
  it("resolves the inviter's org for an invited Better Auth member", async () => {
    const ctx = makeCtx({
      memberships: [
        {
          _id: "m1",
          orgId: "inviter_org",
          userId: "invitee_1",
          role: "member",
          status: "active",
          createdAt: 10,
        },
      ],
    });
    await expect(requireAuthenticatedOrg(ctx)).resolves.toEqual({
      userId: "invitee_1",
      orgId: "inviter_org",
    });
  });

  it("picks the earliest active membership when a user has several", async () => {
    const ctx = makeCtx({
      memberships: [
        { _id: "m2", orgId: "later_org", userId: "invitee_1", role: "member", status: "active", createdAt: 20 },
        { _id: "m1", orgId: "inviter_org", userId: "invitee_1", role: "admin", status: "active", createdAt: 10 },
      ],
    });
    const result = await requireAuthenticatedOrg(ctx);
    expect(result.orgId).toBe("inviter_org");
  });

  it("ignores inactive or soft-deleted memberships", async () => {
    const ctx = makeCtx({
      memberships: [
        { _id: "m1", orgId: "old_org", userId: "invitee_1", role: "member", status: "removed", createdAt: 1 },
        { _id: "m2", orgId: "deleted_org", userId: "invitee_1", role: "member", status: "active", createdAt: 2, deletedAt: 50 },
      ],
    });
    await expect(requireAuthenticatedOrg(ctx)).rejects.toThrow("Membership not active");
  });

  it("allows the invited member to access the inviter's org but not another org", async () => {
    const ctx = makeCtx({
      memberships: [
        { _id: "m1", orgId: "inviter_org", userId: "invitee_1", role: "member", status: "active", createdAt: 10 },
      ],
    });
    await expect(requireAuthenticatedOrgFor(ctx, "inviter_org")).resolves.toEqual({
      userId: "invitee_1",
      orgId: "inviter_org",
    });
    await expect(requireAuthenticatedOrgFor(ctx, "other_org")).rejects.toThrow(
      "Membership not active for this organisation",
    );
  });
});

describe("Better Auth verification and status enforcement", () => {
  it("rejects unverified Better Auth users for protected access", async () => {
    const ctx = makeCtx({
      user: { _id: "invitee_1", email: "invitee@example.com", name: "Invitee", emailVerified: false },
      memberships: [
        { _id: "m1", orgId: "inviter_org", userId: "invitee_1", role: "member", status: "active", createdAt: 10 },
      ],
    });
    await expect(requireAuthenticatedUser(ctx as never)).rejects.toThrow(
      "Please verify your email address",
    );
    await expect(requireAuthenticatedOrg(ctx)).rejects.toThrow(
      "Please verify your email address",
    );
    await expect(requireAuthenticatedOrgFor(ctx, "inviter_org")).rejects.toThrow(
      "Please verify your email address",
    );
  });

  it("rejects disabled Better Auth users", async () => {
    const ctx = makeCtx({
      memberships: [
        { _id: "m1", orgId: "inviter_org", userId: "invitee_1", role: "member", status: "active", createdAt: 10 },
      ],
      userProfiles: [
        { _id: "p1", userId: "invitee_1", email: "invitee@example.com", status: "disabled", createdAt: 1, updatedAt: 1 },
      ],
    });
    await expect(requireAuthenticatedUser(ctx as never)).rejects.toThrow(
      "Account is disabled or archived",
    );
  });

  it("allows verified active Better Auth users", async () => {
    const ctx = makeCtx({
      memberships: [
        { _id: "m1", orgId: "inviter_org", userId: "invitee_1", role: "member", status: "active", createdAt: 10 },
      ],
    });
    await expect(requireAuthenticatedUser(ctx as never)).resolves.toEqual({ userId: "invitee_1" });
  });

  it("fails closed when a provider-issued identity has no Better Auth or legacy user", async () => {
    const ctx = makeCtx({
      user: null,
      identity: {
        subject: "deleted_user",
        issuer: "https://marvelous-sparrow-497.convex.site",
        tokenIdentifier: "https://marvelous-sparrow-497.convex.site|deleted_user",
      },
      memberships: [
        { _id: "m1", orgId: "inviter_org", userId: "deleted_user", role: "member", status: "active", createdAt: 10 },
      ],
    });
    await expect(requireAuthenticatedUser(ctx as never)).rejects.toThrow(
      "Authenticated account could not be verified",
    );
  });

  it("enforces disabled status in action contexts via the profile query", async () => {
    const ctx = makeCtx({
      userProfiles: [
        { _id: "p1", userId: "invitee_1", email: "invitee@example.com", status: "disabled", createdAt: 1, updatedAt: 1 },
      ],
    });
    const actionCtx = {
      auth: ctx.auth,
      runQuery: ctx.runQuery,
      profile: { _id: "p1", userId: "invitee_1", email: "invitee@example.com", status: "disabled", createdAt: 1, updatedAt: 1 },
    };
    await expect(requireAuthenticatedUser(actionCtx as never)).rejects.toThrow(
      "Account is disabled or archived",
    );
  });
});

describe("dedicated app admin separation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("blocks app admin accounts from household authentication helpers", async () => {
    const { requireAuthenticatedUser } = await import("../../convex/auth");
    const user = { _id: "admin_1", email: "admin@example.com", name: "Admin", emailVerified: true };
    const ctx = {
      auth: { getUserIdentity: async () => ({ subject: "admin_1" }) },
      runQuery: vi.fn(async (_ref: unknown, args: { model?: string }) => {
        if (args?.model === "user") return user;
        return null;
      }),
      db: {
        query: () => ({
          withIndex: () => ({ first: async () => null, collect: async () => [] }),
        }),
      },
    };
    await expect(requireAuthenticatedUser(ctx as never)).rejects.toThrow(
      "App administrator accounts must use the admin console",
    );
  });
});
