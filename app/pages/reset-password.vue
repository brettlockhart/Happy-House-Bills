<script setup lang="ts">
import { ref, computed } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import Icon from "~/components/Icon.vue";

const convexClient = useConvexClient();
const token = ref("");
const newPassword = ref("");
const loading = ref(false);
const error = ref<string | null>(null);
const success = ref(false);
const showPassword = ref(false);

const passwordScore = ref(0);
const passwordChecks = ref<Array<{ label: string; met: boolean }>>([]);

function onPasswordInput() {
  const pwd = newPassword.value;
  if (!pwd || pwd.length < 1) {
    passwordScore.value = 0;
    passwordChecks.value = [];
    return;
  }
  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^a-zA-Z0-9]/.test(pwd)) score++;
  passwordScore.value = Math.min(score, 4);

  // Always show requirements with check/cross state
  passwordChecks.value = [
    { label: "At least 8 characters", met: pwd.length >= 8 },
    { label: "Add an uppercase letter", met: /[A-Z]/.test(pwd) },
    { label: "Add a lowercase letter", met: /[a-z]/.test(pwd) },
    { label: "Add a number", met: /[0-9]/.test(pwd) },
  ];
}

const passwordStrengthLabel = computed(() => {
  if (!newPassword.value) return "";
  if (passwordScore.value <= 1) return "Weak";
  if (passwordScore.value === 2) return "Fair";
  if (passwordScore.value === 3) return "Good";
  return "Strong";
});

const passwordStrengthClass = computed(() => {
  if (!newPassword.value) return "";
  if (passwordScore.value <= 1) return "pw-weak";
  if (passwordScore.value === 2) return "pw-fair";
  if (passwordScore.value === 3) return "pw-good";
  return "pw-strong";
});

onMounted(() => {
  if (typeof window !== "undefined") {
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
  } catch (e: unknown) {
    const msg = (e as Error)?.message || "Failed to reset password";
    if (msg.includes("Invalid or expired")) {
      error.value = "This reset link has expired or was already used. Please request a new password reset link.";
    } else {
      error.value = msg;
    }
  } finally {
    loading.value = false;
  }
}

function goToApp() {
  window.location.href = "/";
}
</script>

<template>
  <div class="reset-page">
    <div class="reset-card">
      <div class="reset-brand">
        <span class="reset-brand__icon" aria-hidden="true"><Icon name="home" :size="20" /></span>
        <span class="reset-brand__name">TallyDuo</span>
      </div>

      <div v-if="success" class="reset-success">
        <div class="reset-success__icon" aria-hidden="true"><Icon name="check" :size="40" /></div>
        <h2>Password Reset!</h2>
        <p>Your password has been updated successfully.</p>
        <p class="reset-success__hint">
          You're all set. Continue to TallyDuo with your new password.
        </p>
        <button type="button" class="reset-success__btn" @click="goToApp">
          Continue to TallyDuo
        </button>
        <p class="reset-success__alt">
          If you have TallyDuo open in another tab, you can close this tab.
          The other tab will ask you to sign in with your new password.
        </p>
      </div>

      <form v-else class="reset-form" @submit.prevent="handleReset">
        <h2>Reset your password</h2>

        <div class="reset-field">
          <label for="reset-password">New password</label>
          <div class="reset-pw-wrap">
            <input
              id="reset-password"
              v-model="newPassword"
              :type="showPassword ? 'text' : 'password'"
              placeholder="At least 8 characters"
              required
              :minlength="8"
              :disabled="loading"
              autocomplete="new-password"
              @input="onPasswordInput"
            >
            <button
              type="button"
              class="reset-pw-toggle"
              :aria-label="showPassword ? 'Hide password' : 'Show password'"
              @click="showPassword = !showPassword"
            >
              <Icon :name="showPassword ? 'eye-off' : 'eye'" :size="18" />
            </button>
          </div>
          <div v-if="newPassword" class="reset-pw-strength">
            <div class="reset-pw-bar">
              <div class="reset-pw-fill" :class="passwordStrengthClass" :style="{ width: (passwordScore / 4) * 100 + '%' }" />
            </div>
            <span class="reset-pw-label" :class="'label-' + passwordStrengthClass">{{ passwordStrengthLabel }}</span>
          </div>
          <ul v-if="newPassword && passwordChecks.length > 0" class="reset-pw-hints" :class="{ 'all-good': passwordChecks.every(c => c.met) }">
            <li v-for="check in passwordChecks" :key="check.label" :class="check.met ? 'hint-done' : ''">
              <Icon :name="check.met ? 'check' : 'x'" :size="14" /> {{ check.label }}
            </li>
          </ul>
        </div>

        <p v-if="error" class="reset-error" role="alert">{{ error }}</p>

        <button type="submit" class="reset-submit" :disabled="loading || !newPassword || !token">
          {{ loading ? "Resetting..." : "Reset Password" }}
        </button>

        <p class="reset-hint">
          This link expires in 15 minutes and can only be used once.
        </p>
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

.reset-pw-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.reset-pw-wrap input {
  width: 100%;
  padding: var(--hhb-space-3);
  padding-right: 2.75rem;
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg);
  min-height: 2.75rem;
}

.reset-pw-wrap input:focus {
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.reset-pw-toggle {
  position: absolute;
  right: 0.5rem;
  background: none;
  border: none;
  cursor: pointer;
  font-size: 1rem;
  padding: 0.25rem;
  min-height: 0;
  min-width: 0;
}

.reset-pw-strength {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-1);
}

.reset-pw-bar {
  flex: 1;
  height: 6px;
  background: var(--hhb-color-bg-sunken);
  border-radius: var(--hhb-radius-full);
  overflow: hidden;
}

.reset-pw-fill {
  height: 100%;
  border-radius: var(--hhb-radius-full);
  transition: width var(--hhb-transition), background var(--hhb-transition);
}

.reset-pw-label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  white-space: nowrap;
  background: none;
  padding: 0;
  border: none;
}

.pw-weak { background: var(--hhb-color-error); }
.pw-fair { background: var(--hhb-color-warning); }
.pw-good { background: #0d9488; }
.pw-strong { background: var(--hhb-color-success); }

.label-pw-weak { color: var(--hhb-color-error); }
.label-pw-fair { color: var(--hhb-color-warning); }
.label-pw-good { color: #0d9488; }
.label-pw-strong { color: var(--hhb-color-success); }

.reset-pw-hints {
  list-style: none;
  margin: var(--hhb-space-1) 0 0;
  padding: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.reset-pw-hints li {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-1);
  margin: 2px 0;
}

.reset-pw-hints li.hint-done {
  color: var(--hhb-color-success);
  text-decoration: line-through;
  opacity: 0.7;
}

.reset-pw-hints.all-good li {
  color: var(--hhb-color-success);
}

.reset-error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin-bottom: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-error-subtle);
  border-radius: var(--hhb-radius-sm);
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

.reset-hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  text-align: center;
  margin-top: var(--hhb-space-3);
}

.reset-success {
  text-align: center;
  padding: var(--hhb-space-8) var(--hhb-space-5);
  background: var(--hhb-color-success-subtle);
  border: 1px solid var(--hhb-color-success);
  border-radius: var(--hhb-radius-lg);
  color: var(--hhb-color-text);
}

.reset-success h2 {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  margin: var(--hhb-space-3) 0;
  color: var(--hhb-color-success);
}

.reset-success__icon {
  font-size: 2.5rem;
  color: var(--hhb-color-success);
}

.reset-success__hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin-top: var(--hhb-space-3);
  line-height: var(--hhb-leading-normal);
}

.reset-success__btn {
  margin-top: var(--hhb-space-4);
  padding: var(--hhb-space-3) var(--hhb-space-6);
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  min-height: 44px;
  min-width: 10rem;
}

.reset-success__btn:hover {
  background: var(--hhb-color-primary-dark);
}

.reset-success__alt {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin-top: var(--hhb-space-3);
}

.reset-success__alt a {
  color: var(--hhb-color-primary);
  text-decoration: none;
}

.reset-success__alt a:hover {
  text-decoration: underline;
}
</style>