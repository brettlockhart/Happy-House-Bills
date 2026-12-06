<script setup lang="ts">
import { reactive, ref } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const emit = defineEmits<{
  (e: "authenticated", user: {
    userId: string;
    email: string;
    fullName: string | null;
    sessionToken: string;
  }): void;
}>();

const convexClient = useConvexClient();
const mode = ref<"signin" | "signup">("signup");
const loading = ref(false);
const error = ref<string | null>(null);
const showForgot = ref(false);
const forgotEmail = ref("");
const forgotSent = ref(false);
const forgotLoading = ref(false);
const forgotResendCountdown = ref(0);
const forgotExpiryCountdown = ref(0);
const forgotExpired = ref(false);
let forgotCountdownTimer: ReturnType<typeof setInterval> | null = null;
let forgotExpiryTimer: ReturnType<typeof setInterval> | null = null;
const showVerify = ref(false);
const verifyCode = ref("");
const verifyLoading = ref(false);
const verifyError = ref<string | null>(null);
const currentSession = ref<{ sessionToken: string; email: string } | null>(null);
const showPassword = ref(false);
const passwordScore = ref(0);
const passwordErrors = ref<string[]>([]);
const passwordChangedInOtherTab = ref(false);

function onPasswordInput() {
  const pwd = form.password;
  if (!pwd || pwd.length < 6) {
    passwordScore.value = 0;
    passwordErrors.value = [];
    return;
  }
  let score = 0;
  if (pwd.length >= 8) score++;
  if (pwd.length >= 12) score++;
  if (/[A-Z]/.test(pwd) && /[a-z]/.test(pwd)) score++;
  if (/[0-9]/.test(pwd)) score++;
  if (/[^a-zA-Z0-9]/.test(pwd)) score++;
  passwordScore.value = Math.min(score, 4);

  const errors: string[] = [];
  if (pwd.length < 8) errors.push("At least 8 characters");
  if (!/[A-Z]/.test(pwd)) errors.push("Add an uppercase letter");
  if (!/[a-z]/.test(pwd)) errors.push("Add a lowercase letter");
  if (!/[0-9]/.test(pwd)) errors.push("Add a number");
  passwordErrors.value = errors;
}

const passwordStrengthLabel = computed(() => {
  if (!form.password) return "";
  if (passwordScore.value <= 1) return "Weak";
  if (passwordScore.value === 2) return "Fair";
  if (passwordScore.value === 3) return "Good";
  return "Strong";
});

const passwordStrengthClass = computed(() => {
  if (!form.password) return "";
  if (passwordScore.value <= 1) return "pw-weak";
  if (passwordScore.value === 2) return "pw-fair";
  if (passwordScore.value === 3) return "pw-good";
  return "pw-strong";
});

const form = reactive({
  email: "",
  password: "",
  firstName: "",
  lastName: "",
});

async function handleSubmit() {
  if (loading.value) return;
  loading.value = true;
  error.value = null;

  try {
    let result;
    if (mode.value === "signup") {
      result = await convexClient.action(api.authAuth.signUp, {
        email: form.email.trim(),
        password: form.password,
        firstName: form.firstName.trim() || undefined,
        lastName: form.lastName.trim() || undefined,
      }) as { userId: string; email: string; fullName: string | null; sessionToken: string };
    } else {
      result = await convexClient.action(api.authAuth.signIn, {
        email: form.email.trim(),
        password: form.password,
      }) as { userId: string; email: string; fullName: string | null; sessionToken: string };
    }

    // Store session in localStorage
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("tallyduo-session", JSON.stringify(result));
    }

    // If email not verified, show verification screen (for both sign-up and sign-in)
    if (!(result as { emailVerified?: boolean }).emailVerified && !showVerify.value) {
      currentSession.value = { sessionToken: result.sessionToken, email: result.email };
      showVerify.value = true;
      emit("authenticated", result);
    } else {
      emit("authenticated", result);
    }
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Authentication failed. Please try again.";
  } finally {
    loading.value = false;
  }
}

function toggleMode() {
  mode.value = mode.value === "signup" ? "signin" : "signup";
  error.value = null;
  closeForgot();
}

async function handleForgotPassword() {
  if (!forgotEmail.value.includes("@")) return;
  forgotLoading.value = true;
  error.value = null;
  try {
    await convexClient.action(api.authAuth.requestPasswordReset, {
      email: forgotEmail.value.trim(),
    });
    forgotSent.value = true;
    forgotExpired.value = false;
    startResendCountdown();
    startExpiryCountdown();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to send reset email";
  } finally {
    forgotLoading.value = false;
  }
}

function startExpiryCountdown() {
  if (forgotExpiryTimer) clearInterval(forgotExpiryTimer);
  forgotExpiryCountdown.value = 15 * 60; // 15 minutes
  forgotExpiryTimer = setInterval(() => {
    forgotExpiryCountdown.value--;
    if (forgotExpiryCountdown.value <= 0) {
      if (forgotExpiryTimer) clearInterval(forgotExpiryTimer);
      forgotExpiryTimer = null;
      forgotExpired.value = true;
    }
  }, 1000);
}

function formatExpiry(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

function startResendCountdown() {
  if (forgotCountdownTimer) clearInterval(forgotCountdownTimer);
  forgotResendCountdown.value = 30;
  forgotCountdownTimer = setInterval(() => {
    forgotResendCountdown.value--;
    if (forgotResendCountdown.value <= 0) {
      if (forgotCountdownTimer) clearInterval(forgotCountdownTimer);
      forgotCountdownTimer = null;
    }
  }, 1000);
}

async function handleResendReset() {
  if (forgotResendCountdown.value > 0 || !forgotEmail.value) return;
  forgotLoading.value = true;
  try {
    await convexClient.action(api.authAuth.requestPasswordReset, {
      email: forgotEmail.value.trim(),
    });
    forgotExpired.value = false;
    forgotSent.value = true;
    startResendCountdown();
    startExpiryCountdown();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to resend";
  } finally {
    forgotLoading.value = false;
  }
}

function closeForgot() {
  showForgot.value = false;
  forgotSent.value = false;
  forgotExpired.value = false;
  if (forgotCountdownTimer) clearInterval(forgotCountdownTimer);
  forgotCountdownTimer = null;
  if (forgotExpiryTimer) clearInterval(forgotExpiryTimer);
  forgotExpiryTimer = null;
}

function dismissPasswordChanged() {
  passwordChangedInOtherTab.value = false;
  // Switch to sign-in mode so the user can log in with their new password
  mode.value = "signin";
}

// Listen for session changes in localStorage (cross-tab: password reset
// completes in the email link tab, which stores the session — this tab
// detects it and shows a "password changed" message).
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e: StorageEvent) => {
    if (e.key === "tallyduo-session" && showForgot.value) {
      // Reset completed in another tab — close the forgot modal
      closeForgot();
      // Show "password changed" message with sign-in option
      passwordChangedInOtherTab.value = true;
    }
  });

  // Also check on tab focus (in case storage event doesn't fire)
  window.addEventListener("focus", () => {
    if (showForgot.value && typeof localStorage !== "undefined") {
      const session = localStorage.getItem("tallyduo-session");
      if (session) {
        closeForgot();
        passwordChangedInOtherTab.value = true;
      }
    }
  });
}

async function handleVerifyEmail() {
  if (!currentSession.value || !verifyCode.value) return;
  verifyLoading.value = true;
  verifyError.value = null;
  try {
    await convexClient.action(api.authAuth.verifyEmail, {
      sessionToken: currentSession.value.sessionToken,
      code: verifyCode.value,
    });
    showVerify.value = false;
  } catch (e: unknown) {
    verifyError.value = (e as Error)?.message || "Invalid or expired code";
  } finally {
    verifyLoading.value = false;
  }
}

async function handleResendCode() {
  if (!currentSession.value) return;
  verifyLoading.value = true;
  verifyError.value = null;
  try {
    await convexClient.action(api.authAuth.sendVerificationCode, {
      sessionToken: currentSession.value.sessionToken,
    });
    verifyError.value = null;
  } catch (e: unknown) {
    verifyError.value = (e as Error)?.message || "Failed to resend code";
  } finally {
    verifyLoading.value = false;
  }
}
</script>

<template>
  <div class="auth-form">
    <div class="auth-form__brand">
      <span class="auth-form__icon" aria-hidden="true">&#8962;</span>
      <span class="auth-form__name">TallyDuo</span>
    </div>
    <p class="auth-form__tagline">Two people, one tally. Settle up, stress-free.</p>

    <div class="auth-form__card">
      <!-- Password changed in another tab -->
      <div v-if="passwordChangedInOtherTab" class="auth-form__password-changed">
        <div class="auth-form__password-changed__icon" aria-hidden="true">&#10003;</div>
        <h2>Password Changed</h2>
        <p>Your password was reset in another tab. Please sign in with your new password.</p>
        <button type="button" class="auth-form__submit" @click="dismissPasswordChanged">
          Sign In
        </button>
      </div>

      <template v-else>
      <h2 class="auth-form__title">
        {{ showVerify ? 'Verify your email' : (mode === "signup" ? "Create your account" : "Welcome back") }}
      </h2>

      <!-- Email verification -->
      <div v-if="showVerify" class="auth-form__form">
        <p class="auth-form__verify-text">
          We sent a 6-digit code to <strong>{{ currentSession?.email }}</strong>.
          Enter it below to verify your email.
        </p>
        <div class="auth-form__field">
          <label class="auth-form__label">Verification code</label>
          <input
            v-model="verifyCode"
            type="text"
            class="auth-form__input auth-form__verify-input"
            placeholder="123456"
            maxlength="6"
            inputmode="numeric"
            :disabled="verifyLoading"
          >
        </div>
        <p v-if="verifyError" class="auth-form__error" role="alert">{{ verifyError }}</p>
        <button
          type="button"
          class="auth-form__submit"
          :disabled="verifyLoading || !verifyCode"
          @click="handleVerifyEmail"
        >
          {{ verifyLoading ? "Verifying..." : "Verify Email" }}
        </button>
        <button type="button" class="auth-form__forgot" @click="handleResendCode">
          Didn't receive a code? Resend
        </button>
        <button type="button" class="auth-form__toggle-btn" @click="showVerify = false">
          Skip for now
        </button>
      </div>

      <!-- Normal sign-up/sign-in -->
      <form v-else class="auth-form__form" @submit.prevent="handleSubmit">
        <div v-if="mode === 'signup'" class="auth-form__row">
          <div class="auth-form__field">
            <label class="auth-form__label">First name (optional)</label>
            <input
              v-model="form.firstName"
              type="text"
              class="auth-form__input"
              placeholder="Jane"
              :disabled="loading"
              autocomplete="given-name"
            >
          </div>
          <div class="auth-form__field">
            <label class="auth-form__label">Last name (optional)</label>
            <input
              v-model="form.lastName"
              type="text"
              class="auth-form__input"
              placeholder="Smith"
              :disabled="loading"
              autocomplete="family-name"
            >
          </div>
        </div>

        <!-- Forgot password flow -->
        <div v-if="showForgot && !forgotSent" class="auth-form__field">
          <label class="auth-form__label">Enter your email</label>
          <input
            v-model="forgotEmail"
            type="email"
            class="auth-form__input"
            placeholder="jane@example.com"
            required
            :disabled="forgotLoading"
            autocomplete="email"
          >
          <button
            type="button"
            class="auth-form__submit"
            :disabled="forgotLoading || !forgotEmail"
            @click="handleForgotPassword"
          >
            {{ forgotLoading ? "Sending..." : "Send Reset Link" }}
          </button>
          <button type="button" class="auth-form__toggle-btn" @click="closeForgot">
            &larr; Back to sign in
          </button>
        </div>

        <!-- Forgot password sent — success state -->
        <div v-else-if="showForgot && forgotSent && !forgotExpired" class="auth-form__verify">
          <div class="auth-form__verify-icon" aria-hidden="true">&#9993;</div>
          <p class="auth-form__verify-text">
            Check your email
          </p>
          <p class="auth-form__verify-subtext">
            We sent a password reset link to <strong>{{ forgotEmail }}</strong>.
            Click the link in the email to set a new password.
          </p>
          <p class="auth-form__verify-expiry">
            Link expires in <strong>{{ formatExpiry(forgotExpiryCountdown) }}</strong>
          </p>
          <button
            v-if="forgotResendCountdown > 0"
            type="button"
            class="auth-form__submit auth-form__submit--muted"
            disabled
          >
            Resend in {{ forgotResendCountdown }}s
          </button>
          <button
            v-else
            type="button"
            class="auth-form__submit"
            :disabled="forgotLoading"
            @click="handleResendReset"
          >
            {{ forgotLoading ? "Sending..." : "Resend Email" }}
          </button>
          <button type="button" class="auth-form__toggle-btn" @click="closeForgot">
            &larr; Back to sign in
          </button>
        </div>

        <!-- Forgot password link expired -->
        <div v-else-if="showForgot && forgotExpired" class="auth-form__verify">
          <div class="auth-form__verify-icon auth-form__verify-icon--expired" aria-hidden="true">&#9888;</div>
          <p class="auth-form__verify-text">Link expired</p>
          <p class="auth-form__verify-subtext">
            The password reset link has expired. Please request a new one.
          </p>
          <button
            type="button"
            class="auth-form__submit"
            :disabled="forgotLoading"
            @click="handleResendReset"
          >
            {{ forgotLoading ? "Sending..." : "Send New Link" }}
          </button>
          <button type="button" class="auth-form__toggle-btn" @click="closeForgot">
            &larr; Back to sign in
          </button>
        </div>

        <!-- Normal sign-in/sign-up -->
        <template v-if="!showForgot">
          <div class="auth-form__field">
            <label class="auth-form__label">Email</label>
            <input
              v-model="form.email"
              type="email"
              class="auth-form__input"
              placeholder="jane@example.com"
              required
              :disabled="loading"
              autocomplete="email"
            >
          </div>

          <div class="auth-form__field">
            <label class="auth-form__label">Password</label>
            <div class="auth-form__pw-wrap">
              <input
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                class="auth-form__input auth-form__pw-input"
                :placeholder="mode === 'signup' ? 'At least 8 characters' : 'Your password'"
                required
                :minlength="mode === 'signup' ? 8 : undefined"
                :disabled="loading"
                autocomplete="current-password"
                @input="onPasswordInput"
              >
              <button
                type="button"
                class="auth-form__pw-toggle"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                @click="showPassword = !showPassword"
              >
                {{ showPassword ? '🙈' : '👁' }}
              </button>
            </div>
            <div v-if="mode === 'signup' && form.password" class="auth-form__pw-strength">
              <div class="auth-form__pw-bar">
                <div class="auth-form__pw-fill" :class="passwordStrengthClass" :style="{ width: (passwordScore / 4) * 100 + '%' }" />
              </div>
              <span class="auth-form__pw-label" :class="'label-' + passwordStrengthClass">{{ passwordStrengthLabel }}</span>
            </div>
            <ul v-if="mode === 'signup' && form.password && passwordErrors.length > 0" class="auth-form__pw-hints">
              <li v-for="err in passwordErrors" :key="err">{{ err }}</li>
            </ul>
            <button
              v-if="mode === 'signin'"
              type="button"
              class="auth-form__forgot"
              @click="showForgot = true; forgotEmail = form.email"
            >
              Forgot password?
            </button>
          </div>

          <p v-if="error" class="auth-form__error" role="alert">{{ error }}</p>

          <button
            type="submit"
            class="auth-form__submit"
            :disabled="loading || !form.email || !form.password"
          >
            {{ loading ? "Please wait..." : (mode === "signup" ? "Create Account" : "Sign In") }}
          </button>
        </template>
      </form>

      <p class="auth-form__toggle">
        {{ mode === "signup" ? "Already have an account?" : "New to TallyDuo?" }}
        <button class="auth-form__toggle-btn" @click="toggleMode">
          {{ mode === "signup" ? "Sign in" : "Sign up" }}
        </button>
      </p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.auth-form {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hhb-space-3);
  font-family: var(--hhb-font-sans);
}

.auth-form__brand {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
}

.auth-form__icon {
  font-size: 1.5rem;
}

.auth-form__tagline {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  text-align: center;
  margin: 0 0 var(--hhb-space-4);
}

.auth-form__card {
  width: 100%;
  max-width: 24rem;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  padding: var(--hhb-space-6);
  box-shadow: var(--hhb-shadow-md);
}

.auth-form__title {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-5);
  text-align: center;
}

.auth-form__row {
  display: flex;
  gap: var(--hhb-space-3);
}

.auth-form__row .auth-form__field {
  flex: 1;
}

.auth-form__field {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  margin-bottom: var(--hhb-space-3);
}

.auth-form__label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.auth-form__input {
  width: 100%;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg);
  transition: border-color var(--hhb-transition), box-shadow var(--hhb-transition);
  min-height: 2.75rem;
}

.auth-form__input:focus {
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.auth-form__input::placeholder {
  color: var(--hhb-color-text-muted);
}

.auth-form__error {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
  margin: var(--hhb-space-2) 0;
  text-align: center;
}

.auth-form__submit {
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
  transition: background var(--hhb-transition);
  min-height: 44px;
  margin-top: var(--hhb-space-2);
}

.auth-form__submit:hover:not(:disabled) {
  background: var(--hhb-color-primary-dark);
}

.auth-form__submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.auth-form__toggle {
  text-align: center;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin-top: var(--hhb-space-4);
}

.auth-form__toggle-btn {
  background: none;
  border: none;
  color: var(--hhb-color-primary);
  font-weight: var(--hhb-font-semibold);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  padding: 0 0 0 var(--hhb-space-1);
}

.auth-form__toggle-btn:hover {
  text-decoration: underline;
}

.auth-form__forgot {
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  padding: var(--hhb-space-1) 0;
  text-align: right;
  width: 100%;
}

.auth-form__forgot:hover {
  color: var(--hhb-color-primary);
}

.auth-form__success {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-success);
  margin: var(--hhb-space-2) 0;
  text-align: center;
}

.auth-form__verify-text {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0 0 var(--hhb-space-4);
  line-height: var(--hhb-leading-normal);
}

.auth-form__verify-input {
  text-align: center;
  font-size: var(--hhb-text-2xl);
  letter-spacing: 0.5rem;
  font-weight: var(--hhb-font-semibold);
}

.auth-form__verify {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-4) 0;
}

.auth-form__verify-icon {
  font-size: 2.5rem;
  color: var(--hhb-color-primary);
  margin-bottom: var(--hhb-space-2);
}

.auth-form__verify-icon--expired {
  color: var(--hhb-color-error);
}

.auth-form__verify-expiry {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin: 0;
}

.auth-form__password-changed {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-5) 0;
}

.auth-form__password-changed__icon {
  font-size: 2.5rem;
  color: var(--hhb-color-success);
}

.auth-form__password-changed h2 {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.auth-form__password-changed p {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0;
  line-height: var(--hhb-leading-normal);
}

.auth-form__verify-text {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.auth-form__verify-subtext {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  line-height: var(--hhb-leading-normal);
  margin: 0;
}

.auth-form__submit--muted {
  opacity: 0.5;
  cursor: not-allowed;
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-muted);
}

.auth-form__pw-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.auth-form__pw-input {
  width: 100%;
  padding-right: 2.75rem !important;
}

.auth-form__pw-toggle {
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

.auth-form__pw-strength {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-1);
}

.auth-form__pw-bar {
  flex: 1;
  height: 6px;
  background: var(--hhb-color-bg-sunken);
  border-radius: var(--hhb-radius-full);
  overflow: hidden;
}

.auth-form__pw-fill {
  height: 100%;
  border-radius: var(--hhb-radius-full);
  transition: width var(--hhb-transition), background var(--hhb-transition);
}

.auth-form__pw-label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  white-space: nowrap;
}

.pw-weak { background: var(--hhb-color-error); }
.pw-fair { background: var(--hhb-color-warning); }
.pw-good { background: #0d9488; }
.pw-strong { background: var(--hhb-color-success); }

.label-pw-weak { color: var(--hhb-color-error); }
.label-pw-fair { color: var(--hhb-color-warning); }
.label-pw-good { color: #0d9488; }
.label-pw-strong { color: var(--hhb-color-success); }

.auth-form__pw-hints {
  list-style: none;
  margin: var(--hhb-space-1) 0 0;
  padding: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.auth-form__pw-hints li {
  margin: 2px 0;
}

@media (max-width: 640px) {
  .auth-form__row {
    flex-direction: column;
  }
}
</style>