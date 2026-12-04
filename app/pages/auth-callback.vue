<script setup lang="ts">
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";

const convexClient = useConvexClient();
const error = ref<string | null>(null);

const CLERK_FAPI = "https://talented-newt-5638.clerk.accounts.dev";

onMounted(async () => {
  if (typeof window === "undefined") return;

  const url = new URL(window.location.href);
  const signInId = typeof sessionStorage !== "undefined"
    ? sessionStorage.getItem("clerk-signin-id")
    : null;

  if (!signInId) {
    // No stored sign-in ID — can't complete OAuth. Fall back to home.
    window.location.href = "/";
    return;
  }

  try {
    // Complete the OAuth sign-in — the provider redirected back with
    // the OAuth result in the URL. Clerk's Frontend API needs us to
    // attempt the first factor verification to complete the sign-in.
    const attemptRes = await fetch(
      `${CLERK_FAPI}/v1/client/sign_ins/${signInId}/attempt_first_factor`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          strategy: "oauth_callback",
        }),
      },
    );

    if (!attemptRes.ok) {
      // Try with the full redirect URL as a parameter
      const attemptRes2 = await fetch(
        `${CLERK_FAPI}/v1/client/sign_ins/${signInId}/attempt_first_factor`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            strategy: "oauth_callback",
            redirect_url: url.origin + url.pathname + url.search + url.hash,
          }),
        },
      );

      if (!attemptRes2.ok) {
        const errData = await attemptRes2.json().catch(() => ({})) as { errors?: Array<{ message?: string }> };
        throw new Error(errData.errors?.[0]?.message || "Failed to complete OAuth sign-in");
      }

      await processResult(await attemptRes2.json());
      return;
    }

    await processResult(await attemptRes.json());
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Sign-in callback failed. Please try again.";
    setTimeout(() => {
      window.location.href = "/";
    }, 5000);
  }
});

async function processResult(data: { client?: { sessions?: Array<{ id: string; user?: { id: string } }> }; response?: { created_session_id?: string; user_data?: { id: string } } }) {
  // Extract the session from Clerk's response
  const sessionId = data.response?.created_session_id
    || data.client?.sessions?.[0]?.id;

  const userId = data.response?.user_data?.id
    || data.client?.sessions?.[0]?.user?.id;

  if (!sessionId || !userId) {
    throw new Error("OAuth sign-in completed but no session was created");
  }

  // Create a JWT token via the Backend API
  const tokenResponse = await convexClient.action(api.authActions.createSessionTokenFromSessionId, {
    sessionId,
    userId,
  }) as { userId: string; email: string; fullName: string | null; sessionToken: string };

  // Store session in localStorage
  if (typeof localStorage !== "undefined") {
    localStorage.setItem("tallyduo-session", JSON.stringify(tokenResponse));
  }

  // Clean up
  if (typeof sessionStorage !== "undefined") {
    sessionStorage.removeItem("clerk-signin-id");
  }

  window.location.href = "/";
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