<script setup lang="ts">
import { reactive, ref } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const emit = defineEmits<{
  (e: "authenticated", user: { userId: string; email: string; fullName: string | null; sessionToken: string }): void;
}>();

const convexClient = useConvexClient();
const mode = ref<"signin" | "signup">("signup");
const loading = ref(false);
const oauthRedirecting = ref<string | null>(null);
const error = ref<string | null>(null);

const form = reactive({
  email: "",
  password: "",
  firstName: "",
  lastName: "",
});

// Clerk Frontend API URL (for client-side calls — no JS SDK needed)
const CLERK_FAPI = "https://talented-newt-5638.clerk.accounts.dev";

async function handleSubmit() {
  if (loading.value) return;
  loading.value = true;
  error.value = null;

  try {
    let result;
    if (mode.value === "signup") {
      result = await convexClient.action(api.authActions.signUp, {
        email: form.email.trim(),
        password: form.password,
        firstName: form.firstName.trim() || undefined,
        lastName: form.lastName.trim() || undefined,
      }) as { userId: string; email: string; fullName: string | null; sessionToken: string };
    } else {
      result = await convexClient.action(api.authActions.signIn, {
        email: form.email.trim(),
        password: form.password,
      }) as { userId: string; email: string; fullName: string | null; sessionToken: string };
    }

    // Set auth on the Convex client
    if (result.sessionToken) {
      const client = convexClient as unknown as { setAuth?: (fn: () => Promise<string | null>) => void };
      client.setAuth?.(() => Promise.resolve(result.sessionToken));
    }

    // Store session in localStorage
    if (typeof localStorage !== "undefined") {
      localStorage.setItem("tallyduo-session", JSON.stringify(result));
    }

    emit("authenticated", result);
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Authentication failed. Please try again.";
  } finally {
    loading.value = false;
  }
}

/**
 * Start OAuth sign-in via Clerk Frontend API.
 * Uses direct fetch() calls — no external JS SDK loaded.
 * The user sees Google/Apple/Facebook/X's consent screen, not Clerk's UI.
 *
 * Flow:
 * 1. POST /v1/client/sign_ins (creates sign-in attempt, sets client cookie)
 * 2. POST /v1/client/sign_ins/{id}/prepare_first_factor (gets OAuth redirect URL)
 * 3. Browser navigates to Google/Apple/etc (full-page redirect)
 * 4. Provider authenticates and redirects back to /auth-callback
 * 5. auth-callback page completes the sign-in
 */
async function handleOAuth(provider: string) {
  oauthRedirecting.value = provider;
  error.value = null;

  try {
    // Step 1: Create a sign-in attempt
    const signInRes = await fetch(`${CLERK_FAPI}/v1/client/sign_ins`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({}),
    });

    if (!signInRes.ok) {
      throw new Error(`Failed to start sign-in (${signInRes.status})`);
    }

    const signInData = await signInRes.json() as { response: { id: string } };
    const signInId = signInData.response.id;

    // Store the sign-in ID so the callback page can complete the flow
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem("clerk-signin-id", signInId);
    }

    // Step 2: Prepare the OAuth first factor (gets the provider redirect URL)
    const prepareRes = await fetch(`${CLERK_FAPI}/v1/client/sign_ins/${signInId}/prepare_first_factor`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        strategy: `oauth_${provider}`,
        redirect_url: `${window.location.origin}/auth-callback`,
      }),
    });

    if (!prepareRes.ok) {
      const errData = await prepareRes.json().catch(() => ({})) as { errors?: Array<{ message?: string }> };
      throw new Error(errData.errors?.[0]?.message || `Failed to start ${provider} sign-in`);
    }

    const prepareData = await prepareRes.json() as { response?: { redirect_url?: string; first_factor_verification?: { redirect_url?: string } } };

    // The OAuth redirect URL (goes to Google/Apple/etc directly)
    const redirectUrl = prepareData.response?.redirect_url
      || prepareData.response?.first_factor_verification?.redirect_url;

    if (!redirectUrl) {
      throw new Error(`No redirect URL returned for ${provider}`);
    }

    // Step 3: Full-page redirect to the provider
    window.location.href = redirectUrl;
  } catch (e: unknown) {
    error.value = (e as Error)?.message || `${provider} sign-in failed`;
    oauthRedirecting.value = null;
  }
}

function toggleMode() {
  mode.value = mode.value === "signup" ? "signin" : "signup";
  error.value = null;
}
</script>

<template>
  <div class="auth-form">
    <div class="auth-form__brand">
      <span class="auth-form__icon">&#8962;</span>
      <span class="auth-form__name">TallyDuo</span>
    </div>
    <p class="auth-form__tagline">Two people, one tally. Settle up, stress-free.</p>

    <div class="auth-form__card">
      <h2 class="auth-form__title">
        {{ mode === "signup" ? "Create your account" : "Welcome back" }}
      </h2>

      <!-- Social sign-in — direct redirect to provider, no Clerk UI -->
      <div class="auth-form__social">
        <button
          class="auth-form__social-btn"
          :disabled="!!oauthRedirecting"
          @click="handleOAuth('google')"
        >
          <span v-if="oauthRedirecting === 'google'" class="auth-form__spinner" />
          <span v-else class="auth-form__social-icon">G</span>
          Google
        </button>
        <button
          class="auth-form__social-btn"
          :disabled="!!oauthRedirecting"
          @click="handleOAuth('apple')"
        >
          <span v-if="oauthRedirecting === 'apple'" class="auth-form__spinner" />
          <span v-else class="auth-form__social-icon">&#63743;</span>
          Apple
        </button>
        <button
          class="auth-form__social-btn"
          :disabled="!!oauthRedirecting"
          @click="handleOAuth('facebook')"
        >
          <span v-if="oauthRedirecting === 'facebook'" class="auth-form__spinner" />
          <span v-else class="auth-form__social-icon">f</span>
          Facebook
        </button>
        <button
          class="auth-form__social-btn"
          :disabled="!!oauthRedirecting"
          @click="handleOAuth('x')"
        >
          <span v-if="oauthRedirecting === 'x'" class="auth-form__spinner" />
          <span v-else class="auth-form__social-icon">X</span>
          X
        </button>
      </div>

      <div class="auth-form__divider">
        <span>or continue with email</span>
      </div>

      <form class="auth-form__form" @submit.prevent="handleSubmit">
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
          <input
            v-model="form.password"
            type="password"
            class="auth-form__input"
            :placeholder="mode === 'signup' ? 'At least 8 characters' : 'Your password'"
            required
            :minlength="mode === 'signup' ? 8 : undefined"
            :disabled="loading"
            autocomplete="current-password"
          >
        </div>

        <p v-if="error" class="auth-form__error">{{ error }}</p>

        <button
          type="submit"
          class="auth-form__submit"
          :disabled="loading || !form.email || !form.password"
        >
          {{ loading ? "Please wait..." : (mode === "signup" ? "Create Account" : "Sign In") }}
        </button>
      </form>

      <p class="auth-form__toggle">
        {{ mode === "signup" ? "Already have an account?" : "New to TallyDuo?" }}
        <button class="auth-form__toggle-btn" @click="toggleMode">
          {{ mode === "signup" ? "Sign in" : "Sign up" }}
        </button>
      </p>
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

.auth-form__social {
  display: flex;
  gap: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-4);
}

.auth-form__social-btn {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: all var(--hhb-transition);
  min-height: 44px;
}

.auth-form__social-btn:hover:not(:disabled) {
  background: var(--hhb-color-bg-alt);
}

.auth-form__social-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.auth-form__social-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.25rem;
  height: 1.25rem;
  font-weight: var(--hhb-font-bold);
}

.auth-form__divider {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  margin: var(--hhb-space-4) 0;
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
}

.auth-form__divider::before,
.auth-form__divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: var(--hhb-color-border);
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

.auth-form__spinner {
  width: 1rem;
  height: 1rem;
  border: 2px solid var(--hhb-color-border);
  border-top-color: var(--hhb-color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

@media (max-width: 640px) {
  .auth-form__row {
    flex-direction: column;
  }
  .auth-form__social {
    flex-direction: column;
  }
}
</style>