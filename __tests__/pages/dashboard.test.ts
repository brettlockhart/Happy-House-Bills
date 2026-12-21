/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { computed, h, nextTick, ref } from "vue";

const mockBalance = ref(25);
const mockExpenses = ref<Array<Record<string, unknown>>>([]);
const mockPendingExpenses = ref<Array<Record<string, unknown>>>([]);
const mockSettlements = ref<Array<Record<string, unknown>>>([]);
const mockRecurring = ref<Array<Record<string, unknown>>>([]);
const mockLayoutData = ref<unknown>(null);

let mutationCallCount = 0;
const mockSaveMutate = vi.fn().mockResolvedValue({ id: "layout-1" });
const mockResetMutate = vi.fn().mockResolvedValue({ reset: true });
const mockViewMutate = vi.fn().mockResolvedValue({ id: "layout-1", view: "list" });

vi.mock("convex-vue", () => ({
  useConvexQuery: vi.fn((_reference: unknown, args: unknown) => ({
    data: {
      value:
        typeof args === "function"
          ? { name: "Test Household" }
          : mockLayoutData.value,
    },
    isPending: { value: false },
    error: { value: null },
  })),
  useConvexMutation: vi.fn(() => {
    const mutations = [mockSaveMutate, mockResetMutate, mockViewMutate];
    const mutate = mutations[mutationCallCount % mutations.length] ?? mockSaveMutate;
    mutationCallCount += 1;
    return {
      mutate,
      isPending: { value: false },
      error: { value: null },
    };
  }),
}));

vi.mock("~/composables/useAuth", () => ({
  useAuth: vi.fn(() => ({ userId: { value: "user-1" } })),
}));

vi.mock("~/composables/useExpenses", () => ({
  useBalance: vi.fn(() => ({
    balance: computed(() => mockBalance.value),
    isPending: { value: false },
  })),
  useExpenses: vi.fn(() => ({
    data: computed(() => mockExpenses.value),
    isLoading: { value: false },
  })),
  usePendingExpenses: vi.fn(() => ({
    data: computed(() => mockPendingExpenses.value),
    isLoading: { value: false },
  })),
}));

vi.mock("~/composables/useSettlements", () => ({
  useSettlements: vi.fn(() => ({
    data: computed(() => mockSettlements.value),
    isLoading: { value: false },
  })),
}));

vi.mock("~/composables/useRecurring", () => ({
  useRecurring: vi.fn(() => ({
    items: computed(() => mockRecurring.value),
    isLoading: { value: false },
  })),
}));

vi.mock("~/components/RecentActivity.vue", () => ({
  default: {
    name: "RecentActivity",
    props: ["entries"],
    template: "<div class='recent-activity-stub' />",
  },
}));

const Dashboard = (await import("../../app/pages/index.vue")).default;
const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");

const NuxtLinkStub = {
  props: ["to"],
  setup(
    props: { to?: string | { path?: string } },
    { slots }: { slots: { default?: () => unknown } },
  ) {
    return () =>
      h(
        "a",
        { href: typeof props.to === "string" ? props.to : props.to?.path },
        slots.default?.(),
      );
  },
};

const stubs = { NuxtLink: NuxtLinkStub };

const GRID_WIDTH = 900;
const GRID_GAP = 16;
const CARD_HEIGHT = 256;

function makeRect(left: number, top: number, width: number, height: number): DOMRect {
  return {
    left,
    top,
    width,
    height,
    x: left,
    y: top,
    right: left + width,
    bottom: top + height,
    toJSON: () => ({}),
  } as DOMRect;
}

function columnWidth(columns = 3) {
  return (GRID_WIDTH - GRID_GAP * (columns - 1)) / columns;
}

function layoutColumns(wrapper: ReturnType<typeof mount>) {
  return wrapper.find(".dashboard-grid").classes().includes("dashboard-grid--list") ? 1 : 3;
}

function setGridGeometry(wrapper: ReturnType<typeof mount>) {
  const columns = layoutColumns(wrapper);
  const grid = wrapper.find(".dashboard-grid").element as HTMLElement;
  grid.getBoundingClientRect = () => makeRect(0, 0, GRID_WIDTH, 900);
  const width = columnWidth(columns);
  wrapper.findAll(".dashboard-widget").forEach((widget, index) => {
    const col = index % columns;
    const row = Math.floor(index / columns);
    const rect = makeRect(
      col * (width + GRID_GAP),
      row * (CARD_HEIGHT + GRID_GAP),
      width,
      CARD_HEIGHT,
    );
    (widget.element as HTMLElement).getBoundingClientRect = () => rect;
  });
}

function slotPointer(index: number, grab = 50, columns = 3) {
  const col = index % columns;
  const row = Math.floor(index / columns);
  const width = columnWidth(columns);
  return {
    clientX: col * (width + GRID_GAP) + grab,
    clientY: row * (CARD_HEIGHT + GRID_GAP) + grab,
  };
}

function captureWindowEvents(types: string[]) {
  const handlers = new Map<string, Set<EventListener>>();
  for (const type of types) handlers.set(type, new Set());
  const originalAdd = window.addEventListener;
  const originalRemove = window.removeEventListener;
  window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null) => {
    if (typeof listener === "function" && handlers.has(type)) {
      handlers.get(type)?.add(listener as EventListener);
    }
  }) as typeof window.addEventListener;
  window.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null) => {
    if (typeof listener === "function") handlers.get(type)?.delete(listener as EventListener);
  }) as typeof window.removeEventListener;
  return {
    trigger(type: string, event: Event) {
      for (const handler of handlers.get(type) ?? []) handler(event);
    },
    restore() {
      window.addEventListener = originalAdd;
      window.removeEventListener = originalRemove;
    },
  };
}

function currentMonthDate(day = 10) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}-${String(day).padStart(2, "0")}`;
}

function widgetOrder(wrapper: ReturnType<typeof mount>): string[] {
  return wrapper
    .findAll(".dashboard-widget")
    .map((widget) => widget.attributes("data-widget-id") ?? "");
}

function findButton(wrapper: ReturnType<typeof mount>, text: string) {
  const button = wrapper.findAll("button").find((item) => item.text().trim() === text);
  expect(button, `button "${text}"`).toBeTruthy();
  return button!;
}

function findButtonByLabel(wrapper: ReturnType<typeof mount>, label: string) {
  const button = wrapper.findAll("button").find((item) => item.attributes("aria-label") === label);
  expect(button, `button labelled "${label}"`).toBeTruthy();
  return button!;
}

async function clickButton(wrapper: ReturnType<typeof mount>, text: string) {
  findButton(wrapper, text).element.click();
  await nextTick();
}

async function clickButtonByLabel(wrapper: ReturnType<typeof mount>, label: string) {
  findButtonByLabel(wrapper, label).element.click();
  await nextTick();
}

function startCardDrag(
  wrapper: ReturnType<typeof mount>,
  widgetId: string,
): { element: Element; grab: number; startX: number; startY: number } {
  setGridGeometry(wrapper);
  const content = wrapper.find(
    `.dashboard-widget[data-widget-id="${widgetId}"] .dashboard-widget__content`,
  );
  const wrapperEl = wrapper.find(`.dashboard-widget[data-widget-id="${widgetId}"]`).element as HTMLElement;
  const rect = wrapperEl.getBoundingClientRect();
  const grab = 50;
  const startX = rect.left + grab;
  const startY = rect.top + grab;
  content.element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: startX,
      clientY: startY,
      button: 0,
    }),
  );
  return { element: content.element, grab, startX, startY };
}

async function dragCardToSlot(
  wrapper: ReturnType<typeof mount>,
  widgetId: string,
  slotIndex: number,
  options: { release?: boolean } = {},
) {
  const drag = startCardDrag(wrapper, widgetId);
  const point = slotPointer(slotIndex, drag.grab, layoutColumns(wrapper));
  drag.element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, ...point }));
  await nextTick();
  if (options.release !== false) {
    drag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, ...point }));
    await nextTick();
  }
  return { ...drag, point };
}

describe("Dashboard page", () => {
  beforeEach(() => {
    mockBalance.value = 25;
    mockExpenses.value = [];
    mockPendingExpenses.value = [];
    mockSettlements.value = [];
    mockRecurring.value = [];
    mockLayoutData.value = null;
    mutationCallCount = 0;
    mockSaveMutate.mockReset();
    mockSaveMutate.mockResolvedValue({ id: "layout-1" });
    mockResetMutate.mockReset();
    mockResetMutate.mockResolvedValue({ reset: true });
    mockViewMutate.mockReset();
    mockViewMutate.mockResolvedValue({ id: "layout-1", view: "list" });
  });

  it("renders the default widget layout and links", () => {
    mockExpenses.value = [
      {
        _id: "exp-1",
        date: currentMonthDate(5),
        amount: 42.5,
        category: "Groceries",
        notes: "Weekly shop",
        status: "approved",
        ocrNeedsReview: true,
      },
      {
        _id: "exp-2",
        date: currentMonthDate(6),
        amount: 10,
        category: "Transport",
        notes: "Bus",
        status: "pending",
      },
      {
        _id: "exp-3",
        date: "2025-01-01",
        amount: 99,
        category: "Old",
        notes: "Last year",
        status: "approved",
      },
    ];
    mockPendingExpenses.value = [{ _id: "exp-2" }];
    mockSettlements.value = [
      { _id: "set-1", date: currentMonthDate(4), amount: 20, fromUser: "user-1", status: "settled" },
    ];
    mockRecurring.value = [
      { _id: "rec-1", name: "Rent", amount: 1200, nextDue: "2026-12-01", active: true },
      { _id: "rec-2", name: "Internet", amount: 60, nextDue: "2026-12-15", active: true },
      { _id: "rec-3", name: "Paused", amount: 10, nextDue: "2026-12-05", active: false },
    ];

    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.text()).toContain("Test Household");
    expect(wrapper.text()).toContain("You owe $25.00");
    expect(wrapper.text()).toContain("Spent this month");
    expect(wrapper.text()).toContain("$42.50");
    expect(wrapper.text()).toContain("1 expense awaiting approval");
    expect(wrapper.text()).toContain("1 receipt to verify");
    expect(wrapper.text()).toContain("Upcoming bills");
    expect(wrapper.text()).toContain("Rent");
    expect(wrapper.text()).not.toContain("Paused");
    expect(wrapper.find(".dashboard-grid").exists()).toBe(true);
    expect(wrapper.find(".hhb-entry-list").exists()).toBe(false);
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);

    const hrefs = wrapper.findAll("a").map((link) => link.attributes("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining(["/expenses", "/analytics", "/receipts", "/recurring"]),
    );

    const activity = wrapper.findComponent({ name: "RecentActivity" });
    expect(activity.props("entries")).toHaveLength(3);
    expect(activity.props("entries")[0]).toMatchObject({ id: "exp-2" });
  });

  it("shows caught-up, settled and empty upcoming bills states", () => {
    mockBalance.value = 0;
    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.text()).toContain("You're all settled up!");
    expect(wrapper.text()).toContain("You're all caught up.");
    expect(wrapper.text()).toContain("Upcoming bills");
    expect(wrapper.text()).toContain("No upcoming bills");
    expect(wrapper.findComponent({ name: "RecentActivity" }).props("entries")).toEqual([]);
  });

  it("shares one set of widget data subscriptions across the dashboard", async () => {
    const { useBalance, useExpenses, usePendingExpenses } = await import("~/composables/useExpenses");
    const { useSettlements } = await import("~/composables/useSettlements");
    const { useRecurring } = await import("~/composables/useRecurring");
    vi.mocked(useBalance).mockClear();
    vi.mocked(useExpenses).mockClear();
    vi.mocked(usePendingExpenses).mockClear();
    vi.mocked(useSettlements).mockClear();
    vi.mocked(useRecurring).mockClear();

    const wrapper = mount(Dashboard, { global: { stubs } });
    expect(useBalance).toHaveBeenCalledTimes(1);
    expect(useExpenses).toHaveBeenCalledTimes(1);
    expect(usePendingExpenses).toHaveBeenCalledTimes(1);
    expect(useSettlements).toHaveBeenCalledTimes(1);
    expect(useRecurring).toHaveBeenCalledTimes(1);
    wrapper.unmount();
  });

  it("moves keyboard focus into and out of edit mode", async () => {
    const focusSpy = vi.spyOn(HTMLElement.prototype, "focus").mockImplementation(() => {});
    const wrapper = mount(Dashboard, { global: { stubs } });

    await clickButton(wrapper, "Edit dashboard");
    await flushPromises();
    expect(focusSpy.mock.contexts).toContain(wrapper.find(".dashboard-edit-toolbar").element);

    await clickButton(wrapper, "Cancel");
    await flushPromises();
    expect(focusSpy.mock.contexts).toContain(findButton(wrapper, "Edit dashboard").element);
    focusSpy.mockRestore();
  });

  it("shows all cards in edit mode with visibility controls and no resize tools", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    expect(wrapper.find(".dashboard-edit-toolbar").exists()).toBe(true);
    expect(wrapper.find(".dashboard-manager").exists()).toBe(false);
    expect(wrapper.find(".dashboard-grid").classes()).toContain("dashboard-grid--editing");
    expect(wrapper.findAll(".dashboard-widget")).toHaveLength(5);
    expect(wrapper.findAll(".dashboard-widget__visibility-toggle")).toHaveLength(5);
    expect(wrapper.find(".dashboard-widget__resize-handle").exists()).toBe(false);
    expect(wrapper.find(".dashboard-widget__resize-height-handle").exists()).toBe(false);
    expect(wrapper.find("#dashboard-span-balance").exists()).toBe(false);
    expect(wrapper.find(".dashboard-widget__hidden-badge").exists()).toBe(false);
    expect(wrapper.find(".dashboard-grid").attributes("role")).toBe("list");
    const balance = wrapper.find('.dashboard-widget[data-widget-id="balance"]');
    expect(balance.attributes("role")).toBe("listitem");
    expect(balance.find(".dashboard-widget__content").attributes("inert")).toBeDefined();
  });
  it("reorders cards by dragging in the uniform grid", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const drag = await dragCardToSlot(wrapper, "balance", 2, { release: false });

    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes(),
    ).toContain("dashboard-widget--dragging");
    expect(wrapper.find(".dashboard-grid-placeholder").text()).toBe("Drop here");

    drag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, ...drag.point }));
    await nextTick();
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);

    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; visible: boolean }>;
    };
    expect(payload.widgets.map((widget) => widget.widgetId)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
  });

  it("does not start dragging on a click without movement", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridGeometry(wrapper);
    const content = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__content',
    );
    content.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 100,
        clientY: 60,
        button: 0,
      }),
    );
    content.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 102, clientY: 61 }),
    );
    await nextTick();
    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
    content.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 102, clientY: 61 }),
    );
    await nextTick();
    expect(widgetOrder(wrapper)[0]).toBe("balance");
    expect(mockSaveMutate).not.toHaveBeenCalled();
  });

  it("restores the order when a drag is cancelled by Escape, pointer cancel or blur", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    const drag = await dragCardToSlot(wrapper, "balance", 2, { release: false });
    expect(widgetOrder(wrapper)[0]).toBe("monthly-spend");
    drag.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
    expect(widgetOrder(wrapper)[0]).toBe("balance");

    const windowEvents = captureWindowEvents(["blur"]);
    try {
      const secondDrag = await dragCardToSlot(wrapper, "balance", 2, { release: false });
      expect(widgetOrder(wrapper)[0]).toBe("monthly-spend");
      windowEvents.trigger("blur", new Event("blur"));
      await nextTick();
      expect(widgetOrder(wrapper)[0]).toBe("balance");
      expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
      secondDrag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      await nextTick();
      expect(widgetOrder(wrapper)[0]).toBe("balance");
    } finally {
      windowEvents.restore();
    }
  });

  it("continues dragging after pointer capture is lost and commits on window pointerup", async () => {
    const windowEvents = captureWindowEvents(["pointermove", "pointerup", "pointercancel"]);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      setGridGeometry(wrapper);
      const content = wrapper.find(
        '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__content',
      );
      content.element.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          clientX: 50,
          clientY: 50,
          button: 0,
        }),
      );
      const point = slotPointer(2);
      windowEvents.trigger("pointermove", new MouseEvent("pointermove", point));
      await nextTick();
      expect(widgetOrder(wrapper)[0]).toBe("monthly-spend");

      wrapper
        .find('.dashboard-widget[data-widget-id="balance"]')
        .element.dispatchEvent(new Event("lostpointercapture"));
      await nextTick();
      expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(true);

      windowEvents.trigger("pointerup", new MouseEvent("pointerup", point));
      await nextTick();
      expect(widgetOrder(wrapper)).toEqual([
        "monthly-spend",
        "needs-attention",
        "balance",
        "recent-activity",
        "upcoming-bills",
      ]);
    } finally {
      windowEvents.restore();
    }
  });

  it("hides and shows cards with the card visibility toggle", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    await clickButtonByLabel(wrapper, "Hide Household balance");
    const balance = wrapper.find('.dashboard-widget[data-widget-id="balance"]');
    expect(balance.exists()).toBe(true);
    expect(balance.classes()).toContain("dashboard-widget--hidden");
    expect(balance.attributes("data-visible")).toBe("false");
    expect(balance.find(".dashboard-widget__hidden-badge").text()).toBe("Hidden");

    await clickButtonByLabel(wrapper, "Show Household balance");
    expect(balance.classes()).not.toContain("dashboard-widget--hidden");
    expect(balance.attributes("data-visible")).toBe("true");

    await clickButtonByLabel(wrapper, "Hide Spent this month");
    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; visible: boolean }>;
    };
    expect(payload.widgets.find((widget) => widget.widgetId === "monthly-spend")?.visible).toBe(
      false,
    );
  });

  it("reorders focused cards with the keyboard", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    const balance = wrapper.find('.dashboard-widget[data-widget-id="balance"]');
    expect(balance.attributes("tabindex")).toBe("0");
    balance.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(widgetOrder(wrapper).slice(0, 2)).toEqual(["monthly-spend", "balance"]);

    wrapper
      .find('.dashboard-widget[data-widget-id="balance"]')
      .element.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
      );
    await nextTick();
    expect(widgetOrder(wrapper).slice(0, 2)).toEqual(["balance", "monthly-spend"]);
  });
  it("supports cancel, reset and all-hidden recovery", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await clickButton(wrapper, "Cancel");
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);

    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await clickButton(wrapper, "Reset to default");
    await flushPromises();
    expect(mockResetMutate).toHaveBeenCalledWith({});
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);

    mockLayoutData.value = {
      widgets: createDefaultLayout().map((widget) => ({ ...widget, visible: false })),
    };
    const hiddenWrapper = mount(Dashboard, { global: { stubs } });
    expect(hiddenWrapper.findAll(".dashboard-widget")).toHaveLength(0);
    expect(hiddenWrapper.text()).toContain("No widgets are visible");
    await clickButton(hiddenWrapper, "Edit dashboard");
    expect(hiddenWrapper.findAll(".dashboard-widget")).toHaveLength(5);
    expect(hiddenWrapper.findAll(".dashboard-widget__hidden-badge")).toHaveLength(5);
    await clickButtonByLabel(hiddenWrapper, "Show Household balance");
    expect(
      hiddenWrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-visible"),
    ).toBe("true");
    await clickButton(hiddenWrapper, "Save");
    await flushPromises();
    expect(hiddenWrapper.findAll(".dashboard-widget")).toHaveLength(1);
  });

  it("reorders cards in list view by drag and keyboard", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "List");
    await flushPromises();
    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find(".dashboard-grid").classes()).toContain("dashboard-grid--list");

    await dragCardToSlot(wrapper, "balance", 2);
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);

    wrapper
      .find('.dashboard-widget[data-widget-id="balance"]')
      .element.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }),
      );
    await nextTick();
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "balance",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);

    wrapper
      .find('.dashboard-widget[data-widget-id="balance"]')
      .element.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    await nextTick();
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
  });

  it("reorders hidden cards while editing and keeps the hidden state", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");

    const drag = await dragCardToSlot(wrapper, "balance", 2, { release: false });
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes(),
    ).toContain("dashboard-widget--hidden");

    drag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, ...drag.point }));
    await nextTick();
    await clickButton(wrapper, "Save");
    await flushPromises();

    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; visible: boolean }>;
    };
    expect(payload.widgets.map((widget) => widget.widgetId)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(payload.widgets.find((widget) => widget.widgetId === "balance")?.visible).toBe(false);
  });

  it("switches between grid and list views and edits cards in both layouts", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    expect(wrapper.find(".dashboard-grid").exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid").classes()).not.toContain("dashboard-grid--list");

    await clickButton(wrapper, "List");
    await flushPromises();
    expect(mockViewMutate).toHaveBeenCalledWith({ view: "list" });
    expect(wrapper.find(".dashboard-grid").classes()).toContain("dashboard-grid--list");
    expect(wrapper.findAll(".dashboard-widget")).toHaveLength(5);

    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find(".dashboard-edit-toolbar").exists()).toBe(true);
    await clickButtonByLabel(wrapper, "Hide Upcoming bills");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').attributes("data-visible"),
    ).toBe("false");
    await clickButton(wrapper, "Save");
    await flushPromises();
    expect(mockSaveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        view: "list",
        widgets: expect.arrayContaining([{ widgetId: "upcoming-bills", visible: false }]),
      }),
    );
    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(false);

    await clickButton(wrapper, "Grid");
    await flushPromises();
    expect(mockViewMutate).toHaveBeenLastCalledWith({ view: "grid" });
    expect(wrapper.find(".dashboard-grid").classes()).not.toContain("dashboard-grid--list");
  });
});