/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { computed } from "vue";
import { mount } from "@vue/test-utils";
import AnalyticsDashboard from "../../app/components/AnalyticsDashboard.vue";

const { mockInsights, mockGoals } = vi.hoisted(() => ({
  mockInsights: { value: [] as unknown[] },
  mockGoals: { value: [] as unknown[] },
}));

vi.mock("~/composables/useAnalytics", () => ({
  useAnalytics: () => ({
    period: computed(() => "month"),
    totalSpent: computed(() => 500),
    averagePerExpense: computed(() => 50),
    expenseCount: computed(() => 10),
    categories: computed(() => [
      { category: "Groceries", amount: 200 },
      { category: "Transport", amount: 150 },
      { category: "Dining", amount: 150 },
    ]),
    topCategory: computed(() => ({ category: "Groceries", amount: 200 })),
    dailyTotals: computed(() => []),
    forecastAmount: computed(() => 600),
    forecastConfidence: computed(() => "high"),
    insightsList: computed(() => mockInsights.value),
    priceTrends: computed(() => []),
    isPending: computed(() => false),
    error: computed(() => null),
    setPeriod: vi.fn(),
  }),
}));

vi.mock("~/composables/useCurrency", () => ({
  useCurrency: () => ({
    orgCurrency: { value: "USD" },
    setOrgCurrency: vi.fn(),
    currencies: ["USD"],
    currencyMeta: { USD: { locale: "en-US", name: "US Dollar" } },
  }),
}));

vi.mock("~/composables/useGoals", () => ({
  useGoals: () => ({
    goals: computed(() => mockGoals.value),
    activeGoals: computed(() => mockGoals.value),
    completedGoals: computed(() => []),
    pausedGoals: computed(() => []),
    totalProgress: computed(() => 0),
    isLoading: computed(() => false),
    createGoal: vi.fn(),
    updateGoal: vi.fn(),
    deleteGoal: vi.fn(),
    goalStatusLabel: vi.fn(),
    goalTypeLabel: vi.fn(),
    formatProgress: vi.fn(),
    formatVariance: vi.fn(),
    templateDefaults: vi.fn(),
    templates: [],
  }),
}));

vi.mock("~/components/ReportBuilderModal.vue", () => ({
  default: {
    name: "ReportBuilderModal",
    render: () => null,
    setup() {
      return { visible: false };
    },
  },
}));

describe("AnalyticsDashboard.vue", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockInsights.value = [];
  });

  it("renders summary grid with correct values", () => {
    const comp = mount(AnalyticsDashboard);
    expect(comp.find(".summary-card").exists()).toBe(true);
    expect(comp.text()).toContain("Total Spent");
    expect(comp.text()).toContain("$500.00");
  });

  it("renders category breakdown chart", () => {
    const comp = mount(AnalyticsDashboard);
    expect(comp.find(".category-list").exists()).toBe(true);
    expect(comp.text()).toContain("Groceries");
    expect(comp.text()).toContain("$200.00");
  });

  it("renders insights list", () => {
    mockInsights.value = [{ type: "info", severity: "info", message: "Test insight" }];
    const comp = mount(AnalyticsDashboard);
    expect(comp.find(".insights-list").exists()).toBe(true);
    expect(comp.text()).toContain("Test insight");
    mockInsights.value = [];
  });
});