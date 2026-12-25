<script setup lang="ts">
import { reactive, ref, computed } from "vue";
import Icon from "~/components/Icon.vue";
import { useAuthClient } from "~/composables/useAuthClient";
import { rememberPendingInviteToken } from "~/utils/pendingInvite";

interface AuthSessionResult {
  userId: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  sessionToken: string;
}

const emit = defineEmits<{
  (e: "authenticated", user: AuthSessionResult): void;
}>();

const authClient = useAuthClient();
const route = useRoute();
const lastResult = ref<AuthSessionResult | null>(null);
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
const currentSession = ref<{ sessionToken: string; email: string } | null>(null);
const showTwoFactor = ref(false);
const twoFactorCode = ref("");
const twoFactorUseBackup = ref(false);
const twoFactorLoading = ref(false);
const twoFactorError = ref<string | null>(null);
const pendingSignInEmail = ref("");
const showPassword = ref(false);
const passwordScore = ref(0);
const passwordErrors = ref<string[]>([]);
const passwordChangedInOtherTab = ref(false);
const resendVerifyLoading = ref(false);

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
    const email = form.email.trim();
    let result: AuthSessionResult;
    if (mode.value === "signup") {
      const name =
        [form.firstName.trim(), form.lastName.trim()].filter(Boolean).join(" ") ||
        email.split("@")[0] ||
        "TallyDuo user";
      const response = await authClient.signUp.email({
        email,
        password: form.password,
        name,
      });
      if (response.error) {
        throw new Error(response.error.message || "Sign up failed");
      }
      const data = response.data as {
        user?: { id?: string; email?: string; name?: string; emailVerified?: boolean };
      } | null;
      const user = data?.user;
      result = {
        userId: user?.id ?? "",
        email: user?.email ?? email,
        fullName: user?.name ?? name,
        emailVerified: Boolean(user?.emailVerified),
        sessionToken: "",
      };
    } else {
      const response = await authClient.signIn.email({
        email,
        password: form.password,
      });
      if (response.error) {
        throw new Error(response.error.message || "Sign in failed");
      }
      const data = response.data as {
        user?: { id?: string; email?: string; name?: string; emailVerified?: boolean };
        twoFactorRedirect?: boolean;
      } | null;
      if (data?.twoFactorRedirect) {
        pendingSignInEmail.value = email;
        twoFactorCode.value = "";
        twoFactorError.value = null;
        twoFactorUseBackup.value = false;
        showTwoFactor.value = true;
        error.value = null;
        return;
      }
      const user = data?.user;
      result = {
        userId: user?.id ?? "",
        email: user?.email ?? email,
        fullName: user?.name ?? null,
        emailVerified: Boolean(user?.emailVerified),
        sessionToken: "",
      };
    }

    if (route.path === "/invite" && typeof route.query.token === "string" && route.query.token) {
      rememberPendingInviteToken(route.query.token);
    }

    lastResult.value = result;
    if (!result.emailVerified && !showVerify.value) {
      currentSession.value = { sessionToken: result.sessionToken, email: result.email };
      showVerify.value = true;
    }
    emit("authenticated", result);
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Authentication failed. Please try again.";
  } finally {
    loading.value = false;
  }
}

function toggleMode() {
  mode.value = mode.value === "signup" ? "signin" : "signup";
  error.value = null;
  showTwoFactor.value = false;
  twoFactorError.value = null;
  closeForgot();
}

async function handleVerifyTwoFactor() {
  if (twoFactorLoading.value) return;
  twoFactorError.value = null;
  const code = twoFactorCode.value.trim();
  if (!code) {
    twoFactorError.value = "Enter your authentication code.";
    return;
  }
  twoFactorLoading.value = true;
  try {
    const response = twoFactorUseBackup.value
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    if (response.error) {
      throw new Error(response.error.message || "Invalid authentication code");
    }
    const sessionResponse = await authClient.getSession();
    const sessionData = sessionResponse?.data as {
      user?: { id?: string; email?: string; name?: string; emailVerified?: boolean };
      session?: { token?: string | null };
    } | null | undefined;
    const user = sessionData?.user;
    const result: AuthSessionResult = {
      userId: user?.id ?? "",
      email: user?.email ?? pendingSignInEmail.value,
      fullName: user?.name ?? null,
      emailVerified: Boolean(user?.emailVerified ?? true),
      sessionToken: sessionData?.session?.token ?? "",
    };
    if (route.path === "/invite" && typeof route.query.token === "string" && route.query.token) {
      rememberPendingInviteToken(route.query.token);
    }
    showTwoFactor.value = false;
    lastResult.value = result;
    emit("authenticated", result);
  } catch (e: unknown) {
    twoFactorError.value = (e as Error)?.message || "Verification failed. Please try again.";
  } finally {
    twoFactorLoading.value = false;
  }
}

async function sendPasswordReset(email: string) {
  if (!email.includes("@")) return;
  const origin = typeof window !== "undefined" && window.location ? window.location.origin : "https://tallyduo.com";
  const response = await authClient.requestPasswordReset({
    email: email.trim(),
    redirectTo: `${origin}/reset-password`,
  });
  if (response.error) {
    throw new Error(response.error.message || "Failed to send reset email");
  }
}

async function handleForgotPassword() {
  if (!forgotEmail.value.includes("@")) return;
  forgotLoading.value = true;
  error.value = null;
  try {
    await sendPasswordReset(forgotEmail.value);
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
  forgotExpiryCountdown.value = 15 * 60;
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
    await sendPasswordReset(forgotEmail.value);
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
  mode.value = "signin";
}

async function handleResendVerifyLink() {
  if (!currentSession.value) return;
  resendVerifyLoading.value = true;
  try {
    const origin = typeof window !== "undefined" && window.location ? window.location.origin : "https://tallyduo.com";
    await authClient.sendVerificationEmail({
      email: currentSession.value.email,
      callbackURL: `${origin}/verify-email`,
    });
  } catch {
    // Non-critical
  } finally {
    resendVerifyLoading.value = false;
  }
}
</script>

<template>
  <div class="auth-form">
    <div class="auth-form__brand">
      <span class="auth-form__icon" aria-hidden="true"><Icon name="home" :size="24" /></span>
      <span class="auth-form__name">TallyDuo</span>
    </div>
    <p class="auth-form__tagline">Two people, one tally. Settle up, stress-free.</p>

    <div class="auth-form__card">
      <!-- Password changed in another tab -->
      <div v-if="passwordChangedInOtherTab" class="auth-form__password-changed">
        <div class="auth-form__password-changed__icon" aria-hidden="true"><Icon name="check" :size="40" /></div>
        <h2>Password Changed</h2>
        <p>Your password was reset in another tab. Please sign in with your new password.</p>
        <button type="button" class="auth-form__submit" @click="dismissPasswordChanged">
          Sign In
        </button>
      </div>

      <template v-else>
      <h2 class="auth-form__title">
        {{ showVerify ? 'Check your email' : (showTwoFactor ? 'Two-factor authentication' : (mode === "signup" ? "Create your account" : "Welcome back")) }}
      </h2>

      <!-- Email verification — link based -->
      <div v-if="showVerify" class="auth-form__form">
        <div class="auth-form__verify-icon" aria-hidden="true"><Icon name="mail" :size="40" /></div>
        <p class="auth-form__verify-text">
          We sent a verification link to <strong>{{ currentSession?.email || form.email }}</strong>.
        </p>
        <p class="auth-form__verify-subtext">
          Please verify your email before continuing to TallyDuo.
        </p>
        <button
          v-if="lastResult"
          type="button"
          class="auth-form__submit"
          @click="emit('authenticated', lastResult)"
        >
          I've verified my email
        </button>
        <button type="button" class="auth-form__forgot" @click="handleResendVerifyLink">
          Didn't receive an email? Resend link
        </button>
      </div>

      <!-- Two-factor challenge -->
      <form v-else-if="showTwoFactor" class="auth-form__form" @submit.prevent="handleVerifyTwoFactor">
        <p class="auth-form__verify-subtext">
          {{ twoFactorUseBackup
            ? "Enter one of your backup codes to finish signing in."
            : "Enter the 6-digit code from your authenticator app." }}
        </p>
        <p v-if="twoFactorError" class="auth-form__error" role="alert">{{ twoFactorError }}</p>
        <div class="auth-form__field">
          <label class="auth-form__label" for="auth-two-factor-code">
            {{ twoFactorUseBackup ? "Backup code" : "Authentication code" }}
          </label>
          <input
            id="auth-two-factor-code"
            v-model="twoFactorCode"
            type="text"
            class="auth-form__input"
            autocomplete="one-time-code"
            :disabled="twoFactorLoading"
            required
          >
        </div>
        <button type="submit" class="auth-form__submit" :disabled="twoFactorLoading">
          {{ twoFactorLoading ? "Verifying..." : "Verify" }}
        </button>
        <button
          type="button"
          class="auth-form__toggle-btn"
          @click="twoFactorUseBackup = !twoFactorUseBackup; twoFactorCode = ''; twoFactorError = null"
        >
          {{ twoFactorUseBackup ? "Use authenticator code instead" : "Use a backup code" }}
        </button>
        <button type="button" class="auth-form__toggle-btn" @click="showTwoFactor = false; twoFactorError = null">
          <Icon name="arrow-left" :size="14" /> Back to sign in
        </button>
      </form>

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
            <Icon name="arrow-left" :size="14" /> Back to sign in
          </button>
        </div>

        <!-- Forgot password sent — success state -->
        <div v-else-if="showForgot && forgotSent && !forgotExpired" class="auth-form__verify">
          <div class="auth-form__verify-icon" aria-hidden="true"><Icon name="mail" :size="40" /></div>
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
            <Icon name="arrow-left" :size="14" /> Back to sign in
          </button>
        </div>

        <!-- Forgot password link expired -->
        <div v-else-if="showForgot && forgotExpired" class="auth-form__verify">
          <div class="auth-form__verify-icon auth-form__verify-icon--expired" aria-hidden="true"><Icon name="alert-triangle" :size="40" /></div>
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
            <Icon name="arrow-left" :size="14" /> Back to sign in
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
                <Icon :name="showPassword ? 'eye-off' : 'eye'" :size="18" />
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
  display: inline-flex;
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
  display: inline-flex;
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
.pw-good { background: var(--hhb-color-success); }
.pw-strong { background: var(--hhb-color-success); }

.label-pw-weak { color: var(--hhb-color-error); }
.label-pw-fair { color: var(--hhb-color-warning); }
.label-pw-good { color: var(--hhb-color-success); }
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
