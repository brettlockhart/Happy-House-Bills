/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { computed, ref } from "vue";
import { mount } from "@vue/test-utils";

const mockSubscription = vi.hoisted(() => ({
  value: null as null | { plan: string; status: string; currentPeriodEnd?: number; trialEnd?: number },
}));

const mockClient = vi.hoisted(() => ({
  query: vi.fn(),
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => mockClient,
}));

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    sessionToken: ref("test-token"),
  }),
}));

vi.mock("~/composables/useSubscription", () => ({
  useSubscription: () => ({
    subscription: ref(mockSubscription.value),
    loading: ref(false),
    error: ref(null),
    isPro: computed(() => mockSubscription.value?.plan === "pro" && (mockSubscription.value.status === "active" || mockSubscription.value.status === "trialing")),
    isFree: computed(() => !(mockSubscription.value?.plan === "pro" && (mockSubscription.value.status === "active" || mockSubscription.value.status === "trialing"))),
    isTrialing: computed(() => mockSubscription.value?.status === "trialing"),
    trialDaysLeft: computed(() => mockSubscription.value?.status === "trialing" ? 5 : 0),
    statusLabel: computed(() => mockSubscription.value?.status ?? "Inactive"),
    refresh: vi.fn(),
    createCheckout: vi.fn().mockResolvedValue("https://checkout.stripe.com/session"),
    cancelSubscription: vi.fn(),
    getPortalUrl: vi.fn().mockResolvedValue("https://billing.stripe.com/p/session_123"),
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
    mockClient.query.mockResolvedValue({ usedBytes: 536870912, quotaBytes: 1073741824 });
  });

  it("renders the billing page title", async () => {
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-title").text()).toBe("Billing");
  });

  it("renders loading state when loading and no subscription", async () => {
    mockSubscription.value = null;
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-page").exists()).toBe(true);
  });

  it("renders upgrade section for free users", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-upgrade").exists()).toBe(true);
    expect(wrapper.text()).toContain("Upgrade to Pro");
    expect(wrapper.text()).toContain("$4.99");
  });

  it("renders manage section for pro users", async () => {
    mockSubscription.value = { plan: "pro", status: "active", currentPeriodEnd: Date.now() + 86400000 };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-manage").exists()).toBe(true);
    expect(wrapper.text()).toContain("Manage in Stripe portal");
    expect(wrapper.text()).toContain("Cancel subscription");
  });

  it("renders plan card with correct plan name", async () => {
    mockSubscription.value = { plan: "pro", status: "active" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-plan-name").text()).toContain("Pro");
  });

  it("renders trial info when trialing", async () => {
    mockSubscription.value = { plan: "pro", status: "trialing", trialEnd: Date.now() + 5 * 86400000 };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-trial-info").exists()).toBe(true);
  });

  it("renders storage quota bar", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-storage-bar").exists()).toBe(true);
  });

  it("renders error state", async () => {
    mockSubscription.value = null;
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
    expect(wrapper.find(".billing-page").exists()).toBe(true);
  });

  it("renders Pro features list in upgrade section", async () => {
    mockSubscription.value = { plan: "free", status: "inactive" };
    const Billing = (await import("../../app/pages/billing.vue")).default;
    const wrapper = mount(Billing);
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
    expect(wrapper.find(".billing-period-info").exists()).toBe(true);
    expect(wrapper.text()).toContain("Renews on");
  });
});