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
}));

vi.mock("convex/values", () => ({
  v: {
    string: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
    boolean: () => ({ _isValidator: true }),
    union: () => ({ _isValidator: true }),
    literal: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
  },
}));

vi.mock("../../convex/auth", () => ({
  requireAuthenticatedOrg: vi.fn(),
}));

vi.mock("../../convex/functions/permissions", () => ({
  assertOrgWriteAccess: vi.fn(),
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: {
    functions: {
      expenses: {
        notifyExpensePending: "notifyExpensePending",
      },
    },
  },
}));

const auth = await import("../../convex/auth");
const permissions = await import("../../convex/functions/permissions");
const recurring = await import("../../convex/functions/recurring");

const requireAuthenticatedOrg = auth.requireAuthenticatedOrg as unknown as ReturnType<typeof vi.fn>;
const assertOrgWriteAccess = permissions.assertOrgWriteAccess as unknown as ReturnType<typeof vi.fn>;

function makeCtx(options: {
  item?: Record<string, unknown> | null;
  category?: Record<string, unknown> | null;
  org?: Record<string, unknown> | null;
} = {}) {
  const collect = vi.fn().mockResolvedValue([]);
  const makeChain = (firstValue: unknown = null) => {
    const chain = {
      withIndex: vi.fn(),
      filter: vi.fn(),
      order: vi.fn(),
      take: vi.fn().mockResolvedValue([]),
      collect,
      first: vi.fn().mockResolvedValue(firstValue),
    };
    chain.withIndex.mockReturnValue(chain);
    chain.filter.mockReturnValue(chain);
    chain.order.mockReturnValue(chain);
    return chain;
  };

  const query = vi.fn((table: string) => {
    if (table === "orgs") return makeChain(options.org ?? null);
    if (table === "categories") return makeChain(options.category ?? null);
    return makeChain(null);
  });

  const db = {
    get: vi.fn(async (id: string) => {
      if (id === "rec-1") return options.item ?? null;
      if (id === "cat-1") return options.category ?? null;
      return null;
    }),
    insert: vi.fn().mockResolvedValue("expense-new"),
    patch: vi.fn().mockResolvedValue(undefined),
    query,
  };

  return {
    db,
    scheduler: { runAfter: vi.fn().mockResolvedValue(undefined) },
  };
}

const validCreateArgs = {
  name: "Rent",
  amount: 1200,
  category: "Housing",
  categoryId: "cat-1",
  frequency: "monthly" as const,
  nextDue: "2026-01-31",
};

describe("recurring.advanceDueDate", () => {
  it("advances weekly and fortnightly dates", () => {
    expect(recurring.advanceDueDate("2026-01-15", "weekly")).toBe("2026-01-22");
    expect(recurring.advanceDueDate("2026-01-15", "fortnightly")).toBe("2026-01-29");
  });

  it("clamps end-of-month dates", () => {
    expect(recurring.advanceDueDate("2026-01-31", "monthly")).toBe("2026-02-28");
    expect(recurring.advanceDueDate("2024-02-29", "yearly")).toBe("2025-02-28");
  });
});

describe("recurring.create", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    assertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("rejects a category from another organisation", async () => {
    const ctx = makeCtx({ category: { _id: "cat-1", orgId: "other-org" } });
    await expect(recurring.create.handler(ctx, validCreateArgs)).rejects.toThrow(
      "Category not found in this organisation",
    );
  });

  it("inserts a recurring expense when valid", async () => {
    const ctx = makeCtx({ category: { _id: "cat-1", orgId: "org-1" } });
    const result = await recurring.create.handler(ctx, validCreateArgs);
    expect(result).toEqual({ id: "expense-new" });
  });
});

describe("recurring.createOccurrence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    assertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("creates the expense and advances the next due date atomically", async () => {
    const item = {
      _id: "rec-1",
      orgId: "org-1",
      name: "Rent",
      amount: 1200,
      category: "Housing",
      categoryId: "cat-1",
      frequency: "monthly",
      nextDue: "2026-01-31",
      active: true,
      isPersonal: false,
      share: 50,
    };
    const ctx = makeCtx({
      item,
      org: { requireApproval: false, baseCurrency: "USD" },
    });
    const result = await recurring.createOccurrence.handler(ctx, { id: "rec-1" });

    expect(ctx.db.insert).toHaveBeenCalledWith(
      "expenses",
      expect.objectContaining({
        orgId: "org-1",
        amount: 1200,
        paidBy: "user-1",
        status: "approved",
        entryMethod: "manual",
      }),
    );
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "rec-1",
      expect.objectContaining({ nextDue: "2026-02-28" }),
    );
    expect(result).toMatchObject({ expenseId: "expense-new", nextDue: "2026-02-28" });
  });

  it("rejects a paused recurring expense", async () => {
    const item = {
      _id: "rec-1",
      orgId: "org-1",
      name: "Rent",
      amount: 1200,
      category: "Housing",
      categoryId: "cat-1",
      frequency: "monthly",
      nextDue: "2026-01-31",
      active: false,
    };
    const ctx = makeCtx({ item });
    await expect(recurring.createOccurrence.handler(ctx, { id: "rec-1" })).rejects.toThrow(
      "Recurring expense is paused",
    );
  });
});
