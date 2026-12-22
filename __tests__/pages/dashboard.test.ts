/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { getFunctionName } from "convex/server";
import { computed, h, nextTick, ref } from "vue";

const mockBalance = ref(25);
const mockExpenses = ref<Array<Record<string, unknown>>>([]);
const mockPendingExpenses = ref<Array<Record<string, unknown>>>([]);
const mockSettlements = ref<Array<Record<string, unknown>>>([]);
const mockRecurring = ref<Array<Record<string, unknown>>>([]);
const mockGoals = ref<Array<Record<string, unknown>>>([]);
const mockLayoutData = ref<unknown>(null);
const mockQueryCalls: Array<{ name: string; args: unknown }> = [];

let mutationCallCount = 0;
const mockSaveMutate = vi.fn().mockResolvedValue({ id: "layout-1" });
const mockResetMutate = vi.fn().mockResolvedValue({ reset: true });
const mockViewMutate = vi.fn().mockResolvedValue({ id: "layout-1", view: "list" });

vi.mock("convex-vue", () => ({
  useConvexQuery: vi.fn((reference: unknown, args: unknown) => {
    mockQueryCalls.push({
      name: getFunctionName(reference as Parameters<typeof getFunctionName>[0]),
      args,
    });
    return {
      data: {
        value:
          typeof args === "function"
            ? { name: "Test Household" }
            : mockLayoutData.value,
      },
      isPending: { value: false },
      error: { value: null },
    };
  }),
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

vi.mock("~/composables/useGoals", () => ({
  useGoals: vi.fn(() => ({
    activeGoals: computed(() => mockGoals.value),
    isLoading: computed(() => false),
  })),
}));

vi.mock("~/composables/useExpenseDialog", () => ({
  useExpenseDialog: vi.fn(() => ({ openAdd: vi.fn() })),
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

const ModalStub = {
  props: ["isOpen", "title"],
  setup(
    props: { isOpen?: boolean },
    { slots }: { slots: { default?: () => unknown; footer?: () => unknown } },
  ) {
    return () =>
      props.isOpen
        ? h("div", { class: "modal-stub" }, [slots.default?.(), slots.footer?.()])
        : null;
  },
};

const stubs = { NuxtLink: NuxtLinkStub, Modal: ModalStub };

function setInputValue(wrapper: ReturnType<typeof mount>, selector: string, value: string) {
  const input = wrapper.find(selector).element as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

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
    const element = widget.element as HTMLElement;
    element.getBoundingClientRect = () => rect;
    Object.defineProperty(element, "offsetTop", {
      configurable: true,
      value: row * (CARD_HEIGHT + GRID_GAP),
    });
    Object.defineProperty(element, "offsetHeight", {
      configurable: true,
      value: CARD_HEIGHT,
    });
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
  const windowHandlers = new Map<string, Set<EventListener>>();
  for (const type of types) windowHandlers.set(type, new Set());
  const documentHandlers = new Map<string, Set<EventListener>>([
    ["visibilitychange", new Set()],
  ]);
  const originalAdd = window.addEventListener;
  const originalRemove = window.removeEventListener;
  const documentTarget = document as unknown as {
    addEventListener?: typeof window.addEventListener;
    removeEventListener?: typeof window.removeEventListener;
  };
  const originalDocumentAdd = documentTarget.addEventListener;
  const originalDocumentRemove = documentTarget.removeEventListener;
  const documentVisibilityDescriptor = Object.getOwnPropertyDescriptor(
    document,
    "visibilityState",
  );

  window.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (typeof listener === "function" && windowHandlers.has(type)) {
      windowHandlers.get(type)?.add(listener as EventListener);
    } else if (typeof originalAdd === "function") {
      originalAdd.call(window, type, listener, options);
    }
  }) as typeof window.addEventListener;
  window.removeEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (typeof listener === "function" && windowHandlers.has(type)) {
      windowHandlers.get(type)?.delete(listener as EventListener);
    } else if (typeof originalRemove === "function") {
      originalRemove.call(window, type, listener, options);
    }
  }) as typeof window.removeEventListener;
  documentTarget.addEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (typeof listener === "function" && documentHandlers.has(type)) {
      documentHandlers.get(type)?.add(listener as EventListener);
    } else if (typeof originalDocumentAdd === "function") {
      originalDocumentAdd.call(documentTarget, type, listener, options);
    }
  }) as typeof window.addEventListener;
  documentTarget.removeEventListener = ((
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (typeof listener === "function" && documentHandlers.has(type)) {
      documentHandlers.get(type)?.delete(listener as EventListener);
    } else if (typeof originalDocumentRemove === "function") {
      originalDocumentRemove.call(documentTarget, type, listener, options);
    }
  }) as typeof window.removeEventListener;

  function countHandlers(handlers: Map<string, Set<EventListener>>, type?: string) {
    if (type) return handlers.get(type)?.size ?? 0;
    let total = 0;
    for (const set of handlers.values()) total += set.size;
    return total;
  }

  return {
    trigger(type: string, event: Event) {
      for (const handler of windowHandlers.get(type) ?? []) handler(event);
    },
    triggerDocument(type: string, event: Event) {
      for (const handler of documentHandlers.get(type) ?? []) handler(event);
    },
    setDocumentVisibility(state: DocumentVisibilityState) {
      Object.defineProperty(document, "visibilityState", {
        value: state,
        configurable: true,
        writable: true,
      });
    },
    windowListenerCount(type?: string) {
      return countHandlers(windowHandlers, type);
    },
    documentListenerCount(type?: string) {
      return countHandlers(documentHandlers, type);
    },
    listenerCount() {
      return countHandlers(windowHandlers) + countHandlers(documentHandlers);
    },
    restore() {
      window.addEventListener = originalAdd;
      window.removeEventListener = originalRemove;
      documentTarget.addEventListener = originalDocumentAdd;
      documentTarget.removeEventListener = originalDocumentRemove;
      if (documentVisibilityDescriptor) {
        Object.defineProperty(document, "visibilityState", documentVisibilityDescriptor);
      } else {
        delete (document as unknown as { visibilityState?: DocumentVisibilityState }).visibilityState;
      }
    },
  };
}

function ensureBodyClassList() {
  const body = document.body as unknown as {
    classList?: DOMTokenList;
  };
  if (!body) return null;
  if (!body.classList) {
    const classes = new Set<string>();
    body.classList = {
      add: (name: string) => classes.add(name),
      remove: (name: string) => classes.delete(name),
      contains: (name: string) => classes.has(name),
    } as unknown as DOMTokenList;
  }
  return body.classList;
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

function sectionWidgetOrder(wrapper: ReturnType<typeof mount>, section: string): string[] {
  return wrapper
    .findAll(`[data-hybrid-section="${section}"] .dashboard-widget:not([data-floating])`)
    .map((widget) => widget.attributes("data-widget-id") ?? "");
}

const HYBRID_GRID_TOP = 0;
const HYBRID_LIST_TOP = 1400;

function setHybridGeometry(wrapper: ReturnType<typeof mount>) {
  for (const section of wrapper.findAll("[data-hybrid-section]")) {
    const sectionId = section.attributes("data-hybrid-section") ?? "grid";
    const frame = section.find("[data-hybrid-drop-frame]").element as HTMLElement;
    const top = sectionId === "grid" ? HYBRID_GRID_TOP : HYBRID_LIST_TOP;
    const height = sectionId === "grid" ? 900 : 2400;
    frame.getBoundingClientRect = () => makeRect(0, top, GRID_WIDTH, height);
    const columns = sectionId === "grid" ? 3 : 1;
    const width = columnWidth(columns);
    section
      .findAll(".dashboard-widget:not([data-floating])")
      .forEach((widget, index) => {
        const col = index % columns;
        const row = Math.floor(index / columns);
        const rect = makeRect(
          col * (width + GRID_GAP),
          top + row * (CARD_HEIGHT + GRID_GAP),
          width,
          CARD_HEIGHT,
        );
        const element = widget.element as HTMLElement;
        element.getBoundingClientRect = () => rect;
        Object.defineProperty(element, "offsetTop", {
          configurable: true,
          value: row * (CARD_HEIGHT + GRID_GAP),
        });
        Object.defineProperty(element, "offsetHeight", {
          configurable: true,
          value: CARD_HEIGHT,
        });
      });
  }
}

function hybridPointerFor(
  section: string,
  index: number,
  cardWidth: number,
  cardHeight: number,
  grab = 50,
) {
  const top = section === "grid" ? HYBRID_GRID_TOP : HYBRID_LIST_TOP;
  const columns = section === "grid" ? 3 : 1;
  const width = columnWidth(columns);
  const col = index % columns;
  const row = Math.floor(index / columns);
  const centerX = col * (width + GRID_GAP) + width / 2;
  const centerY = top + row * (CARD_HEIGHT + GRID_GAP) + CARD_HEIGHT / 2;
  return {
    clientX: centerX + grab - cardWidth / 2,
    clientY: centerY + grab - cardHeight / 2,
  };
}

const HYBRID_WINDOW_EVENTS = [
  "pointermove",
  "pointerup",
  "pointercancel",
  "keydown",
  "blur",
];

async function startHybridDrag(
  wrapper: ReturnType<typeof mount>,
  events: ReturnType<typeof captureWindowEvents>,
  widgetId: string,
  sourceSection: string,
) {
  setHybridGeometry(wrapper);
  const card = wrapper.find(
    `[data-hybrid-section="${sourceSection}"] .dashboard-widget[data-widget-id="${widgetId}"]`,
  );
  const rect = (card.element as HTMLElement).getBoundingClientRect();
  const grab = 50;
  const startX = rect.left + grab;
  const startY = rect.top + grab;
  card.find(".dashboard-widget__content").element.dispatchEvent(
    new MouseEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      clientX: startX,
      clientY: startY,
      button: 0,
    }),
  );
  return { rect, grab };
}

async function dragHybridTo(
  wrapper: ReturnType<typeof mount>,
  events: ReturnType<typeof captureWindowEvents>,
  widgetId: string,
  sourceSection: string,
  targetSection: string,
  targetIndex: number,
  options: { release?: boolean } = {},
) {
  const { rect, grab } = await startHybridDrag(wrapper, events, widgetId, sourceSection);
  const point = hybridPointerFor(targetSection, targetIndex, rect.width, rect.height, grab);
  events.trigger("pointermove", new MouseEvent("pointermove", point));
  await nextTick();
  if (options.release !== false) {
    events.trigger("pointerup", new MouseEvent("pointerup", point));
    await nextTick();
  }
  return { point };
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
  options: { release?: boolean; pointerOffsetY?: number } = {},
) {
  const drag = startCardDrag(wrapper, widgetId);
  const point = slotPointer(slotIndex, drag.grab, layoutColumns(wrapper));
  point.clientY += options.pointerOffsetY ?? 0;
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
    mockGoals.value = [];
    mockLayoutData.value = null;
    mockQueryCalls.length = 0;
    mutationCallCount = 0;
    mockSaveMutate.mockReset();
    mockSaveMutate.mockResolvedValue({ id: "layout-1" });
    mockResetMutate.mockReset();
    mockResetMutate.mockResolvedValue({ reset: true });
    mockViewMutate.mockReset();
    mockViewMutate.mockResolvedValue({ id: "layout-1", view: "list" });
  });

  it("renders the default widget layout and links without member queries", () => {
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

    expect(
      mockQueryCalls.filter((call) => call.name === "functions/analytics:memberBalances"),
    ).toHaveLength(0);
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

    expect(
      mockQueryCalls.filter((call) => call.name === "functions/analytics:memberBalances"),
    ).toHaveLength(1);
    expect(wrapper.find(".dashboard-edit-toolbar").exists()).toBe(true);
    expect(wrapper.find(".dashboard-manager").exists()).toBe(false);
    expect(wrapper.find(".dashboard-grid").classes()).toContain("dashboard-grid--editing");
    expect(wrapper.findAll(".dashboard-widget")).toHaveLength(15);
    expect(wrapper.findAll(".dashboard-widget__visibility-toggle")).toHaveLength(15);
    expect(wrapper.findAll(".dashboard-widget__settings-toggle")).toHaveLength(2);
    expect(wrapper.findAll(".dashboard-widget__action-button")).toHaveLength(17);
    expect(wrapper.find(".dashboard-widget__resize-handle").exists()).toBe(false);
    expect(wrapper.find(".dashboard-widget__resize-height-handle").exists()).toBe(false);
    expect(wrapper.find("#dashboard-span-balance").exists()).toBe(false);
    expect(wrapper.findAll(".dashboard-widget__hidden-badge")).toHaveLength(10);
    expect(wrapper.find(".dashboard-grid").attributes("role")).toBe("list");
    const balance = wrapper.find('.dashboard-widget[data-widget-id="balance"]');
    expect(balance.attributes("role")).toBe("listitem");
    expect(balance.find(".dashboard-widget__content").attributes("inert")).toBeDefined();
  });
  it("reorders cards by dragging in the uniform grid", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const drag = await dragCardToSlot(wrapper, "balance", 2, { release: false });

    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(widgetOrder(wrapper)).toHaveLength(15);
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes(),
    ).toContain("dashboard-widget--dragging");
    expect(wrapper.find(".dashboard-grid-placeholder").text()).toBe("Drop here");

    drag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, ...drag.point }));
    await nextTick();
    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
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
    expect(payload.widgets.map((widget) => widget.widgetId).slice(0, 5)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(payload.widgets).toHaveLength(15);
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
      expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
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
    expect(hiddenWrapper.findAll(".dashboard-widget")).toHaveLength(15);
    expect(hiddenWrapper.findAll(".dashboard-widget__hidden-badge")).toHaveLength(15);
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

    await dragCardToSlot(wrapper, "balance", 2, { pointerOffsetY: 1 });
    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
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
    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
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
    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
  });

  it("uses layout offsets for list drag even when rows are visually transformed", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "List");
    await flushPromises();
    await clickButton(wrapper, "Edit dashboard");
    const drag = startCardDrag(wrapper, "balance");
    const recent = wrapper.find('.dashboard-widget[data-widget-id="recent-activity"]')
      .element as HTMLElement;
    recent.getBoundingClientRect = () => makeRect(0, 2000, GRID_WIDTH, CARD_HEIGHT);
    const point = { clientX: 50, clientY: 922 };
    drag.element.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, ...point }));
    await nextTick();
    expect(wrapper.find(".dashboard-grid-placeholder").classes()).toContain(
      "dashboard-grid-placeholder--list-compact",
    );
    drag.element.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, ...point }));
    await nextTick();
    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);
  });

  it("collapses expanded list details when switching views", async () => {
    mockExpenses.value = [
      { _id: "e1", date: currentMonthDate(1), amount: 10, status: "approved", category: "Food" },
      { _id: "e2", date: currentMonthDate(2), amount: 20, status: "approved", category: "Travel" },
      { _id: "e3", date: currentMonthDate(3), amount: 30, status: "approved", category: "Home" },
    ];
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "List");
    await flushPromises();
    const toggle = wrapper.find(
      '.dashboard-widget[data-widget-id="recent-activity"] .dashboard-list-item__toggle',
    );
    (toggle.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find(".dashboard-list-item__details").exists()).toBe(true);

    await clickButton(wrapper, "Grid");
    await flushPromises();
    await clickButton(wrapper, "List");
    await flushPromises();
    expect(wrapper.find(".dashboard-list-item__details").exists()).toBe(false);
    expect(
      wrapper
        .find('.dashboard-widget[data-widget-id="recent-activity"] .dashboard-list-item__toggle')
        .attributes("aria-expanded"),
    ).toBe("false");
  });

  it("reorders hidden cards while editing and keeps the hidden state", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");

    const drag = await dragCardToSlot(wrapper, "balance", 2, { release: false });
    expect(widgetOrder(wrapper).slice(0, 5)).toEqual([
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
    expect(payload.widgets.map((widget) => widget.widgetId).slice(0, 5)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(payload.widgets).toHaveLength(15);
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
        widgets: expect.arrayContaining([expect.objectContaining({ widgetId: "upcoming-bills", visible: false, section: "list" })]),
      }),
    );
    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(false);

    await clickButton(wrapper, "Grid");
    await flushPromises();
    expect(mockViewMutate).toHaveBeenLastCalledWith({ view: "grid" });
    expect(wrapper.find(".dashboard-grid").classes()).not.toContain("dashboard-grid--list");
  });

  it("restores a stored hybrid layout and section order", () => {
    mockLayoutData.value = {
      widgets: createDefaultLayout(),
      view: "hybrid",
      hybridSections: ["list", "grid"],
    };
    const wrapper = mount(Dashboard, { global: { stubs } });

    const sections = wrapper.findAll("[data-hybrid-section]");
    expect(sections.map((section) => section.attributes("data-hybrid-section"))).toEqual([
      "list",
      "grid",
    ]);
    expect(sections[0].text()).toContain("List cards");
    expect(sections[0].findAll(".dashboard-widget").map((widget) => widget.attributes("data-widget-id"))).toEqual([
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(sections[1].findAll(".dashboard-widget").map((widget) => widget.attributes("data-widget-id"))).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
    ]);
  });

  it("renders and edits hybrid sections, reorders sections and moves cards between them", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Hybrid");
    await flushPromises();

    expect(mockViewMutate).toHaveBeenCalledWith({ view: "hybrid" });
    expect(wrapper.find(".dashboard-hybrid").exists()).toBe(true);
    let sections = wrapper.findAll("[data-hybrid-section]");
    expect(sections.map((section) => section.attributes("data-hybrid-section"))).toEqual([
      "grid",
      "list",
    ]);
    expect(sections[0].findAll(".dashboard-widget").map((widget) => widget.attributes("data-widget-id"))).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
    ]);
    expect(sections[1].findAll(".dashboard-widget").map((widget) => widget.attributes("data-widget-id"))).toEqual([
      "recent-activity",
      "upcoming-bills",
    ]);

    await clickButton(wrapper, "Edit dashboard");
    sections = wrapper.findAll("[data-hybrid-section]");
    expect(sections[0].findAll(".dashboard-widget")).toHaveLength(7);
    expect(sections[1].findAll(".dashboard-widget")).toHaveLength(8);
    expect(sections[0].findAll(".dashboard-widget__section-toggle")).toHaveLength(7);

    await clickButtonByLabel(wrapper, "Move Household balance to list section");
    sections = wrapper.findAll("[data-hybrid-section]");
    expect(sections[0].findAll(".dashboard-widget").map((widget) => widget.attributes("data-widget-id"))).not.toContain("balance");
    expect(sections[1].findAll(".dashboard-widget").map((widget) => widget.attributes("data-widget-id"))).toContain("balance");

    await clickButtonByLabel(wrapper, "Move List cards section up");
    sections = wrapper.findAll("[data-hybrid-section]");
    expect(sections.map((section) => section.attributes("data-hybrid-section"))).toEqual([
      "list",
      "grid",
    ]);

    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      view: string;
      hybridSections: string[];
      widgets: Array<{ widgetId: string; visible: boolean; section: string }>;
    };
    expect(payload.view).toBe("hybrid");
    expect(payload.hybridSections).toEqual(["list", "grid"]);
    expect(payload.widgets.find((widget) => widget.widgetId === "balance")?.section).toBe("list");
  });

  it("hides empty hybrid sections in normal mode", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Hybrid");
    await flushPromises();
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Upcoming bills");
    await clickButtonByLabel(wrapper, "Hide Recent activity");
    await clickButton(wrapper, "Save");
    await flushPromises();

    const sections = wrapper.findAll("[data-hybrid-section]");
    expect(sections.map((section) => section.attributes("data-hybrid-section"))).toEqual(["grid"]);
    expect(wrapper.text()).not.toContain("List cards");
  });

  it("moves a widget between hybrid sections from the widget library", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Hybrid");
    await flushPromises();
    await clickButton(wrapper, "Edit dashboard");

    const libraryButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Widget library"));
    (libraryButton!.element as HTMLButtonElement).click();
    await nextTick();
    await flushPromises();

    const listOption = wrapper.find(
      "[data-library-widget-id='storage-usage'] [data-library-section-option='list']",
    );
    expect(listOption.attributes("aria-label")).toBe("Move Storage usage to list section");
    expect(listOption.attributes("aria-pressed")).toBe("false");
    (listOption.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
      "Storage usage moved to List section.",
    );

    expect(
      wrapper
        .find("[data-library-widget-id='storage-usage'] [data-library-section-option='list']")
        .attributes("aria-pressed"),
    ).toBe("true");
    expect(
      wrapper
        .find("[data-library-widget-id='storage-usage'] [data-library-section-option='grid']")
        .attributes("aria-label"),
    ).toBe("Move Storage usage to grid section");
    expect(
      wrapper.find(
        "[data-hybrid-section='list'] .dashboard-widget[data-widget-id='storage-usage']",
      ).exists(),
    ).toBe(true);

    const doneButton = wrapper.findAll("button").find((button) => button.text().trim() === "Done");
    (doneButton!.element as HTMLButtonElement).click();
    await nextTick();
    await clickButton(wrapper, "Save");
    await flushPromises();

    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; section: string }>;
    };
    expect(payload.widgets.find((widget) => widget.widgetId === "storage-usage")?.section).toBe(
      "list",
    );
  });

  it("opens the widget library, filters widgets and saves visibility changes", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    const libraryButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Widget library"));
    expect(libraryButton).toBeTruthy();
    expect(libraryButton!.text()).toContain("10 hidden");
    (libraryButton!.element as HTMLButtonElement).click();
    await nextTick();
    await flushPromises();
    expect(wrapper.find(".modal-stub").exists()).toBe(true);

    setInputValue(wrapper, "input[type='search']", "quota");
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(1);
    const storageItem = wrapper.find("[data-library-widget-id='storage-usage']");
    expect(storageItem.text()).toContain("Hidden");
    expect(storageItem.find("[data-library-pattern='grid']").text()).toBe("Grid pattern");
    (storageItem.find("button").element as HTMLButtonElement).click();
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="storage-usage"]').attributes("data-visible"),
    ).toBe("true");

    const doneButton = wrapper.findAll("button").find((button) => button.text().trim() === "Done");
    expect(doneButton).toBeTruthy();
    (doneButton!.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find(".modal-stub").exists()).toBe(false);
    expect(wrapper.find(".dashboard-edit-toolbar__badge").text()).toBe("9 hidden");

    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; visible: boolean; section: string }>;
    };
    expect(payload.widgets.find((widget) => widget.widgetId === "storage-usage")).toEqual({
      widgetId: "storage-usage",
      visible: true,
      section: "grid",
    });
  });

  it("drags cards across hybrid sections and saves the new section and order", async () => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");

      await dragHybridTo(wrapper, windowEvents, "balance", "grid", "grid", 2);
      expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
        "Household balance reordered.",
      );
      expect(sectionWidgetOrder(wrapper, "grid").slice(0, 4)).toEqual([
        "monthly-spend",
        "needs-attention",
        "balance",
        "spending-pace",
      ]);
      expect(sectionWidgetOrder(wrapper, "list").slice(0, 2)).toEqual([
        "recent-activity",
        "upcoming-bills",
      ]);

      const crossDrag = await dragHybridTo(
        wrapper,
        windowEvents,
        "balance",
        "grid",
        "list",
        0,
        { release: false },
      );
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-grid-placeholder").exists(),
      ).toBe(true);
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-grid-placeholder").text(),
      ).toBe("Drop here");
      expect(sectionWidgetOrder(wrapper, "grid")).not.toContain("balance");

      windowEvents.trigger("pointerup", new MouseEvent("pointerup", crossDrag.point));
      await nextTick();
      expect(sectionWidgetOrder(wrapper, "list").slice(0, 3)).toEqual([
        "balance",
        "recent-activity",
        "upcoming-bills",
      ]);
      expect(sectionWidgetOrder(wrapper, "grid")).not.toContain("balance");

      await clickButton(wrapper, "Save");
      await flushPromises();
      const payload = mockSaveMutate.mock.calls[0]?.[0] as {
        widgets: Array<{ widgetId: string; section: string }>;
      };
      const listIds = payload.widgets
        .filter((widget) => widget.section === "list")
        .map((widget) => widget.widgetId);
      expect(listIds.slice(0, 3)).toEqual(["balance", "recent-activity", "upcoming-bills"]);
      expect(payload.widgets.find((widget) => widget.widgetId === "balance")?.section).toBe("list");
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("drags a card into an empty hybrid section", async () => {
    mockLayoutData.value = {
      widgets: createDefaultLayout().map((widget) => ({ ...widget, section: "grid" })),
      view: "hybrid",
      hybridSections: ["grid", "list"],
    };
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-hybrid__empty").exists(),
      ).toBe(true);
      expect(
        wrapper.find("[data-hybrid-section='list'] [data-hybrid-drop-frame='list']").exists(),
      ).toBe(true);

      await dragHybridTo(wrapper, windowEvents, "balance", "grid", "list", 0, { release: false });
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-grid-placeholder").exists(),
      ).toBe(true);
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-hybrid__empty").exists(),
      ).toBe(false);

      const point = hybridPointerFor("list", 0, columnWidth(3), CARD_HEIGHT);
      windowEvents.trigger("pointerup", new MouseEvent("pointerup", point));
      await nextTick();
      expect(sectionWidgetOrder(wrapper, "list")).toEqual(["balance"]);
      expect(sectionWidgetOrder(wrapper, "grid")).toHaveLength(14);

      await clickButton(wrapper, "Save");
      await flushPromises();
      const payload = mockSaveMutate.mock.calls[0]?.[0] as {
        widgets: Array<{ widgetId: string; section: string }>;
      };
      expect(payload.widgets.find((widget) => widget.widgetId === "balance")?.section).toBe("list");
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("restores section and order when a cross-section drag is cancelled", async () => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");

      const originalGrid = sectionWidgetOrder(wrapper, "grid");
      const originalList = sectionWidgetOrder(wrapper, "list");
      const drag = await dragHybridTo(wrapper, windowEvents, "balance", "grid", "list", 0, {
        release: false,
      });
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-grid-placeholder").exists(),
      ).toBe(true);

      windowEvents.trigger(
        "keydown",
        new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
      );
      await nextTick();
      expect(sectionWidgetOrder(wrapper, "grid")).toEqual(originalGrid);
      expect(sectionWidgetOrder(wrapper, "list")).toEqual(originalList);
      expect(wrapper.find(".dashboard-grid-placeholder").exists()).toBe(false);

      windowEvents.trigger("pointerup", new MouseEvent("pointerup", drag.point));
      await nextTick();
      expect(sectionWidgetOrder(wrapper, "grid")).toEqual(originalGrid);
      expect(sectionWidgetOrder(wrapper, "list")).toEqual(originalList);
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("announces visibility, section and bulk actions in the live region", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Hybrid");
    await flushPromises();
    await clickButton(wrapper, "Edit dashboard");
    const liveRegion = () => wrapper.find("[data-dashboard-live-region]");
    expect(liveRegion().attributes("role")).toBe("status");
    expect(liveRegion().attributes("aria-live")).toBe("polite");
    expect(liveRegion().attributes("aria-atomic")).toBe("true");

    await clickButtonByLabel(wrapper, "Hide Household balance");
    expect(liveRegion().text()).toBe("Household balance hidden.");
    await clickButtonByLabel(wrapper, "Show Household balance");
    expect(liveRegion().text()).toBe("Household balance shown.");

    await clickButtonByLabel(wrapper, "Move Household balance to list section");
    expect(liveRegion().text()).toBe("Household balance moved to List section.");

    const libraryButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("Widget library"));
    (libraryButton!.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.findAll("[data-dashboard-live-region]")).toHaveLength(1);
    const storageItem = wrapper.find("[data-library-widget-id='storage-usage']");
    const showStorage = storageItem
      .findAll("button")
      .find((button) => button.attributes("aria-label") === "Show Storage usage");
    (showStorage!.element as HTMLButtonElement).click();
    await nextTick();
    expect(liveRegion().text()).toBe("Storage usage shown.");

    (wrapper.find("[data-library-status-filter='shown']").element as HTMLButtonElement).click();
    await nextTick();
    const hideAll = wrapper.find("[data-library-bulk='hide']");
    (hideAll.element as HTMLButtonElement).click();
    await nextTick();
    expect(liveRegion().text()).toBe("6 widgets hidden.");

    const doneButton = wrapper.findAll("button").find((button) => button.text().trim() === "Done");
    (doneButton!.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find(".modal-stub").exists()).toBe(false);
    expect(wrapper.findAll("[data-dashboard-live-region]")).toHaveLength(1);
  });

  it("opens widget settings from a card, applies draft settings and persists them on save", async () => {
    mockGoals.value = [
      { _id: "g1", name: "Holiday fund", progressPercent: 50, status: "active" },
      { _id: "g2", name: "Rainy day", progressPercent: 20, status: "active" },
    ];
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    await clickButtonByLabel(wrapper, "Widget settings for Goal progress");
    expect(wrapper.find(".modal-stub").exists()).toBe(true);
    expect(wrapper.find("[data-settings-goal-select]").exists()).toBe(true);
    const select = wrapper.find("[data-settings-goal-select]").element as HTMLSelectElement;
    select.value = "g1";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find(".modal-stub").exists()).toBe(false);
    const goalCard = wrapper.find('[data-widget-id="budget-goal"]');
    expect(goalCard.text()).toContain("Holiday fund");
    expect(goalCard.text()).not.toContain("Rainy day");
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
      "Goal progress settings updated.",
    );

    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgetSettings: Record<string, unknown>;
    };
    expect(payload.widgetSettings).toEqual({ "budget-goal": { goalId: "g1" } });
  });

  it("discards widget settings on cancel and clears them to Automatic", async () => {
    mockExpenses.value = [
      { _id: "exp-1", date: currentMonthDate(2), amount: 60, status: "approved", category: "Groceries" },
    ];
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    await clickButtonByLabel(wrapper, "Widget settings for Top categories");
    const select = wrapper.find("[data-settings-category-select]").element as HTMLSelectElement;
    select.value = "Groceries";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await nextTick();
    expect(
      wrapper.find('[data-widget-id="top-categories"]').text(),
    ).toContain("100% of monthly spending");
    await clickButton(wrapper, "Cancel");

    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Widget settings for Top categories");
    expect((wrapper.find("[data-settings-category-select]").element as HTMLSelectElement).value).toBe(
      "",
    );
    const cancel = wrapper
      .findAll(".modal-stub button")
      .find((button) => button.text().trim() === "Cancel");
    (cancel!.element as HTMLButtonElement).click();
    await nextTick();
    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgetSettings: Record<string, unknown>;
    };
    expect(payload.widgetSettings).toEqual({});
  });

  it("clears a saved widget setting back to Automatic", async () => {
    mockLayoutData.value = {
      widgets: createDefaultLayout(),
      widgetSettings: { "top-categories": { category: "Groceries" } },
    };
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Widget settings for Top categories");
    const select = wrapper.find("[data-settings-category-select]").element as HTMLSelectElement;
    expect(select.value).toBe("Groceries");
    select.value = "";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await nextTick();
    await clickButton(wrapper, "Save");
    await flushPromises();
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgetSettings: Record<string, unknown>;
    };
    expect(payload.widgetSettings).toEqual({});
  });

  it("shows a saved toast and undoes visibility, order and settings through persistence", async () => {
    mockExpenses.value = [
      { _id: "exp-1", date: currentMonthDate(2), amount: 60, status: "approved", category: "Groceries" },
    ];
    const timeoutSpy = vi.spyOn(globalThis, "setTimeout");
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      await clickButtonByLabel(wrapper, "Hide Household balance");
      wrapper
        .find('.dashboard-widget[data-widget-id="monthly-spend"]')
        .element.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
      await nextTick();
      await clickButtonByLabel(wrapper, "Widget settings for Top categories");
      const select = wrapper.find("[data-settings-category-select]").element as HTMLSelectElement;
      select.value = "Groceries";
      select.dispatchEvent(new Event("change", { bubbles: true }));
      await nextTick();
      (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
      await nextTick();

      await clickButton(wrapper, "Save");
      await flushPromises();
      const toast = wrapper.find("[data-dashboard-toast]");
      expect(toast.exists()).toBe(true);
      expect(toast.text()).toContain("Dashboard saved");
      expect(wrapper.find("[data-dashboard-toast-undo]").text()).toBe("Undo");
      expect(wrapper.find("[data-dashboard-live-region]").text()).toBe("Dashboard saved.");
      expect(mockSaveMutate).toHaveBeenCalledWith(
        expect.objectContaining({
          widgetSettings: { "top-categories": { category: "Groceries" } },
          widgets: expect.arrayContaining([
            expect.objectContaining({ widgetId: "balance", visible: false }),
          ]),
        }),
      );

      const autoDismiss = timeoutSpy.mock.calls.find((call) => call[1] === 5000)?.[0] as
        | (() => void)
        | undefined;
      expect(autoDismiss).toBeTypeOf("function");
      autoDismiss?.();
      await nextTick();
      expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);
      wrapper.unmount();
    } finally {
      timeoutSpy.mockRestore();
    }

    mockSaveMutate.mockClear();
    mockSaveMutate.mockResolvedValue({ id: "layout-1" });
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await clickButton(wrapper, "Save");
    await flushPromises();
    (wrapper.find("[data-dashboard-toast-undo]").element as HTMLButtonElement).click();
    await flushPromises();
    expect(mockSaveMutate).toHaveBeenCalledTimes(2);
    expect(mockSaveMutate.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({
        widgets: createDefaultLayout(),
        widgetSettings: {},
      }),
    );
    expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe("Change undone.");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists(),
    ).toBe(true);
    wrapper.unmount();
  });

  it("shows a reset toast and undoes reset to the previous saved layout", async () => {
    const stored = createDefaultLayout().map((widget) =>
      widget.widgetId === "balance" ? { ...widget, visible: false } : widget,
    );
    mockLayoutData.value = {
      widgets: stored,
      view: "grid",
      hybridSections: ["list", "grid"],
      widgetSettings: { "budget-goal": { goalId: "g1" } },
    };
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButton(wrapper, "Reset to default");
    await flushPromises();
    expect(mockResetMutate).toHaveBeenCalledWith({});
    const toast = wrapper.find("[data-dashboard-toast]");
    expect(toast.text()).toContain("Dashboard reset to default");
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
      "Dashboard reset to default.",
    );

    (wrapper.find("[data-dashboard-toast-undo]").element as HTMLButtonElement).click();
    await flushPromises();
    expect(mockSaveMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        widgets: stored,
        hybridSections: ["list", "grid"],
        widgetSettings: { "budget-goal": { goalId: "g1" } },
      }),
    );
    expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe("Change undone.");
    await clickButton(wrapper, "Edit dashboard");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-visible"),
    ).toBe("false");
    wrapper.unmount();
  });

  it("discards bulk visibility changes on cancel and restores defaults on reset", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const openLibrary = () => {
      const button = wrapper
        .findAll("button")
        .find((candidate) => candidate.text().includes("Widget library"));
      (button!.element as HTMLButtonElement).click();
    };

    await openLibrary();
    await nextTick();
    (wrapper.find("[data-library-bulk='hide']").element as HTMLButtonElement).click();
    await nextTick();
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-visible"),
    ).toBe("false");
    const done = wrapper.findAll("button").find((button) => button.text().trim() === "Done");
    (done!.element as HTMLButtonElement).click();
    await nextTick();
    await clickButton(wrapper, "Cancel");
    await clickButton(wrapper, "Edit dashboard");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-visible"),
    ).toBe("true");

    await openLibrary();
    await nextTick();
    (wrapper.find("[data-library-bulk='hide']").element as HTMLButtonElement).click();
    await nextTick();
    const doneAgain = wrapper.findAll("button").find((button) => button.text().trim() === "Done");
    (doneAgain!.element as HTMLButtonElement).click();
    await nextTick();
    await clickButton(wrapper, "Reset to default");
    await flushPromises();
    expect(mockResetMutate).toHaveBeenCalledWith({});
    await clickButton(wrapper, "Edit dashboard");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="balance"]').attributes("data-visible"),
    ).toBe("true");
    expect(
      wrapper.find('.dashboard-widget[data-widget-id="storage-usage"]').attributes("data-visible"),
    ).toBe("false");
    wrapper.unmount();
  });

  it("shows an error message when undo fails", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await clickButton(wrapper, "Save");
    await flushPromises();
    mockSaveMutate.mockRejectedValueOnce(new Error("Undo failed"));
    (wrapper.find("[data-dashboard-toast-undo]").element as HTMLButtonElement).click();
    await flushPromises();
    expect(wrapper.find(".dashboard-error").text()).toBe("Unable to undo change");
    expect(wrapper.find("[data-dashboard-toast]").text()).toContain("Unable to undo change");
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe("Unable to undo change.");
    wrapper.unmount();
  });

  it.each([
    ["pointercancel", "pointercancel"],
    ["window blur", "blur"],
  ])("cancels a hybrid drag on %s without changing order or leaking listeners", async (_label, eventType) => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    const bodyClassList = ensureBodyClassList();
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");
      const originalGrid = sectionWidgetOrder(wrapper, "grid");
      const originalList = sectionWidgetOrder(wrapper, "list");

      await dragHybridTo(wrapper, windowEvents, "balance", "grid", "list", 0, { release: false });
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-grid-placeholder").exists(),
      ).toBe(true);
      expect(bodyClassList?.contains("dashboard-dragging") ?? false).toBe(true);
      expect(windowEvents.windowListenerCount("pointermove")).toBe(1);

      windowEvents.trigger(eventType, new Event(eventType));
      await nextTick();
      expect(wrapper.find(".dashboard-grid-placeholder").exists()).toBe(false);
      expect(sectionWidgetOrder(wrapper, "grid")).toEqual(originalGrid);
      expect(sectionWidgetOrder(wrapper, "list")).toEqual(originalList);
      expect(bodyClassList?.contains("dashboard-dragging") ?? false).toBe(false);
      expect(windowEvents.listenerCount()).toBe(0);
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("cancels a hybrid drag when the document becomes hidden", async () => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");
      const originalGrid = sectionWidgetOrder(wrapper, "grid");
      const originalList = sectionWidgetOrder(wrapper, "list");

      await dragHybridTo(wrapper, windowEvents, "balance", "grid", "list", 0, { release: false });
      expect(windowEvents.documentListenerCount("visibilitychange")).toBe(1);
      windowEvents.setDocumentVisibility("hidden");
      windowEvents.triggerDocument("visibilitychange", new Event("visibilitychange"));
      await nextTick();

      expect(wrapper.find(".dashboard-grid-placeholder").exists()).toBe(false);
      expect(sectionWidgetOrder(wrapper, "grid")).toEqual(originalGrid);
      expect(sectionWidgetOrder(wrapper, "list")).toEqual(originalList);
      expect(windowEvents.listenerCount()).toBe(0);
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("cleans up hybrid drag listeners and preview when unmounting mid-drag", async () => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");
      await dragHybridTo(wrapper, windowEvents, "balance", "grid", "list", 0, { release: false });
      expect(
        wrapper.find("[data-hybrid-section='list'] .dashboard-grid-placeholder").exists(),
      ).toBe(true);

      wrapper.unmount();
      expect(windowEvents.listenerCount()).toBe(0);
    } finally {
      windowEvents.restore();
    }
  });

  it("drops hybrid cards into a single column on narrow viewports", async () => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    const originalMatchMedia = (window as unknown as { matchMedia?: typeof window.matchMedia })
      .matchMedia;
    (window as unknown as { matchMedia: unknown }).matchMedia = vi.fn(() => ({
      matches: true,
      media: "(max-width: 800px)",
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }));
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");
      const { rect, grab } = await startHybridDrag(wrapper, windowEvents, "balance", "grid");
      const point = {
        clientX: 450 + grab - rect.width / 2,
        clientY: 400 + grab - rect.height / 2,
      };
      windowEvents.trigger("pointermove", new MouseEvent("pointermove", point));
      await nextTick();
      windowEvents.trigger("pointerup", new MouseEvent("pointerup", point));
      await nextTick();

      expect(sectionWidgetOrder(wrapper, "grid").slice(0, 3)).toEqual([
        "monthly-spend",
        "balance",
        "needs-attention",
      ]);
      wrapper.unmount();
    } finally {
      if (originalMatchMedia === undefined) {
        delete (window as unknown as { matchMedia?: typeof window.matchMedia }).matchMedia;
      } else {
        (window as unknown as { matchMedia: typeof window.matchMedia }).matchMedia =
          originalMatchMedia;
      }
      windowEvents.restore();
    }
  });

  it("reads the grid gap from the inner grid when calculating hybrid drop indexes", async () => {
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Hybrid");
      await flushPromises();
      await clickButton(wrapper, "Edit dashboard");
      const grid = wrapper.find("[data-hybrid-section='grid'] .dashboard-grid")
        .element as HTMLElement;
      const view = grid.ownerDocument?.defaultView ?? window;
      const originalGetComputedStyle = view.getComputedStyle;
      const getComputedStyleSpy = vi.fn(
        () => ({ columnGap: "24px", gap: "" }) as CSSStyleDeclaration,
      );
      view.getComputedStyle =
        getComputedStyleSpy as unknown as typeof view.getComputedStyle;
      try {
        const { rect, grab } = await startHybridDrag(
          wrapper,
          windowEvents,
          "monthly-spend",
          "grid",
        );
        const point = {
          clientX: 142 + grab - rect.width / 2,
          clientY: 276 + grab - rect.height / 2,
        };
        windowEvents.trigger("pointermove", new MouseEvent("pointermove", point));
        await nextTick();
        windowEvents.trigger("pointerup", new MouseEvent("pointerup", point));
        await nextTick();

        expect(getComputedStyleSpy).toHaveBeenCalledWith(grid);
        expect(sectionWidgetOrder(wrapper, "grid").slice(0, 3)).toEqual([
          "monthly-spend",
          "balance",
          "needs-attention",
        ]);
      } finally {
        view.getComputedStyle = originalGetComputedStyle;
      }
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("falls back to the board grid gap when the target drop frame is empty", async () => {
    mockLayoutData.value = {
      widgets: createDefaultLayout().map((widget) => ({ ...widget, section: "list" })),
      view: "hybrid",
      hybridSections: ["grid", "list"],
    };
    const windowEvents = captureWindowEvents(HYBRID_WINDOW_EVENTS);
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      const grid = wrapper.find("[data-hybrid-section='list'] .dashboard-grid")
        .element as HTMLElement;
      const gridFrame = wrapper.find(
        "[data-hybrid-section='grid'] [data-hybrid-drop-frame='grid']",
      ).element as HTMLElement;
      expect(gridFrame.querySelector(".dashboard-grid")).toBeNull();
      const view = grid.ownerDocument?.defaultView ?? window;
      const originalGetComputedStyle = view.getComputedStyle;
      const getComputedStyleSpy = vi.fn(
        () => ({ columnGap: "24px", gap: "" }) as CSSStyleDeclaration,
      );
      view.getComputedStyle =
        getComputedStyleSpy as unknown as typeof view.getComputedStyle;
      try {
        await dragHybridTo(wrapper, windowEvents, "balance", "list", "grid", 0, {
          release: false,
        });
        expect(getComputedStyleSpy).toHaveBeenCalledWith(grid);
      } finally {
        view.getComputedStyle = originalGetComputedStyle;
      }
      windowEvents.trigger(
        "keydown",
        new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
      );
      await nextTick();
      wrapper.unmount();
    } finally {
      windowEvents.restore();
    }
  });

  it("re-announces repeated identical edit actions", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    const liveRegion = () => wrapper.find("[data-dashboard-live-region]");

    await clickButtonByLabel(wrapper, "Widget settings for Goal progress");
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await nextTick();
    expect(liveRegion().text()).toBe("Goal progress settings updated.");

    await clickButtonByLabel(wrapper, "Widget settings for Goal progress");
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await nextTick();
    expect(liveRegion().text()).toBe("");
    await nextTick();
    expect(liveRegion().text()).toBe("Goal progress settings updated.");
    wrapper.unmount();
  });

  it("does not let a stale deferred announcement overwrite a newer one", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    await clickButtonByLabel(wrapper, "Widget settings for Goal progress");
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await nextTick();
    await clickButtonByLabel(wrapper, "Widget settings for Goal progress");
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await nextTick();
    await nextTick();
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
      "Household balance hidden.",
    );
    wrapper.unmount();
  });

  it("announces save and reset failures without showing a toast", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");

    mockSaveMutate.mockRejectedValueOnce(new Error("Save failed"));
    await clickButton(wrapper, "Save");
    await flushPromises();
    expect(wrapper.find(".dashboard-error").text()).toBe("Unable to save dashboard layout");
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
      "Dashboard could not be saved.",
    );
    expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);

    mockResetMutate.mockRejectedValueOnce(new Error("Reset failed"));
    await clickButton(wrapper, "Reset to default");
    await flushPromises();
    expect(wrapper.find(".dashboard-error").text()).toBe("Unable to reset dashboard layout");
    expect(wrapper.find("[data-dashboard-live-region]").text()).toBe(
      "Dashboard could not be reset to default.",
    );
    expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);
    wrapper.unmount();
  });

  it("auto-dismisses the saved toast after five seconds and cleans up timers", async () => {
    vi.useFakeTimers();
    try {
      const wrapper = mount(Dashboard, { global: { stubs } });
      await clickButton(wrapper, "Edit dashboard");
      await clickButtonByLabel(wrapper, "Hide Household balance");
      await clickButton(wrapper, "Save");
      await vi.advanceTimersByTimeAsync(0);
      await nextTick();
      expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(true);
      expect(wrapper.find("[data-dashboard-toast]").text()).toContain("Dashboard saved");

      await vi.advanceTimersByTimeAsync(5000);
      await nextTick();
      expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);

      const clearSpy = vi.spyOn(globalThis, "clearTimeout");
      await clickButton(wrapper, "Edit dashboard");
      await clickButtonByLabel(wrapper, "Hide Recent activity");
      await clickButton(wrapper, "Save");
      await vi.advanceTimersByTimeAsync(0);
      await nextTick();
      expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(true);
      wrapper.unmount();
      expect(clearSpy).toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(5000);
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("ignores duplicate save clicks while saving and dismisses undo when editing restarts", async () => {
    let resolveSave!: (value: unknown) => void;
    mockSaveMutate.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        }),
    );
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");

    await clickButton(wrapper, "Save");
    const savingButton = wrapper
      .findAll("button")
      .find((button) => button.text().trim() === "Saving…");
    expect(savingButton).toBeTruthy();
    expect(savingButton?.attributes("disabled")).toBeDefined();
    (savingButton!.element as HTMLButtonElement).click();
    expect(mockSaveMutate).toHaveBeenCalledTimes(1);

    resolveSave({ id: "layout-1" });
    await flushPromises();
    expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(true);

    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find("[data-dashboard-toast]").exists()).toBe(false);
    wrapper.unmount();
  });
});
