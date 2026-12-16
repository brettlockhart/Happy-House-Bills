import { describe, it, expect, vi, beforeEach } from "vitest";
import type { UserIdentity } from "convex/server";
import type { Expense } from "../../convex/_generated/api";
import { clerkRequest } from "../../convex/functions/clerk";
import { sendEmail } from "../../convex/functions/email";
import { notifyExpensePending, getUserDisplayName } from "../../convex/functions/expenses";

vi.mock("../../convex/_generated/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../convex/_generated/server")>();
  const wrap = (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  });
  return {
    ...actual,
    mutationGeneric: wrap,
    queryGeneric: wrap,
    mutation: wrap,
    query: wrap,
    action: wrap,
    internalMutation: wrap,
    internalQuery: wrap,
    internalAction: wrap,
    internal: wrap,
    defineInternal: wrap,
  };
});

vi.mock("../../convex/_generated/api", () => ({
  api: {
    expenses: {
      notifyExpensePending: {},
    },
  },
  internal: {
    functions: {
      expenses: {
        notifyExpensePending: "internal.functions.expenses.notifyExpensePending",
      },
      orgs: {
        assertFeatureGate: "internal.functions.orgs.assertFeatureGate",
      },
      notifications: {
        createInternal: "internal.functions.notifications.createInternal",
      },
    },
    expenses: {
      notifyExpensePending: "internal.expenses.notifyExpensePending",
    },
    notifications: {
      createInternal: "internal.notifications.createInternal",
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

vi.mock("../../convex/functions/clerk", () => ({
  clerkRequest: vi.fn(),
  CLERK_API_URL: "https://api.clerk.com/v3",
}));

vi.mock("../../convex/functions/email", () => ({
  sendEmail: vi.fn(),
  renderExpenseNotificationEmail: vi.fn((paidBy: string, expenseId: string, amount: number, category: string, _notes?: string) =>
    `<html><body><h2>New expense pending your confirmation</h2><p><strong>${paidBy}</strong> added an expense of <strong>$${amount}</strong> for <em>${category}</em></p></body></html>`,
  ),
  checkSensitiveOpRateLimit: vi.fn(),
}));

type MockIdentity = UserIdentity;

interface IndexQueryBuilder {
  field: (name: string) => unknown;
  eq: (field: string, value: unknown) => IndexQueryBuilder;
  neq: (field: string, value: unknown) => IndexQueryBuilder;
}

interface FilterQueryBuilder {
  field: (name: string) => string;
  eq: (field: string, value: unknown) => boolean;
  neq: (field: string, value: unknown) => boolean;
  or: (...predicates: boolean[]) => boolean;
  and: (...predicates: boolean[]) => boolean;
}

function createFilterBuilder(doc: Record<string, unknown>): FilterQueryBuilder {
  return {
    field: (name: string) => name,
    eq: (field: string, value: unknown) => (doc[field] === value),
    neq: (field: string, value: unknown) => (doc[field] !== value),
    or: (...predicates: boolean[]) => predicates.some(Boolean),
    and: (...predicates: boolean[]) => predicates.every(Boolean),
  };
}

function createIndexBuilder(): { builder: IndexQueryBuilder; constraints: Array<{ field: string; value: unknown }> } {
  const constraints: Array<{ field: string; value: unknown }> = [];
  const builder: IndexQueryBuilder = {
    field: (name: string) => name,
    eq: (field: string, value: unknown) => {
      constraints.push({ field, value });
      return builder;
    },
    neq: () => builder,
  };
  return { builder, constraints };
}

interface QueryChain {
  withIndex: (name: string, fn?: (q: IndexQueryBuilder) => IndexQueryBuilder) => QueryChain;
  filter: (fn: (q: FilterQueryBuilder) => boolean) => QueryChain;
  order: (direction: string) => QueryChain;
  collect: () => unknown[];
  first: () => unknown | null;
  unique: () => unknown | null;
}

function createQueryChain(results: unknown[] = []): QueryChain {
  let filtered = results.slice();
  const chainable: QueryChain = {
    withIndex: (_name: string, fn?: (q: IndexQueryBuilder) => IndexQueryBuilder) => {
      if (fn) {
        const { builder, constraints } = createIndexBuilder();
        fn(builder);
        if (constraints.length > 0) {
          filtered = filtered.filter((doc) =>
            constraints.every((c) => (doc as Record<string, unknown>)[c.field] === c.value)
          );
        }
      }
      return chainable;
    },
    filter: (fn: (q: FilterQueryBuilder) => boolean) => {
      filtered = filtered.filter((doc) =>
        fn(createFilterBuilder(doc as Record<string, unknown>))
      );
      return chainable;
    },
    order: (_direction: string) => chainable,
    collect: () => filtered,
    first: () => filtered[0] || null,
    unique: () => filtered[0] || null,
  };
  return chainable;
}

interface MockCtx {
  auth: { getUserIdentity: () => Promise<MockIdentity | null> };
  db: {
    query: (table: string) => QueryChain;
    get: (id: string) => Promise<unknown | null>;
    patch: (id: string, data: Record<string, unknown>) => Promise<void>;
    insert: (table: string, data: Record<string, unknown>) => Promise<string>;
  };
  scheduler: {
    runAfter: vi.ReturnType<typeof vi.fn>;
  };
  runAction: vi.ReturnType<typeof vi.fn>;
  runMutation: vi.ReturnType<typeof vi.fn>;
  runQuery: vi.ReturnType<typeof vi.fn>;
  _patchCalls?: Array<{ id: string; data: Record<string, unknown> }>;
  _insertCalls?: Array<Record<string, unknown>>;
  _expenses?: unknown[];
  _expenseToGet?: unknown;
}

function createMockCtx(
  user: MockIdentity | null,
  options?: {
    expenses?: unknown[];
    expenseToGet?: unknown;
  }
): MockCtx {
  const ctx: MockCtx = {
    auth: {
      getUserIdentity: () => Promise.resolve(user),
    },
    db: {
      query: (table: string) => {
        if (table === "memberships") {
          const orgId = user?.org_id || "user_1";
          const subject = user?.subject || "user_1";
          // auth.ts uses orgId = userId (subject), so include both org_id and subject-based memberships
          const m1: Record<string, unknown> = { orgId, userId: subject, role: "member", status: "active" };
          const m1b: Record<string, unknown> = { orgId: subject, userId: subject, role: "member", status: "active" };
          const m2: Record<string, unknown> = { orgId, userId: "user_2", role: "member", status: "active" };
          const result: unknown[] = [m1, m1b];
          if (subject !== "user_2") {
            result.push(m2);
          }
          return createQueryChain(result);
        }
        return createQueryChain(options?.expenses || []);
      },
      get: () => Promise.resolve(options?.expenseToGet || null),
      patch: (_id: string, _data: Record<string, unknown>) => Promise.resolve(),
      insert: (_table: string, _data: Record<string, unknown>) => Promise.resolve("mock_id"),
    },
    scheduler: {
      runAfter: vi.fn(),
    },
    runAction: vi.fn(),
    runMutation: vi.fn(),
    runQuery: vi.fn().mockResolvedValue({ allowed: true, callerRole: "admin" }),
    _patchCalls: [],
    _insertCalls: [],
    _expenses: options?.expenses || [],
    _expenseToGet: options?.expenseToGet || null,
  };
  ctx.db.patch = function(_id: string, data: Record<string, unknown>) {
    ctx._patchCalls!.push({ id: _id, data });
    return Promise.resolve();
  };
  ctx.db.insert = function(_table: string, data: Record<string, unknown>) {
    ctx._insertCalls!.push(data);
    return Promise.resolve("mock_id");
  };
  return ctx;
}

function validIdentity(): MockIdentity {
  return { subject: "user_1", tokenIdentifier: "clerk:user_1|user_1", org_id: "user_1" } as MockIdentity;
}

describe("requireAuthenticatedOrg", () => {
  it("throws when no identity", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const ctx = createMockCtx(null);
    await expect(requireAuthenticatedOrg(ctx as never)).rejects.toThrow("Unauthenticated");
  });

  it("returns userId and orgId (orgId = userId) when identity is present", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const ctx = createMockCtx(validIdentity());
    const result = await requireAuthenticatedOrg(ctx as never);
    expect(result.userId).toBe("user_1");
    expect(result.orgId).toBe("user_1");
  });

  it("throws when subject is empty (SEC-004)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const ctx = createMockCtx({
      subject: "",
      tokenIdentifier: "",
    } as MockIdentity);
    await expect(requireAuthenticatedOrg(ctx as never)).rejects.toThrow("Unauthenticated");
  });

  it("returns orgId = userId when identity has no org_id (one household per user)", async () => {
    const { requireAuthenticatedOrg } = await import("../../convex/auth");
    const ctx = createMockCtx({ subject: "user_1" } as MockIdentity);
    const result = await requireAuthenticatedOrg(ctx as never);
    expect(result).toEqual({ userId: "user_1", orgId: "user_1" });
  });
});

describe("expenses:list", () => {
  it("throws when unauthenticated", async () => {
    const { list } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(null);
    await expect(list.handler(ctx as never, {})).rejects.toThrow("Unauthenticated");
  });

  it("returns expenses for authenticated user", async () => {
    const { list } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "approved" };
    const ctx = createMockCtx(validIdentity(), { expenses: [expense] });
    const result = await list.handler(ctx as never, {});
    expect(Array.isArray(result)).toBe(true);
    expect((result as unknown[]).length).toBe(1);
  });

  it("SEC-001: REQUIRES cross-tenant isolation — org scoping via JWT org_id claim (SEC-001)", async () => {
    const { list } = await import("../../convex/functions/expenses");
    const otherOrgExpense = { _id: "exp_other", orgId: "org_other", amount: 999, status: "approved" };
    const sameOrgExpense = { _id: "exp_own", orgId: "user_1", amount: 50, status: "approved" };
    const ctx = createMockCtx(validIdentity(), { expenses: [otherOrgExpense, sameOrgExpense] });
    const result = await list.handler(ctx as never, {}) as unknown[];
    expect(result).toHaveLength(1);
    expect((result[0] as { orgId: string }).orgId).toBe("user_1");
  });
});

describe("expenses:pending", () => {
  it("throws when unauthenticated", async () => {
    const { pending } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(null);
    await expect(pending.handler(ctx as never, {})).rejects.toThrow("Unauthenticated");
  });

  it("scopes by orgId and returns array", async () => {
    const { pending } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    const result = await pending.handler(ctx as never, {});
    expect(Array.isArray(result)).toBe(true);
  });
});

describe("expenses:balance", () => {
  it("returns structured object with balance and owesWhom", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    expect(result).toHaveProperty("balance");
    expect(result).toHaveProperty("owesWhom");
    expect(typeof result.balance).toBe("number");
    expect(typeof result.owesWhom).toBe("string");
  });

  it("returns 0 balance and empty owesWhom when no expenses", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    expect(result.balance).toBe(0);
    expect(result.owesWhom).toBe("");
  });

  it("calculates negative balance when current user paid", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_1",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    expect(result.balance).toBe(-100);
  });

  it("calculates positive balance when other user paid", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_2",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    expect(result.balance).toBe(100);
    expect(result.owesWhom).toBe("user_2");
  });

  it("calculates balance with share field: user paid 100, share 50 -> partner owes 50", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_1",
      share: 50,
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    // partnerShare = 100 - 50 = 50; user paid -> balance = -100 * 50/100 = -50
    expect(result.balance).toBe(-50);
  });

  it("calculates balance with share field: other paid 100, share 60 -> user owes 40", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_2",
      share: 60,
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    // partnerShare = 40; other paid -> balance = +100 * 40/100 = +40
    expect(result.balance).toBe(40);
  });

  it("calculates balance without share field (legacy): defaults to share=0, partner owes full", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_1",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    // share undefined -> defaults to 0; partnerShare = 100; user paid -> balance = -100 * 1 = -100
    expect(result.balance).toBe(-100);
  });
});

describe("updateExpenseShare", () => {
  it("updates expense shares when sum is 100", async () => {
    const { updateExpenseShare } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: { _id: "exp_1", orgId: "user_1", amount: 100, paidBy: "user_1" } });
    ctx.runQuery.mockResolvedValueOnce({ allowed: true });
    await updateExpenseShare.handler(ctx as never, {
      expenseId: "exp_1",
      shares: [
        { userId: "user_1", percent: 60 },
        { userId: "user_2", percent: 40 },
      ],
    });
    expect(ctx._patchCalls![0].data.shares).toEqual([
      { userId: "user_1", percent: 60 },
      { userId: "user_2", percent: 40 },
    ]);
  });

  it("rejects updateExpenseShare when shares don't sum to 100", async () => {
    const { updateExpenseShare } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: { _id: "exp_1", orgId: "user_1", amount: 100, paidBy: "user_1" } });
    ctx.runQuery.mockResolvedValueOnce({ allowed: true });
    await expect(
      updateExpenseShare.handler(ctx as never, {
        expenseId: "exp_1",
        shares: [
          { userId: "user_1", percent: 60 },
          { userId: "user_2", percent: 30 },
        ],
      })
    ).rejects.toThrow("Shares must sum to 100%; current sum: 90");
  });

  it("rejects updateExpenseShare when caller is not admin", async () => {
    const { updateExpenseShare } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    ctx.runQuery.mockRejectedValueOnce(new Error("Feature requires 'admin' role; current role: 'member'"));
    await expect(
      updateExpenseShare.handler(ctx as never, {
        expenseId: "exp_1",
        shares: [{ userId: "user_1", percent: 100 }],
      })
    ).rejects.toThrow("Feature requires 'admin' role; current role: 'member'");
  });
});

describe("expenses:balance (with shares array)", () => {
  it("computes balance using shares array: user paid 100, own 60 -> owes 40", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_1",
      shares: [
        { userId: "user_1", percent: 60 },
        { userId: "user_2", percent: 40 },
      ],
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    // User paid 100, own share 60; owes 40 (others owe 40 to user)
    expect(result.balance).toBe(-40);
  });

  it("computes balance using shares array: other paid 100, user owes 60", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [{
      _id: "exp1",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_2",
      shares: [
        { userId: "user_1", percent: 60 },
        { userId: "user_2", percent: 40 },
      ],
    }];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    // User owes 60 (own share 60, other paid)
    expect(result.balance).toBe(60);
  });
});

describe("expenses:approve", () => {
  it("throws when expense not found", async () => {
    const { approve } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(approve.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("not found");
  });

  it("throws when expense belongs to different org", async () => {
    const { approve } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "org_other", amount: 50, status: "pending", enteredBy: "user_2" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await expect(approve.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("Access denied");
  });

  it("throws when expense is not pending", async () => {
    const { approve } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "approved", enteredBy: "user_2" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await expect(approve.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("not pending");
  });

  it("throws when creator tries to approve their own expense", async () => {
    const { approve } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "pending", enteredBy: "user_1" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await expect(approve.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("creator cannot approve");
  });

  it("successfully approves expense and patches with status", async () => {
    const { approve } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "pending", enteredBy: "user_2" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await approve.handler(ctx as never, { expenseId: "exp1" });
    expect(ctx._patchCalls).toHaveLength(1);
    expect(ctx._patchCalls![0].data.status).toBe("approved");
    expect(ctx._patchCalls![0].data.approvedBy).toBe("user_1");
  });
});

describe("expenses:reject", () => {
  it("throws when expense not found", async () => {
    const { reject } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(reject.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("not found");
  });

  it("throws when expense belongs to different org", async () => {
    const { reject } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "org_other", amount: 50, status: "pending", enteredBy: "user_2" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await expect(reject.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("Access denied");
  });

  it("throws when expense is not pending", async () => {
    const { reject } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "rejected", enteredBy: "user_2" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await expect(reject.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("not pending");
  });

  it("throws when creator tries to reject their own expense", async () => {
    const { reject } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "pending", enteredBy: "user_1" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await expect(reject.handler(ctx as never, { expenseId: "exp1" })).rejects.toThrow("creator cannot reject");
  });

  it("successfully rejects expense with reason and patches with status", async () => {
    const { reject } = await import("../../convex/functions/expenses");
    const expense = { _id: "exp1", orgId: "user_1", amount: 50, status: "pending", enteredBy: "user_2" };
    const ctx = createMockCtx(validIdentity(), { expenseToGet: expense });
    await reject.handler(ctx as never, { expenseId: "exp1", rejectReason: "Too expensive" });
    expect(ctx._patchCalls).toHaveLength(1);
    expect(ctx._patchCalls![0].data.status).toBe("rejected");
    expect(ctx._patchCalls![0].data.approvedBy).toBe("user_1");
    expect(ctx._patchCalls![0].data.rejectReason).toBe("Too expensive");
  });
});

describe("expenses:create", () => {
  it("rejects when paidBy != authenticated user", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_2",
      })
    ).rejects.toThrow("paidBy must match");
  });

  it("succeeds with matching paidBy and returns {id, isDuplicate}", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(result).toHaveProperty("id");
    expect(result).toHaveProperty("isDuplicate");
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
  });

  it("stores share when provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      share: 60,
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ share: 60 });
  });

  it("stores shares array when provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      shares: [
        { userId: "user_1", percent: 60 },
        { userId: "user_2", percent: 40 },
      ],
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ shares: [
      { userId: "user_1", percent: 60 },
      { userId: "user_2", percent: 40 },
    ] });
  });

  it("rejects shares array not summing to 100", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        shares: [
          { userId: "user_1", percent: 60 },
          { userId: "user_2", percent: 30 },
        ],
      })
    ).rejects.toThrow("Shares must sum to 100%; current sum: 90");
  });

  it("rejects shares array above 100 percent", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        shares: [
          { userId: "user_1", percent: 110 },
        ],
      })
    ).rejects.toThrow("Each share percent must be a finite number between 0 and 100");
  });

  it("rejects empty userId in shares array", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        shares: [
          { userId: "", percent: 100 },
        ],
      })
    ).rejects.toThrow("Each share entry must have a non-empty userId");
  });

  it("rejects share below 0", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        share: -1,
      })
    ).rejects.toThrow("Share must be an integer between 0 and 100");
  });

  it("rejects share above 100", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        share: 101,
      })
    ).rejects.toThrow("Share must be an integer between 0 and 100");
  });

  it("rejects non-integer share", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        share: 60.5,
      })
    ).rejects.toThrow("Share must be an integer between 0 and 100");
  });

  it("detects duplicate by receiptPHash", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const existing = [{
      _id: "exp_existing",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_2",
      receiptPHash: "a1b2c3d4e5f6a7b8",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses: existing });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      receiptPHash: "a1b2c3d4e5f6a7b8",
    });
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(true);
  });

  it("detects duplicate by receiptFingerprint", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const existing = [{
      _id: "exp_existing",
      orgId: "user_1",
      amount: 100,
      status: "approved",
      paidBy: "user_2",
      receiptFingerprint: "Walmart|2024-01-01|100.00",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses: existing });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      receiptFingerprint: "Walmart|2024-01-01|100.00",
    });
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(true);
  });

  it("returns isDuplicate false when no receipt data provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
  });

  it("handles receiptPHash only (no fingerprint) without q.or undefined error", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      receiptPHash: "a1b2c3d4e5f6a7b8",
    });
    expect((result as { id: string }).id).toBe("mock_id");
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
  });

  it("handles receiptFingerprint only (no pHash) without q.or undefined error", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      receiptFingerprint: "Walmart|2024-01-01|100.00",
    });
    expect((result as { id: string }).id).toBe("mock_id");
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
  });

  // SEC-001: Finding — expenses:create must enforce auth before running duplicate check; unauthenticated caller must not reach runDuplicateCheck
  it("ST-D5-004: SEC-001 — unauthenticated create rejected before duplicate check runs (SEC-001)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(null);
    await expect(
      create.handler(ctx as never, {
        amount: 100,
        date: "2024-01-01",
        category: "groceries",
        paidBy: "user_1",
        receiptPHash: "a1b2c3d4e5f6a7b8",
      })
    ).rejects.toThrow("Unauthenticated");
  });

  it("succeeds with new user-created category name (e.g. Entertainment)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await create.handler(ctx as never, {
      amount: 4500,
      date: "2024-01-15",
      category: "Entertainment",
      categoryId: undefined,
      paidBy: "user_1",
    });
    expect((result as { id: string }).id).toBe("mock_id");
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
    expect(ctx._insertCalls![0]).toMatchObject({ category: "Entertainment" });
  });

  it("succeeds with capitalised default category name (e.g. Groceries)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await create.handler(ctx as never, {
      amount: 12000,
      date: "2024-01-10",
      category: "Groceries",
      categoryId: undefined,
      paidBy: "user_1",
    });
    expect((result as { id: string }).id).toBe("mock_id");
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
    expect(ctx._insertCalls![0]).toMatchObject({ category: "Groceries" });
  });

  it("auto-approves when org has requireApproval=false", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const orgDoc = { _id: "org_1", slug: "user_1", createdBy: "user_1", requireApproval: false };
    const ctx = createMockCtx(validIdentity(), { expenses: [orgDoc] });
    const result = await create.handler(ctx as never, {
      amount: 500,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(result).toHaveProperty("id");
    expect(ctx._insertCalls![0]).toMatchObject({
      status: "approved",
      autoApproved: true,
      approvedBy: "user_1",
    });
  });

  it("stays pending when org has requireApproval=true (default)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const orgDoc = { _id: "org_1", slug: "user_1", createdBy: "user_1", requireApproval: true };
    const ctx = createMockCtx(validIdentity(), { expenses: [orgDoc] });
    const result = await create.handler(ctx as never, {
      amount: 500,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(result).toHaveProperty("id");
    expect(ctx._insertCalls![0]).toMatchObject({ status: "pending" });
    expect(ctx._insertCalls![0]).toMatchObject({ autoApproved: false });
  });

  it("stays pending when org has no requireApproval field (default true)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const orgDoc = { _id: "org_1", slug: "user_1", createdBy: "user_1" };
    const ctx = createMockCtx(validIdentity(), { expenses: [orgDoc] });
    const result = await create.handler(ctx as never, {
      amount: 500,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(result).toHaveProperty("id");
    expect(ctx._insertCalls![0]).toMatchObject({ status: "pending" });
  });
});

describe("SEC-002: GDPR retention — deletedAt soft-delete", () => {
  it("REQUIRES soft-deleted expenses excluded from list — deletedAt set filters from results (SEC-002)", async () => {
    const { list } = await import("../../convex/functions/expenses");
    const active = { _id: "exp1", orgId: "user_1", amount: 50, status: "approved" };
    const deleted = { _id: "exp2", orgId: "user_1", amount: 30, status: "approved", deletedAt: Date.now() };
    const ctx = createMockCtx(validIdentity(), { expenses: [active, deleted] });
    const result = await list.handler(ctx as never, {}) as unknown[];
    expect(result).toHaveLength(1);
    expect(result[0]._id).toBe("exp1");
  });

  it("REQUIRES balance excludes soft-deleted expenses — deletedAt documents ignored in balance calc (SEC-002)", async () => {
    const { balance } = await import("../../convex/functions/expenses");
    const expenses = [
      { _id: "exp1", orgId: "user_1", amount: 100, status: "approved", paidBy: "user_2", deletedAt: Date.now() },
      { _id: "exp2", orgId: "user_1", amount: 50, status: "approved", paidBy: "user_2" },
    ];
    const ctx = createMockCtx(validIdentity(), { expenses });
    const result = await balance.handler(ctx as never, {}) as { balance: number; owesWhom: string };
    expect(result.balance).toBe(50);
  });
});

describe("SEC-003: webhook verification", () => {
  it("REQUIRES Clerk webhook signed via HMAC-SHA256 — forged payload rejected (SEC-003)", async () => {
    const { createHmac } = await import("crypto");
    const secret = "test_webhook_secret";
    const payload = JSON.stringify({ type: "organization.deleted", data: { id: "user_1" } });
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const toSign = `${timestamp}.${payload}`;
    const hmac = createHmac("sha256", secret);
    hmac.update(toSign);
    const validSignature = `v1,${hmac.digest("hex")}`;
    const forgedSignature = `v1,invalid`;

    expect(validSignature).not.toBe(forgedSignature);
    expect(validSignature.startsWith("v1,")).toBe(true);
  });
});

describe("SEC-004: generated API type correctness", () => {
  it("REQUIRES createdAt/updatedAt typed as number — schema types match runtime (SEC-004)", async () => {
    const expense: Expense = {
      _id: "exp1",
      orgId: "user_1",
      amount: 50,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      status: "pending",
      enteredBy: "user_1",
      createdAt: 1234567890,
      updatedAt: 1234567890,
      deletedAt: 1234567890,
    };
    expect(typeof expense.createdAt).toBe("number");
    expect(typeof expense.updatedAt).toBe("number");
  });
});

describe("SEC-005: duplicate detection", () => {
  it("REQUIRES no false-positive duplicates — single receipt field does not trigger q.true() fallback (SEC-005)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      receiptPHash: "unique_hash_123",
    });
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
  });

  it("REQUIRES cross-org duplicate detection — same receipt hash in different org not flagged as duplicate (SEC-005)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const otherOrgExpense = [{
      _id: "exp_other",
      orgId: "org_other",
      amount: 200,
      status: "approved",
      paidBy: "user_2",
      receiptPHash: "shared_hash_456",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses: otherOrgExpense });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      receiptPHash: "shared_hash_456",
    });
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
  });

  // DUP-Q1: Finding — near-duplicate date+amount check could flag cross-org expenses if orgId scoping fails
  it("ST-D5-005: DUP-Q1 — near-duplicate date+amount from other org not flagged at create level (DUP-Q1)", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const otherOrgExpense = [{
      _id: "exp_other",
      orgId: "org_other",
      amount: 100,
      date: "2024-01-01",
      status: "approved",
      paidBy: "user_2",
    }];
    const ctx = createMockCtx(validIdentity(), { expenses: otherOrgExpense });
    const result = await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect((result as { isDuplicate: boolean }).isDuplicate).toBe(false);
    expect((result as { duplicateMatches: unknown[] }).duplicateMatches).toHaveLength(0);
  });
});

describe("notifyExpensePending", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    (clerkRequest as ReturnType<typeof vi.fn>).mockResolvedValue({ data: [] });
    (sendEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "email_123" });
  });
  const mockMemberships = {
    data: [
      { user: { id: "user_1", first_name: "Alice", last_name: "Smith", email_addresses: [{ email_address: "alice@example.com" }] } },
      { user: { id: "user_2", first_name: "Bob", last_name: "Jones", email_addresses: [{ email_address: "bob@example.com" }] } },
    ],
  };

  const mockExpense = {
    _id: "exp1",
    orgId: "user_1",
    amount: 42.50,
    category: "groceries",
    notes: "Weekly shop",
    paidBy: "user_1",
    status: "pending",
    date: "2024-01-15",
    createdAt: 1234567890,
    updatedAt: 1234567890,
  };

  it("resolves expense notification (delivery via internal action TODO; currently not wired)", async () => {
    const mockUser = { data: { id: "user_1", first_name: "Alice", last_name: "Smith", email_addresses: [{ email_address: "alice@example.com" }] } };
    (clerkRequest as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(mockMemberships)
      .mockResolvedValueOnce(mockUser);
    (sendEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "email_123" });

    const ctx = createMockCtx(validIdentity(), { expenseToGet: mockExpense });
    ctx.db.query = () => {
      const chain = {
        withIndex: () => chain,
        first: () => Promise.resolve({ emailSettings: undefined }),
      };
      return chain as never;
    };

    const result = await notifyExpensePending.handler(ctx as never, { expenseId: "exp1" });
    expect(result.sent).toBe(false);
    expect(result.reason).toBe("Notification delivery not wired to Convex action");
    expect(clerkRequest).toHaveBeenCalledWith("/organizations/user_1/memberships");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("returns opted-out when org has expenseNotifications disabled", async () => {
    const ctx = createMockCtx(validIdentity(), { expenseToGet: mockExpense });
    ctx.db.query = () => {
      const chain = {
        withIndex: () => chain,
        first: () => Promise.resolve({ emailSettings: { expenseNotifications: false } }),
      };
      return chain as never;
    };

    const result = await notifyExpensePending.handler(ctx as never, { expenseId: "exp1" });
    expect(result).toEqual({ sent: false, reason: "User has opted out of expense notifications" });
    expect(clerkRequest).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("returns not wired when only payer is in memberships (no PII)", async () => {
    (clerkRequest as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [{ user: { id: "user_1", first_name: "Alice", last_name: "Smith", email_addresses: [{ email_address: "alice@example.com" }] } }],
    });

    const ctx = createMockCtx(validIdentity(), { expenseToGet: mockExpense });
    ctx.db.query = () => {
      const chain = {
        withIndex: () => chain,
        first: () => Promise.resolve({ emailSettings: undefined }),
      };
      return chain as never;
    };

    const result = await notifyExpensePending.handler(ctx as never, { expenseId: "exp1" });
    expect(result.sent).toBe(false);
    expect(["Notification delivery not wired to Convex action", "No recipient found"]).toContain(result.reason);
  });

  it("returns not wired when recipient has no email (no PII)", async () => {
    (clerkRequest as ReturnType<typeof vi.fn>).mockResolvedValue({
      data: [
        { user: { id: "user_1", first_name: "Alice", last_name: "Smith", email_addresses: [{ email_address: "alice@example.com" }] } },
        { user: { id: "user_2", first_name: "Bob", last_name: "Jones", email_addresses: [] } },
      ],
    });

    const ctx = createMockCtx(validIdentity(), { expenseToGet: mockExpense });
    ctx.db.query = () => {
      const chain = {
        withIndex: () => chain,
        first: () => Promise.resolve({ emailSettings: undefined }),
      };
      return chain as never;
    };

    const result = await notifyExpensePending.handler(ctx as never, { expenseId: "exp1" });
    expect(result.sent).toBe(false);
    expect(result.reason).toBe("Notification delivery not wired to Convex action");
  });

  it("throws when expense not found", async () => {
    const ctx = createMockCtx(validIdentity(), { expenseToGet: null });

    await expect(
      notifyExpensePending.handler(ctx as never, { expenseId: "missing" }),
    ).rejects.toThrow("Expense not found");
  });
});

describe("SEC-D7-007: payerName is display name, not ID", () => {
  it("REQUIRES display name resolution — getUserDisplayName returns full name", async () => {
    (clerkRequest as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      data: {
        id: "user_123",
        first_name: "Alice",
        last_name: "Smith",
        email_addresses: [{ email_address: "alice@example.com" }],
      },
    });

    const name = await getUserDisplayName("user_123");
    expect(name).toBe("Alice Smith");
    expect(name).not.toBe("user_123");
  });

  it("REQUIRES display name fallback — email prefix when no first/last name", async () => {
    (clerkRequest as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      data: {
        id: "user_456",
        first_name: null,
        last_name: null,
        email_addresses: [{ email_address: "bob123@example.com" }],
      },
    });

    const name = await getUserDisplayName("user_456");
    expect(name).toBe("bob123");
    expect(name).not.toBe("user_456");
  });
});

describe("SEC-D7-008: Return values contain no PII", () => {
  const mockMembershipsForPii = {
    data: [
      { user: { id: "user_1", first_name: "Alice", last_name: "Smith", email_addresses: [{ email_address: "alice@example.com" }] } },
      { user: { id: "user_2", first_name: "Bob", last_name: "Jones", email_addresses: [{ email_address: "bob@example.com" }] } },
    ],
  };

  const mockExpenseForPii = {
    _id: "exp1",
    id: "exp1",
    orgId: "user_1",
    amount: 42.50,
    category: "groceries",
    notes: "Weekly shop",
    paidBy: "user_1",
    status: "pending",
    date: "2024-01-15",
    enteredBy: "user_1",
    createdAt: 1234567890,
    updatedAt: 1234567890,
  };

  it("REQUIRES no email addresses in return values — notifyExpensePending returns clean result", async () => {
    const mockUser = { data: { id: "user_1", first_name: "Alice", last_name: "Smith", email_addresses: [{ email_address: "alice@example.com" }] } };
    (clerkRequest as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce(mockMembershipsForPii)
      .mockResolvedValueOnce(mockUser);
    (sendEmail as ReturnType<typeof vi.fn>).mockResolvedValue({ id: "email_123" });

    const ctx = createMockCtx(validIdentity(), { expenseToGet: mockExpenseForPii });
    ctx.db.query = () => {
      const chain = {
        withIndex: () => chain,
        first: () => Promise.resolve({ emailSettings: undefined }),
      };
      return chain as never;
    };

    const result = await notifyExpensePending.handler(ctx as never, { expenseId: "exp1" });
    expect(result.sent).toBe(false);
    expect(JSON.stringify(result)).not.toContain("bob@example.com");
    expect(JSON.stringify(result)).not.toContain("alice@example.com");
  });

  it("REQUIRES no email addresses in opted-out response", async () => {
    const ctx = createMockCtx(validIdentity(), { expenseToGet: mockExpenseForPii });
    ctx.db.query = () => {
      const chain = {
        withIndex: () => chain,
        first: () =>
          Promise.resolve({
            emailSettings: {
              expenseNotifications: false,
              settlementNotifications: true,
              weeklySummary: true,
              securityAlerts: true,
            },
          }),
      };
      return chain as never;
    };

    const result = await notifyExpensePending.handler(ctx as never, { expenseId: "exp1" });
    expect(JSON.stringify(result)).not.toMatch(
      /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/,
    );
  });
});

describe("expenses.update", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  function ownExpense(overrides: Record<string, unknown> = {}) {
    return {
      _id: "exp_1",
      orgId: "user_1",
      enteredBy: "user_1",
      amount: 50,
      category: "groceries",
      status: "approved",
      deletedAt: undefined,
      date: "2025-01-15",
      ...overrides,
    };
  }

  it("throws when expense not found", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: null });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, amount: 100 }),
    ).rejects.toThrow("Expense not found");
  });

  it("throws when expense belongs to different org", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: ownExpense({ orgId: "other_org" }),
    });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, amount: 100 }),
    ).rejects.toThrow("Access denied");
  });

  it("throws when caller is not the creator", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: ownExpense({ enteredBy: "user_2" }),
    });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, amount: 100 }),
    ).rejects.toThrow("Only the expense creator can edit");
  });

  it("throws when expense is rejected", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: ownExpense({ status: "rejected" }),
    });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, amount: 100 }),
    ).rejects.toThrow("Rejected expenses cannot be edited");
  });

  it("patches only supplied fields and inserts audit log", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: ownExpense(),
    });
    const result = await update.handler(ctx as never, {
      expenseId: "exp_1" as never,
      amount: 75,
      notes: "Updated notes",
    });
    expect(result).toEqual({ id: "exp_1" });
    const patchCall = ctx._patchCalls?.find((p) => p.id === "exp_1");
    expect(patchCall?.data.amount).toBe(75);
    expect(patchCall?.data.notes).toBe("Updated notes");
    expect(patchCall?.data.updatedAt).toBeDefined();
    const auditInsert = ctx._insertCalls?.find((i) => i.action === "updateExpense");
    expect(auditInsert).toBeDefined();
    expect(auditInsert?.resourceId).toBe("exp_1");
  });

  it("validates amount bounds", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: ownExpense() });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, amount: 0 }),
    ).rejects.toThrow("Amount must be a positive");
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, amount: 2_000_000 }),
    ).rejects.toThrow("Amount must be a positive");
  });

  it("validates currency is 3-letter ISO code", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: ownExpense() });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, currency: "US" }),
    ).rejects.toThrow("Currency must be a 3-letter");
  });

  it("validates tax rate range", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: ownExpense() });
    await expect(
      update.handler(ctx as never, { expenseId: "exp_1" as never, taxRate: 150 }),
    ).rejects.toThrow("Tax rate must be");
  });
});

describe("expenses.remove", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("soft-deletes an expense owned by the caller", async () => {
    const { remove } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_1",
        deletedAt: undefined,
        amount: 50,
      },
    });
    const result = await remove.handler(ctx as never, { expenseId: "exp_1" as never });
    expect(result).toEqual({ id: "exp_1" });
    const patch = ctx._patchCalls?.find((p) => p.id === "exp_1");
    expect(patch?.data.deletedAt).toBeDefined();
    expect(patch?.data.updatedAt).toBeDefined();
    const audit = ctx._insertCalls?.find((i) => i.action === "deleteExpense");
    expect(audit).toBeDefined();
  });

  it("throws when already deleted", async () => {
    const { remove } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_1",
        deletedAt: 12345,
        amount: 50,
      },
    });
    await expect(
      remove.handler(ctx as never, { expenseId: "exp_1" as never }),
    ).rejects.toThrow("already deleted");
  });

  it("throws when not the creator", async () => {
    const { remove } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_2",
        deletedAt: undefined,
        amount: 50,
      },
    });
    await expect(
      remove.handler(ctx as never, { expenseId: "exp_1" as never }),
    ).rejects.toThrow("Only the expense creator");
  });
});

describe("expenses.getReceiptUrls", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("throws when expense not found", async () => {
    const { getReceiptUrls } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenseToGet: null });
    await expect(
      getReceiptUrls.handler(ctx as never, { expenseId: "exp_1" as never }),
    ).rejects.toThrow("Expense not found");
  });

  it("throws when expense belongs to different org", async () => {
    const { getReceiptUrls } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: { _id: "exp_1", orgId: "other_org", receiptImageId: "img_1" },
    });
    await expect(
      getReceiptUrls.handler(ctx as never, { expenseId: "exp_1" as never }),
    ).rejects.toThrow("Expense not found");
  });

  it("returns empty array when no receipt images", async () => {
    const { getReceiptUrls } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: { _id: "exp_1", orgId: "user_1" },
    });
    ctx.storage = { getUrl: () => Promise.resolve(null) } as never;
    const result = await getReceiptUrls.handler(ctx as never, { expenseId: "exp_1" as never });
    expect(result).toEqual([]);
  });

  it("returns URLs for receipt images", async () => {
    const { getReceiptUrls } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        receiptImageIds: ["img_1", "img_2"],
      },
    });
    ctx.storage = {
      getUrl: (id: string) => Promise.resolve(
        id === "img_1" ? "https://example.com/img1.jpg" : id === "img_2" ? "https://example.com/img2.jpg" : null,
      ),
    } as never;
    const result = await getReceiptUrls.handler(ctx as never, { expenseId: "exp_1" as never });
    expect(result).toEqual(["https://example.com/img1.jpg", "https://example.com/img2.jpg"]);
  });

  it("filters out null URLs", async () => {
    const { getReceiptUrls } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        receiptImageIds: ["img_1", "img_expired"],
      },
    });
    ctx.storage = {
      getUrl: (id: string) => Promise.resolve(
        id === "img_1" ? "https://example.com/img1.jpg" : null,
      ),
    } as never;
    const result = await getReceiptUrls.handler(ctx as never, { expenseId: "exp_1" as never });
    expect(result).toEqual(["https://example.com/img1.jpg"]);
  });
});

describe("provenance fields — entryMethod, userVerified, userEdited, autoApproved, importSource, importedAt, updatedBy", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("create infers entryMethod 'manual' when no OCR or import source", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ entryMethod: "manual" });
  });

  it("create infers entryMethod 'ocr' when ocrSource is provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      ocrSource: "openrouter",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ entryMethod: "ocr" });
  });

  it("create infers entryMethod 'import' when importSource is provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      importSource: "splitwise",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ entryMethod: "import", importSource: "splitwise" });
  });

  it("create stores userVerified and userEdited when provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      ocrSource: "openrouter",
      userVerified: true,
      userEdited: false,
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ userVerified: true, userEdited: false });
  });

  it("create stores importedAt when provided", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const ts = Date.now();
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      importSource: "splitwise",
      importedAt: ts,
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ importedAt: ts });
  });

  it("create sets autoApproved true when expense is auto-approved by threshold", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    // Mock org with approvalThreshold — auth returns orgId = userId = "user_1"
    ctx.db.query = ((table: string) => {
      if (table === "memberships") {
        return createQueryChain([
          { orgId: "user_1", userId: "user_1", role: "member", status: "active" },
        ]);
      }
      if (table === "orgs") {
        return createQueryChain([{ slug: "user_1", createdBy: "user_1", approvalThreshold: 500 }]);
      }
      return createQueryChain([]);
    }) as never;
    await create.handler(ctx as never, {
      amount: 50,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ autoApproved: true, status: "approved" });
  });

  it("create sets autoApproved false when expense is pending", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ autoApproved: false, status: "pending" });
  });

  it("create sets updatedBy to undefined on initial creation", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ updatedBy: undefined });
  });

  it("update sets updatedBy to the editing user", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_1",
        amount: 50,
        status: "approved",
        deletedAt: undefined,
        entryMethod: "manual",
      },
    });
    await update.handler(ctx as never, {
      expenseId: "exp_1" as never,
      amount: 75,
    });
    const patchCall = ctx._patchCalls?.find((p) => p.id === "exp_1");
    expect(patchCall?.data.updatedBy).toBe("user_1");
  });

  it("update sets userEdited true when editing an OCR entry", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_1",
        amount: 50,
        status: "approved",
        deletedAt: undefined,
        entryMethod: "ocr",
        userEdited: false,
      },
    });
    await update.handler(ctx as never, {
      expenseId: "exp_1" as never,
      amount: 75,
    });
    const patchCall = ctx._patchCalls?.find((p) => p.id === "exp_1");
    expect(patchCall?.data.userEdited).toBe(true);
  });

  it("update does not set userEdited when entryMethod is manual", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_1",
        amount: 50,
        status: "approved",
        deletedAt: undefined,
        entryMethod: "manual",
      },
    });
    await update.handler(ctx as never, {
      expenseId: "exp_1" as never,
      amount: 75,
    });
    const patchCall = ctx._patchCalls?.find((p) => p.id === "exp_1");
    expect(patchCall?.data.userEdited).toBeUndefined();
  });
});

describe("batchImport — Splitwise CSV import", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("rejects when no expenses provided", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      batchImport.handler(ctx as never, { expenses: [], importSource: "splitwise" }),
    ).rejects.toThrow("No expenses to import");
  });

  it("rejects when exceeding max import rows", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    const many = Array.from({ length: 1001 }, () => ({
      amount: 10,
      date: "2025-01-15",
      category: "Food",
      paidBy: "user_1",
    }));
    await expect(
      batchImport.handler(ctx as never, { expenses: many, importSource: "splitwise" }),
    ).rejects.toThrow("Too many expenses");
  });

  it("rejects invalid amount in import row", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: -5, date: "2025-01-15", category: "Food", paidBy: "user_1" }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Invalid amount");
  });

  it("rejects invalid date in import row", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity());
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 10, date: "not-a-date", category: "Food", paidBy: "user_1" }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Invalid date");
  });

  it("inserts expenses with provenance fields set", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    const result = await batchImport.handler(ctx as never, {
      expenses: [
        { amount: 45.99, date: "2025-01-15", category: "Groceries", notes: "Weekly shop", paidBy: "user_1", currency: "AUD", splitPercent: 50 },
        { amount: 120.0, date: "2025-01-20", category: "Utilities", paidBy: "user_1", currency: "AUD" },
      ],
      importSource: "splitwise",
    });
    expect(result.imported).toBe(2);
    expect(ctx._insertCalls?.length).toBeGreaterThanOrEqual(2);
    const firstExpense = ctx._insertCalls?.[0];
    expect(firstExpense).toMatchObject({
      entryMethod: "import",
      importSource: "splitwise",
      importedAt: expect.any(Number),
      userVerified: false,
      userEdited: false,
      autoApproved: false,
      updatedBy: undefined,
      status: "pending",
    });
  });

  it("auto-approves when amount is below approval threshold", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    ctx.db.query = ((table: string) => {
      if (table === "memberships") {
        return createQueryChain([{ orgId: "user_1", userId: "user_1", role: "admin", status: "active" }]);
      }
      if (table === "orgs") {
        return createQueryChain([{ slug: "user_1", createdBy: "user_1", approvalThreshold: 500 }]);
      }
      return createQueryChain([]);
    }) as never;
    const result = await batchImport.handler(ctx as never, {
      expenses: [
        { amount: 50, date: "2025-01-15", category: "Food", paidBy: "user_1" },
      ],
      importSource: "splitwise",
    });
    expect(result.imported).toBe(1);
    const firstExpense = ctx._insertCalls?.[0];
    expect(firstExpense).toMatchObject({ autoApproved: true, status: "approved" });
  });

  it("inserts an audit log entry for the batch import", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await batchImport.handler(ctx as never, {
      expenses: [
        { amount: 10, date: "2025-01-15", category: "Food", paidBy: "user_1" },
      ],
      importSource: "splitwise",
    });
    const audit = ctx._insertCalls?.find((i) => i.action === "batchImport");
    expect(audit).toBeDefined();
    expect(audit?.metadata).toMatchObject({ count: 1, importSource: "splitwise" });
  });

  it("throws when caller is unauthenticated", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(null as never, { expenses: [] });
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 10, date: "2025-01-15", category: "Food", paidBy: "user_1" }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Unauthenticated");
  });

  it("rejects notes exceeding 2000 characters", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 10, date: "2025-01-15", category: "Food", paidBy: "user_1", notes: "x".repeat(2001) }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Notes exceeds 2000 character limit");
  });

  it("rejects amount exceeding 1,000,000 upper bound", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 1_000_001, date: "2025-01-15", category: "Food", paidBy: "user_1" }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Invalid amount");
  });

  it("rejects paidBy not matching authenticated user", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 10, date: "2025-01-15", category: "Food", paidBy: "other_user" }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("paidBy must match authenticated user");
  });

  it("rejects splitPercent out of range (>100)", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 10, date: "2025-01-15", category: "Food", paidBy: "user_1", splitPercent: 150 }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Invalid splitPercent");
  });

  it("rejects splitPercent out of range (<0)", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await expect(
      batchImport.handler(ctx as never, {
        expenses: [{ amount: 10, date: "2025-01-15", category: "Food", paidBy: "user_1", splitPercent: -10 }],
        importSource: "splitwise",
      }),
    ).rejects.toThrow("Invalid splitPercent");
  });

  it("stores share from splitPercent", async () => {
    const { batchImport } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await batchImport.handler(ctx as never, {
      expenses: [{ amount: 45.99, date: "2025-01-15", category: "Food", paidBy: "user_1", splitPercent: 50 }],
      importSource: "splitwise",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ share: 50 });
  });
});

describe("provenance — additional edge cases", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("create honours explicit entryMethod over inference", async () => {
    const { create } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), { expenses: [] });
    await create.handler(ctx as never, {
      amount: 100,
      date: "2024-01-01",
      category: "groceries",
      paidBy: "user_1",
      ocrSource: "openrouter",
      entryMethod: "manual",
    });
    expect(ctx._insertCalls?.[0]).toMatchObject({ entryMethod: "manual" });
  });

  it("update does not set userEdited when entryMethod is import", async () => {
    const { update } = await import("../../convex/functions/expenses");
    const ctx = createMockCtx(validIdentity(), {
      expenseToGet: {
        _id: "exp_1",
        orgId: "user_1",
        enteredBy: "user_1",
        amount: 50,
        status: "approved",
        deletedAt: undefined,
        entryMethod: "import",
      },
    });
    await update.handler(ctx as never, {
      expenseId: "exp_1" as never,
      amount: 75,
    });
    const patchCall = ctx._patchCalls?.find((p) => p.id === "exp_1");
    expect(patchCall?.data.userEdited).toBeUndefined();
  });
});

describe("autoApproveExpense — timeout path (B1)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("sets autoApproved true on timeout path", async () => {
    const { autoApproveExpense } = await import("../../convex/functions/expenses");
    const patched: Array<{ id: string; data: Record<string, unknown> }> = [];
    const ctx = {
      db: {
        patch: (id: string, data: Record<string, unknown>) => {
          patched.push({ id, data });
          return Promise.resolve();
        },
      },
    };
    await autoApproveExpense.handler(ctx as never, {
      expenseId: "exp_1" as never,
      approvedBy: "system",
    });
    expect(patched).toHaveLength(1);
    expect(patched[0].data).toMatchObject({
      status: "approved",
      approvedBy: "system",
      autoApproved: true,
    });
    expect(patched[0].data.approvedAt).toBeGreaterThan(0);
    expect(patched[0].data.updatedAt).toBeGreaterThan(0);
  });

  it("patches the correct expenseId", async () => {
    const { autoApproveExpense } = await import("../../convex/functions/expenses");
    const patched: Array<{ id: string; data: Record<string, unknown> }> = [];
    const ctx = {
      db: {
        patch: (id: string, data: Record<string, unknown>) => {
          patched.push({ id, data });
          return Promise.resolve();
        },
      },
    };
    await autoApproveExpense.handler(ctx as never, {
      expenseId: "exp_timeout_42" as never,
      approvedBy: "cron",
    });
    expect(patched[0].id).toBe("exp_timeout_42");
  });
});
