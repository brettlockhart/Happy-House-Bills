import { useAuth } from "~/composables/useAuth";

export default defineNuxtRouteMiddleware((to) => {
  // Dev-only bypass: guarded at build time, never present in production.
  const config = useRuntimeConfig();
  const bypassEnabled = import.meta.dev && !!config.public.authBypass && config.public.authBypass !== "false";
  if (bypassEnabled) return;

  const { isSignedIn, isLoaded, hasOrg } = useAuth();

  if (!isLoaded.value) {
    return;
  }

  const publicPaths = ["/sign-in", "/sign-up", "/invite"];

  if (!isSignedIn.value && !publicPaths.includes(to.path)) {
    return navigateTo({
      path: "/sign-in",
      query: { redirect: to.fullPath },
    });
  }

  if (
    isSignedIn.value &&
    !hasOrg.value &&
    !publicPaths.includes(to.path)
  ) {
    return navigateTo("/onboard");
  }
});
