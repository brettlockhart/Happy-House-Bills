const PENDING_INVITE_KEY = "tallyduo:pending-invite-token";

export function rememberPendingInviteToken(token: string): void {
  if (typeof window === "undefined" || !token) return;
  try {
    window.sessionStorage.setItem(PENDING_INVITE_KEY, token);
  } catch {
    // Storage may be unavailable (private mode); the invite page still works in-place.
  }
}

export function peekPendingInviteToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(PENDING_INVITE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingInviteToken(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function inviteRedirectPath(): string {
  const token = peekPendingInviteToken();
  if (!token) return "/";
  return `/invite?token=${encodeURIComponent(token)}`;
}
