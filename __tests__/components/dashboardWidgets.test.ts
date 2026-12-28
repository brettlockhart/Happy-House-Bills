/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { computed, h, nextTick, ref } from "vue";

beforeEach(() => {
  localStorage.setItem("hhb-spelling-variant", "gb");
});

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
const mockGoals = ref<Array<Record<string, unknown>>>([]);
const mockGoalsLoading = ref(false);
const mockConvexData = ref<unknown>(null);
const mockConvexPending = ref(false);
const mockConvexError = ref<Error | null>(null);
const mockOpenAddExpense = vi.fn();
const mockConvexQuery = vi.fn();
mockConvexQuery.mockImplementation(() => ({
  data: computed(() => mockConvexData.value),
  isPending: mockConvexPending,
  error: computed(() => mockConvexError.value),
}));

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

vi.mock("convex-vue", () => ({
  useConvexQuery: (...args: unknown[]) => mockConvexQuery(...args),
}));

vi.mock("~/composables/useGoals", () => ({
  useGoals: () => ({
    activeGoals: computed(() => mockGoals.value),
    isLoading: computed(() => mockGoalsLoading.value),
  }),
}));

vi.mock("~/composables/useExpenseDialog", () => ({
  useExpenseDialog: () => ({ openAdd: mockOpenAddExpense }),
}));

const BalanceWidget = (await import("../../app/components/dashboard/BalanceWidget.vue")).default;
const MonthlySpendWidget = (await import("../../app/components/dashboard/MonthlySpendWidget.vue")).default;
const NeedsAttentionWidget = (await import("../../app/components/dashboard/NeedsAttentionWidget.vue")).default;
const RecentActivityWidget = (await import("../../app/components/dashboard/RecentActivityWidget.vue")).default;
const UpcomingBillsWidget = (await import("../../app/components/dashboard/UpcomingBillsWidget.vue")).default;
const BudgetGoalWidget = (await import("../../app/components/dashboard/BudgetGoalWidget.vue")).default;
const TopCategoriesWidget = (await import("../../app/components/dashboard/TopCategoriesWidget.vue")).default;
const MemberBalancesWidget = (await import("../../app/components/dashboard/MemberBalancesWidget.vue")).default;
const SpendingPaceWidget = (await import("../../app/components/dashboard/SpendingPaceWidget.vue")).default;
const QuickActionsWidget = (await import("../../app/components/dashboard/QuickActionsWidget.vue")).default;
const ReceiptInboxWidget = (await import("../../app/components/dashboard/ReceiptInboxWidget.vue")).default;
const RecurringTotalWidget = (await import("../../app/components/dashboard/RecurringTotalWidget.vue")).default;
const MemberContributionsWidget = (await import("../../app/components/dashboard/MemberContributionsWidget.vue")).default;
const UncategorisedExpensesWidget = (await import("../../app/components/dashboard/UncategorisedExpensesWidget.vue")).default;
const StorageUsageWidget = (await import("../../app/components/dashboard/StorageUsageWidget.vue")).default;
const DashboardWidgetLibrary = (await import("../../app/components/dashboard/DashboardWidgetLibrary.vue")).default;
const DashboardWidgetSettingsModal = (
  await import("../../app/components/dashboard/DashboardWidgetSettingsModal.vue")
).default;
const DashboardWidgetGrid = (
  await import("../../app/components/dashboard/DashboardWidgetGrid.vue")
).default;
const DashboardMemberBalancesGate = (
  await import("../../app/components/dashboard/DashboardMemberBalancesGate.vue")
).default;
const DashboardListItem = (
  await import("../../app/components/dashboard/DashboardListItem.vue")
).default;
const BalanceListWidget = (
  await import("../../app/components/dashboard/list/BalanceListWidget.vue")
).default;
const MonthlySpendListWidget = (
  await import("../../app/components/dashboard/list/MonthlySpendListWidget.vue")
).default;
const NeedsAttentionListWidget = (
  await import("../../app/components/dashboard/list/NeedsAttentionListWidget.vue")
).default;
const RecentActivityListWidget = (
  await import("../../app/components/dashboard/list/RecentActivityListWidget.vue")
).default;
const UpcomingBillsListWidget = (
  await import("../../app/components/dashboard/list/UpcomingBillsListWidget.vue")
).default;
const BudgetGoalListWidget = (
  await import("../../app/components/dashboard/list/BudgetGoalListWidget.vue")
).default;
const TopCategoriesListWidget = (
  await import("../../app/components/dashboard/list/TopCategoriesListWidget.vue")
).default;
const MemberBalancesListWidget = (
  await import("../../app/components/dashboard/list/MemberBalancesListWidget.vue")
).default;
const SpendingPaceListWidget = (
  await import("../../app/components/dashboard/list/SpendingPaceListWidget.vue")
).default;
const QuickActionsListWidget = (
  await import("../../app/components/dashboard/list/QuickActionsListWidget.vue")
).default;
const ReceiptInboxListWidget = (
  await import("../../app/components/dashboard/list/ReceiptInboxListWidget.vue")
).default;
const RecurringTotalListWidget = (
  await import("../../app/components/dashboard/list/RecurringTotalListWidget.vue")
).default;
const MemberContributionsListWidget = (
  await import("../../app/components/dashboard/list/MemberContributionsListWidget.vue")
).default;
const UncategorisedExpensesListWidget = (
  await import("../../app/components/dashboard/list/UncategorisedExpensesListWidget.vue")
).default;
const StorageUsageListWidget = (
  await import("../../app/components/dashboard/list/StorageUsageListWidget.vue")
).default;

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

enableAutoUnmount(afterEach);

function currentMonthDate(day = 10) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}-${String(day).padStart(2, "0")}`;
}

describe("dashboard widget components", () => {
  it("registry covers every shared widget id with a component and defaults", async () => {
    const {
      DASHBOARD_WIDGET_CATEGORIES,
      DASHBOARD_WIDGET_REGISTRY,
      getDashboardWidgetCategory,
      getDashboardWidgetDefinition,
    } = await import("../../app/components/dashboard/registry");
    const { DASHBOARD_WIDGET_IDS } = await import(
      "~~/convex/functions/dashboardWidgets"
    );

    expect(DASHBOARD_WIDGET_REGISTRY.map((widget) => widget.id)).toEqual([
      ...DASHBOARD_WIDGET_IDS,
    ]);
    expect(DASHBOARD_WIDGET_REGISTRY).toHaveLength(15);
    for (const widgetId of DASHBOARD_WIDGET_IDS) {
      const definition = getDashboardWidgetDefinition(widgetId);
      expect(definition.component).toBeTruthy();
      expect(definition.listComponent).toBeTruthy();
      expect(["compact", "medium", "large"]).toContain(definition.listSize);
      expect(definition.title.length).toBeGreaterThan(0);
      expect(definition.description.length).toBeGreaterThan(0);
      expect(getDashboardWidgetCategory(definition.category).id).toBe(definition.category);
    }
    expect(DASHBOARD_WIDGET_CATEGORIES.map((category) => category.id)).toEqual([
      "overview",
      "spending",
      "household",
      "planning",
      "receipts",
      "actions",
    ]);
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
    mockGoals.value = [];
    mockGoalsLoading.value = false;
    mockConvexData.value = null;
    mockConvexPending.value = false;
    mockConvexError.value = null;
    mockOpenAddExpense.mockReset();
    mockConvexQuery.mockClear();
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

describe("expanded dashboard widgets", () => {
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
    mockGoals.value = [];
    mockGoalsLoading.value = false;
    mockConvexData.value = null;
    mockConvexPending.value = false;
    mockConvexError.value = null;
    mockOpenAddExpense.mockReset();
    mockConvexQuery.mockClear();
  });

  it("BudgetGoalWidget shows active goals, progress and an empty state", async () => {
    mockGoals.value = [
      { _id: "g1", name: "Holiday fund", progressPercent: 50, status: "active" },
      { _id: "g2", name: "Rainy day", progressPercent: 0.4, status: "at_risk" },
    ];
    const wrapper = mount(BudgetGoalWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Goal progress");
    expect(wrapper.text()).toContain("Holiday fund");
    expect(wrapper.text()).toContain("50%");
    expect(wrapper.text()).toContain("<1%");
    expect(wrapper.find("a").attributes("href")).toBe("/analytics");

    mockGoals.value = [];
    await nextTick();
    expect(wrapper.text()).toContain("No active goals");
  });

  it("BudgetGoalWidget features a selected goal and falls back to automatic when missing", () => {
    mockGoals.value = [
      { _id: "g1", name: "Holiday fund", progressPercent: 50, status: "active" },
      { _id: "g2", name: "Rainy day", progressPercent: 20, status: "active" },
      { _id: "g3", name: "New car", progressPercent: 10, status: "active" },
    ];
    const wrapper = mount(BudgetGoalWidget, {
      props: { settings: { goalId: "g2" } },
      global: { stubs },
    });
    expect(wrapper.text()).toContain("Rainy day");
    expect(wrapper.text()).not.toContain("Holiday fund");
    expect(wrapper.text()).not.toContain("New car");

    const fallback = mount(BudgetGoalWidget, {
      props: { settings: { goalId: "deleted-goal" } },
      global: { stubs },
    });
    expect(fallback.text()).toContain("Holiday fund");
    expect(fallback.text()).toContain("New car");
    expect(fallback.text()).not.toContain("No active goals");
  });

  it("TopCategoriesWidget shows approved shares and an empty state", async () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 60, status: "approved", category: "Groceries" },
      { _id: "2", date: currentMonthDate(3), amount: 40, status: "approved", category: "Rent" },
      { _id: "3", date: currentMonthDate(4), amount: 500, status: "pending", category: "Travel" },
    ];
    const wrapper = mount(TopCategoriesWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Top categories");
    expect(wrapper.text()).toContain("Groceries");
    expect(wrapper.text()).toContain("$60.00");
    expect(wrapper.text()).toContain("60% of monthly spending");
    expect(wrapper.text()).not.toContain("Travel");

    mockExpenses.value = [];
    await nextTick();
    expect(wrapper.text()).toContain("No spending this month");
  });

  it("TopCategoriesWidget features a selected category and shows an empty state without spending", async () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 60, status: "approved", category: "Groceries" },
      { _id: "2", date: currentMonthDate(3), amount: 40, status: "approved", category: "Rent" },
    ];
    const wrapper = mount(TopCategoriesWidget, {
      props: { settings: { category: "Rent" } },
      global: { stubs },
    });
    expect(wrapper.text()).toContain("Rent");
    expect(wrapper.text()).toContain("40% of monthly spending");
    expect(wrapper.text()).not.toContain("Groceries");

    await wrapper.setProps({ settings: { category: "Travel" } });
    expect(wrapper.find("[data-widget-empty='top-categories']").exists()).toBe(true);
    expect(wrapper.text()).toContain("No spending in Travel this month");
  });

  it("MemberBalancesWidget renders balances and paid plan errors", () => {
    mockConvexData.value = {
      balances: [
        { userId: "u1", totalSpent: 100, shareTotal: 40, balance: 60, expenseCount: 2 },
        { userId: "u2", totalSpent: 80, shareTotal: 90, balance: -10, expenseCount: 1 },
      ],
    };
    const wrapper = mount(MemberBalancesWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Member balances");
    expect(wrapper.text()).toContain("+$60.00");
    expect(wrapper.text()).toContain("−$10.00");
    expect(wrapper.text()).toContain("Spent $100.00 · Share $40.00");
  });

  it("MemberBalancesWidget explains paid-plan requirement on subscription errors", async () => {
    mockConvexError.value = new Error("This feature requires a paid subscription");
    const wrapper = mount(MemberBalancesWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Paid plan feature");
    expect(wrapper.text()).toContain("Upgrade to see member balances.");
    expect(wrapper.find("a").attributes("href")).toBe("/billing");
  });

  it("SpendingPaceWidget compares this month with last month and handles no spending", async () => {
    const now = new Date();
    const previous = new Date(now.getFullYear(), now.getMonth() - 1, 10);
    const previousDate = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, "0")}-10`;
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 150, status: "approved" },
      { _id: "2", date: previousDate, amount: 100, status: "approved" },
    ];
    const wrapper = mount(SpendingPaceWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Spending pace");
    expect(wrapper.text()).toContain("+50%");
    expect(wrapper.text()).toContain("This month $150.00 · Last month $100.00");

    mockExpenses.value = [];
    await nextTick();
    expect(wrapper.text()).toContain("No approved spending yet.");
  });

  it("QuickActionsWidget opens the add expense dialog and links to key pages", async () => {
    const wrapper = mount(QuickActionsWidget, { global: { stubs } });

    (wrapper.find("button").element as HTMLButtonElement).click();
    expect(mockOpenAddExpense).toHaveBeenCalledTimes(1);
    const hrefs = wrapper.findAll("a").map((link) => link.attributes("href"));
    expect(hrefs).toEqual(
      expect.arrayContaining(["/receipts", "/expenses", "/expenses?settle=1"]),
    );
    expect(wrapper.findAll("[role='listitem']")).toHaveLength(0);
    expect(wrapper.find("button").attributes("role")).toBeUndefined();
  });

  it("ReceiptInboxWidget prioritises receipts needing review and handles empty states", async () => {
    mockConvexData.value = [
      { expenseId: "e1", date: "2026-12-01", amount: 10, store: "Corner Shop", notes: null, category: "Food", ocrNeedsReview: false },
      { expenseId: "e2", date: "2026-12-02", amount: 20, store: null, notes: "Taxi", category: "Travel", ocrNeedsReview: true },
    ];
    const wrapper = mount(ReceiptInboxWidget, { global: { stubs } });

    const rows = wrapper.findAll(".dashboard-card__row");
    expect(rows).toHaveLength(2);
    expect(rows[0].text()).toContain("Taxi");
    expect(rows[0].text()).toContain("Needs review");
    expect(rows[1].text()).toContain("Corner Shop");

    mockConvexData.value = [];
    await nextTick();
    expect(wrapper.text()).toContain("No receipts yet");
    expect(wrapper.find("a").attributes("href")).toBe("/receipts");
  });

  it("ReceiptInboxWidget shows an error state when receipts fail to load", () => {
    mockConvexError.value = new Error("Network failed");
    const wrapper = mount(ReceiptInboxWidget, { global: { stubs } });
    expect(wrapper.text()).toContain("Unable to load receipts");
  });

  it("RecurringTotalWidget totals active bills on a monthly basis", () => {
    mockRecurring.value = [
      { _id: "r1", amount: 100, active: true },
      { _id: "r2", amount: 12, frequency: "weekly", active: true },
      { _id: "r3", amount: 50, active: false },
    ];
    const wrapper = mount(RecurringTotalWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("$152.00");
    expect(wrapper.text()).toContain("2 active recurring bills per month");
  });

  it("MemberContributionsWidget ranks members by total spent", async () => {
    mockConvexData.value = {
      balances: [
        { userId: "u1", totalSpent: 50, shareTotal: 30, balance: 20, expenseCount: 1 },
        { userId: "u2", totalSpent: 200, shareTotal: 100, balance: 100, expenseCount: 2 },
      ],
    };
    const wrapper = mount(MemberContributionsWidget, { global: { stubs } });

    const rows = wrapper.findAll(".dashboard-card__row");
    expect(rows).toHaveLength(2);
    expect(rows[0].text()).toContain("$200.00");
    expect(rows[0].text()).toContain("2 expenses paid");
    expect(rows[1].text()).toContain("$50.00");
  });

  it("UncategorisedExpensesWidget totals expenses missing a category", async () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 15, category: "" },
      { _id: "2", date: currentMonthDate(3), amount: 10, category: "Uncategorised" },
      { _id: "3", date: currentMonthDate(4), amount: 99, category: "Other" },
      { _id: "4", date: currentMonthDate(5), amount: 5, category: "", deletedAt: 123 },
      { _id: "5", date: currentMonthDate(6), amount: 7, category: "", status: "rejected" },
    ];
    const wrapper = mount(UncategorisedExpensesWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("$25.00");
    expect(wrapper.text()).toContain("2 expenses need a category");

    mockExpenses.value = [{ _id: "3", date: currentMonthDate(4), amount: 99, category: "Other" }];
    await nextTick();
    expect(wrapper.text()).toContain("All expenses are categorised.");
  });

  it("StorageUsageWidget renders quota usage and error states", async () => {
    mockConvexData.value = {
      usedBytes: 50 * 1024 * 1024,
      quotaBytes: 100 * 1024 * 1024,
      percent: 50,
    };
    const wrapper = mount(StorageUsageWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("50% used");
    expect(wrapper.text()).toContain("50 MB of 100 MB used");
    expect(wrapper.find("a").attributes("href")).toBe("/settings");

    mockConvexError.value = new Error("Unavailable");
    await nextTick();
    expect(wrapper.text()).toContain("Unable to load storage usage");
  });

  it("DashboardMemberBalancesGate shows shared member data with a single query", async () => {
    const gateOff = mount(DashboardMemberBalancesGate, {
      props: { enabled: false },
      slots: { default: () => h("p", "Plain content") },
    });
    expect(gateOff.text()).toBe("Plain content");
    expect(mockConvexQuery).not.toHaveBeenCalled();
    gateOff.unmount();

    mockConvexData.value = {
      balances: [{ userId: "u1", totalSpent: 100, shareTotal: 40, balance: 60, expenseCount: 2 }],
    };
    const wrapper = mount(DashboardMemberBalancesGate, {
      props: { enabled: true },
      slots: {
        default: () =>
          h("div", [h(MemberBalancesWidget), h(MemberContributionsWidget)]),
      },
      global: { stubs },
    });

    expect(mockConvexQuery).toHaveBeenCalledTimes(1);
    expect(wrapper.text()).toContain("Member balances");
    expect(wrapper.text()).toContain("+$60.00");
    expect(wrapper.text()).toContain("Member contributions");
    expect(wrapper.text()).toContain("$100.00");
  });

  it("MemberBalancesWidget shows loading and empty states", async () => {
    mockConvexPending.value = true;
    const wrapper = mount(MemberBalancesWidget, { global: { stubs } });
    expect(wrapper.text()).toContain("Loading member balances…");

    mockConvexPending.value = false;
    mockConvexData.value = { balances: [] };
    await nextTick();
    expect(wrapper.text()).toContain("No member balances");
  });

  it("MemberContributionsWidget handles paid-plan errors and empty states", async () => {
    mockConvexError.value = new Error("Group analytics requires a paid subscription.");
    const wrapper = mount(MemberContributionsWidget, { global: { stubs } });

    expect(wrapper.text()).toContain("Paid plan feature");
    expect(wrapper.text()).toContain("Upgrade to see member contributions.");
    expect(wrapper.find("a").attributes("href")).toBe("/billing");

    mockConvexError.value = null;
    mockConvexData.value = { balances: [] };
    await nextTick();
    expect(wrapper.text()).toContain("No contributions yet");
    expect(wrapper.find("a").attributes("href")).toBe("/analytics");
  });

  it("new data widgets show loading states", async () => {
    const cases = [
      {
        component: BudgetGoalWidget,
        start: () => {
          mockGoalsLoading.value = true;
        },
        stop: () => {
          mockGoalsLoading.value = false;
        },
        text: "Loading goals…",
      },
      {
        component: TopCategoriesWidget,
        start: () => {
          mockExpensesLoading.value = true;
        },
        stop: () => {
          mockExpensesLoading.value = false;
        },
        text: "Loading categories…",
      },
      {
        component: SpendingPaceWidget,
        start: () => {
          mockExpensesLoading.value = true;
        },
        stop: () => {
          mockExpensesLoading.value = false;
        },
        text: "Comparing monthly spending…",
      },
      {
        component: ReceiptInboxWidget,
        start: () => {
          mockConvexPending.value = true;
        },
        stop: () => {
          mockConvexPending.value = false;
        },
        text: "Loading receipts…",
      },
      {
        component: RecurringTotalWidget,
        start: () => {
          mockRecurringLoading.value = true;
        },
        stop: () => {
          mockRecurringLoading.value = false;
        },
        text: "Loading recurring bills…",
      },
      {
        component: MemberContributionsWidget,
        start: () => {
          mockConvexPending.value = true;
        },
        stop: () => {
          mockConvexPending.value = false;
        },
        text: "Loading contributions…",
      },
      {
        component: UncategorisedExpensesWidget,
        start: () => {
          mockExpensesLoading.value = true;
        },
        stop: () => {
          mockExpensesLoading.value = false;
        },
        text: "Checking uncategorised expenses…",
      },
      {
        component: StorageUsageWidget,
        start: () => {
          mockConvexPending.value = true;
        },
        stop: () => {
          mockConvexPending.value = false;
        },
        text: "Loading storage usage…",
      },
    ];

    for (const item of cases) {
      item.start();
      const wrapper = mount(item.component, { global: { stubs } });
      expect(wrapper.text()).toContain(item.text);
      item.stop();
      wrapper.unmount();
    }
  });
});

describe("DashboardWidgetLibrary", () => {
  function setLibrarySearch(wrapper: ReturnType<typeof mount>, value: string) {
    const input = wrapper.find("input[type='search']").element as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  const ModalStub = {
    props: ["isOpen"],
    setup(
      props: { isOpen?: boolean },
      { slots }: { slots: { default?: () => unknown; footer?: () => unknown } },
    ) {
      return () =>
        h("div", { class: "modal-stub" }, props.isOpen ? [slots.default?.(), slots.footer?.()] : []);
    },
  };

  it("shows every widget and supports search, categories and empty results", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "grid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(15);

    setLibrarySearch(wrapper, "storage");
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(2);
    expect(wrapper.find("[data-library-widget-id='storage-usage']").exists()).toBe(true);
    expect(wrapper.find("[data-library-widget-id='receipt-inbox']").exists()).toBe(true);

    setLibrarySearch(wrapper, "");
    await nextTick();
    const planningButton = wrapper
      .findAll(".widget-library__category")
      .find((button) => button.text().includes("Planning"));
    expect(planningButton).toBeTruthy();
    expect(planningButton!.find(".widget-library__count").text()).toBe("2");
    (planningButton!.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]").map((item) => item.attributes("data-library-widget-id"))).toEqual([
      "budget-goal",
      "recurring-total",
    ]);

    setLibrarySearch(wrapper, "does not exist");
    await nextTick();
    expect(wrapper.text()).toContain("No widgets match your search");
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(0);
  });

  it("shows Shown/Hidden status, emits toggle and close", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "grid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    const balanceItem = wrapper.find("[data-library-widget-id='balance']");
    expect(balanceItem.text()).toContain("Shown");
    expect(balanceItem.find("button").attributes("aria-label")).toBe("Hide Household balance");

    const storageItem = wrapper.find("[data-library-widget-id='storage-usage']");
    expect(storageItem.text()).toContain("Hidden");
    expect(storageItem.find("button").attributes("aria-label")).toBe("Show Storage usage");
    (storageItem.find("button").element as HTMLButtonElement).click();
    expect(wrapper.emitted("toggle")).toEqual([["storage-usage"]]);

    const doneButton = wrapper.findAll("button").find((button) => button.text().trim() === "Done");
    expect(doneButton).toBeTruthy();
    (doneButton!.element as HTMLButtonElement).click();
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("shows informational pattern labels in Grid and List views", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");

    const gridWrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "grid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });
    const gridPattern = gridWrapper.find(
      "[data-library-widget-id='balance'] [data-library-pattern='grid']",
    );
    expect(gridPattern.text()).toBe("Grid pattern");
    expect(gridPattern.attributes("title")).toBe("Grid pattern");
    expect(gridWrapper.find("[data-library-section-toggle]").exists()).toBe(false);
    expect(gridWrapper.find("[data-library-section-segment]").exists()).toBe(false);
    expect(gridWrapper.find("[data-library-total='grid']").text()).toBe(
      "Grid pattern · 5 shown / 15 total",
    );

    const listWrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "list" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });
    const listPattern = listWrapper.find(
      "[data-library-widget-id='recent-activity'] [data-library-pattern='list']",
    );
    expect(listPattern.text()).toBe("List pattern");
    expect(listPattern.attributes("title")).toBe("List pattern");
    expect(listWrapper.find("[data-library-section-toggle]").exists()).toBe(false);
    expect(listWrapper.find("[data-library-total='list']").text()).toBe(
      "List pattern · 5 shown / 15 total",
    );
  });

  it("toggles widgets between hybrid sections with a segmented control", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const layout = createDefaultLayout();
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: layout, view: "hybrid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    const balanceGroup = wrapper.find(
      "[data-library-widget-id='balance'] [data-library-section-segment='balance']",
    );
    expect(balanceGroup.attributes("role")).toBe("group");
    expect(balanceGroup.attributes("aria-label")).toBe("Section for Household balance");
    const balanceGrid = balanceGroup.find("[data-library-section-option='grid']");
    const balanceList = balanceGroup.find("[data-library-section-option='list']");
    expect(balanceGrid.text()).toContain("Grid");
    expect(balanceList.text()).toContain("List");
    expect(balanceGrid.attributes("aria-pressed")).toBe("true");
    expect(balanceList.attributes("aria-pressed")).toBe("false");
    expect(balanceGrid.attributes("aria-label")).toBe(
      "Household balance in grid section",
    );
    expect(balanceList.attributes("aria-label")).toBe(
      "Move Household balance to list section",
    );
    expect(balanceList.attributes("title")).toBe("Move to List section");

    (balanceGrid.element as HTMLButtonElement).click();
    expect(wrapper.emitted("sectionToggle")).toBeUndefined();

    (balanceList.element as HTMLButtonElement).click();
    expect(wrapper.emitted("sectionToggle")).toEqual([["balance", "list"]]);

    await wrapper.setProps({
      widgets: layout.map((widget) =>
        widget.widgetId === "balance" ? { ...widget, section: "list" } : widget,
      ),
    });
    const movedGroup = wrapper.find(
      "[data-library-widget-id='balance'] [data-library-section-segment='balance']",
    );
    expect(movedGroup.find("[data-library-section-option='grid']").attributes("aria-pressed")).toBe(
      "false",
    );
    expect(movedGroup.find("[data-library-section-option='list']").attributes("aria-pressed")).toBe(
      "true",
    );
    expect(movedGroup.find("[data-library-section-option='grid']").attributes("aria-label")).toBe(
      "Move Household balance to grid section",
    );

    const recentGroup = wrapper.find(
      "[data-library-widget-id='recent-activity'] [data-library-section-segment='recent-activity']",
    );
    expect(recentGroup.find("[data-library-section-option='list']").attributes("aria-pressed")).toBe(
      "true",
    );
    expect(recentGroup.find("[data-library-section-option='grid']").attributes("aria-label")).toBe(
      "Move Recent activity to grid section",
    );
    expect(wrapper.find("[data-library-widget-id='balance'] [data-library-pattern]").exists()).toBe(
      false,
    );
  });

  it("resets filters when the library closes and reopens", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "grid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    setLibrarySearch(wrapper, "quota");
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(1);

    await wrapper.setProps({ isOpen: false });
    await wrapper.setProps({ isOpen: true });
    const input = wrapper.find("input[type='search']").element as HTMLInputElement;
    expect(input.value).toBe("");
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(15);

    const planningButton = wrapper
      .findAll(".widget-library__category")
      .find((button) => button.text().includes("Planning"));
    (planningButton!.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(2);

    await wrapper.setProps({ isOpen: false });
    await wrapper.setProps({ isOpen: true });
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(15);
    expect(wrapper.find(".widget-library__category.is-active").text()).toContain("All");
  });

  it("filters by status with counts scoped to search and category results", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "grid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    expect(wrapper.find("[data-library-status-count='all']").text()).toBe("15");
    expect(wrapper.find("[data-library-status-count='shown']").text()).toBe("5");
    expect(wrapper.find("[data-library-status-count='hidden']").text()).toBe("10");

    const planningButton = wrapper
      .findAll(".widget-library__category")
      .find((button) => button.text().includes("Planning"));
    (planningButton!.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find("[data-library-status-count='all']").text()).toBe("2");
    expect(wrapper.find("[data-library-status-count='shown']").text()).toBe("0");
    expect(wrapper.find("[data-library-status-count='hidden']").text()).toBe("2");

    (wrapper.find("[data-library-status-filter='hidden']").element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(2);
    expect(wrapper.find("[data-library-status-filter='hidden']").attributes("aria-pressed")).toBe(
      "true",
    );

    setLibrarySearch(wrapper, "recurring");
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]").map((item) => item.attributes("data-library-widget-id"))).toEqual([
      "recurring-total",
    ]);
    expect(wrapper.find("[data-library-status-count='all']").text()).toBe("1");
    expect(wrapper.find("[data-library-status-count='hidden']").text()).toBe("1");

    (wrapper.find("[data-library-status-filter='shown']").element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(0);
    expect(wrapper.text()).toContain("No widgets match your search");

    setLibrarySearch(wrapper, "");
    await nextTick();
    expect(wrapper.find(".widget-library__category.is-active").text()).toContain("Planning");
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(0);
    expect(wrapper.find(".widget-library__empty-title").text()).toBe(
      "No widgets match your filters",
    );
  });

  it("applies bulk show and hide to the filtered list with disabled states", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "grid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    const showAll = wrapper.find("[data-library-bulk='show']");
    const hideAll = wrapper.find("[data-library-bulk='hide']");
    expect(showAll.text()).toContain("Show all");
    expect(showAll.find(".widget-library__bulk-count").text()).toBe("10");
    expect(hideAll.find(".widget-library__bulk-count").text()).toBe("5");
    expect(showAll.attributes("disabled")).toBeUndefined();

    setLibrarySearch(wrapper, "quota");
    await nextTick();
    expect(wrapper.find("[data-library-bulk='show'] .widget-library__bulk-count").text()).toBe("1");
    expect(wrapper.find("[data-library-bulk='hide'] .widget-library__bulk-count").text()).toBe("0");
    expect(wrapper.find("[data-library-bulk='hide']").attributes("disabled")).toBeDefined();
    (wrapper.find("[data-library-bulk='hide']").element as HTMLButtonElement).click();
    expect(wrapper.emitted("setVisibility")).toBeUndefined();
    (wrapper.find("[data-library-bulk='show']").element as HTMLButtonElement).click();
    expect(wrapper.emitted("setVisibility")).toEqual([[["storage-usage"], true]]);

    await wrapper.setProps({
      widgets: createDefaultLayout().map((widget) =>
        widget.widgetId === "storage-usage" ? { ...widget, visible: true } : widget,
      ),
    });
    expect(wrapper.find("[data-library-bulk='show']").attributes("disabled")).toBeDefined();
    expect(wrapper.find("[data-library-bulk='hide']").attributes("disabled")).toBeUndefined();
    (wrapper.find("[data-library-bulk='hide']").element as HTMLButtonElement).click();
    expect(wrapper.emitted("setVisibility")).toEqual([
      [["storage-usage"], true],
      [["storage-usage"], false],
    ]);

    setLibrarySearch(wrapper, "");
    await nextTick();
    (wrapper.find("[data-library-status-filter='shown']").element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(6);
    expect(wrapper.find("[data-library-bulk='show'] .widget-library__bulk-count").text()).toBe("0");
    expect(wrapper.find("[data-library-bulk='hide'] .widget-library__bulk-count").text()).toBe("6");
    (wrapper.find("[data-library-bulk='hide']").element as HTMLButtonElement).click();
    expect(wrapper.emitted("setVisibility")?.[2]).toEqual([
      [
        "balance",
        "monthly-spend",
        "needs-attention",
        "recent-activity",
        "upcoming-bills",
        "storage-usage",
      ],
      false,
    ]);
  });

  it("shows hybrid section totals and resets status filters on close", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetLibrary, {
      props: { isOpen: true, widgets: createDefaultLayout(), view: "hybrid" },
      global: { stubs: { Modal: ModalStub, Icon: true } },
    });

    expect(wrapper.find("[data-library-total='grid']").text()).toBe(
      "Grid section · 3 shown / 7 total",
    );
    expect(wrapper.find("[data-library-total='list']").text()).toBe(
      "List section · 2 shown / 8 total",
    );

    (wrapper.find("[data-library-status-filter='hidden']").element as HTMLButtonElement).click();
    setLibrarySearch(wrapper, "quota");
    await nextTick();
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(1);

    await wrapper.setProps({ isOpen: false });
    await wrapper.setProps({ isOpen: true });
    expect(wrapper.find("[data-library-status-filter='all']").attributes("aria-pressed")).toBe(
      "true",
    );
    expect((wrapper.find("input[type='search']").element as HTMLInputElement).value).toBe("");
    expect(wrapper.findAll("[data-library-widget-id]")).toHaveLength(15);
  });
});

describe("dashboard widget settings", () => {
  const SettingsModalStub = {
    props: ["isOpen", "title"],
    setup(
      props: { isOpen?: boolean; title?: string },
      { slots }: { slots: { default?: () => unknown; footer?: () => unknown } },
    ) {
      return () =>
        h("div", { class: "modal-stub", "data-title": props.title }, props.isOpen ? [slots.default?.(), slots.footer?.()] : []);
    },
  };

  function selectValue(wrapper: ReturnType<typeof mount>, selector: string, value: string) {
    const select = wrapper.find(selector).element as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  it("applies and clears a featured goal in the settings modal", async () => {
    mockGoals.value = [
      { _id: "g1", name: "Holiday fund", progressPercent: 50, status: "active" },
      { _id: "g2", name: "Rainy day", progressPercent: 20, status: "active" },
    ];
    const wrapper = mount(DashboardWidgetSettingsModal, {
      props: { isOpen: true, widgetId: "budget-goal", settings: {} },
      global: { stubs: { Modal: SettingsModalStub, Icon: true } },
    });

    expect(wrapper.find(".modal-stub").attributes("data-title")).toBe("Goal progress settings");
    expect(wrapper.find("select").attributes("id")).toBe("dashboard-widget-setting-goal");
    expect(wrapper.findAll("option").map((option) => option.text())).toEqual([
      "Automatic (up to three active goals)",
      "Holiday fund",
      "Rainy day",
    ]);
    selectValue(wrapper, "[data-settings-goal-select]", "g2");
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")).toEqual([["budget-goal", { goalId: "g2" }]]);

    await wrapper.setProps({ settings: { "budget-goal": { goalId: "g2" } } });
    expect((wrapper.find("[data-settings-goal-select]").element as HTMLSelectElement).value).toBe(
      "g2",
    );
    selectValue(wrapper, "[data-settings-goal-select]", "");
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")?.[1]).toEqual(["budget-goal", { goalId: null }]);
  });

  it("falls back to Automatic for a deleted goal and supports cancel", async () => {
    mockGoals.value = [{ _id: "g1", name: "Holiday fund", progressPercent: 50, status: "active" }];
    const wrapper = mount(DashboardWidgetSettingsModal, {
      props: { isOpen: true, widgetId: "budget-goal", settings: { "budget-goal": { goalId: "deleted" } } },
      global: { stubs: { Modal: SettingsModalStub, Icon: true } },
    });

    expect((wrapper.find("[data-settings-goal-select]").element as HTMLSelectElement).value).toBe(
      "",
    );
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")).toEqual([["budget-goal", { goalId: null }]]);

    const cancel = wrapper.findAll("button").find((button) => button.text().trim() === "Cancel");
    (cancel!.element as HTMLButtonElement).click();
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("offers monthly categories, preserves a zero-spending selection and clears it", async () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 60, status: "approved", category: "Groceries" },
      { _id: "2", date: currentMonthDate(3), amount: 40, status: "approved", category: "Rent" },
    ];
    const wrapper = mount(DashboardWidgetSettingsModal, {
      props: { isOpen: true, widgetId: "top-categories", settings: {} },
      global: { stubs: { Modal: SettingsModalStub, Icon: true } },
    });

    expect(wrapper.find(".modal-stub").attributes("data-title")).toBe("Top categories settings");
    expect(wrapper.findAll("option").map((option) => option.text())).toEqual([
      "Automatic (top three categories)",
      "Groceries",
      "Rent",
    ]);
    selectValue(wrapper, "[data-settings-category-select]", "Rent");
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")).toEqual([["top-categories", { category: "Rent" }]]);

    await wrapper.setProps({
      settings: { "top-categories": { category: "Travel" } },
    });
    const select = wrapper.find("[data-settings-category-select]").element as HTMLSelectElement;
    expect(select.value).toBe("Travel");
    expect(wrapper.findAll("option").map((option) => option.text())).toContain(
      "Travel (no spending this month)",
    );
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")?.[1]).toEqual(["top-categories", { category: "Travel" }]);

    selectValue(wrapper, "[data-settings-category-select]", "");
    await nextTick();
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")?.[2]).toEqual(["top-categories", { category: null }]);
  });

  it("shows settings actions only for settings-capable cards and passes settings safely", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetGrid, {
      props: {
        widgets: createDefaultLayout(),
        editMode: true,
        widgetSettings: {
          "budget-goal": { goalId: "g1" },
          "top-categories": { category: "Groceries" },
        },
      },
      global: { stubs },
    });

    expect(wrapper.findAll(".dashboard-widget__settings-toggle")).toHaveLength(2);
    const goalButton = wrapper.find(
      "[data-widget-id='budget-goal'] .dashboard-widget__settings-toggle",
    );
    expect(goalButton.attributes("aria-label")).toBe("Widget settings for Goal progress");
    (goalButton.element as HTMLButtonElement).click();
    expect(wrapper.emitted("settings")).toEqual([["budget-goal"]]);

    expect(wrapper.findComponent(BudgetGoalWidget).props("settings")).toEqual({ goalId: "g1" });
    expect(wrapper.findComponent(TopCategoriesWidget).props("settings")).toEqual({
      category: "Groceries",
    });
    const balance = wrapper.findComponent(BalanceWidget);
    expect(balance.props("settings")).toBeUndefined();
    expect(balance.attributes("settings")).toBeUndefined();
  });

  it("handles a null widget selection, unknown title fallback and category casing", async () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(2), amount: 60, status: "approved", category: "Groceries" },
    ];
    const empty = mount(DashboardWidgetSettingsModal, {
      props: { isOpen: true, widgetId: null, settings: {} },
      global: { stubs: { Modal: SettingsModalStub, Icon: true } },
    });
    expect(empty.find(".modal-stub").attributes("data-title")).toBe("Widget settings");
    (empty.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(empty.emitted("apply")).toBeUndefined();

    const wrapper = mount(DashboardWidgetSettingsModal, {
      props: {
        isOpen: true,
        widgetId: "top-categories",
        settings: { "top-categories": { category: "groceries" } },
      },
      global: { stubs: { Modal: SettingsModalStub, Icon: true } },
    });
    expect(
      (wrapper.find("[data-settings-category-select]").element as HTMLSelectElement).value,
    ).toBe("Groceries");
    expect(wrapper.findAll("option").map((option) => option.text())).toEqual([
      "Automatic (top three categories)",
      "Groceries",
    ]);
    (wrapper.find("[data-settings-apply]").element as HTMLButtonElement).click();
    expect(wrapper.emitted("apply")).toEqual([["top-categories", { category: "Groceries" }]]);
  });
});

describe("dashboard list widgets", () => {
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
    mockGoals.value = [];
    mockGoalsLoading.value = false;
    mockConvexData.value = null;
    mockConvexPending.value = false;
    mockConvexError.value = null;
    mockOpenAddExpense.mockClear();
  });

  it("assigns list components and default list sizes for every widget", async () => {
    const { DASHBOARD_WIDGET_REGISTRY } = await import("../../app/components/dashboard/registry");
    const sizes = Object.fromEntries(
      DASHBOARD_WIDGET_REGISTRY.map((definition) => [definition.id, definition.listSize]),
    );
    expect(sizes).toEqual({
      balance: "compact",
      "monthly-spend": "medium",
      "needs-attention": "medium",
      "recent-activity": "large",
      "upcoming-bills": "large",
      "budget-goal": "large",
      "top-categories": "large",
      "member-balances": "medium",
      "spending-pace": "medium",
      "quick-actions": "large",
      "receipt-inbox": "large",
      "recurring-total": "compact",
      "member-contributions": "medium",
      "uncategorised-expenses": "compact",
      "storage-usage": "medium",
    });
    for (const definition of DASHBOARD_WIDGET_REGISTRY) {
      expect(definition.listComponent).toBeTruthy();
    }
  });

  it("DashboardListItem toggles accessible details and collapses in edit mode", async () => {
    const wrapper = mount(DashboardListItem, {
      props: {
        title: "Recent activity",
        size: "large",
        linkTo: "/expenses",
        linkLabel: "View all activity",
        expandable: true,
      },
      slots: {
        value: "<span>3 items</span>",
        default: "<p>Summary content</p>",
        details: "<p>More details</p>",
      },
      global: { stubs },
    });

    expect(wrapper.classes()).toContain("dashboard-list-item--large");
    expect(wrapper.text()).toContain("Recent activity");
    expect(wrapper.text()).toContain("3 items");
    expect(wrapper.text()).toContain("Summary content");
    expect(wrapper.text()).not.toContain("More details");
    expect(wrapper.find("a").attributes("href")).toBe("/expenses");
    expect(wrapper.find("a").attributes("aria-label")).toBe("View all activity");

    const toggle = wrapper.find(".dashboard-list-item__toggle");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(toggle.attributes("aria-controls")).toBeUndefined();
    (toggle.element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find(".dashboard-list-item__toggle").attributes("aria-expanded")).toBe("true");
    const controlsId = wrapper.find(".dashboard-list-item__toggle").attributes("aria-controls");
    expect(controlsId).toBeTruthy();
    expect(wrapper.find(".dashboard-list-item__details").text()).toBe("More details");
    expect(wrapper.find(".dashboard-list-item__details").attributes("id")).toBe(controlsId);

    await wrapper.setProps({ editMode: true });
    expect(wrapper.text()).not.toContain("More details");
    expect(wrapper.find(".dashboard-list-item__toggle").exists()).toBe(false);

    await wrapper.setProps({ editMode: false });
    expect(wrapper.find(".dashboard-list-item__toggle").attributes("aria-expanded")).toBe("false");

    (wrapper.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(wrapper.find(".dashboard-list-item__details").exists()).toBe(true);
    await wrapper.setProps({ expandable: false });
    await nextTick();
    expect(wrapper.find(".dashboard-list-item__details").exists()).toBe(false);
    expect(wrapper.classes()).not.toContain("is-expanded");
  });

  it("renders list rows with size classes in DashboardWidgetGrid list layout", async () => {
    const { createDefaultLayout } = await import("../../app/utils/dashboardLayout");
    const wrapper = mount(DashboardWidgetGrid, {
      props: {
        widgets: createDefaultLayout(),
        layout: "list",
        editMode: true,
        widgetSettings: {
          "budget-goal": { goalId: "g1" },
          "top-categories": { category: "Groceries" },
        },
      },
      global: { stubs },
    });

    expect(wrapper.findAll(".dashboard-list-item")).toHaveLength(15);
    expect(wrapper.findAll(".dashboard-widget--list")).toHaveLength(15);
    expect(wrapper.findAll(".dashboard-list-item--compact")).toHaveLength(3);
    expect(wrapper.findAll(".dashboard-list-item--medium")).toHaveLength(6);
    expect(wrapper.findAll(".dashboard-list-item--large")).toHaveLength(6);
    expect(wrapper.find(".dashboard-list-item__toggle").exists()).toBe(false);
    expect(wrapper.findComponent(BudgetGoalListWidget).props("settings")).toEqual({
      goalId: "g1",
    });
    expect(wrapper.findComponent(TopCategoriesListWidget).props("settings")).toEqual({
      category: "Groceries",
    });
    expect(wrapper.findComponent(BalanceListWidget).props("editMode")).toBe(true);
  });

  it("renders compact and medium summaries and expands list details", async () => {
    mockExpenses.value = [
      { _id: "e1", date: currentMonthDate(1), amount: 20, status: "approved", category: "Food", notes: "Lunch" },
      { _id: "e2", date: currentMonthDate(2), amount: 30, status: "approved", category: "Travel", notes: "Train" },
      { _id: "e3", date: currentMonthDate(3), amount: 40, status: "approved", category: "Home", notes: "Lamp" },
    ];
    mockPendingExpenses.value = [{ _id: "pending-1" }];
    mockRecurring.value = [
      { _id: "r1", name: "Rent", amount: 1000, active: true, nextDue: "2026-12-01" },
      { _id: "r2", name: "Internet", amount: 40, active: true, nextDue: "2026-12-05" },
      { _id: "r3", name: "Gym", amount: 30, active: true, nextDue: "2026-12-10" },
    ];

    const balance = mount(BalanceListWidget, { global: { stubs } });
    expect(balance.classes()).toContain("dashboard-list-item--compact");
    expect(balance.text()).toContain("Household balance");
    expect(balance.text()).toContain("Owe $25.00");
    expect(balance.find("a").attributes("href")).toBe("/expenses");

    const monthly = mount(MonthlySpendListWidget, { global: { stubs } });
    expect(monthly.classes()).toContain("dashboard-list-item--medium");
    expect(monthly.text()).toContain("Spent this month");
    expect(monthly.text()).toContain("$90.00");
    expect(monthly.text()).toContain("approved expenses");

    const attention = mount(NeedsAttentionListWidget, { global: { stubs } });
    expect(attention.text()).toContain("1 expense awaiting approval");
    (attention.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(attention.find(".dashboard-list-item__details").text()).toContain(
      "Review 1 pending expense",
    );

    const recent = mount(RecentActivityListWidget, { global: { stubs } });
    expect(recent.findAll(".dashboard-list-item__row-item")).toHaveLength(2);
    (recent.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(recent.find(".dashboard-list-item__details").text()).toContain("Lunch");

    const upcoming = mount(UpcomingBillsListWidget, { global: { stubs } });
    expect(upcoming.findAll(".dashboard-list-item__row-item")).toHaveLength(2);
    (upcoming.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(upcoming.find(".dashboard-list-item__details").text()).toContain("Gym");

    const recurring = mount(RecurringTotalListWidget, { global: { stubs } });
    expect(recurring.text()).toContain("$1,070.00");
    expect(recurring.text()).toContain("3 active recurring bills per month");

    const quick = mount(QuickActionsListWidget, { global: { stubs } });
    expect(quick.findAll(".dashboard-list-item__action-button")).toHaveLength(3);
    (quick.findAll("button.dashboard-list-item__action-button")[0]!.element as HTMLButtonElement).click();
    expect(mockOpenAddExpense).toHaveBeenCalledTimes(1);
  });

  it("renders goal, category, pace, cleanup and member list summaries", async () => {
    mockGoals.value = [
      { _id: "g1", name: "Holiday fund", progressPercent: 50, status: "active", type: "savings_target", targetAmount: 1000 },
      { _id: "g2", name: "Rainy day", progressPercent: 20, status: "at_risk", type: "savings_target", targetAmount: 500 },
    ];
    mockExpenses.value = [
      { _id: "e1", date: currentMonthDate(1), amount: 60, status: "approved", category: "Groceries" },
      { _id: "e2", date: currentMonthDate(2), amount: 40, status: "approved", category: "Rent" },
      { _id: "e3", date: currentMonthDate(3), amount: 10, status: "approved", category: "" },
    ];

    const goal = mount(BudgetGoalListWidget, {
      props: { settings: { goalId: "g2" } },
      global: { stubs },
    });
    expect(goal.text()).toContain("Rainy day");
    expect(goal.text()).not.toContain("Holiday fund");
    (goal.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(goal.find(".dashboard-list-item__details").text()).toContain("Savings target");
    expect(goal.find(".dashboard-list-item__details").text()).toContain("$500.00");

    const fallback = mount(BudgetGoalListWidget, {
      props: { settings: { goalId: "missing" } },
      global: { stubs },
    });
    expect(fallback.text()).toContain("Holiday fund");

    const categories = mount(TopCategoriesListWidget, {
      props: { settings: { category: "Groceries" } },
      global: { stubs },
    });
    expect(categories.text()).toContain("Groceries");
    expect(categories.text()).not.toContain("Rent");

    const emptyCategory = mount(TopCategoriesListWidget, {
      props: { settings: { category: "Travel" } },
      global: { stubs },
    });
    expect(emptyCategory.text()).toContain("No spending in Travel this month");

    const pace = mount(SpendingPaceListWidget, { global: { stubs } });
    expect(pace.text()).toContain("Spending pace");

    const uncategorised = mount(UncategorisedExpensesListWidget, { global: { stubs } });
    expect(uncategorised.text()).toContain("$10.00");
    expect(uncategorised.text()).toContain("1 expense needs a category");

    mockConvexData.value = {
      balances: [
        { userId: "u1", totalSpent: 100, shareTotal: 40, balance: 60, expenseCount: 2 },
        { userId: "u2", totalSpent: 80, shareTotal: 90, balance: -10, expenseCount: 1 },
      ],
    };
    const balances = mount(MemberBalancesListWidget, { global: { stubs } });
    expect(balances.text()).toContain("Member 1");
    expect(balances.text()).toContain("+$60.00");
    (balances.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(balances.find(".dashboard-list-item__details").text()).toContain("Spent $100.00");

    const contributions = mount(MemberContributionsListWidget, { global: { stubs } });
    expect(contributions.text()).toContain("$100.00");
    (contributions.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(contributions.find(".dashboard-list-item__details").text()).toContain("2 expenses paid");
  });

  it("renders receipt inbox and storage usage list rows", async () => {
    mockConvexData.value = [
      { expenseId: "e1", date: "2026-12-01", amount: 10, store: "Corner Shop", notes: null, category: "Food", ocrNeedsReview: false },
      { expenseId: "e2", date: "2026-12-02", amount: 20, store: null, notes: "Taxi", category: "Travel", ocrNeedsReview: true },
      { expenseId: "e3", date: "2026-12-03", amount: 30, store: "Bakery", notes: null, category: "Food", ocrNeedsReview: false },
    ];
    const receipts = mount(ReceiptInboxListWidget, { global: { stubs } });
    expect(receipts.classes()).toContain("dashboard-list-item--large");
    expect(receipts.findAll(".dashboard-list-item__row-item")).toHaveLength(2);
    (receipts.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(receipts.find(".dashboard-list-item__details").text()).toContain("Corner Shop");

    mockConvexData.value = {
      usedBytes: 50 * 1024 * 1024,
      quotaBytes: 100 * 1024 * 1024,
      percent: 50,
    };
    const storage = mount(StorageUsageListWidget, { global: { stubs } });
    expect(storage.text()).toContain("50% used");
    expect(storage.text()).toContain("50 MB of 100 MB used");
    expect(storage.find("a").attributes("href")).toBe("/settings");

    mockConvexError.value = new Error("Unavailable");
    await nextTick();
    expect(storage.text()).toContain("Unable to load storage usage.");
    expect(storage.text()).not.toContain("% used");
  });

  it("limits automatic goal list rows to the top three goals in progress order", async () => {
    mockGoals.value = [
      { _id: "g4", name: "Goal four", progressPercent: 20, status: "active", type: "savings_target", targetAmount: 100 },
      { _id: "g1", name: "Goal one", progressPercent: 80, status: "active", type: "savings_target", targetAmount: 100 },
      { _id: "g3", name: "Goal three", progressPercent: 40, status: "active", type: "savings_target", targetAmount: 100 },
      { _id: "g2", name: "Goal two", progressPercent: 60, status: "active", type: "savings_target", targetAmount: 100 },
    ];
    const goals = mount(BudgetGoalListWidget, { global: { stubs } });
    (goals.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    const detailNames = goals
      .findAll(".dashboard-list-item__details .dashboard-list-item__row-name")
      .map((item) => item.text());
    expect(detailNames).toEqual(["Goal one", "Goal two", "Goal three"]);
  });

  it("suppresses zero-state meta while compact and recurring list rows load", () => {
    mockRecurringLoading.value = true;
    mockExpensesLoading.value = true;
    const recurring = mount(RecurringTotalListWidget, { global: { stubs } });
    expect(recurring.text()).toContain("Loading…");
    expect(recurring.text()).not.toContain("active recurring bills per month");

    const uncategorised = mount(UncategorisedExpensesListWidget, { global: { stubs } });
    expect(uncategorised.text()).toContain("Loading…");
    expect(uncategorised.text()).not.toContain("All expenses are categorised.");
  });

  it("handles list error states and stale-data expansion guards", async () => {
    mockConvexError.value = new Error("This feature requires a paid subscription");
    const paidBalances = mount(MemberBalancesListWidget, { global: { stubs } });
    expect(paidBalances.text()).toContain("Paid plan feature");
    expect(paidBalances.find("a").attributes("href")).toBe("/billing");
    expect(paidBalances.find("a").attributes("aria-label")).toBe("View plans");
    expect(paidBalances.find(".dashboard-list-item__toggle").exists()).toBe(false);

    mockConvexError.value = new Error("Network unavailable");
    const genericContributions = mount(MemberContributionsListWidget, { global: { stubs } });
    expect(genericContributions.text()).toContain("Unable to load contributions.");
    expect(genericContributions.find(".dashboard-list-item__toggle").exists()).toBe(false);

    mockConvexData.value = [
      { expenseId: "e1", date: "2026-12-01", amount: 10, store: "Corner Shop", notes: null, category: "Food", ocrNeedsReview: false },
      { expenseId: "e2", date: "2026-12-02", amount: 20, store: "Bakery", notes: null, category: "Food", ocrNeedsReview: false },
      { expenseId: "e3", date: "2026-12-03", amount: 30, store: "Market", notes: null, category: "Food", ocrNeedsReview: false },
    ];
    mockConvexError.value = new Error("Receipts unavailable");
    const receiptError = mount(ReceiptInboxListWidget, { global: { stubs } });
    expect(receiptError.text()).toContain("Unable to load receipts.");
    expect(receiptError.find(".dashboard-list-item__toggle").exists()).toBe(false);
    mockConvexError.value = null;
    await nextTick();
    expect(receiptError.find(".dashboard-list-item__toggle").exists()).toBe(true);
  });

  it("renders automatic category details, plural attention links and quick-action targets", async () => {
    mockExpenses.value = [
      { _id: "1", date: currentMonthDate(1), amount: 50, status: "approved", category: "Groceries" },
      { _id: "2", date: currentMonthDate(2), amount: 40, status: "approved", category: "Rent" },
      { _id: "3", date: currentMonthDate(3), amount: 30, status: "approved", category: "Travel" },
      { _id: "4", date: currentMonthDate(4), amount: 20, status: "approved", category: "Utilities" },
      { _id: "5", date: currentMonthDate(5), amount: 10, status: "approved", category: "Shopping", ocrNeedsReview: true },
      { _id: "6", date: currentMonthDate(6), amount: 5, status: "approved", category: "Health", ocrNeedsReview: true },
    ];
    mockPendingExpenses.value = [{ _id: "p1" }, { _id: "p2" }];

    const categories = mount(TopCategoriesListWidget, { global: { stubs } });
    expect(categories.findAll(".dashboard-list-item__body .dashboard-list-item__row-item")).toHaveLength(3);
    (categories.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    expect(categories.findAll(".dashboard-list-item__details .dashboard-list-item__row-item")).toHaveLength(3);

    const attention = mount(NeedsAttentionListWidget, { global: { stubs } });
    expect(attention.text()).toContain("2 expenses awaiting approval");
    expect(attention.text()).toContain("2 receipts to verify");
    (attention.find(".dashboard-list-item__toggle").element as HTMLButtonElement).click();
    await nextTick();
    const actionLinks = attention.findAll(".dashboard-list-item__details a");
    expect(actionLinks.map((link) => link.text())).toEqual([
      "Review 2 pending expenses",
      "Verify 2 receipts",
    ]);
    expect(actionLinks[1]!.attributes("href")).toBe("/receipts");

    const quick = mount(QuickActionsListWidget, { global: { stubs } });
    const quickHrefs = quick.findAll("a").map((link) => link.attributes("href"));
    expect(quickHrefs).toEqual(["/receipts", "/expenses?settle=1", "/expenses"]);
  });
});