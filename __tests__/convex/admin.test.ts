import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const { getAuthMock, signUpEmailMock, sendVerificationEmailMock, requestPasswordResetMock } = vi.hoisted(() => {
  const signUpEmailMock = vi.fn();
  const sendVerificationEmailMock = vi.fn();
  const requestPasswordResetMock = vi.fn();
  const getAuthMock = vi.fn(async () => ({
    auth: { api: { signUpEmail: signUpEmailMock, sendVerificationEmail: sendVerificationEmailMock, requestPasswordReset: requestPasswordResetMock } },
    headers: new Headers(),
  }));
  return { getAuthMock, signUpEmailMock, sendVerificationEmailMock, requestPasswordResetMock };
});

vi.mock("../../convex/_generated/server", () => ({
  query: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  mutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  action: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalMutation: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalAction: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
  internalQuery: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
}));

vi.mock("../../convex/betterAuth", () => ({
  authComponent: { getAuth: getAuthMock },
  createAuth: vi.fn(() => ({})),
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: {
    admin: {
      getInternalProfile: "internal.admin.getInternalProfile",
      listInternalProfiles: "internal.admin.listInternalProfiles",
      recordAdminAuditInternal: "internal.admin.recordAdminAuditInternal",
      completeAdminAuditInternal: "internal.admin.completeAdminAuditInternal",
      consumeAdminEmailRateLimit: "internal.admin.consumeAdminEmailRateLimit",
      consumeAdminUsernameRateLimit: "internal.admin.consumeAdminUsernameRateLimit",
      findUserByEmailInternal: "internal.admin.findUserByEmailInternal",
      isUsernameTakenInternal: "internal.admin.isUsernameTakenInternal",
      finalizeBootstrapAdminInternal: "internal.admin.finalizeBootstrapAdminInternal",
    },
    functions: {
      adminNotifications: {
        sendAdminAlert: "internal.functions.adminNotifications.sendAdminAlert",
        sendAdminReport: "internal.functions.adminNotifications.sendAdminReport",
      },
    },
  },
  components: {
    betterAuth: {
      adapter: {
        findOne: "components.findOne",
        findMany: "components.findMany",
        updateOne: "components.updateOne",
        deleteOne: "components.deleteOne",
        deleteMany: "components.deleteMany",
      },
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
    boolean: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
  },
}));

type Row = Record<string, unknown>;

interface State {
  users: Row[];
  sessions: Row[];
  profiles: Row[];
  authUsers: Row[];
  authSessions: Row[];
  authSettings: Row[];
  authSecurityEvents: Row[];
  emailRateLimits: Row[];
  ocrQuotaOverrides: Row[];
  inviteManagement: Row[];
  expenses: Row[];
  receiptUploads: Row[];
  adminAuditLog: Row[];
  memberships: Row[];
  orgs: Row[];
}

interface FieldRef {
  __field: string;
}

type PredicateExpr =
  | { __op: "eq" | "gt"; left: unknown; right: unknown }
  | { __op: "and"; exprs: PredicateExpr[] };

function isFieldRef(value: unknown): value is FieldRef {
  return Boolean(value) && typeof value === "object" && "__field" in (value as Record<string, unknown>);
}

function resolveValue(value: unknown, row: Row): unknown {
  return isFieldRef(value) ? row[value.__field] : value;
}

function evalExpr(expr: PredicateExpr, row: Row): boolean {
  if (expr.__op === "and") return expr.exprs.every((inner) => evalExpr(inner, row));
  const left = resolveValue(expr.left, row);
  const right = resolveValue(expr.right, row);
  if (expr.__op === "gt") return typeof left === "number" && typeof right === "number" && left > right;
  return left === right;
}

function makeChain(rows: Row[]) {
  let current = rows.slice();

  const chain = {
    withIndex: (
      _name: string,
      cb?: (q: {
        eq: (left: unknown, right: unknown) => unknown;
        field: (name: string) => FieldRef;
      }) => unknown,
    ) => {
      const conditions: Array<{ field: string; value: unknown }> = [];
      const q = {
        field: (name: string): FieldRef => ({ __field: name }),
        eq: (left: unknown, right: unknown) => {
          if (typeof left === "string") {
            conditions.push({ field: left, value: right });
            return q;
          }
          return { __op: "eq", left, right } satisfies PredicateExpr;
        },
      };
      if (cb) cb(q);
      current = current.filter((row) =>
        conditions.every((condition) => row[condition.field] === condition.value),
      );
      return chain;
    },
    filter: (predicate: unknown) => {
      if (typeof predicate === "function") {
        const q = {
          field: (name: string): FieldRef => ({ __field: name }),
          eq: (left: unknown, right: unknown) => ({ __op: "eq", left, right }) satisfies PredicateExpr,
          gt: (left: unknown, right: unknown) => ({ __op: "gt", left, right }) satisfies PredicateExpr,
          and: (...exprs: PredicateExpr[]) => ({ __op: "and", exprs }) satisfies PredicateExpr,
        };
        const expression = (predicate as (helpers: typeof q) => unknown)(q);
        if (expression && typeof expression === "object" && "__op" in expression) {
          current = current.filter((row) => evalExpr(expression as PredicateExpr, row));
        }
      }
      return chain;
    },
    order: (direction: string) => {
      if (direction === "desc") current = current.slice().reverse();
      return chain;
    },
    collect: () => Promise.resolve(current.slice()),
    first: () => Promise.resolve(current[0] ?? null),
    take: (n: number) => Promise.resolve(current.slice(0, n)),
  };

  return chain;
}

function makeCtx(state: State, options?: { identity?: { subject: string; sessionId?: string; issuer?: string; tokenIdentifier?: string } | null }) {
  const identity = options?.identity !== undefined ? options.identity : {
    subject: "admin_1",
    sessionId: "admin_session_1",
  };
  const patches: Array<{ id: unknown; data: Record<string, unknown> }> = [];
  const inserts: Array<{ table: string; data: Record<string, unknown> }> = [];
  const deletes: unknown[] = [];
  const componentMutations: Array<{ ref: string; args: Record<string, unknown> }> = [];

  const tableRows = (table: string): Row[] => {
    switch (table) {
      case "userProfiles": return state.profiles;
      case "authUsers": return state.authUsers;
      case "authSessions": return state.authSessions;
      case "authSettings": return state.authSettings;
      case "authSecurityEvents": return state.authSecurityEvents;
      case "emailRateLimits": return state.emailRateLimits;
      case "ocrQuotaOverrides": return state.ocrQuotaOverrides;
      case "inviteManagement": return state.inviteManagement;
      case "expenses": return state.expenses;
      case "receiptUploads": return state.receiptUploads;
      case "adminAuditLog": return state.adminAuditLog;
      case "memberships": return state.memberships;
      case "orgs": return state.orgs;
      default: return [];
    }
  };

  const findRowById = (id: unknown): { row: Row | undefined; table: string | undefined } => {
    for (const table of [
      "userProfiles", "authUsers", "authSessions", "authSettings", "ocrQuotaOverrides",
      "inviteManagement", "emailRateLimits", "authSecurityEvents",
    ]) {
      const row = tableRows(table).find((item) => item._id === id);
      if (row) return { row, table };
    }
    return { row: undefined, table: undefined };
  };

  const runQuery = vi.fn(async (ref: unknown, args: Record<string, unknown>) => {
    if (ref === "components.findOne") {
      if (args.model === "session") {
        const where = (args.where ?? []) as Array<{ field: string; value: unknown }>;
        return state.sessions.find((session) =>
          where.every((clause) => session[clause.field] === clause.value),
        ) ?? null;
      }
      if (args.model === "user") {
        const where = (args.where ?? []) as Array<{ field: string; value: unknown }>;
        const match = state.users.find((user) =>
          where.every((clause) => {
            if (clause.field === "email") {
              return String(user.email).toLowerCase() === String(clause.value).toLowerCase();
            }
            return user[clause.field] === clause.value;
          }),
        );
        return match ?? null;
      }
      return null;
    }
    if (ref === "components.findMany") {
      const model = args.model;
      const where = (args.where as Array<{ field: string; value: unknown }> | undefined) ?? [];
      const source = model === "user" ? state.users : state.sessions;
      const page = source.filter((row) => where.every((clause) => row[clause.field] === clause.value));
      return { page, isDone: true, continueCursor: "" };
    }
    if (ref === "internal.admin.getInternalProfile") {
      return state.profiles.find((profile) => profile.userId === args.userId) ?? null;
    }
    if (ref === "internal.admin.findUserByEmailInternal") return null;
    if (ref === "internal.admin.isUsernameTakenInternal") return false;
    if (ref === "internal.admin.listInternalProfiles") return state.profiles.slice();
    return null;
  });

  const runMutation = vi.fn(async (ref: unknown, args: Record<string, unknown>) => {
    componentMutations.push({ ref: String(ref), args });
    if (ref === "internal.admin.recordAdminAuditInternal") {
      const id = `audit_${state.adminAuditLog.length + 1}`;
      state.adminAuditLog.push({ _id: id, ...args });
      return id;
    }
    if (ref === "internal.admin.finalizeBootstrapAdminInternal") {
      state.profiles.push({
        _id: `profile_${state.profiles.length + 1}`,
        userId: args.userId,
        email: args.email,
        role: "admin",
        status: "active",
        mustChangePassword: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      return {};
    }
    if (ref === "internal.admin.completeAdminAuditInternal") {
      const row = state.adminAuditLog.find((entry) => entry._id === args.auditId);
      if (row) {
        row.outcome = args.outcome;
        if (args.summary !== undefined) row.summary = args.summary;
        if (args.afterState !== undefined) row.afterState = args.afterState;
      }
      return {};
    }
    if (ref === "components.updateOne") {
      const input = args.input as {
        model: string;
        where: Array<{ field: string; value: unknown }>;
        update: Record<string, unknown>;
      };
      if (input.model === "user") {
        const target = state.users.find((user) =>
          input.where.every((clause) => user[clause.field] === clause.value),
        );
        if (target) Object.assign(target, input.update);
      }
      return {};
    }
    if (ref === "components.deleteOne") {
      const input = args.input as {
        model: string;
        where: Array<{ field: string; value: unknown }>;
      };
      if (input.model === "session") {
        const match = state.sessions.find((session) =>
          input.where.every((clause) => session[clause.field] === clause.value),
        );
        state.sessions = state.sessions.filter((session) =>
          !input.where.every((clause) => session[clause.field] === clause.value),
        );
        return match ?? null;
      }
      if (input.model === "user") {
        const match = state.users.find((user) =>
          input.where.every((clause) => user[clause.field] === clause.value),
        );
        state.users = state.users.filter((user) =>
          !input.where.every((clause) => user[clause.field] === clause.value),
        );
        return match ?? null;
      }
      return null;
    }
    if (ref === "components.deleteMany") {
      const input = args.input as {
        model: string;
        where: Array<{ field: string; value: unknown }>;
      };
      const paginationOpts = args.paginationOpts as { numItems?: number } | undefined;
      if (!paginationOpts || typeof paginationOpts.numItems !== "number") {
        throw new Error("deleteMany requires paginationOpts");
      }
      if (input.model === "session") {
        const before = state.sessions.length;
        state.sessions = state.sessions.filter(
          (session) => !input.where.every((clause) => session[clause.field] === clause.value),
        );
        return {
          count: before - state.sessions.length,
          isDone: true,
          continueCursor: "",
          ids: [],
        };
      }
      return { count: 0, isDone: true, continueCursor: "", ids: [] };
    }
    return {};
  });

  const db = {
    query: (table: string) => makeChain(tableRows(table)),
    get: async (id: unknown) => findRowById(id).row ?? null,
    patch: async (id: unknown, data: Record<string, unknown>) => {
      patches.push({ id, data });
      const found = findRowById(id);
      if (found.row) {
        for (const [key, value] of Object.entries(data)) {
          if (value === undefined) Reflect.deleteProperty(found.row, key);
          else found.row[key] = value;
        }
      }
    },
    insert: async (table: string, data: Record<string, unknown>) => {
      const id = `${table}_${inserts.length + 1}`;
      inserts.push({ table, data });
      tableRows(table).push({ _id: id, ...data });
      return id;
    },
    delete: async (id: unknown) => {
      deletes.push(id);
      const found = findRowById(id);
      if (found.table) {
        const rows = tableRows(found.table);
        const index = rows.findIndex((row) => row._id === id);
        if (index >= 0) rows.splice(index, 1);
      }
    },
    normalizeId: (table: string, value: string) =>
      table === "authSessions" && value.startsWith("legacy_session_") ? value : null,
  };

  return {
    auth: { getUserIdentity: async () => identity },
    runQuery,
    runMutation,
    db,
    _patches: patches,
    _inserts: inserts,
    _deletes: deletes,
    _componentMutations: componentMutations,
  };
}

function makeState(overrides: Partial<State> = {}): State {
  const now = Date.now();
  return {
    users: overrides.users ?? [
      { _id: "admin_1", email: "admin@example.com", name: "Admin User", emailVerified: true, twoFactorEnabled: true, createdAt: now - 1000 },
      { _id: "user_2", email: "person@example.com", name: "Sam Person", emailVerified: true, twoFactorEnabled: false, createdAt: now - 500 },
    ],
    sessions: overrides.sessions ?? [
      { _id: "sess_1", userId: "user_2", token: "abcdefghijklmnop", expiresAt: now + 60000, createdAt: now - 100 },
      { _id: "admin_session_1", userId: "admin_1", token: "admin-token-012345", expiresAt: now + 600000, createdAt: now - 1000 },
    ],
    profiles: overrides.profiles ?? [],
    authUsers: overrides.authUsers ?? [],
    authSessions: overrides.authSessions ?? [],
    authSettings: overrides.authSettings ?? [],
    authSecurityEvents: overrides.authSecurityEvents ?? [],
    emailRateLimits: overrides.emailRateLimits ?? [],
    ocrQuotaOverrides: overrides.ocrQuotaOverrides ?? [],
    inviteManagement: overrides.inviteManagement ?? [],
    expenses: overrides.expenses ?? [],
    receiptUploads: overrides.receiptUploads ?? [],
    adminAuditLog: overrides.adminAuditLog ?? [],
    memberships: overrides.memberships ?? [],
    orgs: overrides.orgs ?? [],
  };
}

async function loadAdmin() {
  return await import("../../convex/admin");
}

describe("admin authorization (Better Auth)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires a Better Auth identity", async () => {
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(makeState(), { identity: null });
    await expect(listUsers.handler(ctx as never, {})).rejects.toThrow(
      "Unauthorized — admin access required",
    );
  });

  it("denies non-admin users", async () => {
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(makeState(), { identity: { subject: "user_2" } });
    await expect(listUsers.handler(ctx as never, {})).rejects.toThrow(
      "Unauthorized — admin access required",
    );
  });

  it("ignores dev bypass even on a local backend", async () => {
    vi.stubEnv("HHB_DEV_BYPASS", "1");
    vi.stubEnv("HHB_DEV_BYPASS_ALLOW_CLOUD", "1");
    vi.stubEnv("CONVEX_CLOUD_URL", "http://127.0.0.1:3210");
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(makeState(), { identity: { subject: "user_2" } });
    await expect(listUsers.handler(ctx as never, {})).rejects.toThrow(
      "Unauthorized — admin access required",
    );
  });

  it("denies admins with unverified email", async () => {
    const state = makeState();
    state.users[0].emailVerified = false;
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(listUsers.handler(ctx as never, {})).rejects.toThrow(
      "Unauthorized — admin email must be verified",
    );
  });

  it("denies disabled admins", async () => {
    const state = makeState({
      profiles: [
        { _id: "profile_admin", userId: "admin_1", email: "admin@example.com", role: "admin", status: "disabled", createdAt: 1, updatedAt: 1 },
      ],
    });
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(listUsers.handler(ctx as never, {})).rejects.toThrow(
      "Unauthorized — admin account is disabled",
    );
  });

  it("allows a verified allowlisted admin and maps Better Auth users", async () => {
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(makeState());
    const result = await listUsers.handler(ctx as never, {}) as Array<Record<string, unknown>>;
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      _id: "admin_1",
      email: "admin@example.com",
      firstName: "Admin",
      lastName: "User",
      emailVerified: true,
      has2FA: true,
      isAdmin: true,
      userStatus: "active",
      subscriptionStatus: "none",
    });
    expect(result[1]).toMatchObject({ _id: "user_2", isAdmin: false });
  });

  it("allows a user with a Better Auth profile admin role", async () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    const state = makeState({
      profiles: [
        { _id: "profile_admin", userId: "admin_1", email: "admin@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
      ],
    });
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(state);
    const result = await listUsers.handler(ctx as never, {}) as Array<Record<string, unknown>>;
    expect(result[0].isAdmin).toBe(true);
  });
});

describe("admin Better Auth user and session management", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("lists masked Better Auth sessions and revokes one", async () => {
    const state = makeState();
    const { listSessions, deleteSession } = await loadAdmin();
    const ctx = makeCtx(state);
    const sessions = await listSessions.handler(ctx as never, {}) as Array<Record<string, unknown>>;
    expect(sessions[0]).toMatchObject({
      _id: "sess_1",
      userId: "user_2",
      token: "abcdefgh...",
      expired: false,
    });

    await deleteSession.handler(ctx as never, { sessionId: "sess_1" });
    expect(state.sessions.map((session) => session._id)).toEqual(["admin_session_1"]);
    expect(ctx._componentMutations).toContainEqual(
      expect.objectContaining({
        ref: "components.deleteOne",
        args: {
          input: {
            model: "session",
            where: [{ field: "_id", value: "sess_1" }],
          },
        },
      }),
    );
  });

  it("marks an email verified on the Better Auth user and legacy row", async () => {
    const state = makeState({
      users: [
        { _id: "admin_1", email: "admin@example.com", name: "Admin User", emailVerified: true, twoFactorEnabled: true, createdAt: 1 },
        { _id: "user_2", email: "person@example.com", name: "Sam Person", emailVerified: false, createdAt: 2 },
      ],
      authUsers: [
        { _id: "legacy_2", email: "person@example.com", emailVerified: false, createdAt: 1, updatedAt: 1 },
      ],
    });
    const { setUserEmailVerified } = await loadAdmin();
    const ctx = makeCtx(state);
    await setUserEmailVerified.handler(ctx as never, { userId: "user_2" });
    expect(state.users[1].emailVerified).toBe(true);
    expect(state.authUsers[0].emailVerified).toBe(true);
  });

  it("promotes and demotes users via userProfiles", async () => {
    const state = makeState();
    const { setUserAdmin } = await loadAdmin();
    const ctx = makeCtx(state);
    await setUserAdmin.handler(ctx as never, { userId: "user_2", isAdmin: true });
    expect(state.profiles[0]).toMatchObject({ userId: "user_2", role: "admin" });

    await setUserAdmin.handler(ctx as never, { userId: "user_2", isAdmin: false });
    expect(state.profiles[0]).toMatchObject({ role: "user" });
  });

  it("refuses to demote the last admin", async () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    const state = makeState({
      profiles: [
        { _id: "profile_admin", userId: "admin_1", email: "admin@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
      ],
    });
    const { setUserAdmin } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      setUserAdmin.handler(ctx as never, { userId: "admin_1", isAdmin: false }),
    ).rejects.toThrow("Cannot remove admin privileges from the last admin");
  });

  it("disables a user, revokes Better Auth sessions and re-enables them", async () => {
    const state = makeState();
    const { disableUser, reenableUser } = await loadAdmin();
    const ctx = makeCtx(state);

    await disableUser.handler(ctx as never, { userId: "user_2", reason: "Testing" });
    expect(state.profiles.find((profile) => profile.userId === "user_2")).toMatchObject({
      status: "disabled",
      disabledReason: "Testing",
      disabledBy: "admin_1",
    });
    expect(state.sessions.some((session) => session.userId === "user_2")).toBe(false);

    await reenableUser.handler(ctx as never, { userId: "user_2" });
    expect(state.profiles.find((profile) => profile.userId === "user_2")?.status).toBe("active");
    expect(state.profiles.find((profile) => profile.userId === "user_2")?.disabledReason).toBeUndefined();
  });

  it("deletes a Better Auth user, sessions and profile", async () => {
    const state = makeState({
      profiles: [
        { _id: "profile_user", userId: "user_2", email: "person@example.com", role: "user", status: "active", createdAt: 1, updatedAt: 1 },
      ],
    });
    const { deleteUser } = await loadAdmin();
    const ctx = makeCtx(state);
    await deleteUser.handler(ctx as never, { userId: "user_2" });
    expect(state.users.map((user) => user._id)).toEqual(["admin_1"]);
    expect(state.profiles).toHaveLength(0);
    expect(state.sessions.some((session) => session.userId === "user_2")).toBe(false);
  });

  it("refuses to delete the last admin", async () => {
    const { deleteUser } = await loadAdmin();
    const ctx = makeCtx(makeState());
    await expect(
      deleteUser.handler(ctx as never, { userId: "admin_1" }),
    ).rejects.toThrow("Cannot delete the last admin");
  });

  it("validates and stores subscription status on the profile", async () => {
    const state = makeState();
    const { updateSubscriptionStatus } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      updateSubscriptionStatus.handler(ctx as never, {
        userId: "user_2",
        subscriptionStatus: "not-real",
      }),
    ).rejects.toThrow("Invalid subscription status");
    const endsAt = Date.now() + 86400000;
    await updateSubscriptionStatus.handler(ctx as never, {
      userId: "user_2",
      subscriptionStatus: "active",
      subscriptionEndsAt: endsAt,
    });
    expect(state.profiles[0]).toMatchObject({
      userId: "user_2",
      subscriptionStatus: "active",
      subscriptionEndsAt: endsAt,
    });
  });
});

describe("admin settings, OCR and health", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("updates auth settings without persisting a session token and validates ranges", async () => {
    const state = makeState();
    const { updateAuthSettings, getAuthSettings } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      updateAuthSettings.handler(ctx as never, {
        minLength: 0,
        requireUppercase: true,
        requireLowercase: true,
        requireNumber: true,
        requireSymbol: false,
        minScore: 3,
        maxAttempts: 10,
        lockTimeMinutes: 15,
      }),
    ).rejects.toThrow("Minimum length must be a positive integer");
    await updateAuthSettings.handler(ctx as never, {
      minLength: 10,
      requireUppercase: true,
      requireLowercase: true,
      requireNumber: true,
      requireSymbol: false,
      minScore: 3,
      maxAttempts: 10,
      lockTimeMinutes: 15,
    });
    expect(state.authSettings[0].value).not.toHaveProperty("sessionToken");
    const settings = await getAuthSettings.handler(ctx as never, {}) as Record<string, unknown>;
    expect(settings.minLength).toBe(10);
  });

  it("reports OCR usage and abuse alerts from Better Auth users", async () => {
    const month = new Date();
    const date = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-15`;
    const state = makeState({
      emailRateLimits: [
        { _id: "limit_1", orgId: "org", userId: "user_2", date, count: 450 },
      ],
      ocrQuotaOverrides: [
        { _id: "override_1", orgId: "org", userId: "user_2", additionalScans: 100, createdAt: 1 },
      ],
    });
    const { getOcrUsage, getOcrAbuseAlerts } = await loadAdmin();
    const ctx = makeCtx(state);
    const usage = await getOcrUsage.handler(ctx as never, {}) as {
      usage: Array<{ userId: string; scansThisMonth: number; totalAllowed: number; nearLimit: boolean }>;
    };
    expect(usage.usage[0]).toMatchObject({
      userId: "user_2",
      scansThisMonth: 450,
      totalAllowed: 600,
      nearLimit: true,
    });
    const alerts = await getOcrAbuseAlerts.handler(ctx as never, {}) as Array<Record<string, unknown>>;
    expect(alerts).toEqual([{ userId: "user_2", scans: 450 }]);
  });

  it("returns system health metrics from Better Auth users and sessions", async () => {
    const state = makeState({
      profiles: [
        { _id: "profile_admin", userId: "admin_1", email: "admin@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
        { _id: "profile_user", userId: "user_2", email: "person@example.com", role: "user", status: "archived", createdAt: 1, updatedAt: 1 },
      ],
      expenses: [
        { _id: "exp_1", orgId: "org", deletedAt: undefined },
        { _id: "exp_2", orgId: "org", deletedAt: 123 },
      ],
      receiptUploads: [
        { _id: "upload_1", sizeBytes: 1000, deletingAt: undefined },
        { _id: "upload_2", sizeBytes: 500, deletingAt: 123 },
      ],
    });
    const { getSystemHealth } = await loadAdmin();
    const ctx = makeCtx(state);
    const health = await getSystemHealth.handler(ctx as never, {}) as {
      status: string;
      metrics: Record<string, unknown>;
    };
    expect(health.status).toBe("healthy");
    expect(health.metrics).toMatchObject({
      totalUsers: 2,
      activeUsers: 1,
      activeSessions: 2,
      expenseCount: 1,
      totalStorageBytes: 1000,
    });
  });
});

describe("admin.createUser action", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
    signUpEmailMock.mockResolvedValue({ user: { id: "user_new" } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates a test user through Better Auth signUpEmail for admins", async () => {
    const { createUser } = await loadAdmin();
    const state = makeState();
    const ctx = makeCtx(state);
    const actionCtx = {
      auth: ctx.auth,
      runQuery: ctx.runQuery,
      runMutation: ctx.runMutation,
    };
    const result = await createUser.handler(actionCtx as never, {
      email: "New.Person@Example.com",
      password: "StrongPass1!",
      name: "New Person",
    });
    expect(result).toEqual({
      success: true,
      userId: "user_new",
      email: "new.person@example.com",
    });
    expect(signUpEmailMock).toHaveBeenCalledWith({
      body: {
        email: "new.person@example.com",
        password: "StrongPass1!",
        name: "New Person",
      },
    });
    expect(getAuthMock).toHaveBeenCalled();
    expect(ctx.runQuery).toHaveBeenCalledWith(
      "internal.admin.getInternalProfile",
      { userId: "admin_1" },
    );
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "createUser",
      adminEmail: "admin@example.com",
      targetEmail: "new.person@example.com",
      outcome: "completed",
    });
  });

  it("validates input and denies non-admins", async () => {
    const { createUser } = await loadAdmin();
    const adminCtx = makeCtx(makeState());
    await expect(
      createUser.handler(adminCtx as never, {
        email: "not-an-email",
        password: "StrongPass1!",
        name: "Test",
      }),
    ).rejects.toThrow("Invalid email address");
    await expect(
      createUser.handler(adminCtx as never, {
        email: "new@example.com",
        password: "short",
        name: "Test",
      }),
    ).rejects.toThrow("Password must be at least 8 characters");

    const userCtx = makeCtx(makeState(), { identity: { subject: "user_2" } });
    await expect(
      createUser.handler(userCtx as never, {
        email: "new@example.com",
        password: "StrongPass1!",
        name: "Test",
      }),
    ).rejects.toThrow("Unauthorized — admin access required");
    expect(signUpEmailMock).not.toHaveBeenCalled();
  });
});

describe("admin 2FA, fresh sessions and audit trail", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("requires two-factor authentication for admin access", async () => {
    const state = makeState();
    state.users[0].twoFactorEnabled = false;
    const { listUsers } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(listUsers.handler(ctx as never, {})).rejects.toThrow(
      "two-factor authentication is required for admin access",
    );
  });

  it("requires a fresh session for destructive actions", async () => {
    const state = makeState();
    const adminSession = state.sessions.find((session) => session._id === "admin_session_1")!;
    adminSession.createdAt = Date.now() - 20 * 60 * 1000;
    const { deleteUser } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      deleteUser.handler(ctx as never, { userId: "user_2" }),
    ).rejects.toThrow("Recent re-authentication is required");

    const noSessionCtx = makeCtx(makeState(), { identity: { subject: "admin_1" } });
    await expect(
      deleteUser.handler(noSessionCtx as never, { userId: "user_2" }),
    ).rejects.toThrow("Admin session could not be verified");
  });

  it("allows destructive actions with a fresh session", async () => {
    const state = makeState();
    const { deleteUser } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      deleteUser.handler(ctx as never, { userId: "user_2" }),
    ).resolves.toEqual({ success: true });
  });

  it("records audit entries for mutations and exposes them through listAuditLog", async () => {
    const state = makeState();
    const { setUserAdmin, listAuditLog } = await loadAdmin();
    const ctx = makeCtx(state);
    await setUserAdmin.handler(ctx as never, { userId: "user_2", isAdmin: true });
    expect(state.adminAuditLog[0]).toMatchObject({
      adminUserId: "admin_1",
      adminEmail: "admin@example.com",
      action: "promoteAdmin",
      targetUserId: "user_2",
      targetEmail: "person@example.com",
      beforeState: JSON.stringify({ isAdmin: false }),
      afterState: JSON.stringify({ isAdmin: true }),
    });

    const entries = await listAuditLog.handler(ctx as never, { limit: 10 }) as Array<Record<string, unknown>>;
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "promoteAdmin",
      adminEmail: "admin@example.com",
      targetEmail: "person@example.com",
      summary: "Promoted person@example.com to app admin",
    });
  });

  it("filters audit entries by action", async () => {
    const state = makeState({
      adminAuditLog: [
        { _id: "audit_1", adminUserId: "admin_1", adminEmail: "admin@example.com", action: "promoteAdmin", summary: "Promoted", createdAt: 2 },
        { _id: "audit_2", adminUserId: "admin_1", adminEmail: "admin@example.com", action: "disableUser", summary: "Disabled", createdAt: 1 },
      ],
    });
    const { listAuditLog } = await loadAdmin();
    const ctx = makeCtx(state);
    const entries = await listAuditLog.handler(ctx as never, { action: "promoteAdmin" }) as Array<Record<string, unknown>>;
    expect(entries.map((entry) => entry._id)).toEqual(["audit_1"]);
  });

  it("reports the caller's admin and 2FA state through getAdminStatus", async () => {
    const state = makeState();
    state.users[0].twoFactorEnabled = false;
    const { getAdminStatus } = await loadAdmin();
    const adminStatus = await getAdminStatus.handler(makeCtx(state) as never, {}) as Record<string, unknown>;
    expect(adminStatus).toEqual({
      authenticated: true,
      isAdmin: true,
      email: "admin@example.com",
      emailVerified: true,
      twoFactorEnabled: false,
      twoFactorSetupRequired: true,
      username: null,
      usernameSetupRequired: true,
      passwordSetupRequired: false,
    });

    const nonAdmin = await getAdminStatus.handler(
      makeCtx(state, { identity: { subject: "user_2" } }) as never,
      {},
    ) as Record<string, unknown>;
    expect(nonAdmin.isAdmin).toBe(false);
    expect(nonAdmin.twoFactorSetupRequired).toBe(false);

    const anonymous = await getAdminStatus.handler(
      makeCtx(state, { identity: null }) as never,
      {},
    ) as Record<string, unknown>;
    expect(anonymous.authenticated).toBe(false);
  });
});

describe("admin Wave 1 tools", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
    vi.stubEnv("SITE_URL", "https://tallyduo.com");
    signUpEmailMock.mockResolvedValue({ user: { id: "user_new" } });
    sendVerificationEmailMock.mockResolvedValue({});
    requestPasswordResetMock.mockResolvedValue({});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports admin source (env, role, both)", async () => {
    const state = makeState({
      users: [
        { _id: "admin_1", email: "admin@example.com", name: "Env Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 1 },
        { _id: "admin_2", email: "role@example.com", name: "Role Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 2 },
        { _id: "admin_3", email: "both@example.com", name: "Both Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 3 },
      ],
      profiles: [
        { _id: "p2", userId: "admin_2", email: "role@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
        { _id: "p3", userId: "admin_3", email: "both@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
      ],
    });
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com,both@example.com");
    const { listUsers } = await loadAdmin();
    const rows = await listUsers.handler(makeCtx(state) as never, {}) as Array<Record<string, unknown>>;
    const byId = new Map(rows.map((row) => [row._id, row]));
    expect(byId.get("admin_1")?.adminSource).toBe("env");
    expect(byId.get("admin_2")?.adminSource).toBe("role");
    expect(byId.get("admin_3")?.adminSource).toBe("both");
  });

  it("resends verification email and sends password reset emails with audit entries", async () => {
    const state = makeState();
    state.users[1].emailVerified = false;
    const { resendVerificationEmail, sendPasswordResetEmail } = await loadAdmin();
    const ctx = makeCtx(state);
    const actionCtx = { auth: ctx.auth, runQuery: ctx.runQuery, runMutation: ctx.runMutation };

    await resendVerificationEmail.handler(actionCtx as never, { userId: "user_2" });
    expect(sendVerificationEmailMock).toHaveBeenCalledWith({
      body: { email: "person@example.com", callbackURL: "https://tallyduo.com/verify-email" },
    });
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "resendVerificationEmail",
      targetEmail: "person@example.com",
    });

    await sendPasswordResetEmail.handler(actionCtx as never, { userId: "user_2" });
    expect(requestPasswordResetMock).toHaveBeenCalledWith({
      body: { email: "person@example.com", redirectTo: "https://tallyduo.com/reset-password" },
    });
    expect(state.adminAuditLog[1]).toMatchObject({
      action: "sendPasswordResetEmail",
      targetEmail: "person@example.com",
    });
  });

  it("revokes all sessions for a user and audits it", async () => {
    const state = makeState();
    const { revokeAllUserSessions } = await loadAdmin();
    const ctx = makeCtx(state);
    const result = await revokeAllUserSessions.handler(ctx as never, { userId: "user_2" });
    expect(result).toEqual({ success: true, revoked: 1 });
    expect(state.sessions.some((session) => session.userId === "user_2")).toBe(false);
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "revokeAllUserSessions",
      beforeState: JSON.stringify({ sessionCount: 1 }),
      afterState: JSON.stringify({ revoked: 1 }),
    });
  });

  it("resets another user's 2FA, revokes their sessions and audits it", async () => {
    const state = makeState();
    state.users[1].twoFactorEnabled = true;
    const { resetUserTwoFactor } = await loadAdmin();
    const ctx = makeCtx(state);
    const result = await resetUserTwoFactor.handler(ctx as never, { userId: "user_2" });
    expect(result).toEqual({ success: true });
    expect(state.users[1].twoFactorEnabled).toBe(false);
    expect(state.sessions.some((session) => session.userId === "user_2")).toBe(false);
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "resetUserTwoFactor",
      targetUserId: "user_2",
    });
  });

  it("refuses self-reset of 2FA via admin console and when 2FA is off", async () => {
    const state = makeState();
    const { resetUserTwoFactor } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      resetUserTwoFactor.handler(ctx as never, { userId: "admin_1" }),
    ).rejects.toThrow("Use account settings");
    await expect(
      resetUserTwoFactor.handler(ctx as never, { userId: "user_2" }),
    ).rejects.toThrow("Two-factor authentication is not enabled");
  });

  it("revokes sessions for other admins but keeps the caller's session", async () => {
    const now = Date.now();
    const state = makeState({
      users: [
        { _id: "admin_1", email: "admin@example.com", name: "Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 1 },
        { _id: "admin_2", email: "other@example.com", name: "Other Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 2 },
        { _id: "user_2", email: "person@example.com", name: "Person", emailVerified: true, twoFactorEnabled: false, createdAt: 3 },
      ],
      profiles: [
        { _id: "p2", userId: "admin_2", email: "other@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
      ],
      sessions: [
        { _id: "admin_session_1", userId: "admin_1", token: "admin-token-012345", expiresAt: now + 600000, createdAt: now - 1000 },
        { _id: "other_admin_session", userId: "admin_2", token: "other-token-012345", expiresAt: now + 600000, createdAt: now - 1000 },
        { _id: "user_session", userId: "user_2", token: "user-token-012345", expiresAt: now + 600000, createdAt: now - 1000 },
      ],
    });
    const { revokeAllAdminSessions } = await loadAdmin();
    const ctx = makeCtx(state);
    const result = await revokeAllAdminSessions.handler(ctx as never, {});
    expect(result).toEqual({ success: true, revokedAdmins: 1 });
    expect(state.sessions.map((session) => session.userId).sort()).toEqual(["admin_1", "user_2"]);
    expect(state.adminAuditLog[0]).toMatchObject({ action: "revokeAllAdminSessions" });
  });

  it("returns a detailed support snapshot for a user", async () => {
    const state = makeState({
      memberships: [
        { _id: "m1", orgId: "household_1", userId: "user_2", role: "admin", status: "active", createdAt: 10, joinedAt: 10 },
      ],
      orgs: [
        { _id: "org_1", slug: "household_1", name: "Shared House" },
      ],
    });
    const { getUserDetail } = await loadAdmin();
    const detail = await getUserDetail.handler(makeCtx(state) as never, { userId: "user_2" }) as Record<string, unknown>;
    expect(detail).toMatchObject({
      user: { _id: "user_2", email: "person@example.com", twoFactorEnabled: false },
      memberships: [
        expect.objectContaining({ orgId: "household_1", orgName: "Shared House", role: "admin" }),
      ],
      ocr: { scansThisMonth: 0, additionalScans: 0, totalAllowed: 500 },
    });
  });
});

describe("admin notifications and report triggers", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("queues an admin alert when a high-impact admin action happens", async () => {
    const state = makeState();
    const ctx = makeCtx(state);
    const runAfter = vi.fn().mockResolvedValue(undefined);
    (ctx as unknown as { scheduler: { runAfter: typeof runAfter } }).scheduler = { runAfter };
    const { setUserAdmin } = await loadAdmin();
    await setUserAdmin.handler(ctx as never, { userId: "user_2", isAdmin: true });
    expect(runAfter).toHaveBeenCalledWith(
      0,
      "internal.functions.adminNotifications.sendAdminAlert",
      expect.objectContaining({
        type: "adminRoleChanged",
        subject: "Admin promoted",
        summary: expect.stringContaining("person@example.com"),
      }),
    );
  });

  it("sends the admin report on demand and records it in the audit log", async () => {
    const state = makeState();
    const ctx = makeCtx(state);
    const runAction = vi.fn().mockResolvedValue({ sent: 2 });
    const actionCtx = {
      auth: ctx.auth,
      runQuery: ctx.runQuery,
      runMutation: ctx.runMutation,
      runAction,
    };
    const { sendAdminReportNow } = await loadAdmin();
    const result = await sendAdminReportNow.handler(actionCtx as never, {});
    expect(result).toEqual({ success: true, sent: 2 });
    expect(runAction).toHaveBeenCalledWith(
      "internal.functions.adminNotifications.sendAdminReport",
      {},
    );
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "sendAdminReport",
      summary: "Sent admin report email to 2 recipient(s)",
    });
  });
});

describe("admin review fixes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects removing an env-managed admin through the API", async () => {
    const state = makeState({
      profiles: [
        { _id: "p1", userId: "admin_1", email: "admin@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
      ],
    });
    const { setUserAdmin } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      setUserAdmin.handler(ctx as never, { userId: "admin_1", isAdmin: false }),
    ).rejects.toThrow("managed by ADMIN_EMAILS");
  });

  it("does not count disabled admins as usable admins for the last-admin guard", async () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    const state = makeState({
      users: [
        { _id: "admin_1", email: "admin@example.com", name: "Active Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 1 },
        { _id: "admin_2", email: "disabled@example.com", name: "Disabled Admin", emailVerified: true, twoFactorEnabled: true, createdAt: 2 },
      ],
      profiles: [
        { _id: "p1", userId: "admin_1", email: "admin@example.com", role: "admin", status: "active", createdAt: 1, updatedAt: 1 },
        { _id: "p2", userId: "admin_2", email: "disabled@example.com", role: "admin", status: "disabled", createdAt: 1, updatedAt: 1 },
      ],
    });
    const { setUserAdmin } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      setUserAdmin.handler(ctx as never, { userId: "admin_1", isAdmin: false }),
    ).rejects.toThrow("last admin");
  });

  it("rejects stale or revoked sessions on admin queries", async () => {
    const state = makeState();
    const adminSession = state.sessions.find((session) => session._id === "admin_session_1")!;
    adminSession.expiresAt = Date.now() - 1;
    const { listUsers } = await loadAdmin();
    await expect(
      listUsers.handler(makeCtx(state) as never, {}),
    ).rejects.toThrow("Admin session is no longer valid");
  });
});

describe("admin action audit outcome", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
    signUpEmailMock.mockRejectedValue(new Error("provider down"));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("marks the pending audit row failed when createUser fails and surfaces the error", async () => {
    const state = makeState();
    const ctx = makeCtx(state);
    const actionCtx = { auth: ctx.auth, runQuery: ctx.runQuery, runMutation: ctx.runMutation };
    const { createUser } = await loadAdmin();
    await expect(
      createUser.handler(actionCtx as never, {
        email: "new@example.com",
        password: "StrongPass1!",
        name: "New Person",
      }),
    ).rejects.toThrow("provider down");
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "createUser",
      outcome: "failed",
    });
    expect(state.adminAuditLog[0].summary).toContain("Failed to create test user");
  });
});

describe("admin dedicated separation guard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("refuses to promote a user who still has an active household membership", async () => {
    const state = makeState({
      memberships: [
        { _id: "m1", orgId: "household_1", userId: "user_2", role: "member", status: "active", createdAt: 1 },
      ],
    });
    const { setUserAdmin } = await loadAdmin();
    const ctx = makeCtx(state);
    await expect(
      setUserAdmin.handler(ctx as never, { userId: "user_2", isAdmin: true }),
    ).rejects.toThrow("App administrators must be dedicated accounts with no household memberships");
  });
});

describe("terminal admin bootstrap", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("ADMIN_EMAILS", "");
    signUpEmailMock.mockResolvedValue({ user: { id: "user_new" } });
    requestPasswordResetMock.mockResolvedValue({});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("creates the admin identity, profile and audit entry without sending a setup email yet", async () => {
    const state = makeState();
    const ctx = makeCtx(state);
    const actionCtx = {
      auth: ctx.auth,
      runQuery: ctx.runQuery,
      runMutation: ctx.runMutation,
    };
    const { bootstrapAdmin } = await loadAdmin();
    const result = await bootstrapAdmin.handler(actionCtx as never, {
      email: "New.Admin@Example.com",
      username: "Ops7F3K9",
    });
    expect(result).toEqual({
      success: true,
      userId: "user_new",
      email: "new.admin@example.com",
      username: "ops7f3k9",
    });
    expect(signUpEmailMock).toHaveBeenCalledTimes(1);
    expect(requestPasswordResetMock).not.toHaveBeenCalled();
    expect(state.profiles[0]).toMatchObject({
      userId: "user_new",
      email: "new.admin@example.com",
      role: "admin",
      mustChangePassword: true,
    });
    expect(state.adminAuditLog[0]).toMatchObject({
      action: "bootstrapAdmin",
      targetEmail: "new.admin@example.com",
      outcome: "completed",
    });
  });

  it("rejects invalid usernames before creating an account", async () => {
    const ctx = makeCtx(makeState());
    const actionCtx = { auth: ctx.auth, runQuery: ctx.runQuery, runMutation: ctx.runMutation };
    const { bootstrapAdmin } = await loadAdmin();
    await expect(
      bootstrapAdmin.handler(actionCtx as never, {
        email: "new.admin@example.com",
        username: "bad name!",
      }),
    ).rejects.toThrow("Username must be 6-24 letters or numbers");
    expect(signUpEmailMock).not.toHaveBeenCalled();
  });

  it("clears the pending setup flag and verifies email once a password is set", async () => {
    const state = makeState({
      profiles: [
        { _id: "p1", userId: "admin_1", email: "admin@example.com", role: "admin", status: "active", mustChangePassword: true, createdAt: 1, updatedAt: 1 },
      ],
    });
    const ctx = makeCtx(state);
    const { completeAdminSetupInternal } = await loadAdmin();
    await completeAdminSetupInternal.handler(ctx as never, { userId: "admin_1" });
    expect(state.profiles[0].mustChangePassword).toBe(false);
    expect(state.users[0].emailVerified).toBe(true);
  });
});
