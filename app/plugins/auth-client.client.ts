import { createAppAuthClient } from "~/utils/auth-client";

export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig();
  const authClient = createAppAuthClient(String(config.public.convexSiteUrl || ""));
  return {
    provide: {
      authClient,
    },
  };
});
