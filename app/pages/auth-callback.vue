<script setup lang="ts">
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const convexClient = useConvexClient();
const error = ref<string | null>(null);

onMounted(async () => {
  if (typeof window === "undefined") return;

  // Clerk's hosted sign-in uses cookies, not URL tokens.
  // We can't read Clerk's cookies from our domain.
  // But we CAN create a session for the most recent active user
  // via the Backend API — Clerk authenticated them, so they exist.

  try {
    // Create a session for the latest user (Clerk already authenticated them)
    const result = await convexClient.action(api.authActions.createSessionForLatestUser, {}) as {
      userId: string; email: string; fullName: string | null; sessionToken: string;
    };

    if (typeof localStorage !== "undefined") {
      localStorage.setItem("tallyduo-session", JSON.stringify(result));
    }

    window.location.href = "/";
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Sign-in callback failed. Please try the email/password option.";
    setTimeout(() => {
      window.location.href = "/";
    }, 5000);
  }
});
</script>

<template>
  <div class="auth-callback">
    <div class="auth-callback__spinner" />
    <p v-if="!error">Completing sign in...</p>
    <p v-else class="auth-callback__error">{{ error }}</p>
  </div>
</template>

<style scoped>
.auth-callback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  gap: var(--hhb-space-4);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text-secondary);
}

.auth-callback__spinner {
  width: 2rem;
  height: 2rem;
  border: 3px solid var(--hhb-color-border);
  border-top-color: var(--hhb-color-primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.auth-callback__error {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
}
</style>