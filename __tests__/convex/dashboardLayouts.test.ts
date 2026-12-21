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
    object: () => ({ _isValidator: true }),
    array: () => ({ _isValidator: true }),
    record: () => ({ _isValidator: true }),
    null: () => ({ _isValidator: true }),
  },
}));

const mockRequireAuthenticatedOrg = vi.fn();
const mockAssertOrgWriteAccess = vi.fn();

vi.mock("../../convex/auth", () => ({
  requireAuthenticatedOrg: mockRequireAuthenticatedOrg,
}));

vi.mock("../../convex/functions/permissions", () => ({
  assertOrgWriteAccess: mockAssertOrgWriteAccess,
}));

const { get, save, reset, setView } = await import("../../convex/functions/dashboardLayouts");
const { createDefaultDashboardWidgets, mergeDashboardWidgets } = await import(
  "../../convex/functions/dashboardWidgets"
);

function makeCtx(existing: Record<string, unknown> | null = null) {
  const eqCalls: Array<[unknown, unknown]> = [];
  const indexNames: string[] = [];
  const first = vi.fn().mockResolvedValue(existing);
  const query = vi.fn().mockReturnValue({
    withIndex: vi.fn(
      (indexName: string, callback: (q: { eq: (field: string, value: unknown) => unknown }) => unknown) => {
        indexNames.push(indexName);
        const q = {
          eq: vi.fn((field: string, value: unknown) => {
            eqCalls.push([field, value]);
            return q;
          }),
        };
        callback(q);
        return { first };
      },
    ),
  });

  const db = {
    query,
    insert: vi.fn().mockResolvedValue("layout-new"),
    patch: vi.fn().mockResolvedValue(undefined),
    delete: vi.fn().mockResolvedValue(undefined),
  };

  return { db, query, first, eqCalls, indexNames };
}

describe("dashboardLayouts.get", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
  });

  it("returns defaults when no layout is stored", async () => {
    const ctx = makeCtx(null);
    const result = (await get.handler(ctx, {})) as {
      widgets: unknown[];
      view: string;
      layoutVersion: number;
      updatedAt: number;
    };

    expect(result.widgets).toEqual(createDefaultDashboardWidgets());
    expect(result.view).toBe("grid");
    expect(result.layoutVersion).toBe(5);
    expect(result.hybridSections).toEqual(["grid", "list"]);
    expect(result.widgetSettings).toEqual({});
    expect(result.updatedAt).toBe(0);
    expect(ctx.db.query).toHaveBeenCalledWith("dashboardLayouts");
    expect(ctx.indexNames).toEqual(["by_user_org"]);
  });

  it("reads stored visibility and view while stripping legacy geometry", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      view: "list",
      hybridSections: ["list", "grid"],
      layoutVersion: 2,
      updatedAt: 123,
      widgets: [
        { widgetId: "balance", visible: false, span: 2, x: 1, y: 4, h: 3 },
        { widgetId: "removed-widget", visible: true },
      ],
    });

    const result = (await get.handler(ctx, {})) as {
      widgets: unknown[];
      view: string;
      updatedAt: number;
    };

    expect(result.widgets).toEqual(
      mergeDashboardWidgets([
        { widgetId: "balance", visible: false, span: 2, x: 1, y: 4, h: 3 },
        { widgetId: "removed-widget", visible: true },
      ]),
    );
    expect(result.widgets[0]).toEqual({ widgetId: "balance", visible: false, section: "grid" });
    expect(result.view).toBe("list");
    expect(result.hybridSections).toEqual(["list", "grid"]);
    expect(result.updatedAt).toBe(123);
  });

  it("falls back to grid for legacy or invalid views and scopes by auth ids", async () => {
    const listCtx = makeCtx({ _id: "layout-1", view: "list", widgets: [] });
    expect(((await get.handler(listCtx, {})) as { view: string }).view).toBe("list");
    expect(listCtx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);

    const legacyCtx = makeCtx({ _id: "layout-2", widgets: [] });
    expect(((await get.handler(legacyCtx, {})) as { view: string }).view).toBe("grid");

    const invalidCtx = makeCtx({ _id: "layout-3", view: "cards", widgets: [] });
    expect(((await get.handler(invalidCtx, {})) as { view: string }).view).toBe("grid");
  });
});

describe("dashboardLayouts.save", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockAssertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("inserts a new simple layout scoped to auth user and org", async () => {
    const ctx = makeCtx(null);
    const widgets = createDefaultDashboardWidgets();
    const result = await save.handler(ctx, {
      widgets,
      userId: "spoofed-user",
      orgId: "spoofed-org",
    } as unknown as { widgets: typeof widgets });

    expect(result).toEqual({ id: "layout-new" });
    expect(mockAssertOrgWriteAccess).toHaveBeenCalledWith(ctx, "org-1", "user-1");
    expect(ctx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({
        userId: "user-1",
        orgId: "org-1",
        widgets,
        view: "grid",
        hybridSections: ["grid", "list"],
        widgetSettings: {},
        layoutVersion: 5,
        updatedAt: expect.any(Number),
      }),
    );
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("persists views and upserts existing layouts", async () => {
    const insertCtx = makeCtx(null);
    const widgets = createDefaultDashboardWidgets();
    await save.handler(insertCtx, {
      widgets,
      view: "list",
      hybridSections: ["list", "grid"],
    });
    expect(insertCtx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({
        view: "list",
        widgets,
        hybridSections: ["list", "grid"],
      }),
    );

    const existing = {
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      view: "list",
      widgets,
      layoutVersion: 2,
      updatedAt: 100,
    };
    const patchCtx = makeCtx(existing);
    const reordered = [
      { widgetId: "balance", visible: false, section: "grid" },
      { widgetId: "monthly-spend", visible: true, section: "list" },
    ];
    const result = await save.handler(patchCtx, { widgets: reordered });
    expect(result).toEqual({ id: "layout-1" });
    expect(patchCtx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({
        widgets: reordered,
        view: "list",
        hybridSections: ["grid", "list"],
        widgetSettings: {},
        layoutVersion: 5,
      }),
    );
    expect(patchCtx.db.insert).not.toHaveBeenCalled();
  });

  it("rejects invalid widgets, views and writes without permission", async () => {
    const ctx = makeCtx(null);
    await expect(save.handler(ctx, { widgets: [] })).rejects.toThrow(
      "Dashboard layout must include at least one widget",
    );
    await expect(
      save.handler(ctx, {
        widgets: [
          { widgetId: "balance", visible: true, section: "grid" },
          { widgetId: "balance", visible: false, section: "list" },
        ],
      }),
    ).rejects.toThrow("Duplicate dashboard widget");
    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "made-up", visible: true, section: "grid" }],
      }),
    ).rejects.toThrow("Unknown dashboard widget");
    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "balance", visible: "yes", section: "grid" }],
      } as never),
    ).rejects.toThrow("Invalid dashboard widget visibility");
    await expect(
      save.handler(ctx, {
        widgets: createDefaultDashboardWidgets(),
        view: "cards",
      } as never),
    ).rejects.toThrow("Invalid dashboard view");
    await expect(
      save.handler(ctx, {
        widgets: createDefaultDashboardWidgets(),
        hybridSections: ["grid", "grid"],
      } as never),
    ).rejects.toThrow("Invalid hybrid section order");

    mockAssertOrgWriteAccess.mockRejectedValueOnce(
      new Error("You do not have permission to write in this organisation"),
    );
    await expect(
      save.handler(ctx, { widgets: createDefaultDashboardWidgets() }),
    ).rejects.toThrow("You do not have permission to write in this organisation");
    expect(ctx.db.insert).not.toHaveBeenCalled();
  });
});

describe("dashboardLayouts.setView", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockAssertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("creates a default layout row with the selected view when none exists", async () => {
    const ctx = makeCtx(null);
    const result = await setView.handler(ctx, { view: "list" });
    expect(result).toEqual({ id: "layout-new", view: "list" });
    expect(ctx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({
        userId: "user-1",
        orgId: "org-1",
        widgets: createDefaultDashboardWidgets(),
        view: "list",
        hybridSections: ["grid", "list"],
        widgetSettings: {},
        layoutVersion: 5,
      }),
    );
  });

  it("updates the view on an existing layout and rejects invalid/unauthenticated writes", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      view: "grid",
      widgets: createDefaultDashboardWidgets(),
    });
    expect(await setView.handler(ctx, { view: "list" })).toEqual({
      id: "layout-1",
      view: "list",
    });
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({ view: "list", layoutVersion: 5 }),
    );

    await expect(
      setView.handler(makeCtx(null), { view: "cards" } as never),
    ).rejects.toThrow("Invalid dashboard view");

    mockAssertOrgWriteAccess.mockRejectedValueOnce(
      new Error("You do not have permission to write in this organisation"),
    );
    await expect(setView.handler(ctx, { view: "grid" })).rejects.toThrow(
      "You do not have permission to write in this organisation",
    );
    expect(ctx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);
  });
});

describe("dashboardLayouts.reset", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockAssertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("restores default order and visibility while preserving view", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      view: "list",
      widgets: [{ widgetId: "balance", visible: false, section: "grid", span: 3, x: 0, y: 0, h: 3 }],
    });
    const result = await reset.handler(ctx, {});
    expect(result).toEqual({ reset: true });
    expect(mockAssertOrgWriteAccess).toHaveBeenCalledWith(ctx, "org-1", "user-1");
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({
        widgets: createDefaultDashboardWidgets(),
        view: "list",
        hybridSections: ["grid", "list"],
        widgetSettings: {},
        layoutVersion: 5,
      }),
    );
    expect(ctx.db.delete).not.toHaveBeenCalled();
    expect(ctx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);
  });

  it("is a no-op when no layout exists and rejects writes without permission", async () => {
    const emptyCtx = makeCtx(null);
    expect(await reset.handler(emptyCtx, {})).toEqual({ reset: true });
    expect(emptyCtx.db.patch).not.toHaveBeenCalled();

    mockAssertOrgWriteAccess.mockRejectedValueOnce(
      new Error("You do not have permission to write in this organisation"),
    );
    await expect(reset.handler(makeCtx({ _id: "layout-1" }), {})).rejects.toThrow(
      "You do not have permission to write in this organisation",
    );
  });
});

describe("dashboard widget settings persistence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockAssertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("reads legacy documents without settings and normalises malformed stored values", async () => {
    const legacy = await get.handler(makeCtx({ _id: "legacy", widgets: [] }), {});
    expect((legacy as { widgetSettings: unknown }).widgetSettings).toEqual({});

    const malformed = await get.handler(
      makeCtx({
        _id: "layout-1",
        widgets: [],
        widgetSettings: {
          "budget-goal": { goalId: "  goal-1  " },
          "top-categories": { category: 42 },
          "removed-widget": { goalId: "ignored" },
        },
      }),
      {},
    );
    expect((malformed as { widgetSettings: unknown }).widgetSettings).toEqual({
      "budget-goal": { goalId: "goal-1" },
    });
  });

  it("validates and persists settings on save and preserves them when omitted", async () => {
    const insertCtx = makeCtx(null);
    const widgets = createDefaultDashboardWidgets();
    await save.handler(insertCtx, {
      widgets,
      widgetSettings: {
        "budget-goal": { goalId: "goal-1" },
        "top-categories": { category: "Groceries" },
      },
    });
    expect(insertCtx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({
        widgetSettings: {
          "budget-goal": { goalId: "goal-1" },
          "top-categories": { category: "Groceries" },
        },
      }),
    );

    const patchCtx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      widgets,
      widgetSettings: { "budget-goal": { goalId: "goal-1" } },
    });
    await save.handler(patchCtx, { widgets, view: "grid" });
    expect(patchCtx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({
        widgetSettings: { "budget-goal": { goalId: "goal-1" } },
      }),
    );
  });

  it("rejects malformed settings maps and value types", async () => {
    const ctx = makeCtx(null);
    const widgets = createDefaultDashboardWidgets();
    await expect(
      save.handler(ctx, {
        widgets,
        widgetSettings: "broken",
      } as never),
    ).rejects.toThrow("Invalid dashboard widget settings");
    await expect(
      save.handler(ctx, {
        widgets,
        widgetSettings: { balance: { goalId: "goal-1" } },
      } as never),
    ).rejects.toThrow("Unknown dashboard widget settings");
    await expect(
      save.handler(ctx, {
        widgets,
        widgetSettings: { "budget-goal": { goalId: 123 } },
      } as never),
    ).rejects.toThrow("Invalid dashboard widget settings");
    await expect(
      save.handler(ctx, {
        widgets,
        widgetSettings: { "budget-goal": { goalId: "goal-1", extra: true } },
      } as never),
    ).rejects.toThrow("Invalid dashboard widget settings");
    await expect(
      save.handler(ctx, {
        widgets,
        widgetSettings: { "top-categories": { category: "x".repeat(200) } },
      } as never),
    ).rejects.toThrow("Invalid dashboard widget settings");
    expect(ctx.db.insert).not.toHaveBeenCalled();
  });

  it("clears settings on reset", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      view: "grid",
      widgets: createDefaultDashboardWidgets(),
      widgetSettings: {
        "budget-goal": { goalId: "goal-1" },
        "top-categories": { category: "Groceries" },
      },
    });
    await reset.handler(ctx, {});
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({ widgetSettings: {} }),
    );
  });

  it("preserves a legacy stored layoutVersion on read and upgrades it on the next save", async () => {
    const widgets = createDefaultDashboardWidgets();
    const legacy = await get.handler(
      makeCtx({
        _id: "legacy",
        widgets,
        layoutVersion: 4,
        widgetSettings: { "budget-goal": { goalId: "goal-1" } },
      }),
      {},
    );
    expect((legacy as { layoutVersion: number }).layoutVersion).toBe(4);

    const ctx = makeCtx({
      _id: "legacy",
      widgets,
      layoutVersion: 4,
      widgetSettings: { "budget-goal": { goalId: "goal-1" } },
    });
    await save.handler(ctx, { widgets });
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "legacy",
      expect.objectContaining({
        layoutVersion: 5,
        widgetSettings: { "budget-goal": { goalId: "goal-1" } },
      }),
    );
  });
});

