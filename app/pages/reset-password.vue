<script setup lang="ts">
import { ref } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const convexClient = useConvexClient();
const token = ref("");
const newPassword = ref("");
const loading = ref(false);
const error = ref<string | null>(null);
const success = ref(false);

onMounted(() => {
  if (typeof window !== "undefined") {
    // Clear any stale session — this page handles its own auth via the reset token
    localStorage.removeItem("tallyduo-session");
    const url = new URL(window.location.href);
    token.value = url.searchParams.get("token") || "";
    if (!token.value) {
      error.value = "No reset token found. Please request a new password reset link.";
    }
  }
});

async function handleReset() {
  if (!token.value || !newPassword.value) return;
  loading.value = true;
  error.value = null;
  try {
    const result = await convexClient.action(api.authAuth.resetPassword, {
      token: token.value,
      newPassword: newPassword.value,
    }) as { userId: string; email: string; fullName: string | null; sessionToken: string };

    if (typeof localStorage !== "undefined") {
      localStorage.setItem("tallyduo-session", JSON.stringify(result));
    }

    success.value = true;
    setTimeout(() => {
      window.location.href = "/";
    }, 2000);
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to reset password";
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="reset-page">
    <div class="reset-card">
      <div class="reset-brand">
        <span class="reset-brand__icon">&#8962;</span>
        <span class="reset-brand__name">TallyDuo</span>
      </div>

      <div v-if="success" class="reset-success">
        <p>Password reset successfully! Redirecting...</p>
      </div>

      <form v-else class="reset-form" @submit.prevent="handleReset">
        <h2>Reset your password</h2>

        <div class="reset-field">
          <label>New password</label>
          <input
            v-model="newPassword"
            type="password"
            placeholder="At least 8 characters"
            required
            :minlength="8"
            :disabled="loading"
          >
        </div>

        <p v-if="error" class="reset-error">{{ error }}</p>

        <button type="submit" class="reset-submit" :disabled="loading || !newPassword">
          {{ loading ? "Resetting..." : "Reset Password" }}
        </button>
      </form>
    </div>
  </div>
</template>

<style scoped>
.reset-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hhb-space-4);
  font-family: var(--hhb-font-sans);
}

.reset-card {
  width: 100%;
  max-width: 24rem;
}

.reset-brand {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
  margin-bottom: var(--hhb-space-6);
}

.reset-form {
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  padding: var(--hhb-space-6);
  box-shadow: var(--hhb-shadow-md);
}

.reset-form h2 {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-5);
  text-align: center;
}

.reset-field {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  margin-bottom: var(--hhb-space-4);
}

.reset-field label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.reset-field input {
  width: 100%;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg);
  min-height: 2.75rem;
}

.reset-field input:focus {
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.reset-error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin-bottom: var(--hhb-space-3);
}

.reset-submit {
  width: 100%;
  padding: var(--hhb-space-3) var(--hhb-space-5);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  min-height: 44px;
}

.reset-submit:hover:not(:disabled) {
  background: var(--hhb-color-primary-dark);
}

.reset-submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.reset-success {
  text-align: center;
  padding: var(--hhb-space-8);
  background: var(--hhb-color-success-subtle);
  border: 1px solid var(--hhb-color-success);
  border-radius: var(--hhb-radius-lg);
  color: var(--hhb-color-success);
  font-weight: var(--hhb-font-medium);
}
</style>