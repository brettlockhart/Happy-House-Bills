import { convexVue } from "convex-vue";
import { useAuth } from "@clerk/vue";

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const url = String(config.public.convexUrl || "");
  if (!url) {
    console.warn("[convex] Missing runtime config public.convexUrl");
  }

  // Get Clerk auth for Convex client
  const { isSignedIn, getToken } = useAuth();

  // Create an auth object that provides the Clerk JWT to Convex
  const convexAuth = {
    async isAuthenticated() {
      return !!isSignedIn.value;
    },
    async fetchAccessToken() {
      if (!isSignedIn.value) return null;
      const token = await getToken.value?.();
      return token ?? null;
    },
  };

  nuxtApp.vueApp.use(convexVue, {
    url,
    auth: convexAuth,
  });
});