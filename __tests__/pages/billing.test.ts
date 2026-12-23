/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { computed, ref } from "vue";
import { mount, flushPromises } from "@vue/test-utils";

const mockSubscription = vi.hoisted(() => ({
  value: null as null | { plan: string; status: string; currentPeriodEnd?: number; trialEnd?: number },
}));

const mockClient = vi.hoisted(() => ({
  query: vi.fn(),
}));

const mockUseSubscription = vi.hoisted(() => ({
  createCheckout: vi.fn(),
  cancelSubscription: vi.fn(),
  getPortalUrl: vi.fn(),
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => mockClient,
  useConvexQuery: (refArg: { _name: string }, _argsFn: () => unknown) => {
    const data = ref(null);
    const isPending = ref(false);
    const error = ref(null);
    mockClient.query(refArg)
      .then((result: unknown) => {
        data.value = result;
      })
      .catch((e: unknown) => {
        error.value = e instanceof Error ? e : new Error(String(e));
      });
    return {
      data,
      isPending,
      error,
      suspense: () => Promise.resolve(data.value),
    };
  },
}));

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    sessionToken: ref("test-token"),
    orgId: ref("test-org-id"),
  }),
}));

const mockLoading = vi.hoisted(() => ({ value: false }));

vi.mock("~/composables/useSubscription", () => ({
  useSubscription: () => ({
    subscription: computed(() => mockSubscription.value),
    loading: computed(() => mockLoading.value),
    error: ref(null),
    isPro: computed(() => mockSubscription.value?.plan === "pro" && (mockSubscription.value.status === "active" || mockSubscription.value.status === "trialing" || mockSubscription.value.status === "local_test")),
    isFree: computed(() => !(mockSubscription.value?.plan === "pro" && (mockSubscription.value.status === "active" || mockSubscription.value.status === "trialing" || mockSubscription.value.status === "local_test"))),
    isTrialing: computed(() => mockSubscription.value?.status === "trialing"),
    trialDaysLeft: computed(() => {
      if (!mockSubscription.value?.trialEnd) return 0;
      const ms = mockSubscription.value.trialEnd - Date.now();
      return ms > 0 ? Math.ceil(ms / (24 * 60 * 60 * 1000)) : 0;
    }),
    statusLabel: computed(() => mockSubscription.value?.status ?? "Inactive"),
    refresh: vi.fn(),
    createCheckout: mockUseSubscription.createCheckout,
    cancelSubscription: mockUseSubscription.cancelSubscription,
    getPortalUrl: mockUseSubscription.getPortalUrl,
  }),
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    functions: {
      orgs: {
        getStorageUsage: { _name: "functions/orgs:getStorageUsage" },
      },
    },
  },
}));

vi.mock("~/components/ConfirmDialog.vue", () => ({
  default: {
    name: "ConfirmDialog",
    props: ["isOpen", "title", "message", "confirmLabel", "variant", "requireText"],
    emits: ["close", "confirm"],
    template: '<div v-if="isOpen" class="mock-confirm" role="alertdialog"><button class="mock-confirm-btn" @click="$emit(\'confirm\')">Confirm</button><button class="mock-cancel-btn" @click="$emit(\'close\')">Cancel</button></div>',
  },
}));

const useRuntimeConfig = vi.hoisted(() => ({
  value: { public: { stripeProPriceId: "price_test_123" } },
}));

vi.mock("#imports", () => ({
  useRuntimeConfig: () => useRuntimeConfig.value,
}));

describe("billing.vue", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSubscription.value = null;
    mockLoading.value = false;
    mockClient.query.mockResolvedValue({ usedBytes: 536870912, quotaBytes: 1073741824 });
    mockUseSubscription.createCheckout.mockResolvedValue("https://checkout.stripe.com/session");
    mockUseSubscription.cancelSubscription.mockResolvedValue(undefined);
    mockUseSubscription.getPortalUrl.mockResolvedValue("https://billing.stripe.com/p/session_123");
  });

  it("renders the billing page title", async () => {
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".hhb-page-header h1").text()).toBe("Billing");
  });

  it("renders loading message when loading and no subscription", async () => {
    mockSubscription.value = null;
    mockLoading.value = true;
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-loading").exists()).toBe(true);
    expect(wrapper.find(".billing-loading").text()).toContain("Loading your subscription");
  });

  it("renders upgrade section for free users", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-upgrade").exists()).toBe(true);
    expect(wrapper.text()).toContain("Upgrade to Pro");
    expect(wrapper.text()).toContain("$4.99");
  });

  it("renders manage section for pro users", async () => {
    mockSubscription.value = { plan: "pro", status: "active", currentPeriodEnd: Date.now() + 86400000 };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-manage").exists()).toBe(true);
    expect(wrapper.text()).toContain("Manage in Stripe portal");
    expect(wrapper.text()).toContain("Cancel subscription");
  });

  it("renders plan card with correct plan name", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-plan-name").text()).toContain("Pro");
  });

  it("renders trial info when trialing", async () => {
    mockSubscription.value = { plan: "pro", status: "trialing", trialEnd: Date.now() + 5 * 86400000 };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-trial-info").exists()).toBe(true);
  });

  it("renders storage quota bar", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-storage-bar").exists()).toBe(true);
  });

  it("does not render loading message when subscription is loaded", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-loading").exists()).toBe(false);
  });

  it("renders Pro features list in upgrade section", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    const features = wrapper.findAll(".billing-feature");
    expect(features.length).toBe(5);
    expect(wrapper.text()).toContain("10 GB receipt storage");
    expect(wrapper.text()).toContain("Unlimited expenses");
    expect(wrapper.text()).toContain("Unlimited OCR scans");
  });

  it("renders renewal date for active pro subscription", async () => {
    const futureDate = Date.now() + 30 * 86400000;
    mockSubscription.value = { plan: "pro", status: "active", currentPeriodEnd: futureDate };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-period-info").exists()).toBe(true);
    expect(wrapper.text()).toContain("Renews on");
  });

  it("renders storage usage label with correct values", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    mockClient.query.mockResolvedValue({ usedBytes: 536870912, quotaBytes: 1073741824 });
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-storage-value").text()).toContain("0.50 GB / 1 GB");
  });

  it("shows warning class when storage usage is at or above 80%", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    mockClient.query.mockResolvedValue({ usedBytes: 900 * 1024 * 1024, quotaBytes: 1073741824 });
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-storage-bar__fill--warning").exists()).toBe(true);
  });

  it("shows full class when storage usage is at or above 100%", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    mockClient.query.mockResolvedValue({ usedBytes: 1073741824, quotaBytes: 1073741824 });
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-storage-bar__fill--full").exists()).toBe(true);
  });

  it("handles zero quota without division error", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    mockClient.query.mockResolvedValue({ usedBytes: 0, quotaBytes: 0 });
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    expect(wrapper.find(".billing-storage-bar__fill").exists()).toBe(true);
  });

  it("calls createCheckout when upgrade button is clicked", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    const btn = wrapper.find(".billing-upgrade-actions .hhb-btn--primary");
    expect(btn.exists()).toBe(true);
    btn.element.click();
    await flushPromises();
    expect(mockUseSubscription.createCheckout).toHaveBeenCalledWith("price_test_123");
  });

  it("disables upgrades gracefully when no Stripe price is configured", async () => {
    vi.stubGlobal("useRuntimeConfig", () => ({ public: { stripeProPriceId: "" } }));
    try {
      mockSubscription.value = { plan: "free", status: "inactive" };
      const Billing = (await import("../../app/pages/billing.vue")).default;
      const wrapper = mount(Billing);
      await flushPromises();
      const btn = wrapper.find(".billing-upgrade-actions .hhb-btn--primary");
      expect(btn.text()).toContain("Upgrades unavailable");
      expect(btn.attributes("disabled")).toBeDefined();
      expect(mockUseSubscription.createCheckout).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("calls getPortalUrl when manage portal button is clicked", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    const btn = wrapper.find(".billing-manage-actions .hhb-btn--secondary");
    expect(btn.exists()).toBe(true);
    btn.element.click();
    await flushPromises();
    expect(mockUseSubscription.getPortalUrl).toHaveBeenCalled();
  });

  it("opens cancel confirm dialog when cancel button is clicked", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    const cancelBtn = wrapper.find(".hhb-btn--danger-outline");
    expect(cancelBtn.exists()).toBe(true);
    cancelBtn.element.click();
    await flushPromises();
    expect(wrapper.find(".mock-confirm").exists()).toBe(true);
  });

  it("calls cancelSubscription when confirm dialog is confirmed", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    wrapper.find(".hhb-btn--danger-outline").element.click();
    await flushPromises();
    wrapper.find(".mock-confirm-btn").element.click();
    await flushPromises();
    expect(mockUseSubscription.cancelSubscription).toHaveBeenCalled();
  });

  it("shows checkout error when createCheckout fails", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    mockUseSubscription.createCheckout.mockRejectedValue(new Error("Stripe error"));
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    const btn = wrapper.find(".billing-upgrade-actions .hhb-btn--primary");
    btn.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Stripe error");
  });

  it("shows portal error when getPortalUrl returns null", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    mockUseSubscription.getPortalUrl.mockResolvedValue(null);
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    await flushPromises();
    const btn = wrapper.find(".billing-manage-actions .hhb-btn--secondary");
    btn.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Customer portal not available");
  });
});

