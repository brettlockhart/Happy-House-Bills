import { convexVue, useConvexClient } from "convex-vue";
import { useAuth as useClerkAuth } from "@clerk/vue";

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const url = String(config.public.convexUrl || "");
  if (!url) {
    console.warn("[convex] Missing runtime config public.convexUrl");
  }

  nuxtApp.vueApp.use(convexVue, { url, server: false });

  // Set up Clerk auth on the Convex client after it's initialized
  if (import.meta.client) {
    nuxtApp.hook("app:mounted", async () => {
      const { isSignedIn, getToken } = useClerkAuth() as {
        isSignedIn: { value: boolean | null };
        getToken: () => Promise<string | null>;
      };
      const client = useConvexClient();

      const fetchToken = async ({ forceRefreshToken }: { forceRefreshToken?: boolean } = {}) => {
        if (!isSignedIn.value) return null;
        const token = await getToken({ forceRefreshToken } as never);
        return token ?? null;
      };

      client.setAuth(
        fetchToken as never,
        (authenticated: boolean) => {
          if (!authenticated) {
            client.clearAuth();
          }
        },
      );
    });
  }
});