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
const {
  createDefaultDashboardWidgets,
  mergeDashboardWidgets,
} = await import("../../convex/functions/dashboardWidgets");

function makeCtx(existing: Record<string, unknown> | null = null) {
  const eqCalls: Array<[unknown, unknown]> = [];
  const indexNames: string[] = [];
  const first = vi.fn().mockResolvedValue(existing);
  const query = vi.fn().mockReturnValue({
    withIndex: vi.fn((indexName: string, callback: (q: { eq: (field: string, value: unknown) => unknown }) => unknown) => {
      indexNames.push(indexName);
      const q = {
        eq: vi.fn((field: string, value: unknown) => {
          eqCalls.push([field, value]);
          return q;
        }),
      };
      callback(q);
      return { first };
    }),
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

  it("returns the effective default layout when no layout is stored", async () => {
    const ctx = makeCtx(null);
    const result = await get.handler(ctx, {}) as {
      widgets: Array<Record<string, unknown>>;
      view: string;
      layoutVersion: number;
      updatedAt: number;
    };

    expect(result.widgets).toEqual(createDefaultDashboardWidgets());
    expect(result.view).toBe("grid");
    expect(result.layoutVersion).toBe(2);
    expect(result.updatedAt).toBe(0);
    expect(ctx.db.query).toHaveBeenCalledWith("dashboardLayouts");
    expect(ctx.indexNames).toEqual(["by_user_org"]);
  });

  it("returns the stored view and defaults legacy or invalid values to grid", async () => {
    const listCtx = makeCtx({ _id: "layout-1", view: "list", widgets: [] });
    expect((await get.handler(listCtx, {}) as { view: string }).view).toBe("list");

    const legacyCtx = makeCtx({ _id: "layout-2", widgets: [] });
    expect((await get.handler(legacyCtx, {}) as { view: string }).view).toBe("grid");

    const invalidCtx = makeCtx({ _id: "layout-3", view: "cards", widgets: [] });
    expect((await get.handler(invalidCtx, {}) as { view: string }).view).toBe("grid");
  });

  it("merges stored layouts with registry defaults and ignores removed widgets", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      layoutVersion: 2,
      updatedAt: 123,
      widgets: [
        { widgetId: "upcoming-bills", visible: false, span: 2 },
        { widgetId: "removed-widget", visible: true, span: 1 },
      ],
    });

    const result = await get.handler(ctx, {}) as {
      widgets: Array<Record<string, unknown>>;
      updatedAt: number;
    };

    expect(result.widgets).toEqual(
      mergeDashboardWidgets([
        { widgetId: "upcoming-bills", visible: false, span: 2 },
        { widgetId: "removed-widget", visible: true, span: 1 },
      ]),
    );
    expect(result.widgets[0]).toEqual(
      expect.objectContaining({
        widgetId: "upcoming-bills",
        visible: false,
        span: 2,
      }),
    );
    expect(result.widgets.some((widget) => widget.widgetId === "removed-widget")).toBe(false);
    expect(result.updatedAt).toBe(123);
  });

  it("scopes reads to the authenticated user and organisation", async () => {
    const ctx = makeCtx(null);
    await get.handler(ctx, {});

    expect(ctx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);

    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-2", orgId: "org-2" });
    const otherCtx = makeCtx(null);
    await get.handler(otherCtx, {});

    expect(otherCtx.eqCalls).toEqual([
      ["userId", "user-2"],
      ["orgId", "org-2"],
    ]);
  });
});

describe("dashboardLayouts.save", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockAssertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("inserts a new layout scoped to the authenticated user and organisation", async () => {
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
        layoutVersion: 2,
        updatedAt: expect.any(Number),
      }),
    );
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("persists a provided view and rejects invalid views", async () => {
    const ctx = makeCtx(null);
    const widgets = createDefaultDashboardWidgets();
    await save.handler(ctx, { widgets, view: "list" });

    expect(ctx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({ view: "list", widgets }),
    );

    await expect(
      save.handler(makeCtx(null), { widgets, view: "cards" } as never),
    ).rejects.toThrow("Invalid dashboard view");
  });

  it("preserves an existing stored view when saving widgets without a view", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      view: "list",
      widgets: createDefaultDashboardWidgets(),
    });

    await save.handler(ctx, { widgets: createDefaultDashboardWidgets() });

    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({ view: "list" }),
    );
  });

  it("upserts an existing layout for the current user", async () => {
    const existing = {
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      widgets: createDefaultDashboardWidgets(),
      layoutVersion: 2,
      updatedAt: 100,
    };
    const ctx = makeCtx(existing);
    const widgets = [
      { widgetId: "balance", visible: false, span: 2, x: 0, y: 0, h: 2 },
      { widgetId: "monthly-spend", visible: true, span: 1, x: 1, y: 0, h: 2 },
      { widgetId: "needs-attention", visible: true, span: 1, x: 2, y: 0, h: 2 },
      { widgetId: "recent-activity", visible: true, span: 3, x: 0, y: 2, h: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3, x: 0, y: 5, h: 3 },
    ];

    const result = await save.handler(ctx, { widgets });

    expect(result).toEqual({ id: "layout-1" });
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({
        widgets,
        layoutVersion: 2,
        updatedAt: expect.any(Number),
      }),
    );
    expect(ctx.db.insert).not.toHaveBeenCalled();
    expect(ctx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);
  });

  it("rejects invalid widget widths", async () => {
    const ctx = makeCtx(null);
    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "balance", visible: true, span: 4, x: 0, y: 0, h: 2 }],
      } as never),
    ).rejects.toThrow("Invalid dashboard widget width");
  });

  it("rejects duplicate widget IDs", async () => {
    const ctx = makeCtx(null);
    await expect(
      save.handler(ctx, {
        widgets: [
          { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
          { widgetId: "balance", visible: false, span: 2, x: 0, y: 0, h: 2 },
        ],
      }),
    ).rejects.toThrow("Duplicate dashboard widget");
  });

  it("rejects unknown widget IDs", async () => {
    const ctx = makeCtx(null);
    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "made-up", visible: true, span: 1, x: 0, y: 0, h: 2 }],
      }),
    ).rejects.toThrow("Unknown dashboard widget");
  });

  it("rejects excessive, empty and malformed widget arrays", async () => {
    const ctx = makeCtx(null);
    await expect(save.handler(ctx, { widgets: [] })).rejects.toThrow(
      "Dashboard layout must include at least one widget",
    );

    const excessive = [
      ...createDefaultDashboardWidgets(),
      { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
    ];
    await expect(save.handler(ctx, { widgets: excessive })).rejects.toThrow(
      "Dashboard layout cannot contain more than 5 widgets",
    );

    await expect(
      save.handler(ctx, { widgets: [null] } as never),
    ).rejects.toThrow("Invalid dashboard widget");

    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "balance", visible: true, x: 0, y: 0, h: 2 }],
      } as never),
    ).rejects.toThrow("Invalid dashboard widget width");

    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "balance", visible: "yes", span: 1, x: 0, y: 0, h: 2 }],
      } as never),
    ).rejects.toThrow("Invalid dashboard widget visibility");
  });

  it("rejects writes from users without write access", async () => {
    mockAssertOrgWriteAccess.mockRejectedValueOnce(
      new Error("You do not have permission to write in this organisation"),
    );
    const ctx = makeCtx({ _id: "layout-1", userId: "user-1", orgId: "org-1" });

    await expect(
      save.handler(ctx, { widgets: createDefaultDashboardWidgets() }),
    ).rejects.toThrow("You do not have permission to write in this organisation");

    expect(ctx.db.insert).not.toHaveBeenCalled();
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("does not persist anything when validation fails", async () => {
    const ctx = makeCtx(null);
    await expect(
      save.handler(ctx, {
        widgets: [{ widgetId: "balance", visible: true, span: 9, x: 0, y: 0, h: 2 }],
      } as never),
    ).rejects.toThrow();

    expect(ctx.db.insert).not.toHaveBeenCalled();
    expect(ctx.db.patch).not.toHaveBeenCalled();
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
    expect(mockAssertOrgWriteAccess).toHaveBeenCalledWith(ctx, "org-1", "user-1");
    expect(ctx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({
        userId: "user-1",
        orgId: "org-1",
        widgets: createDefaultDashboardWidgets(),
        view: "list",
        layoutVersion: 2,
      }),
    );
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("updates the view on an existing layout without touching widgets", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      view: "grid",
      widgets: createDefaultDashboardWidgets(),
    });
    const result = await setView.handler(ctx, { view: "list" });

    expect(result).toEqual({ id: "layout-1", view: "list" });
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({ view: "list", layoutVersion: 2 }),
    );
    expect(ctx.db.insert).not.toHaveBeenCalled();
  });

  it("rejects invalid views and writes without permission", async () => {
    await expect(
      setView.handler(makeCtx(null), { view: "cards" } as never),
    ).rejects.toThrow("Invalid dashboard view");

    mockAssertOrgWriteAccess.mockRejectedValueOnce(
      new Error("You do not have permission to write in this organisation"),
    );
    const ctx = makeCtx({ _id: "layout-1", userId: "user-1", orgId: "org-1" });
    await expect(setView.handler(ctx, { view: "list" })).rejects.toThrow(
      "You do not have permission to write in this organisation",
    );
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("scopes view updates to the authenticated user and organisation", async () => {
    const ctx = makeCtx({ _id: "layout-1", userId: "user-1", orgId: "org-1", view: "grid" });
    await setView.handler(ctx, { view: "list" });

    expect(ctx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);

    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-2", orgId: "org-2" });
    const otherCtx = makeCtx(null);
    await setView.handler(otherCtx, { view: "grid" });

    expect(otherCtx.eqCalls).toEqual([
      ["userId", "user-2"],
      ["orgId", "org-2"],
    ]);
    expect(otherCtx.db.insert).toHaveBeenCalledWith(
      "dashboardLayouts",
      expect.objectContaining({ userId: "user-2", orgId: "org-2", view: "grid" }),
    );
  });
});

describe("dashboardLayouts.reset", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireAuthenticatedOrg.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockAssertOrgWriteAccess.mockResolvedValue(undefined);
  });

  it("restores default widgets while preserving the stored view", async () => {
    const ctx = makeCtx({
      _id: "layout-1",
      userId: "user-1",
      orgId: "org-1",
      view: "list",
      widgets: [{ widgetId: "balance", visible: false, span: 3 }],
    });
    const result = await reset.handler(ctx, {});

    expect(result).toEqual({ reset: true });
    expect(mockAssertOrgWriteAccess).toHaveBeenCalledWith(ctx, "org-1", "user-1");
    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-1",
      expect.objectContaining({
        widgets: createDefaultDashboardWidgets(),
        view: "list",
        layoutVersion: 2,
      }),
    );
    expect(ctx.db.delete).not.toHaveBeenCalled();
    expect(ctx.eqCalls).toEqual([
      ["userId", "user-1"],
      ["orgId", "org-1"],
    ]);
  });

  it("restores a legacy row without a view to grid defaults", async () => {
    const ctx = makeCtx({
      _id: "layout-legacy",
      userId: "user-1",
      orgId: "org-1",
      widgets: [{ widgetId: "balance", visible: false, span: 2 }],
    });
    await reset.handler(ctx, {});

    expect(ctx.db.patch).toHaveBeenCalledWith(
      "layout-legacy",
      expect.objectContaining({
        widgets: createDefaultDashboardWidgets(),
        view: "grid",
      }),
    );
  });

  it("rejects resets from users without write access", async () => {
    mockAssertOrgWriteAccess.mockRejectedValueOnce(
      new Error("You do not have permission to write in this organisation"),
    );
    const ctx = makeCtx({ _id: "layout-1", userId: "user-1", orgId: "org-1" });

    await expect(reset.handler(ctx, {})).rejects.toThrow(
      "You do not have permission to write in this organisation",
    );
    expect(ctx.db.patch).not.toHaveBeenCalled();
  });

  it("is a no-op when no layout exists", async () => {
    const ctx = makeCtx(null);
    const result = await reset.handler(ctx, {});

    expect(result).toEqual({ reset: true });
    expect(ctx.db.patch).not.toHaveBeenCalled();
    expect(ctx.db.delete).not.toHaveBeenCalled();
  });
});
