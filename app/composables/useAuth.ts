import { computed, inject, ref, readonly } from "vue";

interface Session {
  userId: string;
  email: string;
  fullName: string | null;
}

export function useClerkAuthWrapper() {
  // Get session from app.vue's provide
  const session = inject<import("vue").Ref<Session | null>>("tallyduo-session", ref(null));
  const signOut = inject<() => void>("tallyduo-signout", () => {});

  const isSignedIn = computed(() => !!session?.value);
  const isLoaded = readonly(ref(true));

  const userId = computed(() => session?.value?.userId ?? null);

  const user = computed(() => {
    if (!session?.value) return null;
    return {
      id: session.value.userId,
      fullName: session.value.fullName || session.value.email,
      email: session.value.email,
    };
  });

  const orgId = computed(() => {
    if (!userId.value) return null;
    return userId.value;
  });

  const hasOrg = computed(() => !!orgId.value);

  const isFullyLoaded = computed(() => true);

  return {
    isSignedIn,
    isLoaded,
    user: readonly(user),
    userId: readonly(userId),
    sessionId: readonly(ref("session")),
    orgId,
    hasOrg,
    isFullyLoaded,
    signOut,
  };
}

export const useAuth = useClerkAuthWrapper;