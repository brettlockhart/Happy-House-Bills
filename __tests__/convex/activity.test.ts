import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  query: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
}));

vi.mock("convex/values", () => ({
  v: {
    optional: () => ({ _isValidator: true }),
    number: () => ({ _isValidator: true }),
  },
}));

vi.mock("../../convex/auth", () => ({
  requireAuthenticatedOrg: vi.fn(),
}));

const auth = await import("../../convex/auth");
const activity = await import("../../convex/functions/activity");

const requireAuthenticatedOrg = auth.requireAuthenticatedOrg as unknown as ReturnType<typeof vi.fn>;

function makeChain(rows: Array<Record<string, unknown>>, first?: Record<string, unknown> | null) {
  const chain: Record<string, unknown> = {};
  chain.withIndex = vi.fn(() => chain);
  chain.filter = vi.fn(() => chain);
  chain.order = vi.fn(() => chain);
  chain.take = vi.fn().mockResolvedValue(rows);
  chain.collect = vi.fn().mockResolvedValue(rows);
  chain.first = vi.fn().mockResolvedValue(first ?? rows[0] ?? null);
  return chain;
}

function makeCtx(membershipRole: string | null) {
  const auditLogs = [
    { _id: "a1", action: "deleteAccount", resource: "org", resourceId: "org-1", userId: "user-1", metadata: {}, createdAt: 300 },
  ];
  const expenses = [
    { _id: "e1", enteredBy: "user-1", amount: 10, category: "Food", createdAt: 200 },
  ];
  const settlements = [
    { _id: "s1", fromUser: "user-1", toUser: "user-2", amount: 5, status: "pending", createdAt: 100 },
  ];
  const query = vi.fn((table: string) => {
    if (table === "memberships") {
      return makeChain([], membershipRole ? { role: membershipRole } : null);
    }
    if (table === "auditLogs") return makeChain(auditLogs);
    if (table === "expenses") return makeChain(expenses);
    if (table === "settlements") return makeChain(settlements);
    return makeChain([]);
  });
  return { db: { query } };
}

describe("activity.list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.HHB_DEV_BYPASS;
    requireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
  });

  it("includes audit log events for admins", async () => {
    const ctx = makeCtx("admin");
    const result = await activity.list.handler(ctx, { limit: 20 });
    expect(result.some((event: { action: string }) => event.action === "deleteAccount")).toBe(true);
  });

  it("excludes audit log events for members without audit:read", async () => {
    const ctx = makeCtx("member");
    const result = await activity.list.handler(ctx, { limit: 20 });
    expect(result.some((event: { action: string }) => event.action === "deleteAccount")).toBe(false);
    expect(result.some((event: { action: string }) => event.action === "createExpense")).toBe(true);
    expect(result.some((event: { action: string }) => event.action === "createSettlement")).toBe(true);
  });

  it("clamps the requested limit", async () => {
    const ctx = makeCtx("admin");
    const result = await activity.list.handler(ctx, { limit: 9999 });
    expect(result.length).toBeLessThanOrEqual(200);
  });
});
