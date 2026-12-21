/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { computed, nextTick, reactive, ref } from "vue";

const route = reactive({
  query: {} as Record<string, string | undefined>,
});
const router = {
  replace: vi.fn(async (to: { query?: Record<string, string | undefined> }) => {
    route.query = to.query ?? {};
  }),
};

(globalThis as unknown as { useRoute: () => typeof route }).useRoute = () => route;
(globalThis as unknown as { useRouter: () => typeof router }).useRouter = () => router;

const mockBalance = ref(0);
const mockPending = ref<Array<Record<string, unknown>>>([]);
const mockMembers = ref<Array<{ userId: string }>>([
  { userId: "user-1" },
  { userId: "user-2" },
]);
const mockCreateSettlement = vi.fn().mockResolvedValue(undefined);
const mockOpenEdit = vi.fn();

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    userId: ref("user-1"),
    orgId: ref("org-1"),
  }),
}));

vi.mock("~/composables/useExpenseDialog", () => ({
  useExpenseDialog: () => ({
    openEdit: mockOpenEdit,
  }),
}));

vi.mock("~/composables/useExpenses", () => ({
  useBalance: () => ({
    balance: computed(() => mockBalance.value),
  }),
  usePendingExpenses: () => ({
    data: computed(() => mockPending.value),
  }),
}));

vi.mock("~/composables/useSettlements", () => ({
  useSettlements: () => ({
    createSettlement: mockCreateSettlement,
  }),
}));

vi.mock("~/composables/useTeams", () => ({
  useMembers: () => ({
    data: computed(() => mockMembers.value),
  }),
}));

const Expenses = (await import("../../app/pages/expenses.vue")).default;

const EntryListStub = {
  name: "EntryList",
  props: {
    filterType: String,
    currentUserId: String,
    hideTypeFilter: Boolean,
  },
  emits: ["update:filterType", "edit"],
  template: "<div class='entry-list-stub' />",
};

const SettleUpModalStub = {
  name: "SettleUpModal",
  props: ["isOpen", "currentUserId", "partnerUserId"],
  emits: ["close", "submit"],
  template: "<div class='settle-modal-stub' />",
};

const stubs = {
  EntryList: EntryListStub,
  SettleUpModal: SettleUpModalStub,
};

function mountExpenses() {
  return mount(Expenses, { global: { stubs } });
}

describe("Expenses page", () => {
  beforeEach(() => {
    route.query = {};
    router.replace.mockClear();
    mockBalance.value = 0;
    mockPending.value = [];
    mockCreateSettlement.mockClear();
    mockOpenEdit.mockClear();
  });

  it("reads the initial filter from the route query", () => {
    route.query = { filter: "pending" };

    const wrapper = mountExpenses();

    expect(wrapper.findComponent({ name: "EntryList" }).props("filterType")).toBe("pending");
    expect(wrapper.find(".hhb-tabs__tab.is-active").text()).toBe("Pending");
  });

  it("opens settle up from the route query and clears it on close", async () => {
    route.query = { settle: "1" };
    const wrapper = mountExpenses();
    const modal = wrapper.findComponent({ name: "SettleUpModal" });

    expect(modal.props("isOpen")).toBe(true);
    modal.vm.$emit("close");
    await flushPromises();

    expect(modal.props("isOpen")).toBe(false);
    expect(router.replace).toHaveBeenCalledWith({ query: {} });
  });

  it("opens settle up when the route query changes while mounted", async () => {
    const wrapper = mountExpenses();
    const modal = wrapper.findComponent({ name: "SettleUpModal" });
    expect(modal.props("isOpen")).toBe(false);

    route.query = { settle: "1" };
    await nextTick();

    expect(modal.props("isOpen")).toBe(true);
  });

  it("clears the settle query after submitting a settlement", async () => {
    route.query = { settle: "1" };
    const wrapper = mountExpenses();
    const modal = wrapper.findComponent({ name: "SettleUpModal" });

    modal.vm.$emit("submit", {
      amount: 25,
      fromUser: "user-1",
      toUser: "user-2",
    });
    await flushPromises();

    expect(mockCreateSettlement).toHaveBeenCalledTimes(1);
    expect(modal.props("isOpen")).toBe(false);
    expect(router.replace).toHaveBeenCalledWith({ query: {} });
  });

  it("updates the filter and URL when a tab is clicked", async () => {
    const wrapper = mountExpenses();
    const expensesTab = wrapper.findAll('button[role="tab"]').find((tab) => tab.text() === "Expenses");

    expensesTab!.element.click();
    await flushPromises();

    expect(router.replace).toHaveBeenCalledWith({ query: { filter: "expenses" } });
    expect(wrapper.findComponent({ name: "EntryList" }).props("filterType")).toBe("expenses");
  });

  it("syncs the filter when the route query changes", async () => {
    const wrapper = mountExpenses();

    route.query = { filter: "settlements" };
    await nextTick();

    expect(wrapper.findComponent({ name: "EntryList" }).props("filterType")).toBe("settlements");
  });

  it("shows balance and pending banners, opens Settle Up, and focuses pending items", async () => {
    mockBalance.value = 25;
    mockPending.value = [{ _id: "exp-1" }];
    const wrapper = mountExpenses();

    expect(wrapper.text()).toContain("You owe $25.00");
    expect(wrapper.text()).toContain("1 expense awaiting your approval");

    const settleButton = wrapper.findAll("button").find((button) => button.text() === "Settle Up");
    settleButton!.element.click();
    await nextTick();
    const settleModal = wrapper.findComponent({ name: "SettleUpModal" });
    expect(settleModal.props("isOpen")).toBe(true);
    settleModal.vm.$emit("submit", {
      amount: 25,
      fromUser: "user-1",
      toUser: "user-2",
    });
    await flushPromises();
    expect(mockCreateSettlement).toHaveBeenCalledWith({
      amount: 25,
      fromUser: "user-1",
      toUser: "user-2",
      date: expect.any(String),
    });
    expect(settleModal.props("isOpen")).toBe(false);

    const reviewButton = wrapper.findAll("button").find((button) => button.text() === "Review pending");
    reviewButton!.element.click();
    await flushPromises();

    expect(wrapper.findComponent({ name: "EntryList" }).props("filterType")).toBe("pending");
    expect(router.replace).toHaveBeenCalledWith({ query: { filter: "pending" } });
  });

  it("shows the settled state and hides Settle Up when balance is zero", () => {
    const wrapper = mountExpenses();

    expect(wrapper.text()).toContain("You're all settled up!");
    expect(wrapper.findAll("button").some((button) => button.text() === "Settle Up")).toBe(false);
  });
});
