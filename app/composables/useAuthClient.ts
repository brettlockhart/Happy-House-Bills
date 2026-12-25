import type { AppAuthClient } from "~/utils/auth-client";

export function useAuthClient(): AppAuthClient {
  return (useNuxtApp() as unknown as { $authClient: AppAuthClient }).$authClient;
}
