import { useAuth as useClerkAuth, useUser } from "@clerk/vue";
import { computed, readonly, ref, watch } from "vue";
import { clearSessionCaches } from "~/utils/cache";

interface DevBypassUser {
  id: string;
  fullName: string;
}

export function useClerkAuthWrapper() {
  // During SSR, return a loading state — Clerk only works client-side
  if (typeof window === "undefined") {
    return {
      isSignedIn: readonly(ref(null)),
      isLoaded: readonly(ref(false)),
      user: readonly(ref(null)),
      userId: readonly(ref(null)),
      sessionId: readonly(ref(null)),
      orgId: computed(() => null),
      hasOrg: computed(() => false),
      isFullyLoaded: computed(() => false),
    };
  }
  const config = useRuntimeConfig();
  const bypassEnabled = import.meta.dev && !!config.public.authBypass && config.public.authBypass !== "false";
  if (bypassEnabled) {
    const userId = ref(String(config.public.authBypassUserId || "dev-user"));
    const orgId = ref(String(config.public.authBypassOrgId || "dev-org"));
    const user = ref<DevBypassUser>({ id: userId.value, fullName: "Dev Bypass User" });
    return {
      isSignedIn: readonly(ref(true)),
      isLoaded: readonly(ref(true)),
      user: readonly(user),
      userId: readonly(userId),
      sessionId: readonly(ref("dev-session")),
      orgId,
      hasOrg: computed(() => !!orgId.value),
      isFullyLoaded: computed(() => true),
    };
  }

  const { isSignedIn, isLoaded, userId, sessionId } = useClerkAuth();
  const { user } = useUser();

  // Org is derived from the Clerk user's active organization membership.
  // Since we're not using Clerk Organizations, we use the user's subject ID
  // as the org ID (one household per user). The Convex backend uses this
  // same subject as both userId and orgId.
  const orgId = computed(() => {
    if (!userId.value) return null;
    return userId.value;
  });

  const isFullyLoaded = computed(() => isLoaded.value && isSignedIn.value !== null);

  const hasOrg = computed(() => {
    if (!isLoaded.value || !isSignedIn.value) return false;
    return !!orgId.value;
  });

  watch(isSignedIn, (signedIn) => {
    if (signedIn === false) {
      clearSessionCaches();
    }
  });

  return {
    isSignedIn: readonly(isSignedIn),
    isLoaded: readonly(isLoaded),
    user: readonly(user),
    userId: readonly(userId),
    sessionId: readonly(sessionId),
    orgId,
    hasOrg,
    isFullyLoaded,
  };
}

export const useAuth = useClerkAuthWrapper;