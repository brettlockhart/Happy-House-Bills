<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import NotificationToast from "~/components/NotificationToast.vue";

const { isSignedIn, isLoaded } = useAuth();
const route = useRoute();
const redirectUrl = computed(() => {
  const r = route.query.redirect;
  return typeof r === "string" ? r : "/";
});
const SignIn = defineAsyncComponent(async () => (await import("@clerk/vue")).SignIn);
const showAuth = ref(false);

const convexClient = useConvexClient();
const orgExists = ref<boolean | null>(null);

// Handle Clerk SSO callback hash — clean it up and reload
if (typeof window !== "undefined" && window.location.hash.includes("sso-callback")) {
  // Clerk completed the SSO callback — remove the hash and let the app re-render
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  window.location.reload();
}

watch([isLoaded, isSignedIn], async ([loaded, signedIn]) => {
  if (!loaded || !signedIn) return;
  if (route.path === "/onboard") {
    orgExists.value = false;
    return;
  }

  // Try to check if org exists. If it fails or times out, redirect to onboarding.
  try {
    const details = await Promise.race([
      convexClient.query(api.functions.orgs.getOrgDetails, {}),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]) as { name?: string } | null;
    if (details && details.name) {
      orgExists.value = true;
    } else {
      // No org found (or timed out) — redirect to onboarding
      orgExists.value = false;
      navigateTo("/onboard");
    }
  } catch {
    // Query failed — assume no org, redirect to onboarding
    orgExists.value = false;
    navigateTo("/onboard");
  }
});
let footerClicks = 0;
let footerClickTimer: ReturnType<typeof setTimeout> | null = null;

function handleFooterClick() {
  footerClicks++;
  if (footerClickTimer) clearTimeout(footerClickTimer);
  footerClickTimer = setTimeout(() => { footerClicks = 0; }, 1000);
  if (footerClicks >= 3) {
    footerClicks = 0;
    showAuth.value = true;
  }
}

const clerkAppearance = {
  variables: {
    colorPrimary: "#F97316",
    colorText: "#1C1917",
    colorTextSecondary: "#57534E",
    colorBackground: "#FFFBF5",
    colorInputBackground: "#FFFBF5",
    colorInputText: "#1C1917",
    borderRadius: "0.5rem",
    fontFamily: "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    fontWeight: {
      bold: "600",
      medium: "500",
      normal: "400",
    },
    fontSize: {
      x1: "0.875rem",
      x2: "1rem",
      x3: "1.125rem",
    },
    spacingUnit: "0.25rem",
  },
  elements: {
    card: {
      boxShadow: "0 4px 6px -1px rgba(28,23,17,0.07), 0 2px 4px -1px rgba(28,23,17,0.03)",
      border: "1px solid #E7E0D5",
    },
    socialButtonsButton: {
      borderColor: "#E7E0D5",
    },
    formButtonPrimary: {
      backgroundColor: "#F97316",
      border: "none",
      boxShadow: "0 1px 2px rgba(249,115,22,0.3)",
      ":hover": {
        backgroundColor: "#EA580C",
      },
    },
    footerActionLink: {
      color: "#F97316",
    },
    headerTitle: {
      fontSize: "1.5rem",
      fontWeight: "600",
    },
    logoBox: {
      display: "none",
    },
  },
};
</script>

<template>
  <div v-if="!isLoaded" class="hhb-loading-screen">
    <div class="hhb-loading-spinner" />
    <p>Loading TallyDuo...</p>
  </div>
  <div v-else-if="!isSignedIn" class="hhb-landing">
    <nav class="hhb-landing-nav">
      <div class="hhb-landing-brand">
        <span class="hhb-landing-brand__icon">&#8962;</span>
        <span class="hhb-landing-brand__name">TallyDuo</span>
      </div>
    </nav>
    <main class="hhb-landing-hero">
      <h1 class="hhb-landing-hero__title">Two people, one tally.</h1>
      <p class="hhb-landing-hero__subtitle">
        TallyDuo helps couples track shared expenses, see who owes what,
        and settle up without the spreadsheet. Snap a receipt, let AI do the math.
      </p>
      <div class="hhb-landing-actions">
        <p class="hhb-landing-cta-hint">Coming soon. TallyDuo is currently in private beta.</p>
      </div>
      <div class="hhb-landing-features">
        <div class="hhb-landing-feature">
          <span class="hhb-landing-feature__icon">&#128247;</span>
          <h3>Snap &amp; Scan</h3>
          <p>Upload a receipt photo. AI reads the items, prices, and tax automatically.</p>
        </div>
        <div class="hhb-landing-feature">
          <span class="hhb-landing-feature__icon">&#8962;</span>
          <h3>Split Fairly</h3>
          <p>Set your share per expense. Mark personal items separately. It's your call.</p>
        </div>
        <div class="hhb-landing-feature">
          <span class="hhb-landing-feature__icon">&#128176;</span>
          <h3>Settle Up</h3>
          <p>See who owes who at a glance. Record a payment, confirm it, done. Clean slate.</p>
        </div>
      </div>
    </main>
    <footer class="hhb-landing-footer" @click="handleFooterClick">
      <p>&copy; 2026 TallyDuo. Made for couples.</p>
    </footer>
    <div v-if="showAuth" class="hhb-auth-overlay" @click.self="showAuth = false">
      <div class="hhb-auth-modal">
        <button class="hhb-auth-close" @click="showAuth = false">&times;</button>
        <SignIn :redirect-url="redirectUrl" :appearance="clerkAppearance" />
      </div>
    </div>
  </div>
  <NuxtLayout v-else-if="orgExists === true">
    <NuxtPage />
    <NotificationToast />
  </NuxtLayout>
  <div v-else-if="orgExists === false" class="hhb-noorg-redirect">
    <div class="hhb-loading-spinner" />
    <p>Setting up your household...</p>
  </div>
  <div v-else class="hhb-loading-screen">
    <div class="hhb-loading-spinner" />
    <p>Loading TallyDuo...</p>
  </div>
</template>

<style scoped>
.hhb-loading-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 100vh;
  gap: var(--hhb-space-4);
  color: var(--hhb-color-text-secondary);
  font-family: var(--hhb-font-sans);
}

.hhb-loading-spinner {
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

/* Landing page */
.hhb-landing {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  font-family: var(--hhb-font-sans);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
}

.hhb-landing-nav {
  padding: var(--hhb-space-5) var(--hhb-space-6);
}

.hhb-landing-brand {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-primary);
}

.hhb-landing-brand__icon {
  font-size: 1.25rem;
}

.hhb-landing-hero {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: var(--hhb-space-8) var(--hhb-space-6) var(--hhb-space-10);
  max-width: 48rem;
  margin: 0 auto;
}

.hhb-landing-hero__title {
  font-size: var(--hhb-text-4xl);
  font-weight: var(--hhb-font-bold);
  letter-spacing: var(--hhb-letter-tight);
  margin: 0 0 var(--hhb-space-4);
  background: linear-gradient(135deg, var(--hhb-color-primary) 0%, var(--hhb-color-primary-light) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}

.hhb-landing-hero__subtitle {
  font-size: var(--hhb-text-lg);
  line-height: var(--hhb-leading-relaxed);
  color: var(--hhb-color-text-secondary);
  max-width: 32rem;
  margin: 0 0 var(--hhb-space-8);
}

.hhb-landing-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-bottom: var(--hhb-space-10);
}

.hhb-landing-cta {
  background: var(--hhb-color-primary);
  color: white;
  border: none;
  padding: var(--hhb-space-3) var(--hhb-space-6);
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  font-family: var(--hhb-font-sans);
  border-radius: var(--hhb-radius);
  cursor: pointer;
  transition: background var(--hhb-transition);
  min-height: 44px;
  box-shadow: 0 4px 6px -1px rgba(249, 115, 22, 0.2);
}

.hhb-landing-cta:hover {
  background: var(--hhb-color-primary-dark);
}

.hhb-landing-cta-hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
}

.hhb-landing-features {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--hhb-space-6);
  width: 100%;
  max-width: 40rem;
}

@media (min-width: 640px) {
  .hhb-landing-features {
    grid-template-columns: repeat(3, 1fr);
  }
}

.hhb-landing-feature {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-2);
}

.hhb-landing-feature__icon {
  font-size: 2rem;
  margin-bottom: var(--hhb-space-1);
}

.hhb-landing-feature h3 {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.hhb-landing-feature p {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  line-height: var(--hhb-leading-normal);
  margin: 0;
}

.hhb-landing-footer {
  padding: var(--hhb-space-4);
  text-align: center;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

/* Auth modal */
.hhb-auth-overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: var(--hhb-space-4);
}

.hhb-auth-modal {
  position: relative;
  max-width: 28rem;
  width: 100%;
}

.hhb-auth-close {
  position: absolute;
  top: -2.5rem;
  right: 0;
  background: none;
  border: none;
  color: white;
  font-size: 1.5rem;
  cursor: pointer;
  line-height: 1;
  min-height: 44px;
}
</style>