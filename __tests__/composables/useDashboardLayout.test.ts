import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { useConvexMutation, useConvexQuery } from "convex-vue";
import { createDefaultLayout } from "../../app/utils/dashboardLayout";

vi.mock("convex-vue", () => ({
  useConvexQuery: vi.fn(),
  useConvexMutation: vi.fn(),
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    functions: {
      dashboardLayouts: {
        get: { kind: "get" },
        save: { kind: "save" },
        reset: { kind: "reset" },
        setView: { kind: "setView" },
      },
    },
  },
}));

function setup(options: {
  data?: unknown;
  error?: Error | null;
  pending?: boolean;
} = {}) {
  const queryData = ref<unknown>(options.data ?? null);
  const queryError = ref<Error | null>(options.error ?? null);
  const queryPending = ref(options.pending ?? false);
  const saveMutate = vi.fn().mockResolvedValue({ id: "layout-1" });
  const resetMutate = vi.fn().mockResolvedValue({ reset: true });
  const viewMutate = vi.fn().mockResolvedValue({ id: "layout-1", view: "list" });
  const savePending = ref(false);
  const resetPending = ref(false);
  const viewPending = ref(false);

  vi.mocked(useConvexQuery).mockReturnValue({
    data: queryData,
    error: queryError,
    isPending: queryPending,
    suspense: vi.fn(),
  } as never);

  vi.mocked(useConvexMutation).mockImplementation((reference: unknown) => {
    const kind = (reference as { kind?: string } | undefined)?.kind;
    if (kind === "reset") {
      return { mutate: resetMutate, error: ref(null), isPending: resetPending } as never;
    }
    if (kind === "setView") {
      return { mutate: viewMutate, error: ref(null), isPending: viewPending } as never;
    }
    return { mutate: saveMutate, error: ref(null), isPending: savePending } as never;
  });

  return {
    queryData,
    queryError,
    queryPending,
    saveMutate,
    resetMutate,
    viewMutate,
    savePending,
    viewPending,
  };
}

describe("useDashboardLayout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("falls back to the default layout when no layout is stored", async () => {
    setup({ data: null });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    expect(result.layout.value).toEqual(createDefaultLayout());
    expect(result.visibleWidgets.value).toHaveLength(5);
    expect(result.view.value).toBe("grid");
    expect(result.editMode.value).toBe(false);
  });

  it("reads the stored view and falls back to grid for invalid values", async () => {
    setup({ data: { widgets: [], view: "list" } });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const listResult = useDashboardLayout();
    expect(listResult.view.value).toBe("list");

    setup({ data: { widgets: [], view: "invalid" } });
    const gridResult = useDashboardLayout();
    expect(gridResult.view.value).toBe("grid");
  });

  it("changes the view optimistically and reverts on failure", async () => {
    const mocks = setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    await expect(result.setView("list")).resolves.toBe(true);
    expect(mocks.viewMutate).toHaveBeenCalledWith({ view: "list" });
    expect(result.view.value).toBe("list");

    mocks.viewMutate.mockRejectedValueOnce(new Error("View update failed"));
    await expect(result.setView("grid")).resolves.toBe(false);
    expect(result.view.value).toBe("list");
    expect(result.error.value).toBe("Unable to change dashboard view");

    expect(await result.setView("list")).toBe(true);
  });

  it("merges stored layouts with registry defaults", async () => {
    setup({
      data: {
        widgets: [
          { widgetId: "upcoming-bills", visible: false, span: 2 },
          { widgetId: "unknown-widget", visible: true, span: 1 },
        ],
      },
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    expect(result.layout.value[0]).toEqual({
      widgetId: "upcoming-bills",
      visible: false,
      section: "list",
    });
    expect(result.layout.value).toHaveLength(15);
    expect(result.visibleWidgets.value.some((widget) => widget.widgetId === "upcoming-bills")).toBe(
      false,
    );
  });

  it("edits a local draft and discards changes on cancel", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    result.toggleWidget("balance");
    expect(result.layout.value[0]?.visible).toBe(true);

    result.startEditing();
    expect(result.editMode.value).toBe(true);
    result.toggleWidget("balance");

    expect(result.draftLayout.value[0]).toEqual({
      widgetId: "balance",
      visible: false,
      section: "grid",
    });
    expect(result.draftLayout.value[1]?.visible).toBe(true);

    result.cancelEditing();
    expect(result.editMode.value).toBe(false);
    expect(result.layout.value[0]?.widgetId).toBe("balance");
    expect(result.layout.value[0]?.visible).toBe(true);
  });

  it("reorders all widgets in the local draft and discards changes on cancel", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    result.startEditing();
    result.toggleWidget("monthly-spend");
    const initialIds = result.draftLayout.value.map((widget) => widget.widgetId);
    const reorderedIds = [
      "needs-attention",
      "balance",
      "monthly-spend",
      ...initialIds.filter(
        (id) => !["needs-attention", "balance", "monthly-spend"].includes(id),
      ),
    ];
    result.reorderWidgets(reorderedIds);
    expect(result.draftLayout.value.map((widget) => widget.widgetId)).toEqual(reorderedIds);
    expect(result.draftLayout.value[2]).toEqual({
      widgetId: "monthly-spend",
      visible: false,
      section: "grid",
    });

    result.cancelEditing();
    expect(result.draftLayout.value.map((widget) => widget.widgetId)).toEqual(initialIds);
    expect(result.draftLayout.value.every((widget) => widget.visible)).toBe(false);
    expect(result.draftLayout.value.slice(0, 5).every((widget) => widget.visible)).toBe(true);
  });
  it("saves the draft layout and leaves edit mode", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const mutations = vi.mocked(useConvexMutation).mock.results;

    result.startEditing();
    result.toggleWidget("needs-attention");

    await expect(result.saveLayout()).resolves.toBe(true);

    const saveMutate = mutations[0]?.value?.mutate as ReturnType<typeof vi.fn>;
    expect(saveMutate).toHaveBeenCalledWith({
      widgets: result.layout.value,
      view: "grid",
      hybridSections: ["grid", "list"],
      widgetSettings: {},
    });
    expect(saveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        view: "grid",
        widgets: expect.arrayContaining([
          expect.objectContaining({ widgetId: "needs-attention", visible: false }),
          expect.objectContaining({ widgetId: "balance", visible: true }),
        ]),
      }),
    );
    expect(result.editMode.value).toBe(false);
    expect(result.layout.value.find((widget) => widget.widgetId === "needs-attention")?.visible).toBe(
      false,
    );
  });

  it("keeps edit mode and exposes an error when saving fails", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const saveMutate = vi.mocked(useConvexMutation).mock.results[0]?.value?.mutate as ReturnType<
      typeof vi.fn
    >;
    saveMutate.mockRejectedValueOnce(new Error("Save failed"));

    result.startEditing();
    result.toggleWidget("balance");

    await expect(result.saveLayout()).resolves.toBe(false);
    expect(result.editMode.value).toBe(true);
    expect(result.error.value).toBe("Unable to save dashboard layout");
    expect(result.layout.value.find((widget) => widget.widgetId === "balance")?.visible).toBe(false);
  });

  it("resets to the default layout and leaves edit mode", async () => {
    setup({
      data: {
        widgets: [
          { widgetId: "balance", visible: false, span: 3 },
          { widgetId: "monthly-spend", visible: true, span: 1 },
          { widgetId: "needs-attention", visible: true, span: 1 },
          { widgetId: "recent-activity", visible: true, span: 3 },
          { widgetId: "upcoming-bills", visible: true, span: 3 },
        ],
      },
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const resetMutate = vi.mocked(useConvexMutation).mock.results[1]?.value?.mutate as ReturnType<
      typeof vi.fn
    >;

    result.startEditing();
    await expect(result.resetToDefault()).resolves.toBe(true);

    expect(resetMutate).toHaveBeenCalledWith({});
    expect(result.editMode.value).toBe(false);
    expect(result.layout.value).toEqual(createDefaultLayout());
  });

  it("keeps edit mode and exposes an error when resetting fails", async () => {
    setup({
      data: {
        widgets: [
          { widgetId: "balance", visible: false, span: 3 },
          { widgetId: "monthly-spend", visible: true, span: 1 },
          { widgetId: "needs-attention", visible: true, span: 1 },
          { widgetId: "recent-activity", visible: true, span: 3 },
          { widgetId: "upcoming-bills", visible: true, span: 3 },
        ],
      },
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const resetMutate = vi.mocked(useConvexMutation).mock.results[1]?.value?.mutate as ReturnType<
      typeof vi.fn
    >;
    resetMutate.mockRejectedValueOnce(new Error("Reset failed"));

    result.startEditing();
    await expect(result.resetToDefault()).resolves.toBe(false);

    expect(result.error.value).toBe("Unable to reset dashboard layout");
    expect(result.editMode.value).toBe(true);
    expect(result.layout.value[0]).toEqual({ widgetId: "balance", visible: false, section: "grid" });
  });

  it("surfaces loading errors and saving state", async () => {
    setup({
      error: new Error("Unable to load"),
      pending: true,
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    expect(result.error.value).toBe("Unable to load your dashboard layout");
    expect(result.isLoading.value).toBe(true);

    const savePending = vi.mocked(useConvexMutation).mock.results[0]?.value?.isPending as {
      value: boolean;
    };
    savePending.value = true;
    expect(result.isSaving.value).toBe(true);
  });

  it("reads, drafts, saves and resets widget settings", async () => {
    setup({
      data: {
        widgets: createDefaultLayout(),
        widgetSettings: { "budget-goal": { goalId: "goal-1" } },
      },
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const saveMutate = vi.mocked(useConvexMutation).mock.results[0]?.value?.mutate as ReturnType<
      typeof vi.fn
    >;

    expect(result.widgetSettings.value).toEqual({ "budget-goal": { goalId: "goal-1" } });

    result.startEditing();
    result.setWidgetSetting("top-categories", { category: "Groceries" });
    expect(result.widgetSettings.value).toEqual({
      "budget-goal": { goalId: "goal-1" },
      "top-categories": { category: "Groceries" },
    });
    result.cancelEditing();
    expect(result.widgetSettings.value).toEqual({ "budget-goal": { goalId: "goal-1" } });

    result.startEditing();
    result.setWidgetSetting("budget-goal", { goalId: null });
    result.setWidgetSetting("top-categories", { category: "Transport" });
    expect(result.widgetSettings.value).toEqual({ "top-categories": { category: "Transport" } });
    await expect(result.saveLayout()).resolves.toBe(true);
    expect(saveMutate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        widgetSettings: { "top-categories": { category: "Transport" } },
      }),
    );
    expect(result.widgetSettings.value).toEqual({ "top-categories": { category: "Transport" } });
  });

  it("bulk updates visibility and moves widgets to a section at an index", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    result.startEditing();
    result.setWidgetsVisibility(["storage-usage", "receipt-inbox"], true);
    expect(
      result.draftLayout.value.find((widget) => widget.widgetId === "storage-usage")?.visible,
    ).toBe(true);
    expect(
      result.draftLayout.value.find((widget) => widget.widgetId === "receipt-inbox")?.visible,
    ).toBe(true);

    result.moveWidgetToSectionAt("balance", "list", 0);
    const listIds = result.draftLayout.value
      .filter((widget) => widget.section === "list")
      .map((widget) => widget.widgetId);
    expect(listIds[0]).toBe("balance");
    expect(result.draftLayout.value.find((widget) => widget.widgetId === "balance")?.section).toBe(
      "list",
    );
    expect(
      result.draftLayout.value
        .filter((widget) => widget.section === "grid")
        .map((widget) => widget.widgetId),
    ).toEqual([
      "monthly-spend",
      "needs-attention",
      "spending-pace",
      "recurring-total",
      "uncategorised-expenses",
      "storage-usage",
    ]);
  });

  it("undoes a save through persistence and handles undo failure", async () => {
    setup({
      data: {
        widgets: createDefaultLayout(),
        widgetSettings: { "budget-goal": { goalId: "goal-1" } },
      },
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const saveMutate = vi.mocked(useConvexMutation).mock.results[0]?.value?.mutate as ReturnType<
      typeof vi.fn
    >;

    result.startEditing();
    result.toggleWidget("balance");
    result.setWidgetSetting("top-categories", { category: "Groceries" });
    result.moveWidgetToSectionAt("balance", "list", 1);
    await expect(result.saveLayout()).resolves.toBe(true);
    const savedState = result.layout.value;
    expect(result.canUndo.value).toBe(true);

    saveMutate.mockRejectedValueOnce(new Error("Undo failed"));
    await expect(result.undoLastAction()).resolves.toBe(false);
    expect(result.error.value).toBe("Unable to undo change");
    expect(result.layout.value).toEqual(savedState);
    expect(result.canUndo.value).toBe(true);

    await expect(result.undoLastAction()).resolves.toBe(true);
    expect(saveMutate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        widgets: createDefaultLayout(),
        widgetSettings: { "budget-goal": { goalId: "goal-1" } },
      }),
    );
    expect(result.layout.value).toEqual(createDefaultLayout());
    expect(result.widgetSettings.value).toEqual({ "budget-goal": { goalId: "goal-1" } });
    expect(result.canUndo.value).toBe(false);
  });

  it("undoes a reset to restore the saved layout snapshot", async () => {
    const stored = createDefaultLayout().map((widget) =>
      widget.widgetId === "balance" ? { ...widget, visible: false } : widget,
    );
    setup({
      data: {
        widgets: stored,
        hybridSections: ["list", "grid"],
        widgetSettings: { "top-categories": { category: "Groceries" } },
      },
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    await expect(result.resetToDefault()).resolves.toBe(true);
    expect(result.layout.value).toEqual(createDefaultLayout());
    expect(result.widgetSettings.value).toEqual({});

    await expect(result.undoLastAction()).resolves.toBe(true);
    expect(result.layout.value.find((widget) => widget.widgetId === "balance")?.visible).toBe(false);
    expect(result.hybridSections.value).toEqual(["list", "grid"]);
    expect(result.widgetSettings.value).toEqual({ "top-categories": { category: "Groceries" } });
  });

  it("guards duplicate save, reset and undo actions while mutations are pending", async () => {
    const { saveMutate, resetMutate } = setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    let resolveSave!: (value: unknown) => void;
    saveMutate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    result.startEditing();
    result.toggleWidget("balance");
    const firstSave = result.saveLayout();
    expect(result.isSaving.value).toBe(true);
    await expect(result.saveLayout()).resolves.toBe(false);
    expect(saveMutate).toHaveBeenCalledTimes(1);
    resolveSave({ id: "layout-1" });
    await expect(firstSave).resolves.toBe(true);
    expect(result.editMode.value).toBe(false);
    expect(result.isSaving.value).toBe(false);
    expect(result.canUndo.value).toBe(true);

    let resolveReset!: (value: unknown) => void;
    resetMutate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveReset = resolve;
        }),
    );
    const firstReset = result.resetToDefault();
    await expect(result.resetToDefault()).resolves.toBe(false);
    await expect(result.undoLastAction()).resolves.toBe(false);
    expect(resetMutate).toHaveBeenCalledTimes(1);
    resolveReset({ reset: true });
    await expect(firstReset).resolves.toBe(true);
    expect(result.canUndo.value).toBe(true);

    let resolveUndo!: (value: unknown) => void;
    saveMutate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveUndo = resolve;
        }),
    );
    const undo = result.undoLastAction();
    await expect(result.undoLastAction()).resolves.toBe(false);
    expect(saveMutate).toHaveBeenCalledTimes(2);
    resolveUndo({ id: "layout-1" });
    await expect(undo).resolves.toBe(true);
    expect(result.canUndo.value).toBe(false);
  });

  it("handles undo without a snapshot, clearUndo and undo while editing", async () => {
    const { saveMutate } = setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    expect(result.canUndo.value).toBe(false);
    await expect(result.undoLastAction()).resolves.toBe(false);
    expect(saveMutate).not.toHaveBeenCalled();

    result.startEditing();
    result.toggleWidget("balance");
    await expect(result.saveLayout()).resolves.toBe(true);
    expect(result.canUndo.value).toBe(true);
    result.clearUndo();
    expect(result.canUndo.value).toBe(false);
    await expect(result.undoLastAction()).resolves.toBe(false);

    await expect(result.saveLayout()).resolves.toBe(false);
    result.startEditing();
    result.toggleWidget("balance");
    await expect(result.saveLayout()).resolves.toBe(true);
    expect(result.canUndo.value).toBe(true);
    result.startEditing();
    await expect(result.undoLastAction()).resolves.toBe(false);
    expect(result.editMode.value).toBe(true);
  });

  it("does not treat a pending reset as an undo success after resolving", async () => {
    const { saveMutate, resetMutate } = setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    let rejectUndo!: (error: unknown) => void;
    resetMutate.mockResolvedValueOnce({ reset: true });
    await expect(result.resetToDefault()).resolves.toBe(true);
    saveMutate.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          rejectUndo = reject;
        }),
    );
    const undo = result.undoLastAction();
    rejectUndo(new Error("network down"));
    await expect(undo).resolves.toBe(false);
    expect(result.error.value).toBe("Unable to undo change");
    expect(result.canUndo.value).toBe(true);
  });

  it("preserves known validation and permission error messages while sanitising unknown errors", async () => {
    const { saveMutate, viewMutate } = setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    viewMutate.mockRejectedValueOnce(
      new Error("  You do not have permission to write in this organisation  "),
    );
    await expect(result.setView("list")).resolves.toBe(false);
    expect(result.error.value).toBe("You do not have permission to write in this organisation");

    result.startEditing();
    saveMutate.mockRejectedValueOnce(new Error("Dashboard layout must include at least one widget"));
    await expect(result.saveLayout()).resolves.toBe(false);
    expect(result.error.value).toBe("Dashboard layout must include at least one widget");

    saveMutate.mockRejectedValueOnce(new Error("Duplicate dashboard widget"));
    await expect(result.saveLayout()).resolves.toBe(false);
    expect(result.error.value).toBe("Duplicate dashboard widget");

    saveMutate.mockRejectedValueOnce(new Error("Invalid dashboard widget settings"));
    await expect(result.saveLayout()).resolves.toBe(false);
    expect(result.error.value).toBe("Invalid dashboard widget settings");

    saveMutate.mockRejectedValueOnce(new Error("Unknown dashboard widget"));
    await expect(result.saveLayout()).resolves.toBe(false);
    expect(result.error.value).toBe("Unknown dashboard widget");

    saveMutate.mockRejectedValueOnce(new Error("Internal server error details"));
    await expect(result.saveLayout()).resolves.toBe(false);
    expect(result.error.value).toBe("Unable to save dashboard layout");
  });

  it("preserves known load error messages and sanitises unknown ones", async () => {
    const known = setup({ error: new Error("Invalid dashboard view") });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const knownResult = useDashboardLayout();
    expect(knownResult.error.value).toBe("Invalid dashboard view");

    void known;
    setup({ error: new Error("ECONNRESET: upstream secret stack detail") });
    const unknownResult = useDashboardLayout();
    expect(unknownResult.error.value).toBe("Unable to load your dashboard layout");
  });
});

