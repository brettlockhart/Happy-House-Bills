<script setup lang="ts">
import { computed, provide, ref, watch } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import AuthForm from "~/components/AuthForm.vue";
import NotificationToast from "~/components/NotificationToast.vue";
import Icon from "~/components/Icon.vue";
import { useAuthClient } from "~/composables/useAuthClient";

const convexClient = useConvexClient();
const authClient = useAuthClient();
const route = useRoute();
const showAuth = ref(false);
const ONBOARDING_ENABLED = true;

interface Session {
  userId: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  sessionToken: string;
}

const sessionState = authClient.useSession();
const session = computed<Session | null>(() => {
  const state = (sessionState as { value?: { data?: unknown } }).value;
  const data = state?.data as
    | {
        user?: { id: string; email: string; name?: string | null; emailVerified?: boolean };
        session?: { token?: string | null };
      }
    | null
    | undefined;
  if (!data?.user || !data?.session) return null;
  return {
    userId: data.user.id,
    email: data.user.email,
    fullName: data.user.name ?? null,
    emailVerified: Boolean(data.user.emailVerified),
    sessionToken: data.session.token ?? "",
  };
});
const isLoaded = computed(
  () => !(sessionState as { value?: { isPending?: boolean } }).value?.isPending,
);
const orgExists = ref<boolean | null>(null);

function configureConvexAuth() {
  const client = convexClient as unknown as {
    setAuth?: (fn: () => Promise<string | null>) => void;
    clearAuth?: () => void;
  };
  if (!session.value) {
    client.clearAuth?.();
    return;
  }
  client.setAuth?.(async () => {
    const result = (await authClient.convex.token()) as { data?: { token?: string | null } };
    return result.data?.token ?? null;
  });
}

watch(
  session,
  async (sess) => {
    configureConvexAuth();
    if (!sess) {
      orgExists.value = null;
      return;
    }

    if (!ONBOARDING_ENABLED) {
      orgExists.value = true;
      return;
    }

    const noRedirectPaths = ["/onboard", "/reset-password", "/invite", "/verify-email"];
    if (noRedirectPaths.includes(route.path)) {
      orgExists.value = false;
      return;
    }

    try {
      const details = (await Promise.race([
        convexClient.query(api.functions.orgs.getOrgDetails, {}),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
      ])) as { name?: string } | null;
      if (details && details.name) {
        orgExists.value = true;
      } else {
        orgExists.value = false;
        if (typeof window !== "undefined" && window.location.pathname !== "/onboard") {
          window.location.href = "/onboard";
        }
      }
    } catch {
      orgExists.value = false;
      if (typeof window !== "undefined" && window.location.pathname !== "/onboard") {
        window.location.href = "/onboard";
      }
    }
  },
  { immediate: true },
);

function handleAuthenticated() {
  showAuth.value = false;
  sessionStateRefetch();
}

function handleSignOut() {
  void authClient.signOut().catch(() => {});
  const client = convexClient as unknown as { clearAuth?: () => void };
  client.clearAuth?.();
  sessionStateRefetch();
  showAuth.value = false;
}

function sessionStateRefetch() {
  const state = sessionState as { refetch?: () => Promise<void> };
  void state.refetch?.();
}

provide("tallyduo-session", session);
provide("tallyduo-signout", handleSignOut);

const isAuthenticated = computed(() => !!session.value);
const PUBLIC_PAGES = ["/reset-password", "/invite", "/onboard", "/verify-email"];
const isPublicPage = computed(() => {
  if (ONBOARDING_ENABLED) {
    if (route.path === "/onboard") return isAuthenticated.value;
    return PUBLIC_PAGES.includes(route.path);
  }
  return PUBLIC_PAGES.filter((path) => path !== "/onboard").includes(route.path);
});

let footerClicks = 0;
let footerClickTimer: ReturnType<typeof setTimeout> | null = null;

function handleFooterClick() {
  footerClicks++;
  if (footerClickTimer) clearTimeout(footerClickTimer);
  footerClickTimer = setTimeout(() => {
    footerClicks = 0;
  }, 1000);
  if (footerClicks >= 3) {
    footerClicks = 0;
    showAuth.value = true;
  }
}
</script>

<template>
  <div v-if="!isLoaded" class="hhb-loading-screen">
    <div class="hhb-loading-spinner" />
    <p>Loading TallyDuo...</p>
  </div>

  <!-- Not signed in: show landing page or public pages -->
  <div v-else-if="!isAuthenticated && !isPublicPage" class="hhb-landing">
    <nav class="hhb-landing-nav">
      <div class="hhb-landing-brand">
        <span class="hhb-landing-brand__icon" aria-hidden="true"><Icon name="brand" :size="22" /></span>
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
          <span class="hhb-landing-feature__icon" aria-hidden="true"><Icon name="camera" :size="32" /></span>
          <h3>Snap &amp; Scan</h3>
          <p>Upload a receipt photo. AI reads the items, prices, and tax automatically.</p>
        </div>
        <div class="hhb-landing-feature">
          <span class="hhb-landing-feature__icon" aria-hidden="true"><Icon name="home" :size="32" /></span>
          <h3>Split Fairly</h3>
          <p>Set your share per expense. Mark personal items separately. It's your call.</p>
        </div>
        <div class="hhb-landing-feature">
          <span class="hhb-landing-feature__icon" aria-hidden="true"><Icon name="banknote" :size="32" /></span>
          <h3>Settle Up</h3>
          <p>See who owes who at a glance. Record a payment, confirm it, done. Clean slate.</p>
        </div>
      </div>
    </main>
    <footer class="hhb-landing-footer" @click="handleFooterClick">
      <p>&copy; 2026 TallyDuo. Made for couples.</p>
    </footer>

    <!-- Custom auth modal -->
    <div v-if="showAuth" class="hhb-auth-overlay" @click.self="showAuth = false">
      <div class="hhb-auth-modal">
        <button class="hhb-auth-close" aria-label="Close" @click="showAuth = false"><Icon name="x" :size="20" /></button>
        <AuthForm @authenticated="handleAuthenticated" />
      </div>
    </div>
  </div>

  <!-- Signed in but checking org (or not signed in yet) -->
  <div v-else-if="!isPublicPage && orgExists === null" class="hhb-loading-screen">
    <div class="hhb-loading-spinner" />
    <p>Loading TallyDuo...</p>
  </div>

  <!-- Signed in, no org: show loading while redirecting to onboarding -->
  <div v-else-if="!isPublicPage && orgExists === false" class="hhb-loading-screen">
    <div class="hhb-loading-spinner" />
    <p>Setting up your group...</p>
  </div>

  <!-- Public pages (reset-password, invite, etc.) — render without auth -->
  <NuxtPage v-else-if="isPublicPage" />

  <!-- Signed in with org: show app -->
  <NuxtLayout v-else>
    <NuxtPage />
    <NotificationToast />
  </NuxtLayout>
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
  display: inline-flex;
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
  display: inline-flex;
  color: var(--hhb-color-primary);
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
  cursor: default;
}

/* Auth modal */
.hhb-auth-overlay {
  position: fixed;
  inset: 0;
  background: var(--hhb-color-scrim);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: var(--hhb-z-fullscreen);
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
  color: var(--hhb-color-primary-contrast);
  cursor: pointer;
  line-height: 1;
  min-height: 44px;
}
</style>