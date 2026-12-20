/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { computed, h, nextTick, ref } from "vue";

const mockBalance = ref(25);
const mockBalancePending = ref(false);
const mockExpenses = ref<Array<Record<string, unknown>>>([]);
const mockExpensesLoading = ref(false);
const mockPendingExpenses = ref<Array<Record<string, unknown>>>([]);
const mockPendingLoading = ref(false);
const mockSettlements = ref<Array<Record<string, unknown>>>([]);
const mockSettlementsLoading = ref(false);
const mockRecurring = ref<Array<Record<string, unknown>>>([]);
const mockRecurringLoading = ref(false);

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({ userId: { value: "user-1" } }),
}));

vi.mock("~/composables/useExpenses", () => ({
  useBalance: () => ({
    balance: computed(() => mockBalance.value),
    isPending: mockBalancePending,
  }),
  useExpenses: () => ({
    data: computed(() => mockExpenses.value),
    isLoading: mockExpensesLoading,
  }),
  usePendingExpenses: () => ({
    data: computed(() => mockPendingExpenses.value),
    isLoading: mockPendingLoading,
  }),
}));

vi.mock("~/composables/useSettlements", () => ({
  useSettlements: () => ({
    data: computed(() => mockSettlements.value),
    isLoading: mockSettlementsLoading,
  }),
}));

vi.mock("~/composables/useRecurring", () => ({
  useRecurring: () => ({
    items: computed(() => mockRecurring.value),
    isLoading: mockRecurringLoading,
  }),
}));

const BalanceWidget = (await import("../../app/components/dashboard/BalanceWidget.vue")).default;
const MonthlySpendWidget = (await import("../../app/components/dashboard/MonthlySpendWidget.vue")).default;
const NeedsAttentionWidget = (await import("../../app/components/dashboard/NeedsAttentionWidget.vue")).default;
const RecentActivityWidget = (await import("../../app/components/dashboard/RecentActivityWidget.vue")).default;
const UpcomingBillsWidget = (await import("../../app/components/dashboard/UpcomingBillsWidget.vue")).default;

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

const stubs = { NuxtLink: NuxtLinkStub };

function currentMonthDate(day = 10) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}-${String(day).padStart(2, "0")}`;
}

describe("dashboard widget components", () => {
  it("registry covers every shared widget id with a component and defaults", async () => {
    const { DASHBOARD_WIDGET_REGISTRY, getDashboardWidgetDefinition } = await import(
      "../../app/components/dashboard/registry"
    );
    const { DASHBOARD_WIDGET_IDS, DASHBOARD_WIDGET_DEFAULTS } = await import(
      "~~/convex/functions/dashboardWidgets"
    );

    expect(DASHBOARD_WIDGET_REGISTRY.map((widget) => widget.id)).toEqual([
      ...DASHBOARD_WIDGET_IDS,
    ]);
    for (const widgetId of DASHBOARD_WIDGET_IDS) {
      const definition = getDashboardWidgetDefinition(widgetId);
      const defaults = DASHBOARD_WIDGET_DEFAULTS.find((item) => item.widgetId === widgetId);
      expect(definition.component).toBeTruthy();
      expect(definition.defaultSpan).toBe(defaults?.defaultSpan);
      expect(definition.defaultVisible).toBe(defaults?.defaultVisible);
    }
  });

  beforeEach(() => {
    mockBalance.value = 25;
    mockBalancePending.value = false;
    mockExpenses.value = [];
    mockExpensesLoading.value = false;
    mockPendingExpenses.value = [];
    mockPendingLoading.value = false;
    mockSettlements.value = [];
    mockSettlementsLoading.value = false;
    mockRecurring.value = [];
    mockRecurringLoading.value = false;
  });

  it("BalanceWidget shows loading, settled/owe states and a link to expenses", async () => {
    mockBalancePending.value = true;
    const wrapper = mount(BalanceWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Loading balance…");
    expect(wrapper.find("a").attributes("href")).toBe("/expenses");

    mockBalancePending.value = false;
    await nextTick();
    expect(wrapper.text()).toContain("You owe $25.00");

    mockBalance.value = -40;
    await nextTick();
    expect(wrapper.text()).toContain("You are owed $40.00");

    mockBalance.value = 0;
    await nextTick();
    expect(wrapper.text()).toContain("You're all settled up!");
  });

  it("MonthlySpendWidget sums approved expenses for the current month and links to analytics", () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 42.5, status: "approved" },
      { _id: "2", date: currentMonthDate(3), amount: 10, status: "pending" },
      { _id: "3", date: "2024-01-01", amount: 100, status: "approved" },
    ];
    const wrapper = mount(MonthlySpendWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("$42.50");
    expect(wrapper.find("a").attributes("href")).toBe("/analytics");
  });

  it("NeedsAttentionWidget links to pending expenses and receipts, or expenses when caught up", async () => {
    mockExpenses.value = [{ _id: "1", status: "approved", ocrNeedsReview: true }];
    mockPendingExpenses.value = [{ _id: "2" }];
    const wrapper = mount(NeedsAttentionWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("1 expense awaiting approval");
    expect(wrapper.text()).toContain("1 receipt to verify");
    const hrefs = wrapper.findAll("a").map((link) => link.attributes("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/expenses", "/receipts"]));

    mockExpenses.value = [];
    mockPendingExpenses.value = [];
    await nextTick();
    expect(wrapper.text()).toContain("You're all caught up.");
    expect(wrapper.find("a").attributes("href")).toBe("/expenses");
  });

  it("RecentActivityWidget shows loading and empty states and links to expenses", async () => {
    mockExpensesLoading.value = true;
    const wrapper = mount(RecentActivityWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Loading recent activity…");
    expect(wrapper.find("a").attributes("href")).toBe("/expenses");

    mockExpensesLoading.value = false;
    await nextTick();
    expect(wrapper.text()).toContain("No activity yet");
  });

  it("UpcomingBillsWidget shows loading, empty and populated states with a recurring link", async () => {
    mockRecurringLoading.value = true;
    const wrapper = mount(UpcomingBillsWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Loading upcoming bills…");
    expect(wrapper.find("a").attributes("href")).toBe("/recurring");

    mockRecurringLoading.value = false;
    await nextTick();
    expect(wrapper.text()).toContain("No upcoming bills");

    mockRecurring.value = [
      { _id: "r1", name: "Rent", amount: 1200, nextDue: "2026-12-01", active: true },
      { _id: "r2", name: "Paused", amount: 10, nextDue: "2026-12-02", active: false },
    ];
    await nextTick();
    expect(wrapper.text()).toContain("Rent");
    expect(wrapper.text()).not.toContain("Paused");
  });
});
