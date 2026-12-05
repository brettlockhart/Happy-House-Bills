import { convexVue, useConvexClient } from "convex-vue";

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const url = String(config.public.convexUrl || "");
  if (!url) {
    console.warn("[convex] Missing runtime config public.convexUrl");
  }
  nuxtApp.vueApp.use(convexVue, { url, server: false });

  // Set up Better Auth session on the Convex client after mount
  nuxtApp.hook("app:mounted", () => {
    const client = useConvexClient();

    // Read session from localStorage
    if (typeof localStorage !== "undefined") {
      const stored = localStorage.getItem("tallyduo-session");
      if (stored) {
        try {
          const session = JSON.parse(stored) as { sessionToken: string };
          if (session.sessionToken) {
            // Set auth on the Convex client using the session token
            client.setAuth(
              async () => session.sessionToken,
              (authenticated: boolean) => {
                if (!authenticated) {
                  client.clearAuth();
                }
              },
            );
          }
        } catch {
          // Invalid session JSON — clear it
          localStorage.removeItem("tallyduo-session");
        }
      }
    }
  });
});