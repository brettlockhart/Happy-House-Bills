<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useSubscription } from "~/composables/useSubscription";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const {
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
} = useSubscription();

const convexClient = useConvexClient();

const runtimeConfig = useRuntimeConfig();
const PRO_PRICE_ID = runtimeConfig.public.stripeProPriceId as string;
const checkoutLoading = ref(false);
const checkoutError = ref<string | null>(null);
const cancelLoading = ref(false);
const showCancelConfirm = ref(false);
const portalLoading = ref(false);
const portalError = ref<string | null>(null);

const storageUsed = ref(0);
const storageQuota = ref(0);
const storagePercent = computed(() => {
  if (!storageQuota.value) return 0;
  return Math.round((storageUsed.value / storageQuota.value) * 100);
});
const storageUsedLabel = computed(() => {
  const gb = storageUsed.value / (1024 * 1024 * 1024);
  const quotaGb = storageQuota.value / (1024 * 1024 * 1024);
  return `${gb.toFixed(2)} GB / ${quotaGb.toFixed(0)} GB`;
});

const periodEndLabel = computed(() => {
  if (!subscription.value?.currentPeriodEnd) return "";
  return new Date(subscription.value.currentPeriodEnd).toLocaleDateString(undefined, {
    year: "numeric", month: "short", day: "numeric",
  });
});

const proFeatures = [
  { icon: "\u{1F4BE}", title: "10 GB receipt storage", desc: "10x more space than the free plan" },
  { icon: "\u267B\uFE0F", title: "Unlimited expenses", desc: "No monthly cap on expense entries" },
  { icon: "\u{1F4F7}", title: "Unlimited OCR scans", desc: "No daily limit on AI receipt scanning" },
  { icon: "\u{1F4CA}", title: "Group spending analytics", desc: "Breakdown by role, share efficiency, member balances" },
  { icon: "\u26A1", title: "Priority support", desc: "Faster response times" },
];

async function handleUpgrade() {
  checkoutLoading.value = true;
  checkoutError.value = null;
  try {
    const sessionUrl = await createCheckout(PRO_PRICE_ID);
    if (sessionUrl && typeof window !== "undefined") {
      window.location.href = sessionUrl;
    }
  } catch (err) {
    checkoutError.value = err instanceof Error ? err.message : "Failed to start checkout";
  } finally {
    checkoutLoading.value = false;
  }
}

async function handleManagePortal() {
  portalLoading.value = true;
  portalError.value = null;
  try {
    const url = await getPortalUrl();
    if (url && typeof window !== "undefined") {
      window.location.href = url;
    } else {
      portalError.value = "Customer portal not available. Contact support.";
    }
  } catch (err) {
    portalError.value = err instanceof Error ? err.message : "Failed to open portal";
  } finally {
    portalLoading.value = false;
  }
}

async function handleCancel() {
  cancelLoading.value = true;
  try {
    await cancelSubscription();
    showCancelConfirm.value = false;
  } catch (err) {
    checkoutError.value = err instanceof Error ? err.message : "Failed to cancel subscription";
  } finally {
    cancelLoading.value = false;
  }
}

async function loadStorage() {
  try {
    const res = await convexClient.query(api.functions.receiptUpgrades.getStorageUsage, {}) as { usedBytes: number; quotaBytes: number } | null;
    if (res) {
      storageUsed.value = res.usedBytes;
      storageQuota.value = res.quotaBytes;
    }
  } catch {
    // Non-critical
  }
}

onMounted(() => {
  refresh();
  loadStorage();
});
</script>

<template>
  <div class="billing-page">
    <h1 class="billing-title">Billing</h1>

    <p v-if="loading && !subscription" class="billing-loading">Loading your subscription...</p>
    <p v-if="error" class="billing-error" role="alert">{{ error }}</p>

    <!-- Current plan card -->
    <section v-if="subscription" class="billing-section billing-plan-card">
      <div class="billing-plan-header">
        <div>
          <h2 class="billing-plan-name">
            {{ isPro ? "Pro" : "Free" }}
            <span class="billing-plan-badge" :class="{ 'billing-plan-badge--pro': isPro }">{{ statusLabel }}</span>
          </h2>
          <p v-if="isTrialing && trialDaysLeft > 0" class="billing-trial-info">
            {{ trialDaysLeft }} day{{ trialDaysLeft > 1 ? "s" : "" }} left in your trial
          </p>
          <p v-else-if="isPro && periodEndLabel" class="billing-period-info">
            Renews on {{ periodEndLabel }}
          </p>
        </div>
      </div>

      <!-- Storage usage -->
      <div class="billing-storage">
        <div class="billing-storage-label">
          <span>Receipt storage</span>
          <span class="billing-storage-value">{{ storageUsedLabel }}</span>
        </div>
        <div class="billing-storage-bar">
          <div
            class="billing-storage-bar__fill"
            :class="{ 'billing-storage-bar__fill--warning': storagePercent >= 80, 'billing-storage-bar__fill--full': storagePercent >= 100 }"
            :style="{ width: `${Math.min(storagePercent, 100)}%` }"
          />
        </div>
      </div>
    </section>

    <!-- Upgrade section (free users) -->
    <section v-if="isFree && !loading" class="billing-section billing-upgrade">
      <h2 class="billing-section-title">Upgrade to Pro</h2>

      <div class="billing-features">
        <div v-for="feat in proFeatures" :key="feat.title" class="billing-feature">
          <span class="billing-feature__icon" aria-hidden="true">{{ feat.icon }}</span>
          <div>
            <p class="billing-feature__title">{{ feat.title }}</p>
            <p class="billing-feature__desc">{{ feat.desc }}</p>
          </div>
        </div>
      </div>

      <div class="billing-upgrade-actions">
        <p class="billing-price">$4.99<span class="billing-price__per">/month</span></p>
        <button
          class="hhb-btn hhb-btn--primary"
          :disabled="checkoutLoading"
          @click="handleUpgrade"
        >
          {{ checkoutLoading ? "Redirecting..." : "Upgrade to Pro" }}
        </button>
      </div>
      <p v-if="checkoutError" class="billing-error" role="alert">{{ checkoutError }}</p>
    </section>

    <!-- Manage subscription (pro users) -->
    <section v-if="isPro && !loading" class="billing-section billing-manage">
      <h2 class="billing-section-title">Manage subscription</h2>

      <div class="billing-manage-actions">
        <button
          class="hhb-btn hhb-btn--secondary"
          :disabled="portalLoading"
          @click="handleManagePortal"
        >
          {{ portalLoading ? "Loading..." : "Manage in Stripe portal" }}
        </button>

        <button
          class="hhb-btn hhb-btn--danger-outline"
          :disabled="cancelLoading"
          @click="showCancelConfirm = true"
        >
          Cancel subscription
        </button>
      </div>

      <p v-if="portalError" class="billing-error" role="alert">{{ portalError }}</p>

      <!-- Cancel confirmation -->
      <div v-if="showCancelConfirm" class="billing-confirm-overlay" @click.self="showCancelConfirm = false">
        <div class="billing-confirm-dialog" role="dialog" aria-modal="true" aria-label="Cancel subscription">
          <h3 class="billing-confirm-title">Cancel your Pro subscription?</h3>
          <p class="billing-confirm-text">
            You'll keep Pro access until the end of your current billing period ({{ periodEndLabel || "this period" }}).
            After that, you'll be moved to the Free plan with 1 GB storage and capped expenses.
          </p>
          <div class="billing-confirm-actions">
            <button class="hhb-btn hhb-btn--secondary" @click="showCancelConfirm = false">Keep Pro</button>
            <button class="hhb-btn hhb-btn--danger" :disabled="cancelLoading" @click="handleCancel">
              {{ cancelLoading ? "Canceling..." : "Yes, cancel" }}
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.billing-page {
  max-width: 600px;
  margin: 0 auto;
}

.billing-title {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  margin: 0 0 var(--hhb-space-6);
  color: var(--hhb-color-text);
}

.billing-section {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  padding: var(--hhb-space-6);
  margin-bottom: var(--hhb-space-4);
}

.billing-section-title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-4);
  color: var(--hhb-color-text);
}

.billing-plan-card {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-5);
}

.billing-plan-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.billing-plan-name {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  margin: 0;
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  color: var(--hhb-color-text);
}

.billing-plan-badge {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
  text-transform: uppercase;
  letter-spacing: var(--hhb-letter-wide);
}

.billing-plan-badge--pro {
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary);
}

.billing-trial-info {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-primary);
  margin: var(--hhb-space-1) 0 0;
  font-weight: var(--hhb-font-medium);
}

.billing-period-info {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: var(--hhb-space-1) 0 0;
}

.billing-storage {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.billing-storage-label {
  display: flex;
  justify-content: space-between;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.billing-storage-value {
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.billing-storage-bar {
  height: 8px;
  background: var(--hhb-color-bg-sunken);
  border-radius: var(--hhb-radius-full);
  overflow: hidden;
}

.billing-storage-bar__fill {
  height: 100%;
  background: var(--hhb-color-primary);
  border-radius: var(--hhb-radius-full);
  transition: width var(--hhb-transition);
}

.billing-storage-bar__fill--warning {
  background: var(--hhb-color-warning);
}

.billing-storage-bar__fill--full {
  background: var(--hhb-color-error);
}

.billing-upgrade {
  background: linear-gradient(135deg, var(--hhb-color-primary-subtle) 0%, var(--hhb-color-bg-elevated) 100%);
}

.billing-features {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-6);
}

.billing-feature {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-3);
}

.billing-feature__icon {
  font-size: 1.25rem;
  flex-shrink: 0;
}

.billing-feature__title {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
  color: var(--hhb-color-text);
}

.billing-feature__desc {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0;
}

.billing-upgrade-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-4);
  padding-top: var(--hhb-space-4);
  border-top: 1px solid var(--hhb-color-border);
}

.billing-price {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
  margin: 0;
}

.billing-price__per {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-normal);
  color: var(--hhb-color-text-secondary);
}

.billing-manage-actions {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.billing-error {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
  margin: var(--hhb-space-2) 0;
}

.billing-loading {
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
}

.billing-confirm-overlay {
  position: fixed;
  inset: 0;
  background: rgba(28, 25, 23, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: var(--hhb-space-4);
}

.billing-confirm-dialog {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  padding: var(--hhb-space-6);
  max-width: 28rem;
  width: 100%;
  box-shadow: var(--hhb-shadow-lg);
}

.billing-confirm-title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-3);
  color: var(--hhb-color-text);
}

.billing-confirm-text {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  line-height: var(--hhb-leading-relaxed);
  margin: 0 0 var(--hhb-space-5);
}

.billing-confirm-actions {
  display: flex;
  gap: var(--hhb-space-3);
  justify-content: flex-end;
}

.hhb-btn {
  min-height: 44px;
  padding: var(--hhb-space-2) var(--hhb-space-4);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  font-family: var(--hhb-font-sans);
  border: 1px solid transparent;
  cursor: pointer;
  transition: all var(--hhb-transition);
}

.hhb-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.hhb-btn--primary {
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
}

.hhb-btn--primary:hover:not(:disabled) {
  background: var(--hhb-color-primary-hover);
}

.hhb-btn--secondary {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
  border-color: var(--hhb-color-border);
}

.hhb-btn--secondary:hover:not(:disabled) {
  background: var(--hhb-color-bg-sunken);
}

.hhb-btn--danger {
  background: var(--hhb-color-error);
  color: white;
}

.hhb-btn--danger:hover:not(:disabled) {
  background: var(--hhb-color-error-dark, #dc2626);
}

.hhb-btn--danger-outline {
  background: transparent;
  color: var(--hhb-color-error);
  border-color: var(--hhb-color-error);
}

.hhb-btn--danger-outline:hover:not(:disabled) {
  background: var(--hhb-color-error-subtle);
}

@media (max-width: 480px) {
  .billing-upgrade-actions {
    flex-direction: column;
    align-items: stretch;
  }
  .billing-price {
    text-align: center;
  }
  .billing-manage-actions {
    flex-direction: column;
  }
  .billing-confirm-actions {
    flex-direction: column-reverse;
  }
  .billing-confirm-actions .hhb-btn {
    width: 100%;
  }
}
</style>