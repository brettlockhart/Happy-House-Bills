<script setup lang="ts">
import { useVerifyEmailBanner } from "~/composables/useVerifyEmailBanner";
import Icon from "~/components/Icon.vue";

const {
  showVerifyNag,
  resendingCode,
  resendSent,
  resendError,
  handleResendCode,
  dismiss,
} = useVerifyEmailBanner();
</script>

<template>
  <div v-if="showVerifyNag" class="verify-nag" role="status">
    <span class="verify-nag__icon" aria-hidden="true"><Icon name="mail" :size="16" /></span>
    <span class="verify-nag__text">
      Please verify your email to secure your account.
      <span v-if="resendError" class="verify-nag__error">{{ resendError }}</span>
    </span>
    <button
      type="button"
      class="hhb-btn hhb-btn--secondary hhb-btn--sm verify-nag__resend"
      :disabled="resendingCode"
      @click="handleResendCode"
    >
      {{ resendingCode ? "Sending..." : resendSent ? "Email sent!" : "Send verification email" }}
    </button>
    <button
      type="button"
      class="verify-nag__close"
      aria-label="Dismiss verification reminder"
      @click="dismiss"
    >
      <Icon name="x" :size="16" />
    </button>
  </div>
</template>

<style scoped>
.verify-nag {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
  background: var(--hhb-color-warning-subtle);
  border: 1px solid var(--hhb-color-warning);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
}

.verify-nag__icon {
  display: inline-flex;
  color: var(--hhb-color-warning);
  flex-shrink: 0;
}

.verify-nag__text {
  flex: 1;
  color: var(--hhb-color-text);
}

.verify-nag__error {
  display: block;
  margin-top: 2px;
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-xs);
}

.verify-nag__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  padding: var(--hhb-space-1);
  min-height: 32px;
  min-width: 32px;
  border-radius: var(--hhb-radius-sm);
  transition: color var(--hhb-transition);
}

.verify-nag__close:hover {
  color: var(--hhb-color-text);
}

@media (max-width: 640px) {
  .verify-nag {
    flex-wrap: wrap;
    gap: var(--hhb-space-1);
  }
  .verify-nag__text {
    width: 100%;
  }
}
</style>
