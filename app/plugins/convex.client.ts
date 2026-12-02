import { convexVue, useConvexClient } from "convex-vue";
import { useAuth as useClerkAuth } from "@clerk/vue";

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const url = String(config.public.convexUrl || "");
  if (!url) {
    console.warn("[convex] Missing runtime config public.convexUrl");
  }

  nuxtApp.vueApp.use(convexVue, { url, server: false });

  // Connect Clerk auth to Convex client on mount
  nuxtApp.hook("app:mounted", () => {
    const { isSignedIn, getToken } = useClerkAuth();
    const client = useConvexClient();

    client.setAuth(
      async () => {
        if (!isSignedIn.value) return null;
        const token = await getToken();
        return token ?? null;
      },
      (authenticated: boolean) => {
        if (!authenticated) {
          client.clearAuth();
        }
      },
    );
  });
});