import { computed, ref } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

export interface SubscriptionStatus {
  plan: "free" | "pro";
  status: "inactive" | "active" | "trialing" | "past_due" | "canceled" | "pending" | "local_test";
  currentPeriodEnd?: number;
  trialEnd?: number;
  portalUrl?: string;
}

export function useSubscription() {
  const client = useConvexClient();

  const subscription = ref<SubscriptionStatus | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const isPro = computed(() => {
    if (!subscription.value) return false;
    return subscription.value.plan === "pro" &&
      (subscription.value.status === "active" || subscription.value.status === "trialing" || subscription.value.status === "local_test");
  });

  const isFree = computed(() => !isPro.value);

  const isTrialing = computed(() => subscription.value?.status === "trialing");

  const trialDaysLeft = computed(() => {
    if (!subscription.value?.trialEnd) return 0;
    const now = Date.now();
    const ms = subscription.value.trialEnd - now;
    return ms > 0 ? Math.ceil(ms / (24 * 60 * 60 * 1000)) : 0;
  });

  const statusLabel = computed(() => {
    if (!subscription.value) return "Inactive";
    const map: Record<string, string> = {
      active: "Active",
      trialing: "Trial",
      past_due: "Past due",
      canceled: "Canceled",
      inactive: "Inactive",
      pending: "Pending",
      local_test: "Local test",
    };
    return map[subscription.value.status] ?? subscription.value.status;
  });

  async function refresh(): Promise<void> {
    loading.value = true;
    error.value = null;
    try {
      const res = await client.query(api.functions.subscriptions.getStatus, {});
      subscription.value = res as SubscriptionStatus;
    } catch (err) {
      error.value = err instanceof Error ? err.message : "Failed to load subscription";
    } finally {
      loading.value = false;
    }
  }

  async function createCheckout(priceId: string): Promise<string> {
    const res = await client.mutation(api.functions.subscriptions.createCheckout, { priceId });
    return res.sessionUrl as string;
  }

  async function cancelSubscription(): Promise<void> {
    await client.mutation(api.functions.subscriptions.cancel, {});
    await refresh();
  }

  async function getPortalUrl(): Promise<string | null> {
    const res = await client.query(api.functions.subscriptions.getPortalUrl, {});
    return res.portalUrl as string | null;
  }

  return {
    subscription,
    loading,
    error,
    isPro,
    isFree,
    isTrialing,
    trialDaysLeft,
    statusLabel,
    refresh,
    createCheckout,
    cancelSubscription,
    getPortalUrl,
  };
}