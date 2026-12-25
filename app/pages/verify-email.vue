<script setup lang="ts">
import { ref } from "vue";
import { useAuthClient } from "~/composables/useAuthClient";
import { inviteRedirectPath, peekPendingInviteToken } from "~/utils/pendingInvite";
import Icon from "~/components/Icon.vue";

const authClient = useAuthClient();
const status = ref<"loading" | "success" | "error" | "expired">("loading");
const email = ref<string | null>(null);
const redirectPath = ref("/");
const resendEmail = ref("");
const resendStatus = ref<"idle" | "sending" | "sent" | "error">("idle");
const resendError = ref<string | null>(null);
const hasPendingInvite = ref(false);

async function handleVerify() {
  if (typeof window === "undefined") return;
  status.value = "loading";
  const url = new URL(window.location.href);
  const token = url.searchParams.get("token");
  hasPendingInvite.value = Boolean(peekPendingInviteToken());
  redirectPath.value = inviteRedirectPath();

  if (!token) {
    status.value = "error";
    return;
  }

  try {
    const result = await authClient.verifyEmail({ query: { token } });
    if (result.error) {
      status.value = result.error.message?.toLowerCase().includes("expired") ? "expired" : "error";
      return;
    }
    status.value = "success";
    email.value = null;
    redirectPath.value = inviteRedirectPath();
    setTimeout(() => {
      window.location.href = redirectPath.value;
    }, 3000);
  } catch {
    status.value = "error";
  }
}

async function handleResendVerification() {
  const address = resendEmail.value.trim();
  if (!address || !address.includes("@") || resendStatus.value === "sending") return;
  resendStatus.value = "sending";
  resendError.value = null;
  try {
    const origin = typeof window !== "undefined" ? window.location.origin : "https://tallyduo.com";
    const result = await authClient.sendVerificationEmail({
      email: address,
      callbackURL: `${origin}/verify-email`,
    });
    if (result.error) {
      throw new Error(result.error.message || "Could not send verification email");
    }
    resendStatus.value = "sent";
  } catch (error: unknown) {
    resendStatus.value = "error";
    resendError.value =
      error instanceof Error ? error.message : "Could not send verification email. Please try again.";
  }
}

onMounted(() => {
  void handleVerify();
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
        <p v-if="hasPendingInvite" class="verify-state__hint">
          Your invitation will open next so you can join your group.
        </p>
        <p v-else class="verify-state__hint">Redirecting to TallyDuo...</p>
        <a :href="redirectPath" class="verify-state__btn">Open TallyDuo</a>
      </div>

      <div v-else-if="status === 'expired'" class="verify-state verify-state--error">
        <div class="verify-state__icon" aria-hidden="true"><Icon name="alert-triangle" :size="40" /></div>
        <h2>Link Expired</h2>
        <p>This verification link has expired or was already used.</p>
        <p class="verify-state__hint">
          Enter your email below to request a new verification link, or sign in to TallyDuo.
        </p>
        <form class="verify-resend" @submit.prevent="handleResendVerification">
          <label class="verify-resend__label" for="verify-resend-email">Email address</label>
          <input
            id="verify-resend-email"
            v-model="resendEmail"
            type="email"
            class="verify-resend__input"
            placeholder="you@example.com"
            autocomplete="email"
            required
          >
          <button type="submit" class="verify-state__btn verify-state__btn--button" :disabled="resendStatus === 'sending'">
            {{ resendStatus === "sending" ? "Sending..." : "Send new verification link" }}
          </button>
        </form>
        <p v-if="resendStatus === 'sent'" class="verify-resend__status" role="status">
          A new verification link has been sent. Please check your inbox.
        </p>
        <p v-else-if="resendStatus === 'error'" class="verify-resend__error" role="alert">
          {{ resendError }}
        </p>
        <a href="/" class="verify-state__btn">Back to TallyDuo</a>
      </div>

      <div v-else class="verify-state verify-state--error">
        <div class="verify-state__icon" aria-hidden="true"><Icon name="alert-triangle" :size="40" /></div>
        <h2>Verification Failed</h2>
        <p>Something went wrong. Please try again.</p>
        <form class="verify-resend" @submit.prevent="handleResendVerification">
          <label class="verify-resend__label" for="verify-resend-email">Email address</label>
          <input
            id="verify-resend-email"
            v-model="resendEmail"
            type="email"
            class="verify-resend__input"
            placeholder="you@example.com"
            autocomplete="email"
            required
          >
          <button type="submit" class="verify-state__btn verify-state__btn--button" :disabled="resendStatus === 'sending'">
            {{ resendStatus === "sending" ? "Sending..." : "Send new verification link" }}
          </button>
        </form>
        <p v-if="resendStatus === 'sent'" class="verify-resend__status" role="status">
          A new verification link has been sent. Please check your inbox.
        </p>
        <p v-else-if="resendStatus === 'error'" class="verify-resend__error" role="alert">
          {{ resendError }}
        </p>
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

.verify-state__btn--button {
  border: none;
  cursor: pointer;
  width: 100%;
}

.verify-state__btn:hover {
  background: var(--hhb-color-primary-dark);
}

.verify-state__btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.verify-resend {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-4);
  text-align: left;
}

.verify-resend__label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.verify-resend__input {
  width: 100%;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
}

.verify-resend__status {
  margin-top: var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-success);
}

.verify-resend__error {
  margin-top: var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-error);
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
