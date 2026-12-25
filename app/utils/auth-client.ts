import { createAuthClient } from "better-auth/vue";
import { convexClient, crossDomainClient } from "@convex-dev/better-auth/client/plugins";

export function createAppAuthClient(baseURL: string) {
  return createAuthClient({
    baseURL,
    plugins: [convexClient(), crossDomainClient()],
  });
}

export type AppAuthClient = ReturnType<typeof createAppAuthClient>;
