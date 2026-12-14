import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSubscriptionData = vi.hoisted(() => ({
  value: null as null | { plan: string; status: string; currentPeriodEnd?: number; trialEnd?: number; portalUrl?: string },
}));

const mockClient = vi.hoisted(() => ({
  query: vi.fn(),
  mutation: vi.fn(),
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => mockClient,
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    functions: {
      subscriptions: {
        getStatus: { _name: "getStatus" },
        getPortalUrl: { _name: "getPortalUrl" },
        createCheckout: { _name: "createCheckout" },
        cancel: { _name: "cancel" },
      },
    },
  },
}));

const { useSubscription } = await import("../../app/composables/useSubscription");

describe("useSubscription", () => {
  beforeEach(() => {
    mockSubscriptionData.value = null;
    mockClient.query.mockReset();
    mockClient.mutation.mockReset();
    mockClient.query.mockResolvedValue({ plan: "free", status: "inactive" });
  });

  it("returns isFree as true when no subscription is loaded", () => {
    const { isFree, isPro } = useSubscription();
    expect(isFree.value).toBe(true);
    expect(isPro.value).toBe(false);
  });

  it("returns isPro as true when plan is pro and status is active", () => {
    const { isPro, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "active" };
    expect(isPro.value).toBe(true);
  });

  it("returns isPro as true when status is trialing", () => {
    const { isPro, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "trialing" };
    expect(isPro.value).toBe(true);
  });

  it("returns isPro as false when plan is pro but status is canceled", () => {
    const { isPro, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "canceled" };
    expect(isPro.value).toBe(false);
  });

  it("returns isTrialing as true when status is trialing", () => {
    const { isTrialing, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "trialing" };
    expect(isTrialing.value).toBe(true);
  });

  it("returns isTrialing as false when status is active", () => {
    const { isTrialing, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "active" };
    expect(isTrialing.value).toBe(false);
  });

  it("calculates trialDaysLeft from trialEnd", () => {
    const { trialDaysLeft, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    const future = Date.now() + 5 * 24 * 60 * 60 * 1000;
    (subscription as { value: { plan: string; status: string; trialEnd?: number } }).value = { plan: "pro", status: "trialing", trialEnd: future };
    expect(trialDaysLeft.value).toBeGreaterThanOrEqual(4);
    expect(trialDaysLeft.value).toBeLessThanOrEqual(5);
  });

  it("returns trialDaysLeft as 0 when trialEnd is in the past", () => {
    const { trialDaysLeft, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string; trialEnd?: number } }).value = { plan: "pro", status: "trialing", trialEnd: Date.now() - 1000 };
    expect(trialDaysLeft.value).toBe(0);
  });

  it("returns trialDaysLeft as 0 when trialEnd is undefined", () => {
    const { trialDaysLeft, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "free", status: "inactive" };
    expect(trialDaysLeft.value).toBe(0);
  });

  it("returns statusLabel as 'Inactive' for inactive status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "free", status: "inactive" };
    expect(statusLabel.value).toBe("Inactive");
  });

  it("returns statusLabel as 'Active' for active status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "active" };
    expect(statusLabel.value).toBe("Active");
  });

  it("refresh calls client.query with getStatus", async () => {
    const { refresh } = useSubscription();
    await refresh();
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.objectContaining({ _name: "getStatus" }),
      {},
    );
  });

  it("refresh sets subscription from query result", async () => {
    mockClient.query.mockResolvedValue({ plan: "pro", status: "active", currentPeriodEnd: 1234567890 });
    const { refresh, subscription, loading } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value }, loading: { value: boolean } };
    await refresh();
    expect(subscription.value).toEqual({ plan: "pro", status: "active", currentPeriodEnd: 1234567890 });
    expect(loading.value).toBe(false);
  });

  it("refresh sets error on query failure", async () => {
    mockClient.query.mockRejectedValue(new Error("Network error"));
    const { refresh, error } = useSubscription() as { error: { value: string | null } };
    await refresh();
    expect(error.value).toBe("Network error");
  });

  it("createCheckout calls client.mutation with createCheckout and priceId", async () => {
    mockClient.mutation.mockResolvedValue({ sessionUrl: "https://checkout.stripe.com/session" });
    const { createCheckout } = useSubscription();
    const url = await createCheckout("price_abc");
    expect(mockClient.mutation).toHaveBeenCalledWith(
      expect.objectContaining({ _name: "createCheckout" }),
      { priceId: "price_abc" },
    );
    expect(url).toBe("https://checkout.stripe.com/session");
  });

  it("cancelSubscription calls client.mutation with cancel", async () => {
    mockClient.mutation.mockResolvedValue({ success: true });
    const { cancelSubscription } = useSubscription();
    await cancelSubscription();
    expect(mockClient.mutation).toHaveBeenCalledWith(
      expect.objectContaining({ _name: "cancel" }),
      {},
    );
  });

  it("getPortalUrl calls client.query with getPortalUrl", async () => {
    mockClient.query.mockResolvedValue({ portalUrl: "https://billing.stripe.com/p/session_123" });
    const { getPortalUrl } = useSubscription();
    const url = await getPortalUrl();
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.objectContaining({ _name: "getPortalUrl" }),
      {},
    );
    expect(url).toBe("https://billing.stripe.com/p/session_123");
  });

  it("getPortalUrl returns null when no portalUrl in response", async () => {
    mockClient.query.mockResolvedValue({ portalUrl: null });
    const { getPortalUrl } = useSubscription();
    const url = await getPortalUrl();
    expect(url).toBeNull();
  });

  it("returns loading as a boolean ref", () => {
    const { loading } = useSubscription();
    expect(typeof loading.value).toBe("boolean");
    expect(loading.value).toBe(false);
  });

  it("returns error as a ref that starts as null", () => {
    const { error } = useSubscription();
    expect(error.value).toBeNull();
  });

  it("returns subscription as a ref that starts as null", () => {
    const { subscription } = useSubscription();
    expect(subscription.value).toBeNull();
  });

  it("returns isPro as true when status is local_test", () => {
    const { isPro, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "local_test" };
    expect(isPro.value).toBe(true);
  });

  it("returns isPro as false when status is past_due", () => {
    const { isPro, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "past_due" };
    expect(isPro.value).toBe(false);
  });

  it("returns isPro as false when status is pending", () => {
    const { isPro, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "pending" };
    expect(isPro.value).toBe(false);
  });

  it("returns statusLabel as 'Trial' for trialing status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "trialing" };
    expect(statusLabel.value).toBe("Trial");
  });

  it("returns statusLabel as 'Past due' for past_due status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "past_due" };
    expect(statusLabel.value).toBe("Past due");
  });

  it("returns statusLabel as 'Canceled' for canceled status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "free", status: "canceled" };
    expect(statusLabel.value).toBe("Canceled");
  });

  it("returns statusLabel as 'Pending' for pending status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "free", status: "pending" };
    expect(statusLabel.value).toBe("Pending");
  });

  it("returns statusLabel as 'Local test' for local_test status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "pro", status: "local_test" };
    expect(statusLabel.value).toBe("Local test");
  });

  it("returns statusLabel as raw string for unknown status", () => {
    const { statusLabel, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    (subscription as { value: { plan: string; status: string } }).value = { plan: "free", status: "unknown_status" };
    expect(statusLabel.value).toBe("unknown_status");
  });

  it("cancelSubscription calls refresh after cancel mutation", async () => {
    mockClient.mutation.mockResolvedValue({ success: true });
    mockClient.query.mockResolvedValue({ plan: "free", status: "inactive" });
    const { cancelSubscription, subscription } = useSubscription() as { subscription: { value: typeof mockSubscriptionData.value } };
    await cancelSubscription();
    expect(mockClient.query).toHaveBeenCalledWith(
      expect.objectContaining({ _name: "getStatus" }),
      {},
    );
    expect(subscription.value).toEqual({ plan: "free", status: "inactive" });
  });

  it("createCheckout propagates errors", async () => {
    mockClient.mutation.mockRejectedValue(new Error("Stripe error"));
    const { createCheckout } = useSubscription();
    await expect(createCheckout("price_abc")).rejects.toThrow("Stripe error");
  });

  it("getPortalUrl propagates errors", async () => {
    mockClient.query.mockRejectedValue(new Error("Query failed"));
    const { getPortalUrl } = useSubscription();
    await expect(getPortalUrl()).rejects.toThrow("Query failed");
  });
});