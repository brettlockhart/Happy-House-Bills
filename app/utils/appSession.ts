export interface AppSession {
  userId: string;
  email: string;
  fullName: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  sessionToken: string;
}

export const NO_REDIRECT_PATHS = ["/onboard", "/reset-password", "/invite", "/verify-email", "/int/aa"];
export const VERIFICATION_PUBLIC_PATHS = ["/verify-email", "/reset-password", "/invite"];

export function mapBetterAuthSession(data: unknown): AppSession | null {
  if (!data || typeof data !== "object") return null;
  const payload = data as {
    user?: {
      id: string;
      email: string;
      name?: string | null;
      emailVerified?: boolean;
      twoFactorEnabled?: boolean | null;
    };
    session?: { token?: string | null };
  };
  if (!payload.user || !payload.session) return null;
  return {
    userId: payload.user.id,
    email: payload.user.email,
    fullName: payload.user.name ?? null,
    emailVerified: Boolean(payload.user.emailVerified),
    twoFactorEnabled: Boolean(payload.user.twoFactorEnabled),
    sessionToken: payload.session.token ?? "",
  };
}

export function shouldCheckOnboarding(path: string): boolean {
  return !NO_REDIRECT_PATHS.includes(path);
}

export function shouldGateForVerification(
  session: AppSession | null,
  path: string,
): boolean {
  if (!session || session.emailVerified) return false;
  return !VERIFICATION_PUBLIC_PATHS.includes(path);
}

interface ConvexAuthClientLike {
  setAuth?: (fn: () => Promise<string | null>) => void;
  clearAuth?: () => void;
}

export function configureConvexAuthClient(options: {
  session: AppSession | null;
  client: ConvexAuthClientLike;
  getToken: () => Promise<string | null>;
}): void {
  const { session, client, getToken } = options;
  if (!session || !session.emailVerified) {
    client.clearAuth?.();
    return;
  }
  client.setAuth?.(async () => getToken());
}

export async function performSignOut(options: {
  authClient: { signOut: () => Promise<unknown> };
  client: { clearAuth?: () => void };
  refetch?: () => Promise<void> | void;
}): Promise<void> {
  try {
    await options.authClient.signOut();
  } catch {
    // Sign-out is best-effort; always clear local auth state.
  }
  options.client.clearAuth?.();
  await options.refetch?.();
}
