import { describe, it, expect, vi, beforeEach } from "vitest";
import type { UserIdentity } from "convex/server";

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
  api: {},
  internal: {
    dateLearning: {
      getProfile: "internal.dateLearning.getProfile",
    },
  },
}));

vi.mock("convex/values", () => ({
  v: {
    object: () => ({ _isValidator: true }),
    string: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
    boolean: () => ({ _isValidator: true }),
    union: () => ({ _isValidator: true }),
    literal: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
    id: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
  },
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
}

function createFilterBuilder(doc: Record<string, unknown>): FilterQueryBuilder {
  return {
    field: (name: string) => name,
    eq: (field: string, value: unknown) => doc[field] === value,
    neq: (field: string, value: unknown) => doc[field] !== value,
  };
}

function createIndexBuilder() {
  const constraints: Array<{ field: string; value: unknown }> = [];
  const builder: IndexQueryBuilder = {
    field: (name: string) => name,
    eq: (field: string, value: unknown) => { constraints.push({ field, value }); return builder; },
    neq: () => builder,
  };
  return { builder, constraints };
}

interface QueryChain {
  withIndex: (name: string, fn?: (q: IndexQueryBuilder) => IndexQueryBuilder) => QueryChain;
  filter: (fn: (q: FilterQueryBuilder) => boolean) => QueryChain;
  order: (direction: string) => QueryChain;
  take: (n: number) => unknown[];
  collect: () => unknown[];
  first: () => unknown | null;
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
            constraints.every((c) => (doc as Record<string, unknown>)[c.field] === c.value),
          );
        }
      }
      return chainable;
    },
    filter: (fn: (q: FilterQueryBuilder) => boolean) => {
      filtered = filtered.filter((doc) => fn(createFilterBuilder(doc as Record<string, unknown>)));
      return chainable;
    },
    order: (_d: string) => chainable,
    take: (n: number) => filtered.slice(0, n),
    collect: () => filtered,
    first: () => filtered[0] || null,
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
  _insertCalls?: Array<Record<string, unknown>>;
  _patchCalls?: Array<{ id: string; data: Record<string, unknown> }>;
  _records?: unknown[];
}

function createMockCtx(
  user: MockIdentity | null,
  options?: { records?: unknown[] },
): MockCtx {
  const ctx: MockCtx = {
    auth: { getUserIdentity: () => Promise.resolve(user) },
    db: {
      query: (table: string) => {
        if (table === "memberships") {
          return createQueryChain([{ orgId: user?.org_id || "user_1", userId: user?.subject || "user_1", status: "active" }]);
        }
        if (table === "dateLearning") {
          return createQueryChain(options?._records ?? options?.records ?? []);
        }
        return createQueryChain([]);
      },
      get: () => Promise.resolve(null),
      patch: () => Promise.resolve(),
      insert: () => Promise.resolve("mock_id"),
    },
    _insertCalls: [],
    _patchCalls: [],
    _records: options?.records ?? [],
  };
  ctx.db.patch = function(id: string, data: Record<string, unknown>) {
    ctx._patchCalls!.push({ id, data });
    return Promise.resolve();
  };
  ctx.db.insert = function(_table: string, data: Record<string, unknown>) {
    ctx._insertCalls!.push(data);
    return Promise.resolve("mock_id");
  };
  return ctx as unknown as MockCtx;
}

function validIdentity(): MockIdentity {
  return { subject: "user_1", tokenIdentifier: "clerk:user_1|user_1", org_id: "user_1" } as MockIdentity;
}

describe("dateLearning.recordCorrection", () => {
  beforeEach(() => { vi.resetAllMocks(); });

  it("creates a new record when none exists", async () => {
    const { recordCorrection } = await import("../../convex/dateLearning");
    const ctx = createMockCtx(validIdentity());
    await recordCorrection.handler(ctx as never, {
      store: "Woolworths",
      convention: "dd/mm",
    });
    const insert = ctx._insertCalls?.[0];
    expect(insert).toBeDefined();
    expect(insert?.convention).toBe("dd/mm");
    expect(insert?.corrections).toBe(1);
    expect(insert?.confirmations).toBe(0);
    expect(insert?.store).toBe("Woolworths");
  });

  it("increments corrections when record exists", async () => {
    const { recordCorrection } = await import("../../convex/dateLearning");
    const existing = {
      _id: "dl_1",
      userId: "user_1",
      orgId: "user_1",
      store: "Woolworths",
      convention: "dd/mm",
      corrections: 2,
      confirmations: 1,
    };
    const ctx = createMockCtx(validIdentity(), {
      records: [existing],
    });
    // Override get to return the existing record
    ctx.db.get = () => Promise.resolve(existing);
    await recordCorrection.handler(ctx as never, {
      store: "Woolworths",
      convention: "dd/mm",
    });
    expect(ctx._insertCalls?.length).toBe(0);
    const patch = ctx._patchCalls?.[0];
    expect(patch?.data.corrections).toBe(3);
  });

  it("trims and caps store name to 200 chars", async () => {
    const { recordCorrection } = await import("../../convex/dateLearning");
    const ctx = createMockCtx(validIdentity());
    const longStore = "A".repeat(300);
    await recordCorrection.handler(ctx as never, {
      store: longStore,
      convention: "dd/mm",
    });
    expect(ctx._insertCalls?.[0]?.store).toHaveLength(200);
  });
});

describe("dateLearning.recordConfirmation", () => {
  beforeEach(() => { vi.resetAllMocks(); });

  it("creates a new record with confirmations=1", async () => {
    const { recordConfirmation } = await import("../../convex/dateLearning");
    const ctx = createMockCtx(validIdentity());
    await recordConfirmation.handler(ctx as never, {
      store: "Coles",
      convention: "mm/dd",
    });
    const insert = ctx._insertCalls?.[0];
    expect(insert?.convention).toBe("mm/dd");
    expect(insert?.confirmations).toBe(1);
    expect(insert?.corrections).toBe(0);
  });

  it("increments confirmations when record exists", async () => {
    const { recordConfirmation } = await import("../../convex/dateLearning");
    const existing = {
      _id: "dl_1",
      userId: "user_1",
      store: "Coles",
      convention: "mm/dd",
      corrections: 0,
      confirmations: 3,
    };
    const ctx = createMockCtx(validIdentity(), { records: [existing] });
    ctx.db.get = () => Promise.resolve(existing);
    await recordConfirmation.handler(ctx as never, {
      store: "Coles",
      convention: "mm/dd",
    });
    const patch = ctx._patchCalls?.[0];
    expect(patch?.data.confirmations).toBe(4);
  });
});

describe("dateLearning.getProfile", () => {
  beforeEach(() => { vi.resetAllMocks(); });

  it("returns none confidence when no records exist", async () => {
    const { getProfile } = await import("../../convex/dateLearning");
    const ctx = createMockCtx(validIdentity());
    const result = await getProfile.handler(ctx as never, {
      userId: "user_1",
      orgId: "user_1",
    });
    expect(result.confidence).toBe("none");
    expect(result.globalConvention).toBeNull();
  });

  it("returns slight confidence with few corrections", async () => {
    const { getProfile } = await import("../../convex/dateLearning");
    const ctx = createMockCtx(validIdentity(), {
      records: [{
        _id: "dl_1",
        userId: "user_1",
        store: "Woolworths",
        convention: "dd/mm",
        corrections: 1,
        confirmations: 0,
        lastCorrectedAt: Date.now(),
      }],
    });
    const result = await getProfile.handler(ctx as never, {
      userId: "user_1",
      orgId: "user_1",
    });
    expect(result.globalConvention).toBe("dd/mm");
    expect(result.confidence).toBe("slight");
    expect(result.summary).toContain("slight preference");
  });

  it("returns settled confidence with many corrections", async () => {
    const { getProfile } = await import("../../convex/dateLearning");
    const ctx = createMockCtx(validIdentity(), {
      records: [{
        _id: "dl_1",
        userId: "user_1",
        store: "Woolworths",
        convention: "dd/mm",
        corrections: 5,
        confirmations: 3,
        lastCorrectedAt: Date.now(),
      }],
    });
    const result = await getProfile.handler(ctx as never, {
      userId: "user_1",
      orgId: "user_1",
    });
    expect(result.confidence).toBe("settled");
    expect(result.summary).toContain("settled");
  });
});