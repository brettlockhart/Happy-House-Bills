<script setup lang="ts">
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const convexClient = useConvexClient();
const error = ref<string | null>(null);

onMounted(async () => {
  if (typeof window === "undefined") return;

  // Clerk SSO redirect comes back with the session in the URL hash or query
  // The __clerk_token or clerk_session is in the URL
  const url = new URL(window.location.href);

  // Clerk redirects back with various possible parameters
  const token = url.searchParams.get("__clerk_token")
    || url.searchParams.get("clerk_token")
    || url.searchParams.get("token")
    || url.searchParams.get("ticket");

  // Also check hash for token
  if (!token && url.hash) {
    const hashParams = new URLSearchParams(url.hash.slice(1));
    const hashToken = hashParams.get("__clerk_token")
      || hashParams.get("clerk_token")
      || hashParams.get("token");
    if (hashToken) {
      // Use hash token
      await handleCallback(hashToken);
      return;
    }
  }

  if (token) {
    await handleCallback(token);
  } else {
    // No token found — check if there's a sign-in ID in the hash
    // Clerk's hosted sign-in might redirect with just the session
    // In that case, just redirect to home and let app.vue check session
    window.location.href = "/";
  }
});

async function handleCallback(token: string) {
  try {
    const result = await convexClient.action(api.authActions.createSessionFromToken, {
      signInToken: token,
    }) as { userId: string; email: string; fullName: string | null; sessionToken: string };

    if (typeof localStorage !== "undefined") {
      localStorage.setItem("tallyduo-session", JSON.stringify(result));
    }

    window.location.href = "/";
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Sign-in failed. Please try again.";
    setTimeout(() => {
      window.location.href = "/";
    }, 3000);
  }
}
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