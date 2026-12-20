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
    const mutate = mutationCallCount % 2 === 0 ? mockSaveMutate : mockResetMutate;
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
    const editor = wrapper.find(".dashboard-editor").element;
    expect(focusSpy.mock.contexts).toContain(editor);

    await clickButton(wrapper, "Cancel");
    await flushPromises();
    const editButton = findButton(wrapper, "Edit dashboard").element;
    expect(focusSpy.mock.contexts).toContain(editButton);
    focusSpy.mockRestore();
  });

  it("exposes disabled reorder controls at the list boundaries", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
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

  it("edits visibility, order and width before saving", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.find(".dashboard-editor").exists()).toBe(false);
    await clickButton(wrapper, "Edit dashboard");
    expect(wrapper.find(".dashboard-editor").exists()).toBe(true);
    expect(wrapper.findAll(".dashboard-editor__item")).toHaveLength(5);

    await clickButtonByLabel(wrapper, "Hide Upcoming bills");
    expect(wrapper.find('.dashboard-widget[data-widget-id="upcoming-bills"]').exists()).toBe(false);
    expect(
      wrapper.find('.dashboard-editor__item[data-widget-id="upcoming-bills"]').text(),
    ).toContain("Hidden");
    expect(findButtonByLabel(wrapper, "Show Upcoming bills").exists()).toBe(true);

    await clickButtonByLabel(wrapper, "Move Recent activity up");
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "recent-activity",
      "needs-attention",
    ]);

    await changeSpan(wrapper, "balance", "2");
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-2",
    );

    await clickButton(wrapper, "Save");
    await flushPromises();

    expect(mockSaveMutate).toHaveBeenCalledTimes(1);
    const payload = mockSaveMutate.mock.calls[0]?.[0] as {
      widgets: Array<{ widgetId: string; visible: boolean; span: number }>;
    };
    expect(payload.widgets.map((widget) => widget.widgetId)).toEqual([
      "balance",
      "monthly-spend",
      "recent-activity",
      "needs-attention",
      "upcoming-bills",
    ]);
    expect(payload.widgets.find((widget) => widget.widgetId === "balance")?.span).toBe(2);
    expect(payload.widgets.find((widget) => widget.widgetId === "upcoming-bills")?.visible).toBe(
      false,
    );
    expect(wrapper.find(".dashboard-editor").exists()).toBe(false);
  });

  it("discards unsaved edits on cancel", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(false);

    await clickButton(wrapper, "Cancel");
    expect(wrapper.find(".dashboard-editor").exists()).toBe(false);
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').exists()).toBe(true);
    expect(mockSaveMutate).not.toHaveBeenCalled();
    expect(mockResetMutate).not.toHaveBeenCalled();
  });

  it("resets to the default layout", async () => {
    const wrapper = mount(Dashboard, { global: { stubs } });
    await clickButton(wrapper, "Edit dashboard");
    await clickButtonByLabel(wrapper, "Hide Household balance");
    await changeSpan(wrapper, "balance", "3");

    await clickButton(wrapper, "Reset to default");
    await flushPromises();

    expect(mockResetMutate).toHaveBeenCalledWith({});
    expect(wrapper.find(".dashboard-editor").exists()).toBe(false);
    expect(widgetOrder(wrapper)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(wrapper.find('.dashboard-widget[data-widget-id="balance"]').classes()).toContain(
      "dashboard-widget--span-1",
    );
  });

  it("keeps the edit control reachable when every widget is hidden", async () => {
    mockLayoutData.value = {
      widgets: createDefaultLayout().map((widget) => ({ ...widget, visible: false })),
    };

    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.findAll(".dashboard-widget")).toHaveLength(0);
    expect(wrapper.text()).toContain("No widgets are visible");

    await clickButton(wrapper, "Edit dashboard");
    const items = wrapper.findAll(".dashboard-editor__item");
    expect(items).toHaveLength(5);
    expect(items.every((item) => item.text().includes("Hidden"))).toBe(true);
  });
});
