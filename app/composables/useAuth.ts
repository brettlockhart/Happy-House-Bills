import { computed, inject, ref, readonly, type Ref } from "vue";

interface Session {
  userId: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  twoFactorEnabled?: boolean;
  sessionToken: string;
}

export function useClerkAuthWrapper() {
  // Get session from app.vue's provide — this is the actual session ref
  const session = inject<Ref<Session | null>>("tallyduo-session", ref(null));
  const signOutFn = inject<() => void>("tallyduo-signout", () => {});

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
    sessionToken: computed(() => session?.value?.sessionToken ?? null),
    emailVerified: computed(() => session?.value?.emailVerified ?? false),
    twoFactorEnabled: computed(() => session?.value?.twoFactorEnabled ?? false),
    signOut: signOutFn,
  };
}

export const useAuth = useClerkAuthWrapper;