/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { computed, ref } from "vue";

const mockBalance = ref(25);
const mockExpenses = ref<Array<Record<string, unknown>>>([]);
const mockPendingExpenses = ref<Array<Record<string, unknown>>>([]);
const mockSettlements = ref<Array<Record<string, unknown>>>([]);
const mockRecurring = ref<Array<Record<string, unknown>>>([]);

vi.mock("convex-vue", () => ({
  useConvexQuery: () => ({
    data: {
      value: { name: "Test Household" },
    },
  }),
}));

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({ userId: { value: "user-1" } }),
}));

vi.mock("~/composables/useExpenses", () => ({
  useBalance: () => ({
    balance: computed(() => mockBalance.value),
  }),
  useExpenses: () => ({
    data: computed(() => mockExpenses.value),
  }),
  usePendingExpenses: () => ({
    data: computed(() => mockPendingExpenses.value),
  }),
}));

vi.mock("~/composables/useSettlements", () => ({
  useSettlements: () => ({
    data: computed(() => mockSettlements.value),
  }),
}));

vi.mock("~/composables/useRecurring", () => ({
  useRecurring: () => ({
    items: computed(() => mockRecurring.value),
  }),
}));

vi.mock("~/components/RecentActivity.vue", () => ({
  default: {
    name: "RecentActivity",
    props: ["entries"],
    template: "<div class='recent-activity-stub' />",
  },
}));

const Dashboard = (await import("../../app/pages/index.vue")).default;

const stubs = {
  NuxtLink: {
    template: "<a><slot /></a>",
  },
};

function currentMonthDate(day = 10) {
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${now.getUTCFullYear()}-${month}-${String(day).padStart(2, "0")}`;
}

describe("Dashboard page", () => {
  beforeEach(() => {
    mockBalance.value = 25;
    mockExpenses.value = [];
    mockPendingExpenses.value = [];
    mockSettlements.value = [];
    mockRecurring.value = [];
  });

  it("renders household summary cards, recent activity, and upcoming bills", () => {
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

    const activity = wrapper.findComponent({ name: "RecentActivity" });
    expect(activity.props("entries")).toHaveLength(4);
    expect(activity.props("entries")[0]).toMatchObject({ id: "exp-2" });
  });

  it("shows caught-up and settled states when there is nothing outstanding", () => {
    mockBalance.value = 0;

    const wrapper = mount(Dashboard, { global: { stubs } });

    expect(wrapper.text()).toContain("You're all settled up!");
    expect(wrapper.text()).toContain("You're all caught up.");
    expect(wrapper.text()).not.toContain("Upcoming bills");

    const activity = wrapper.findComponent({ name: "RecentActivity" });
    expect(activity.props("entries")).toEqual([]);
  });
});
