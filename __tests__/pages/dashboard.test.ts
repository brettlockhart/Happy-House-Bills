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
  setup(props: { to?: string | { path?: string } }, { slots }: { slots: { default?: () => unknown } }) {
    return () =>
      h(
        "a",
        { href: typeof props.to === "string" ? props.to : props.to?.path },
        slots.default?.(),
      );
  },
};

const stubs = {
  NuxtLink: NuxtLinkStub,
};

function currentMonthDate(day = 10) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}-${String(day).padStart(2, "0")}`;
}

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

function setGridRects(wrapper: ReturnType<typeof mount>) {
  const grid = wrapper.find(".dashboard-grid").element as HTMLElement;
  const gridWidth = 900;
  const gap = 16;
  const columnWidth = (gridWidth - gap * 2) / 3;
  grid.getBoundingClientRect = () => makeRect(0, 0, gridWidth, 400);

  const rects: Record<string, DOMRect> = {
    balance: makeRect(0, 0, columnWidth, 100),
    "monthly-spend": makeRect(columnWidth + gap, 0, columnWidth, 100),
    "needs-attention": makeRect((columnWidth + gap) * 2, 0, columnWidth, 100),
    "recent-activity": makeRect(0, 116, gridWidth, 120),
    "upcoming-bills": makeRect(0, 252, gridWidth, 120),
  };

  for (const widget of wrapper.findAll(".dashboard-widget")) {
    const widgetId = widget.attributes("data-widget-id") ?? "";
    const rect = rects[widgetId];
    if (!rect) continue;
    (widget.element as HTMLElement).getBoundingClientRect = () => rect;
  }
}

function captureWindowEvents(types: string[]) {
  const handlers = new Map<string, Set<EventListener>>();
  for (const type of types) {
    handlers.set(type, new Set());
  }
  const originalAdd = window.addEventListener;
  const originalRemove = window.removeEventListener;
  window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null) => {
    if (typeof listener === "function" && handlers.has(type)) {
      handlers.get(type)?.add(listener as EventListener);
    }
  }) as typeof window.addEventListener;
  window.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null) => {
    if (typeof listener === "function") {
      handlers.get(type)?.delete(listener as EventListener);
    }
  }) as typeof window.removeEventListener;
  return {
    count(type: string) {
      return handlers.get(type)?.size ?? 0;
    },
    trigger(type: string, event: Event) {
      for (const handler of handlers.get(type) ?? []) {
        handler(event);
      }
    },
    restore() {
      window.addEventListener = originalAdd;
      window.removeEventListener = originalRemove;
    },
  };
}

function captureWindowKeydown() {
  const handlers = new Set<EventListener>();
  const originalAdd = window.addEventListener;
  const originalRemove = window.removeEventListener;
  window.addEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null) => {
    if (type === "keydown" && typeof listener === "function") {
      handlers.add(listener as EventListener);
    }
  }) as typeof window.addEventListener;
  window.removeEventListener = ((type: string, listener: EventListenerOrEventListenerObject | null) => {
    if (type === "keydown" && typeof listener === "function") {
      handlers.delete(listener as EventListener);
    }
  }) as typeof window.removeEventListener;
  return {
    handlers,
    triggerEscape() {
      const event = { key: "Escape", preventDefault: vi.fn() } as unknown as Event;
      for (const handler of handlers) handler(event);
    },
    restore() {
      window.addEventListener = originalAdd;
      window.removeEventListener = originalRemove;
    },
  };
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

async function changeSpan(wrapper: ReturnType<typeof mount>, widgetId: string, span: string) {
  const select = wrapper.find(`#dashboard-span-${widgetId}`);
  (select.element as HTMLSelectElement).value = span;
  select.element.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
}

function setHiddenTrayRect(wrapper: ReturnType<typeof mount>) {
  const tray = wrapper.find(".dashboard-hidden-tray").element as HTMLElement;
  tray.getBoundingClientRect = () => makeRect(0, 500, 900, 120);
}

async function dragWidgetToHiddenTray(
  wrapper: ReturnType<typeof mount>,
  widgetId: string,
  options: { release?: boolean } = {},
) {
  setGridRects(wrapper);
  setHiddenTrayRect(wrapper);
  const handle = wrapper.find(
    `.dashboard-widget[data-widget-id="${widgetId}"] .dashboard-widget__drag-handle`,
  );
  handle.element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 50,
      button: 0,
    }),
  );
  handle.element.dispatchEvent(
    new MouseEvent("pointermove", { bubbles: true, clientX: 100, clientY: 550 }),
  );
  await nextTick();
  if (options.release === false) return;
  handle.element.dispatchEvent(
    new MouseEvent("pointerup", { bubbles: true, clientX: 100, clientY: 550 }),
  );
  await nextTick();
}

async function dragHiddenWidgetToTarget(
  wrapper: ReturnType<typeof mount>,
  hiddenWidgetId: string,
  targetWidgetId: string,
  placement: "before" | "after",
) {
  setGridRects(wrapper);
  setHiddenTrayRect(wrapper);
  const chip = wrapper.find(
    `.dashboard-hidden-tray__item[data-widget-id="${hiddenWidgetId}"] .dashboard-hidden-tray__chip`,
  );
  const target = wrapper.find(`.dashboard-widget[data-widget-id="${targetWidgetId}"]`).element as HTMLElement;
  const rect = target.getBoundingClientRect();
  const clientX = placement === "before" ? rect.left + rect.width * 0.25 : rect.left + rect.width * 0.75;
  const clientY = rect.top + rect.height / 2;
  chip.element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 550,
      button: 0,
    }),
  );
  chip.element.dispatchEvent(
    new MouseEvent("pointermove", { bubbles: true, clientX, clientY }),
  );
  await nextTick();
  chip.element.dispatchEvent(
    new MouseEvent("pointerup", { bubbles: true, clientX, clientY }),
  );
  await nextTick();
}

async function dragHiddenWidgetToEmptyGrid(
  wrapper: ReturnType<typeof mount>,
  hiddenWidgetId: string,
) {
  setGridRects(wrapper);
  setHiddenTrayRect(wrapper);
  const chip = wrapper.find(
    `.dashboard-hidden-tray__item[data-widget-id="${hiddenWidgetId}"] .dashboard-hidden-tray__chip`,
  );
  chip.element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 550,
      button: 0,
    }),
  );
  chip.element.dispatchEvent(
    new MouseEvent("pointermove", { bubbles: true, clientX: 100, clientY: 100 }),
  );
  await nextTick();
  chip.element.dispatchEvent(
    new MouseEvent("pointerup", { bubbles: true, clientX: 100, clientY: 100 }),
  );
  await nextTick();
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

  it("renders the default widget layout, spans and links", () => {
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
      {
        _id: "set-1",
        date: currentMonthDate(4),
        amount: 20,
        fromUser: "user-1",
        status: "settled",
      },
    ];
    mockRecurring.value = [
      {
        _id: "rec-1",
        name: "Rent",
        amount: 1200,
        nextDue: "2026-12-01",
        active: true,
      },
      {
        _id: "rec-2",
        name: "Internet",
        amount: 60,
        nextDue: "2026-12-15",
        active: true,
      },
      {
        _id: "rec-3",
        name: "Paused",
        amount: 10,
        nextDue: "2026-12-05",
        active: false,
      },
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

    const widgets = wrapper.findAll(".dashboard-widget");
    expect(widgets.map((widget) => widget.classes())).toEqual([
      expect.arrayContaining(["dashboard-widget--span-1"]),
      expect.arrayContaining(["dashboard-widget--span-1"]),
      expect.arrayContaining(["dashboard-widget--span-1"]),
      expect.arrayContaining(["dashboard-widget--span-3"]),
      expect.arrayContaining(["dashboard-widget--span-3"]),
    ]);

    const hrefs = wrapper.findAll("a").map((link) => link.attributes("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining(["/expenses", "/analytics", "/receipts", "/recurring"]),
    );

    const activity = wrapper.findComponent({ name: "RecentActivity" });
    expect(activity.props("entries")).toHaveLength(4);
    expect(activity.props("entries")[0]).toMatchObject({ id: "exp-2" });
  });

  it("shows caught-up, settled and empty upcoming bills states", () => {
    mockBalance.value = 0;

    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.text()).toContain("You're all settled up!");
    expect(wrapper.text()).toContain("You're all caught up.");
    expect(wrapper.text()).toContain("Upcoming bills");
    expect(wrapper.text()).toContain("No upcoming bills");

    const activity = wrapper.findComponent({ name: "RecentActivity" });
    expect(activity.props("entries")).toEqual([]);
  });

  it("shares one set of widget data subscriptions across the dashboard", async () => {
    const { useBalance, useExpenses, usePendingExpenses } = await import(
      "~/composables/useExpenses"
    );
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
    const editor = wrapper.find(".dashboard-grid-editor").element;
    expect(focusSpy.mock.contexts).toContain(editor);

    await clickButton(wrapper, "Cancel");
    await flushPromises();
    const editButton = findButton(wrapper, "Edit dashboard").element;
    expect(focusSpy.mock.contexts).toContain(editButton);
    focusSpy.mockRestore();
  });

  it("exposes disabled reorder controls at the list boundaries", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "List");
    await flushPromises();
    await clickButton(wrapper, "Edit dashboard");

    expect(
      findButtonByLabel(wrapper, "Move Household balance up").attributes("disabled"),
    ).toBeDefined();
    expect(
      findButtonByLabel(wrapper, "Move Household balance down").attributes("disabled"),
    ).toBeUndefined();
    expect(
      findButtonByLabel(wrapper, "Move Upcoming bills up").attributes("disabled"),
    ).toBeUndefined();
    expect(
      findButtonByLabel(wrapper, "Move Upcoming bills down").attributes("disabled"),
    ).toBeDefined();
  });

  it("shows drag and resize handles only in edit mode", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    expect(wrapper.find(".dashboard-widget__drag-handle").exists()).toBe(false);
    expect(wrapper.find(".dashboard-widget__resize-handle").exists()).toBe(false);

    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.findAll(".dashboard-widget__drag-handle")).toHaveLength(5);
    expect(wrapper.findAll(".dashboard-widget__resize-handle")).toHaveLength(5);
  });

  it("renders cell drop targets and highlights the cells the dragged card will occupy", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    await nextTick();
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 600, clientY: 170 }),
    );
    await nextTick();
    expect(wrapper.findAll(".dashboard-grid-cell")).toHaveLength(9);
    expect(wrapper.findAll(".dashboard-grid-cell--active")).toHaveLength(1);

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("highlights every cell covered by a multi-column dragged card", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="upcoming-bills"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 300,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 680, clientY: 50 }),
    );
    await nextTick();

    expect(wrapper.findAll(".dashboard-grid-cell--active")).toHaveLength(3);
    expect(widgetOrder(wrapper)).toEqual([
      "upcoming-bills",
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
    ]);

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("appends from the outer gutter without shrinking a full-width last card", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 400, clientY: 420 }),
    );
    await nextTick();

    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
      "balance",
    ]);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').classes(),
    ).toContain("dashboard-widget--span-3");
    expect(wrapper.find(".dashboard-widget__auto-resize-badge").exists()).toBe(false);

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("pushes cards aside when dragging over a column gutter", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 603, clientY: 50 }),
    );
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="monthly-spend"]').attributes("style"),
    ).toContain("--drag-push-x: -10.4px");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="needs-attention"]').attributes("style"),
    ).toContain("--drag-push-x: 10.4px");
    expect(wrapper.find(".dashboard-grid-gutter-indicator--vertical").exists()).toBe(true);

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="monthly-spend"]').attributes("style"),
    ).toContain("--drag-push-x: 0px");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="needs-attention"]').attributes("style"),
    ).toContain("--drag-push-x: 0px");
  });

  it("pushes rows apart when dragging over a row gutter", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    await nextTick();
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 400, clientY: 108 }),
    );
    await nextTick();
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="monthly-spend"]').attributes("style"),
    ).toContain("--drag-push-y: -10.4px");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("style"),
    ).toContain("--drag-push-y: 10.4px");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').attributes("style"),
    ).toContain("--drag-push-y: 0px");
    expect(wrapper.find(".dashboard-grid-gutter-indicator--horizontal").exists()).toBe(true);

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("does not push cards across a gutter that is inside a spanning card", async () => {
    mockLayoutData.value = {
      widgets: [
        { widgetId: "balance", visible: true, span: 2 },
        { widgetId: "monthly-spend", visible: true, span: 1 },
        { widgetId: "needs-attention", visible: true, span: 1 },
        { widgetId: "recent-activity", visible: true, span: 3 },
        { widgetId: "upcoming-bills", visible: true, span: 3 },
      ],
    };
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    const grid = wrapper.find(".dashboard-grid").element as HTMLElement;
    grid.getBoundingClientRect = () => makeRect(0, 0, 900, 500);
    const rects: Record<string, DOMRect> = {
      balance: makeRect(0, 0, 594.67, 100),
      "monthly-spend": makeRect(610.67, 0, 289.33, 100),
      "needs-attention": makeRect(0, 116, 289.33, 100),
      "recent-activity": makeRect(0, 232, 900, 100),
      "upcoming-bills": makeRect(0, 368, 900, 100),
    };
    for (const widget of wrapper.findAll(".dashboard-widget")) {
      const widgetId = widget.attributes("data-widget-id") ?? "";
      const rect = rects[widgetId];
      if (rect) (widget.element as HTMLElement).getBoundingClientRect = () => rect;
    }

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="upcoming-bills"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 280,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 297.33,
        clientY: 50,
      }),
    );
    await nextTick();
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="monthly-spend"]').attributes("style"),
    ).toContain("--drag-push-x: 0px");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("style"),
    ).toContain("--drag-push-x: 0px");
    expect(wrapper.find(".dashboard-grid-gutter-indicator").exists()).toBe(false);

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("drags a card from anywhere on its body in edit mode", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const cardContent = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__content',
    );
    cardContent.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 60,
        button: 0,
      }),
    );
    cardContent.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 850, clientY: 50 }),
    );
    await nextTick();
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);

    cardContent.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 850, clientY: 50 }),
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

  it("does not start dragging or reordering on a click without movement", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const cardContent = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__content',
    );
    cardContent.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 120,
        clientY: 60,
        button: 0,
      }),
    );
    await nextTick();
    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
    expect(wrapper.find(".dashboard-drag-ghost").exists()).toBe(false);
    expect(wrapper.find(".dashboard-grid-gutter-indicator").exists()).toBe(false);

    cardContent.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 123, clientY: 62 }),
    );
    await nextTick();
    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);

    cardContent.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 123, clientY: 62 }),
    );
    await nextTick();

    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(mockSaveMutate).not.toHaveBeenCalled();
  });

  it("reorders widgets by dragging with a highlighted drop target", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes(),
    ).not.toContain("dashboard-widget--dragging");

    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 850,
        clientY: 50,
      }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes(),
    ).toContain("dashboard-widget--dragging");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="needs-attention"]').classes(),
    ).toEqual(expect.arrayContaining(["dashboard-widget--drop-after"]));
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(wrapper.find(".dashboard-drag-ghost").text()).toContain("Household balance");
    expect(wrapper.find(".dashboard-drag-ghost").text()).toContain("1 column");

    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerup", {
        bubbles: true,
        clientX: 850,
        clientY: 50,
      }),
    );
    await nextTick();

    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(mockSaveMutate).not.toHaveBeenCalled();
  });

  it("continues an active drag when pointer events arrive via the window fallback", async () => {
    const windowEvents = captureWindowEvents(["pointermove", "pointerup", "pointercancel"]);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      setGridRects(wrapper);

      const dragHandle = wrapper.find(
        '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
      );
      dragHandle.element.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          clientX: 50,
          clientY: 50,
          button: 0,
        }),
      );
      await nextTick();
      expect(windowEvents.count("pointermove")).toBe(1);
      expect(windowEvents.count("pointerup")).toBe(1);

      windowEvents.trigger(
        "pointermove",
        new MouseEvent("pointermove", { clientX: 850, clientY: 50 }),
      );
      await nextTick();
      expect(widgetOrder(wrapper)).toEqual([
        "monthly-spend",
        "needs-attention",
        "balance",
        "recent-activity",
        "upcoming-bills",
      ]);
      expect(wrapper.find(".dashboard-drag-ghost").exists()).toBe(true);

      windowEvents.trigger(
        "pointerup",
        new MouseEvent("pointerup", { clientX: 850, clientY: 50 }),
      );
      await nextTick();

      expect(windowEvents.count("pointermove")).toBe(0);
      expect(windowEvents.count("pointerup")).toBe(0);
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

  it("resizes a full-width target to create a shared drop row while dragging", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 600,
        clientY: 170,
      }),
    );
    await nextTick();

    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toEqual(expect.arrayContaining(["dashboard-widget--span-2", "dashboard-widget--drop-after"]));
    expect(wrapper.find(".dashboard-widget__auto-resize-badge").text()).toBe(
      "Resized to 2 columns",
    );
    expect(wrapper.find(".dashboard-widget__drop-slot-label").text()).toBe("Drop here");

    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerup", {
        bubbles: true,
        clientX: 600,
        clientY: 170,
      }),
    );
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toContain("dashboard-widget--span-2");
    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);

    await clickButton(wrapper, "Save");
    await flushPromises();

    expect(mockSaveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        view: "grid",
        widgets: expect.arrayContaining([
          { widgetId: "recent-activity", visible: true, span: 2 },
          { widgetId: "balance", visible: true, span: 1 },
        ]),
      }),
    );
  });

  it("animates cards from their previous positions when the preview layout changes", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const previewRects: Record<string, DOMRect> = {
      balance: makeRect(600, 0, 280, 100),
      "monthly-spend": makeRect(0, 0, 280, 100),
      "needs-attention": makeRect(300, 0, 280, 100),
      "recent-activity": makeRect(0, 116, 900, 120),
      "upcoming-bills": makeRect(0, 252, 900, 120),
    };
    const initialRects = new Map<string, DOMRect>();
    const elements: Array<{ element: HTMLElement; widgetId: string }> = [];
    for (const widget of wrapper.findAll(".dashboard-widget")) {
      const widgetId = widget.attributes("data-widget-id") ?? "";
      const element = widget.element as HTMLElement;
      initialRects.set(widgetId, element.getBoundingClientRect());
      elements.push({ element, widgetId });
    }
    let previewed = false;
    for (const { element, widgetId } of elements) {
      const initialRect = initialRects.get(widgetId) ?? makeRect(0, 0, 280, 100);
      const previewRect = previewRects[widgetId] ?? initialRect;
      element.getBoundingClientRect = () => (previewed ? previewRect : initialRect);
    }

    const animateSpy = vi.fn(() => ({
      cancel: vi.fn(),
      addEventListener: vi.fn(),
    }));
    const elementPrototype = HTMLElement.prototype as unknown as { animate?: unknown };
    const originalAnimate = elementPrototype.animate;
    elementPrototype.animate = animateSpy;
    try {
      const dragHandle = wrapper.find(
        '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
      );
      dragHandle.element.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          clientX: 50,
          clientY: 50,
          button: 0,
        }),
      );
      dragHandle.element.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX: 850, clientY: 50 }),
      );
      previewed = true;
      await nextTick();
      await nextTick();

      expect(animateSpy).toHaveBeenCalled();
      const frames = animateSpy.mock.calls[0]?.[0] as Array<{ transform?: string }> | undefined;
      const options = animateSpy.mock.calls[0]?.[1] as { duration?: number } | undefined;
      expect(frames?.[0]?.transform).toContain("translate(");
      expect(frames?.[0]?.transform).not.toBe("translate(0px, 0px)");
      expect(options?.duration).toBe(220);

      dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
      await nextTick();
    } finally {
      if (originalAnimate === undefined) {
        delete elementPrototype.animate;
      } else {
        elementPrototype.animate = originalAnimate;
      }
    }
  });

  it("restores an auto-resized target when a drag is cancelled", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 600, clientY: 170 }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toContain("dashboard-widget--span-2");

    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toContain("dashboard-widget--span-3");
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(wrapper.find(".dashboard-widget__auto-resize-badge").exists()).toBe(false);
  });

  it("cancels an in-progress drag without reordering", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 850, clientY: 50 }),
    );
    await nextTick();
    dragHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();

    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
  });

  it("cancels an in-progress drag with Escape", async () => {
    const keydown = captureWindowKeydown();
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      setGridRects(wrapper);

      const dragHandle = wrapper.find(
        '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
      );
      dragHandle.element.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          clientX: 50,
          clientY: 50,
          button: 0,
        }),
      );
      dragHandle.element.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX: 850, clientY: 50 }),
      );
      await nextTick();
      expect(keydown.handlers.size).toBe(1);
      expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(true);

      keydown.triggerEscape();
      await nextTick();

      expect(keydown.handlers.size).toBe(0);
      expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
      expect(widgetOrder(wrapper)).toEqual([
        "balance",
        "monthly-spend",
        "needs-attention",
        "recent-activity",
        "upcoming-bills",
      ]);
    } finally {
      keydown.restore();
    }
  });

  it("cancels an in-progress drag on lost pointer capture", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 850, clientY: 50 }),
    );
    await nextTick();
    wrapper
      .find('.dashboard-widget[data-widget-id="balance"]')
      .element.dispatchEvent(new Event("lostpointercapture"));
    await nextTick();

    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
  });

  it("resizes widgets by dragging with snap preview and restores on pointer cancel", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const resizeHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    resizeHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    resizeHandle.element.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 210,
        clientY: 50,
      }),
    );
    await nextTick();

    const balanceWidget = wrapper.find('.dashboard-widget[data-widget-id="balance"]');
    expect(balanceWidget.classes()).toContain("dashboard-widget--span-2");
    expect(wrapper.find(".dashboard-widget__resize-badge").text()).toBe("2 columns");

    resizeHandle.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 210, clientY: 50 }),
    );
    await nextTick();
    expect(balanceWidget.classes()).toContain("dashboard-widget--span-2");

    const nextHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    nextHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    nextHandle.element.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 210,
        clientY: 50,
      }),
    );
    await nextTick();
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-3",
    );

    nextHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-2",
    );
  });

  it("applies the final snap position on resize pointer release", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridRects(wrapper);

    const resizeHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    resizeHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    resizeHandle.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 210, clientY: 50 }),
    );
    await nextTick();

    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-2",
    );
  });

  it("cancels an in-progress resize with Escape", async () => {
    const keydown = captureWindowKeydown();
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      setGridRects(wrapper);

      const resizeHandle = wrapper.find(
        '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
      );
      resizeHandle.element.dispatchEvent(
        new MouseEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          clientX: 50,
          clientY: 50,
          button: 0,
        }),
      );
      resizeHandle.element.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX: 210, clientY: 50 }),
      );
      await nextTick();
      expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
        "dashboard-widget--span-2",
      );
      expect(keydown.handlers.size).toBe(1);

      keydown.triggerEscape();
      await nextTick();

      expect(keydown.handlers.size).toBe(0);
      expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
        "dashboard-widget--span-1",
      );
      expect(wrapper.find(".dashboard-widget__resize-badge").exists()).toBe(false);
    } finally {
      keydown.restore();
    }
  });

  it("resizes widgets with the keyboard on the resize handle", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    const resizeHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    expect(resizeHandle.attributes("aria-label")).toContain("currently 1 column");
    resizeHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-2",
    );
    expect(resizeHandle.attributes("aria-label")).toContain("currently 2 columns");

    resizeHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    await nextTick();
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-1",
    );
    expect(resizeHandle.attributes("aria-label")).toContain("currently 1 column");
  });

  it("edits visibility, order and width before saving", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(true);
    expect(wrapper.find(".dashboard-widget__edit-controls").exists()).toBe(false);
    expect(wrapper.findAll(".dashboard-hidden-tray__item")).toHaveLength(0);

    await dragWidgetToHiddenTray(wrapper, "upcoming-bills");
    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-hidden-tray__item[data-widget-id="upcoming-bills"]').text(),
    ).toContain("Upcoming bills");

    const resizeHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    resizeHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-2",
    );

    await clickButton(wrapper, "Save");
    await flushPromises();

    expect(mockSaveMutate).toHaveBeenCalledTimes(1);
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; visible: boolean; span: number }>;
      view: string;
    };
    expect(payload.view).toBe("grid");
    expect(payload.widgets.map((widget) => widget.widgetId)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(payload.widgets.find((widget) => widget.widgetId === "balance")?.span).toBe(2);
    expect(payload.widgets.find((widget) => widget.widgetId === "upcoming-bills")?.visible).toBe(
      false,
    );
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
  });

  it("hides cards by dragging them to the hidden tray and shows them again by dragging back", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    await dragWidgetToHiddenTray(wrapper, "upcoming-bills", { release: false });
    expect(wrapper.find(".dashboard-hidden-tray").classes()).toEqual(
      expect.arrayContaining([
        "dashboard-hidden-tray--drop-active",
        "dashboard-hidden-tray--floating",
      ]),
    );
    expect(wrapper.find(".dashboard-hidden-tray").text()).toContain("Release to hide");
    expect(wrapper.findAll(".dashboard-grid-cell--active")).toHaveLength(0);

    const dragHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="upcoming-bills"] .dashboard-widget__drag-handle',
    );
    dragHandle.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 100, clientY: 550 }),
    );
    await nextTick();

    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-hidden-tray__item[data-widget-id="upcoming-bills"]').exists(),
    ).toBe(true);

    await dragHiddenWidgetToTarget(wrapper, "upcoming-bills", "needs-attention", "before");
    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(true);
    expect(
      wrapper.find('.dashboard-hidden-tray__item[data-widget-id="upcoming-bills"]').exists(),
    ).toBe(false);
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "upcoming-bills",
      "needs-attention",
      "recent-activity",
    ]);
  });

  it("auto-shrinks a target when dragging a hidden widget back into the grid", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragWidgetToHiddenTray(wrapper, "balance");

    await dragHiddenWidgetToTarget(wrapper, "balance", "recent-activity", "after");

    expect(widgetOrder(wrapper)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toContain("dashboard-widget--span-2");
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(true);
  });

  it("cancels a hidden widget drag without showing or resizing it", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragWidgetToHiddenTray(wrapper, "balance");

    setGridRects(wrapper);
    setHiddenTrayRect(wrapper);
    const chip = wrapper.find(
      '.dashboard-hidden-tray__item[data-widget-id="balance"] .dashboard-hidden-tray__chip',
    );
    chip.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 550,
        button: 0,
      }),
    );
    chip.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 675, clientY: 176 }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toContain("dashboard-widget--span-2");

    chip.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();

    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-hidden-tray__item[data-widget-id="balance"]').exists(),
    ).toBe(true);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes(),
    ).toContain("dashboard-widget--span-3");
  });

  it("discards unsaved edits on cancel", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragWidgetToHiddenTray(wrapper, "balance");
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(false);

    await clickButton(wrapper, "Cancel");
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(true);
    expect(mockSaveMutate).not.toHaveBeenCalled();
    expect(mockResetMutate).not.toHaveBeenCalled();
  });

  it("resets to the default layout", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragWidgetToHiddenTray(wrapper, "balance");
    const resizeHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="recent-activity"] .dashboard-widget__resize-handle',
    );
    resizeHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    await nextTick();
    expect(wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes()).toContain(
      "dashboard-widget--span-2",
    );

    await clickButton(wrapper, "Reset to default");
    await flushPromises();

    expect(mockResetMutate).toHaveBeenCalledWith({});
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').classes()).toContain(
      "dashboard-widget--span-3",
    );
  });

  it("keeps the grid edit mode reachable when every widget is hidden", async () => {
    mockLayoutData.value = {
      widgets: createDefaultLayout().map((widget) => ({ ...widget, visible: false })),
    };

    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.findAll(".dashboard-widget")).toHaveLength(0);
    expect(wrapper.text()).toContain("No widgets are visible");

    await clickButton(wrapper, "Edit dashboard");
    const items = wrapper.findAll(".dashboard-hidden-tray__item");
    expect(items).toHaveLength(5);
    expect(items.map((item) => item.text())).toEqual(
      expect.arrayContaining([expect.stringContaining("Household balance")]),
    );
    expect(wrapper.find(".dashboard-grid").classes()).toContain("dashboard-grid--empty");

    await dragHiddenWidgetToEmptyGrid(wrapper, "balance");
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid").classes()).not.toContain("dashboard-grid--empty");
  });

  it("switches between grid and list views and persists the selection", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.find(".dashboard-grid").exists()).toBe(true);
    expect(wrapper.find(".dashboard-list").exists()).toBe(false);
    expect(findButton(wrapper, "Grid").attributes("aria-pressed")).toBe("true");
    expect(findButton(wrapper, "List").attributes("aria-pressed")).toBe("false");

    await clickButton(wrapper, "List");
    await flushPromises();

    expect(mockViewMutate).toHaveBeenCalledWith({ view: "list" });
    expect(wrapper.find(".dashboard-list").exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid").exists()).toBe(false);
    expect(wrapper.findAll(".dashboard-list__item")).toHaveLength(5);
    expect(findButton(wrapper, "List").attributes("aria-pressed")).toBe("true");

    await clickButton(wrapper, "Grid");
    await flushPromises();

    expect(mockViewMutate).toHaveBeenLastCalledWith({ view: "grid" });
    expect(wrapper.find(".dashboard-grid").exists()).toBe(true);
  });

  it("shows only the grid edit mode in grid view", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(true);
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(false);
    expect(wrapper.findAll(".dashboard-widget__drag-handle")).toHaveLength(5);

    await clickButton(wrapper, "List");
    await flushPromises();

    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    expect(wrapper.findAll(".dashboard-widget__drag-handle")).toHaveLength(0);

    await clickButton(wrapper, "Grid");
    await flushPromises();

    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(true);
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(false);
  });

  it("supports hide, reorder, resize and save in list edit mode", async () => {
    mockLayoutData.value = { view: "list", widgets: createDefaultLayout() };
    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.find(".dashboard-list").exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid").exists()).toBe(false);

    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    expect(wrapper.find(".dashboard-list-editor").text()).toContain("Grid width");
    expect(wrapper.findAll(".dashboard-editor__item")).toHaveLength(5);

    await clickButtonByLabel(wrapper, "Hide Upcoming bills");
    expect(
      wrapper.find('.dashboard-list__item[data-widget-id="upcoming-bills"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('.dashboard-editor__item[data-widget-id="upcoming-bills"]').text(),
    ).toContain("Hidden");

    await clickButtonByLabel(wrapper, "Move Recent activity up");
    expect(
      wrapper
        .findAll(".dashboard-list__item")
        .map((item) => item.attributes("data-widget-id")),
    ).toEqual(["balance", "monthly-spend", "recent-activity", "needs-attention"]);

    await changeSpan(wrapper, "balance", "2");
    await clickButton(wrapper, "Save");
    await flushPromises();

    expect(mockSaveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        view: "list",
        widgets: expect.arrayContaining([
          { widgetId: "balance", visible: true, span: 2 },
          { widgetId: "upcoming-bills", visible: false, span: 3 },
        ]),
      }),
    );
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(false);
    expect(wrapper.find(".dashboard-list").exists()).toBe(true);
  });

  it("supports cancel and reset to default in list edit mode", async () => {
    mockLayoutData.value = { view: "list", widgets: createDefaultLayout() };
    const wrapper = mount(Dashboard, { global: { stubs } });

    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    expect(
      wrapper.find('.dashboard-list__item[data-widget-id="balance"]').exists(),
    ).toBe(false);

    await clickButton(wrapper, "Cancel");
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-list__item[data-widget-id="balance"]').exists(),
    ).toBe(true);

    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await clickButton(wrapper, "Reset to default");
    await flushPromises();

    expect(mockResetMutate).toHaveBeenCalledWith({});
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(false);
    expect(wrapper.findAll(".dashboard-list__item")).toHaveLength(5);
  });

  it("keeps the list edit mode reachable when every widget is hidden", async () => {
    mockLayoutData.value = {
      view: "list",
      widgets: createDefaultLayout().map((widget) => ({ ...widget, visible: false })),
    };
    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.findAll(".dashboard-list__item")).toHaveLength(0);
    expect(wrapper.text()).toContain("No widgets are visible");

    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find(".dashboard-list-editor").exists()).toBe(true);
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    const items = wrapper.findAll(".dashboard-editor__item");
    expect(items).toHaveLength(5);
    expect(items.every((item) => item.text().includes("Hidden"))).toBe(true);

    await clickButtonByLabel(wrapper, "Show Household balance");
    expect(
      wrapper.find('.dashboard-list__item[data-widget-id="balance"]').exists(),
    ).toBe(true);
  });
});
