<script setup lang="ts">
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import Icon from "~/components/Icon.vue";

const convexClient = useConvexClient();
const status = ref<"loading" | "success" | "error" | "expired">("loading");
const email = ref<string | null>(null);

onMounted(async () => {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  const token = url.searchParams.get("token");

  if (!token) {
    status.value = "error";
    return;
  }

  try {
    const result = await convexClient.action(api.authAuth.verifyEmailByToken, { token }) as {
      success: boolean;
      email?: string;
    };

    if (result.success) {
      status.value = "success";
      email.value = result.email ?? null;
      // Update localStorage session if it exists
      if (typeof localStorage !== "undefined") {
        const stored = localStorage.getItem("tallyduo-session");
        if (stored) {
          try {
            const session = JSON.parse(stored);
            session.emailVerified = true;
            localStorage.setItem("tallyduo-session", JSON.stringify(session));
          } catch { /* ignore */ }
        }
      }
      setTimeout(() => {
        window.location.href = "/";
      }, 3000);
    } else {
      status.value = "expired";
    }
  } catch {
    status.value = "error";
  }
});
</script>

<template>
  <div class="verify-page">
    <div class="verify-card">
      <div class="verify-brand">
        <span class="verify-brand__icon" aria-hidden="true"><Icon name="home" :size="20" /></span>
        <span class="verify-brand__name">TallyDuo</span>
      </div>

      <div v-if="status === 'loading'" class="verify-state verify-state--loading">
        <div class="verify-spinner" aria-hidden="true" />
        <p>Verifying your email...</p>
      </div>

      <div v-else-if="status === 'success'" class="verify-state verify-state--success">
        <div class="verify-state__icon" aria-hidden="true"><Icon name="check" :size="40" /></div>
        <h2>Email Verified!</h2>
        <p v-if="email">Your email <strong>{{ email }}</strong> has been verified.</p>
        <p v-else>Your email has been verified.</p>
        <p class="verify-state__hint">Redirecting to TallyDuo...</p>
        <a href="/" class="verify-state__btn">Open TallyDuo</a>
      </div>

      <div v-else-if="status === 'expired'" class="verify-state verify-state--error">
        <div class="verify-state__icon" aria-hidden="true"><Icon name="alert-triangle" :size="40" /></div>
        <h2>Link Expired</h2>
        <p>This verification link has expired or was already used.</p>
        <p class="verify-state__hint">Please sign in to TallyDuo and request a new verification link from Settings.</p>
        <a href="/" class="verify-state__btn">Back to TallyDuo</a>
      </div>

      <div v-else class="verify-state verify-state--error">
        <div class="verify-state__icon" aria-hidden="true"><Icon name="alert-triangle" :size="40" /></div>
        <h2>Verification Failed</h2>
        <p>Something went wrong. Please try again.</p>
        <a href="/" class="verify-state__btn">Back to TallyDuo</a>
      </div>
    </div>
  </div>
</template>

<style scoped>
.verify-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hhb-space-4);
  font-family: var(--hhb-font-sans);
}

.verify-card {
  width: 100%;
  max-width: 24rem;
}

.verify-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
  margin-bottom: var(--hhb-space-6);
}

.verify-state {
  text-align: center;
  padding: var(--hhb-space-8) var(--hhb-space-5);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
}

.verify-state--success {
  border-color: var(--hhb-color-success);
  background: var(--hhb-color-success-subtle);
}

.verify-state--error {
  border-color: var(--hhb-color-warning);
  background: var(--hhb-color-warning-subtle);
}

.verify-state__icon {
  font-size: 2.5rem;
  margin-bottom: var(--hhb-space-3);
}

.verify-state--success .verify-state__icon {
  color: var(--hhb-color-success);
}

.verify-state--error .verify-state__icon {
  color: var(--hhb-color-warning);
}

.verify-state h2 {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  margin: 0 0 var(--hhb-space-3);
}

.verify-state p {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0 0 var(--hhb-space-2);
  line-height: var(--hhb-leading-normal);
}

.verify-state__hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin-top: var(--hhb-space-3);
}

.verify-state__btn {
  display: inline-block;
  margin-top: var(--hhb-space-4);
  padding: var(--hhb-space-2) var(--hhb-space-5);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
  text-decoration: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  min-height: 44px;
  line-height: 24px;
}

.verify-state__btn:hover {
  background: var(--hhb-color-primary-dark);
}

.verify-spinner {
  width: 2rem;
  height: 2rem;
  border: 3px solid var(--hhb-color-border);
  border-top-color: var(--hhb-color-primary);
  border-radius: 50%;
  margin: 0 auto var(--hhb-space-3);
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}
</style>