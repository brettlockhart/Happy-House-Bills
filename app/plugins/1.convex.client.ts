import { convexVue, useConvexClient } from "convex-vue";
import { clerkPlugin, useAuth as useClerkAuth } from "@clerk/vue";

export default defineNuxtPlugin((nuxtApp) => {
  // 1. Install Clerk plugin FIRST — before anything calls useAuth()
  nuxtApp.vueApp.use(clerkPlugin, {
    publishableKey: "pk_test_dGFsZW50ZWQtbmV3dC01NjM4LmNsZXJrLmFjY291bnRzLmRldiQ",
  });

  // 2. Install Convex plugin
  const config = useRuntimeConfig();
  const url = String(config.public.convexUrl || "");
  if (!url) {
    console.warn("[convex] Missing runtime config public.convexUrl");
  }
  nuxtApp.vueApp.use(convexVue, { url, server: false });

  // 3. Connect Clerk auth to Convex client after mount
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