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

const GRID_WIDTH = 900;
const GRID_GAP = 16;
const GRID_ROW_HEIGHT = 84;

function columnWidth() {
  return (GRID_WIDTH - GRID_GAP * 2) / 3;
}

function gridStepX() {
  return columnWidth() + GRID_GAP;
}

function gridStepY() {
  return GRID_ROW_HEIGHT + GRID_GAP;
}

function setGridGeometry(wrapper: ReturnType<typeof mount>) {
  const grid = wrapper.find(".dashboard-grid").element as HTMLElement;
  grid.getBoundingClientRect = () => makeRect(0, 0, GRID_WIDTH, 900);
}

function setWidgetRectsFromData(wrapper: ReturnType<typeof mount>) {
  for (const widget of wrapper.findAll(".dashboard-widget")) {
    const x = Number(widget.attributes("data-x") ?? "0");
    const y = Number(widget.attributes("data-y") ?? "0");
    const span = Number(widget.attributes("data-w") ?? "1");
    const h = Number(widget.attributes("data-h") ?? "2");
    const rect = makeRect(
      x * gridStepX(),
      y * gridStepY(),
      span * columnWidth() + (span - 1) * GRID_GAP,
      h * GRID_ROW_HEIGHT + (h - 1) * GRID_GAP,
    );
    (widget.element as HTMLElement).getBoundingClientRect = () => rect;
  }
}

function setHiddenTrayRect(wrapper: ReturnType<typeof mount>) {
  const tray = wrapper.find(".dashboard-hidden-tray").element as HTMLElement;
  tray.getBoundingClientRect = () => makeRect(0, 700, 900, 120);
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

async function changeHeight(wrapper: ReturnType<typeof mount>, widgetId: string, height: string) {
  const select = wrapper.find(`#dashboard-height-${widgetId}`);
  (select.element as HTMLSelectElement).value = height;
  select.element.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTick();
}

function startCardPointerDrag(
  wrapper: ReturnType<typeof mount>,
  widgetId: string,
): { element: Element; startX: number; startY: number } {
  setGridGeometry(wrapper);
  setWidgetRectsFromData(wrapper);
  const content = wrapper.find(
    `.dashboard-widget[data-widget-id="${widgetId}"] .dashboard-widget__content`,
  );
  const wrapperElement = wrapper.find(
    `.dashboard-widget[data-widget-id="${widgetId}"]`,
  ).element as HTMLElement;
  const rect = wrapperElement.getBoundingClientRect();
  const startX = rect.left + 50;
  const startY = rect.top + 50;
  content.element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: startX,
      clientY: startY,
      button: 0,
    }),
  );
  return { element: content.element, startX, startY };
}

function cellPointer(startX: number, startY: number, cellX: number, cellY: number) {
  void startX;
  void startY;
  return {
    clientX: cellX * gridStepX() + 50,
    clientY: cellY * gridStepY() + 50,
  };
}

async function dragCardToCell(
  wrapper: ReturnType<typeof mount>,
  widgetId: string,
  cellX: number,
  cellY: number,
  options: { release?: boolean } = {},
) {
  const drag = startCardPointerDrag(wrapper, widgetId);
  const point = cellPointer(drag.startX, drag.startY, cellX, cellY);
  drag.element.dispatchEvent(
    new MouseEvent("pointermove", { bubbles: true, ...point }),
  );
  await nextTick();
  if (options.release !== false) {
    drag.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, ...point }),
    );
    await nextTick();
  }
  return { ...drag, point };
}

async function dragCardToHiddenTray(
  wrapper: ReturnType<typeof mount>,
  widgetId: string,
) {
  const drag = startCardPointerDrag(wrapper, widgetId);
  setHiddenTrayRect(wrapper);
  drag.element.dispatchEvent(
    new MouseEvent("pointermove", { bubbles: true, clientX: 100, clientY: 760 }),
  );
  await nextTick();
  drag.element.dispatchEvent(
    new MouseEvent("pointerup", { bubbles: true, clientX: 100, clientY: 760 }),
  );
  await nextTick();
}

async function dragHiddenCardToCell(
  wrapper: ReturnType<typeof mount>,
  hiddenWidgetId: string,
  span: number,
  height: number,
  cellX: number,
  cellY: number,
) {
  setGridGeometry(wrapper);
  setHiddenTrayRect(wrapper);
  const chip = wrapper.find(
    `.dashboard-hidden-tray__item[data-widget-id="${hiddenWidgetId}"] .dashboard-hidden-tray__chip`,
  );
  const cardWidth = span * columnWidth() + (span - 1) * GRID_GAP;
  const cardHeight = height * GRID_ROW_HEIGHT + (height - 1) * GRID_GAP;
  const clientX = cellX * gridStepX() + cardWidth / 2;
  const clientY = cellY * gridStepY() + cardHeight / 2;
  chip.element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: 50,
      clientY: 760,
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

  it("renders cell drop targets and highlights the previewed card cells", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    setGridGeometry(wrapper);
    await clickButton(wrapper, "Edit dashboard");
    await nextTick();
    expect(wrapper.findAll(".dashboard-grid-cell")).toHaveLength(24);

    const drag = await dragCardToCell(wrapper, "balance", 0, 2, { release: false });
    expect(wrapper.findAll(".dashboard-grid-cell--active")).toHaveLength(2);
    expect(wrapper.find(".dashboard-grid-placeholder").exists()).toBe(true);
    drag.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("keeps the dragged card dominant and adapts the target card", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const drag = await dragCardToCell(wrapper, "balance", 0, 2, { release: false });
    const balance = wrapper.find('.dashboard-widget[data-widget-id="balance"]');
    const recent = wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]');

    expect(balance.classes()).toContain("dashboard-widget--dragging");
    expect(balance.attributes("style")).toContain("position: fixed");
    expect(recent.attributes("data-x")).toBe("1");
    expect(recent.attributes("data-y")).toBe("2");
    expect(recent.attributes("data-w")).toBe("2");
    expect(recent.attributes("data-h")).toBe("3");
    expect(wrapper.find(".dashboard-widget__auto-resize-badge").text()).toBe(
      "Resized to 2 columns",
    );
    const placeholder = wrapper.find(".dashboard-grid-placeholder");
    expect(placeholder.attributes("style")).toContain("--grid-col-start");

    drag.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, ...drag.point }),
    );
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
    ).toBe("2");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-w"),
    ).toBe("2");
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
      widgets: Array<{ widgetId: string; x: number; y: number; span: number; h: number }>;
    };
    expect(payload.widgets).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ widgetId: "balance", x: 0, y: 2, span: 1, h: 2 }),
        expect.objectContaining({ widgetId: "recent-activity", x: 1, y: 2, span: 2, h: 3 }),
      ]),
    );
  });

  it("keeps a dropped two-column card in place when it displaces a one-column card", async () => {
    mockLayoutData.value = {
      widgets: [
        { widgetId: "balance", visible: true, span: 2, x: 0, y: 0, h: 2 },
        { widgetId: "monthly-spend", visible: true, span: 1, x: 2, y: 0, h: 2 },
        { widgetId: "needs-attention", visible: true, span: 1, x: 0, y: 2, h: 2 },
        { widgetId: "recent-activity", visible: true, span: 2, x: 1, y: 2, h: 3 },
        { widgetId: "upcoming-bills", visible: true, span: 3, x: 0, y: 5, h: 3 },
      ],
    };
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragCardToCell(wrapper, "balance", 1, 0);

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
    ).toBe("1");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-w"),
    ).toBe("2");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="monthly-spend"]').attributes("data-x"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes(),
    ).not.toContain("dashboard-widget--dragging");
  });

  it("keeps dragging and commits a two-column drop after pointer capture is lost", async () => {
    mockLayoutData.value = {
      widgets: [
        { widgetId: "balance", visible: true, span: 2, x: 0, y: 0, h: 2 },
        { widgetId: "monthly-spend", visible: true, span: 1, x: 2, y: 0, h: 2 },
        { widgetId: "needs-attention", visible: true, span: 1, x: 0, y: 2, h: 2 },
        { widgetId: "recent-activity", visible: true, span: 2, x: 1, y: 2, h: 3 },
        { widgetId: "upcoming-bills", visible: true, span: 3, x: 0, y: 5, h: 3 },
      ],
    };
    const windowEvents = captureWindowEvents(["pointermove", "pointerup", "pointercancel"]);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      setGridGeometry(wrapper);
      setWidgetRectsFromData(wrapper);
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
      const point = cellPointer(50, 50, 1, 0);
      windowEvents.trigger("pointermove", new MouseEvent("pointermove", point));
      await nextTick();

      expect(widgetOrder(wrapper)).toEqual([
        "monthly-spend",
        "balance",
        "needs-attention",
        "recent-activity",
        "upcoming-bills",
      ]);
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
      ).toBe("1");

      wrapper
        .find('.dashboard-widget[data-widget-id="balance"]')
        .element.dispatchEvent(new Event("lostpointercapture"));
      await nextTick();
      expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(true);

      windowEvents.trigger("pointerup", new MouseEvent("pointerup", point));
      await nextTick();

      expect(
        wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
      ).toBe("1");
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="monthly-spend"]').attributes("data-x"),
      ).toBe("0");
    } finally {
      windowEvents.restore();
    }
  });

  it("keeps visual DOM order during drag and cancels when the window loses focus", async () => {
    const windowEvents = captureWindowEvents(["blur"]);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      const drag = await dragCardToCell(wrapper, "balance", 0, 2, { release: false });

      expect(widgetOrder(wrapper)).toEqual([
        "monthly-spend",
        "needs-attention",
        "balance",
        "recent-activity",
        "upcoming-bills",
      ]);

      windowEvents.trigger("blur", new Event("blur"));
      await nextTick();

      expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
      ).toBe("0");
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-w"),
      ).toBe("3");

      drag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true }));
      await nextTick();
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
      ).toBe("0");
    } finally {
      windowEvents.restore();
    }
  });

  it("retargets the dragged card to a new grid cell without stale geometry", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const drag = await dragCardToCell(wrapper, "balance", 1, 0, { release: false });
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
    ).toBe("1");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
    ).toBe("0");

    const point = cellPointer(drag.startX, drag.startY, 0, 2);
    drag.element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, ...point }));
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
    ).toBe("2");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-w"),
    ).toBe("2");
    drag.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
  });

  it("does not start dragging or reordering on a click without movement", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridGeometry(wrapper);
    setWidgetRectsFromData(wrapper);
    const content = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__content',
    );
    content.element.dispatchEvent(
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
    expect(wrapper.find(".dashboard-grid-placeholder").exists()).toBe(false);

    content.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 122, clientY: 61 }),
    );
    await nextTick();
    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);

    content.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 122, clientY: 61 }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
    ).toBe("0");
    expect(mockSaveMutate).not.toHaveBeenCalled();
  });

  it("restores the layout when a drag is cancelled", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const drag = await dragCardToCell(wrapper, "balance", 0, 2, { release: false });
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-w"),
    ).toBe("2");

    drag.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();

    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-w"),
    ).toBe("3");
    expect(wrapper.find(".dashboard-widget--dragging").exists()).toBe(false);
  });

  it("continues a drag when pointer events arrive via the window fallback", async () => {
    const windowEvents = captureWindowEvents(["pointermove", "pointerup", "pointercancel"]);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      setGridGeometry(wrapper);
      setWidgetRectsFromData(wrapper);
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
      expect(windowEvents.count("pointermove")).toBe(1);

      const point = cellPointer(50, 50, 0, 2);
      windowEvents.trigger(
        "pointermove",
        new MouseEvent("pointermove", point),
      );
      await nextTick();
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-y"),
      ).toBe("2");

      windowEvents.trigger("pointerup", new MouseEvent("pointerup", point));
      await nextTick();
      expect(
        wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-w"),
      ).toBe("2");
      expect(windowEvents.count("pointermove")).toBe(0);
    } finally {
      windowEvents.restore();
    }
  });

  it("resizes width and height with snap preview and cancel restore", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    setGridGeometry(wrapper);
    setWidgetRectsFromData(wrapper);

    const widthHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    widthHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    widthHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 210, clientY: 50 }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-w"),
    ).toBe("2");
    widthHandle.element.dispatchEvent(
      new MouseEvent("pointerup", { bubbles: true, clientX: 210, clientY: 50 }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-w"),
    ).toBe("2");

    const heightHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-height-handle',
    );
    heightHandle.element.dispatchEvent(
      new MouseEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        clientX: 50,
        clientY: 50,
        button: 0,
      }),
    );
    heightHandle.element.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 50, clientY: 250 }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-h"),
    ).toBe("4");
    heightHandle.element.dispatchEvent(new MouseEvent("pointercancel", { bubbles: true }));
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-h"),
    ).toBe("2");
  });

  it("resizes width and height with the keyboard on the handles", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    const widthHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-handle',
    );
    widthHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-w"),
    ).toBe("2");
    widthHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-w"),
    ).toBe("1");

    const heightHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="balance"] .dashboard-widget__resize-height-handle',
    );
    heightHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-h"),
    ).toBe("3");
  });

  it("hides cards by dragging to the hidden tray and drags them back into a cell", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragCardToHiddenTray(wrapper, "upcoming-bills");

    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-hidden-tray__item[data-widget-id="upcoming-bills"]').exists(),
    ).toBe(true);

    await dragHiddenCardToCell(wrapper, "upcoming-bills", 3, 3, 0, 2);
    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(true);
    expect(
      wrapper.find('.dashboard-hidden-tray__item[data-widget-id="upcoming-bills"]').exists(),
    ).toBe(false);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').attributes("data-x"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').attributes("data-y"),
    ).toBe("2");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-y"),
    ).toBe("5");
  });

  it("discards unsaved edits on cancel", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragCardToHiddenTray(wrapper, "balance");
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(false);

    await clickButton(wrapper, "Cancel");
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(true);
    expect(mockSaveMutate).not.toHaveBeenCalled();
  });

  it("resets to the default layout", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await dragCardToHiddenTray(wrapper, "balance");
    const heightHandle = wrapper.find(
      '.dashboard-widget[data-widget-id="recent-activity"] .dashboard-widget__resize-height-handle',
    );
    heightHandle.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-h"),
    ).toBe("4");

    await clickButton(wrapper, "Reset to default");
    await flushPromises();

    expect(mockResetMutate).toHaveBeenCalledWith({});
    expect(wrapper.find(".dashboard-grid-editor").exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-x"),
    ).toBe("0");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]').attributes("data-h"),
    ).toBe("3");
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

    await dragHiddenCardToCell(wrapper, "balance", 1, 2, 0, 0);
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
    await changeHeight(wrapper, "balance", "3");
    await clickButton(wrapper, "Save");
    await flushPromises();

    expect(mockSaveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        view: "list",
        widgets: expect.arrayContaining([
          expect.objectContaining({ widgetId: "balance", visible: true, span: 2, h: 3 }),
          expect.objectContaining({ widgetId: "upcoming-bills", visible: false, span: 3 }),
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
