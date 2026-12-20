import { describe, it, expect, vi, beforeEach } from "vitest";
import { ref } from "vue";
import { useConvexMutation, useConvexQuery } from "convex-vue";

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
  const savePending = ref(false);
  const resetPending = ref(false);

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
    return { mutate: saveMutate, error: ref(null), isPending: savePending } as never;
  });

  return {
    queryData,
    queryError,
    queryPending,
    saveMutate,
    resetMutate,
    savePending,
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

    expect(result.layout.value).toEqual([
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ]);
    expect(result.visibleWidgets.value).toHaveLength(5);
    expect(result.editMode.value).toBe(false);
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
      span: 2,
    });
    expect(result.layout.value).toHaveLength(5);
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
    result.moveWidget("monthly-spend", -1);
    result.setWidgetSpan("monthly-spend", 2);

    expect(result.draftLayout.value[0]).toEqual({
      widgetId: "monthly-spend",
      visible: true,
      span: 2,
    });
    expect(result.draftLayout.value[1]?.visible).toBe(false);

    result.cancelEditing();
    expect(result.editMode.value).toBe(false);
    expect(result.layout.value[0]?.widgetId).toBe("balance");
    expect(result.layout.value[0]?.visible).toBe(true);
  });

  it("reorders a widget in the local draft and discards it on cancel", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    result.startEditing();
    result.reorderWidget("upcoming-bills", "balance", "before");
    expect(result.draftLayout.value.map((widget) => widget.widgetId)).toEqual([
      "upcoming-bills",
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
    ]);

    result.cancelEditing();
    expect(result.draftLayout.value.map((widget) => widget.widgetId)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
  });

  it("saves the draft layout and leaves edit mode", async () => {
    setup();
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();
    const mutations = vi.mocked(useConvexMutation).mock.results;

    result.startEditing();
    result.toggleWidget("needs-attention");
    result.setWidgetSpan("balance", 2);

    await expect(result.saveLayout()).resolves.toBe(true);

    const saveMutate = mutations[0]?.value?.mutate as ReturnType<typeof vi.fn>;
    expect(saveMutate).toHaveBeenCalledWith({
      widgets: result.layout.value,
    });
    expect(saveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        widgets: expect.arrayContaining([
          { widgetId: "needs-attention", visible: false, span: 1 },
          { widgetId: "balance", visible: true, span: 2 },
        ]),
      }),
    );
    expect(result.editMode.value).toBe(false);
    expect(result.layout.value.find((widget) => widget.widgetId === "balance")?.span).toBe(2);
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
    expect(result.error.value).toBe("Save failed");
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
    expect(result.layout.value).toEqual([
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ]);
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

    expect(result.error.value).toBe("Reset failed");
    expect(result.editMode.value).toBe(true);
    expect(result.layout.value[0]).toEqual({ widgetId: "balance", visible: false, span: 3 });
  });

  it("surfaces loading errors and saving state", async () => {
    setup({
      error: new Error("Unable to load"),
      pending: true,
    });
    const { useDashboardLayout } = await import("../../app/composables/useDashboardLayout");
    const result = useDashboardLayout();

    expect(result.error.value).toBe("Unable to load");
    expect(result.isLoading.value).toBe(true);

    const savePending = vi.mocked(useConvexMutation).mock.results[0]?.value?.isPending as {
      value: boolean;
    };
    savePending.value = true;
    expect(result.isSaving.value).toBe(true);
  });
});
