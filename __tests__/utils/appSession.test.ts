import { describe, it, expect, vi } from "vitest";
import {
  configureConvexAuthClient,
  mapBetterAuthSession,
  performSignOut,
  shouldCheckOnboarding,
  shouldGateForVerification,
} from "../../app/utils/appSession";

describe("app session mapping", () => {
  it("maps Better Auth session payloads including verification state", () => {
    expect(
      mapBetterAuthSession({
        user: { id: "u1", email: "a@example.com", name: "Ada", emailVerified: true },
        session: { token: "sess-token" },
      }),
    ).toEqual({
      userId: "u1",
      email: "a@example.com",
      fullName: "Ada",
      emailVerified: true,
      twoFactorEnabled: false,
      sessionToken: "sess-token",
    });
  });

  it("returns null when user or session is missing", () => {
    expect(mapBetterAuthSession(null)).toBeNull();
    expect(mapBetterAuthSession({ user: { id: "u1", email: "a@example.com" } })).toBeNull();
    expect(mapBetterAuthSession({ session: { token: "x" } })).toBeNull();
  });

  it("treats missing emailVerified as false", () => {
    const mapped = mapBetterAuthSession({
      user: { id: "u1", email: "a@example.com" },
      session: { token: "t" },
    });
    expect(mapped?.emailVerified).toBe(false);
    expect(mapped?.twoFactorEnabled).toBe(false);
    expect(mapped?.fullName).toBeNull();
  });
});

describe("app auth/convex wiring", () => {
  it("clears convex auth when there is no session or email is unverified", () => {
    const client = { setAuth: vi.fn(), clearAuth: vi.fn() };
    configureConvexAuthClient({
      session: null,
      client,
      getToken: vi.fn(),
    });
    expect(client.clearAuth).toHaveBeenCalledTimes(1);
    expect(client.setAuth).not.toHaveBeenCalled();

    configureConvexAuthClient({
      session: {
        userId: "u1",
        email: "a@example.com",
        fullName: null,
        emailVerified: false,
        twoFactorEnabled: false,
        sessionToken: "t",
      },
      client,
      getToken: vi.fn(),
    });
    expect(client.clearAuth).toHaveBeenCalledTimes(2);
    expect(client.setAuth).not.toHaveBeenCalled();
  });

  it("sets the convex auth token callback for verified sessions", async () => {
    const client = { setAuth: vi.fn(), clearAuth: vi.fn() };
    configureConvexAuthClient({
      session: {
        userId: "u1",
        email: "a@example.com",
        fullName: "Ada",
        emailVerified: true,
        twoFactorEnabled: true,
        sessionToken: "t",
      },
      client,
      getToken: async () => "convex-jwt",
    });
    expect(client.clearAuth).not.toHaveBeenCalled();
    expect(client.setAuth).toHaveBeenCalledTimes(1);
    const tokenFn = client.setAuth.mock.calls[0][0] as () => Promise<string | null>;
    await expect(tokenFn()).resolves.toBe("convex-jwt");
  });

  it("signs out, clears convex auth and refetches even if signOut rejects", async () => {
    const authClient = { signOut: vi.fn().mockRejectedValue(new Error("network")) };
    const client = { clearAuth: vi.fn() };
    const refetch = vi.fn();
    await performSignOut({ authClient, client, refetch });
    expect(authClient.signOut).toHaveBeenCalledTimes(1);
    expect(client.clearAuth).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});

describe("app onboarding and verification gates", () => {
  it("skips onboarding redirects on public invite and verification paths", () => {
    expect(shouldCheckOnboarding("/onboard")).toBe(false);
    expect(shouldCheckOnboarding("/reset-password")).toBe(false);
    expect(shouldCheckOnboarding("/invite")).toBe(false);
    expect(shouldCheckOnboarding("/verify-email")).toBe(false);
    expect(shouldCheckOnboarding("/int/aa")).toBe(false);
    expect(shouldCheckOnboarding("/")).toBe(true);
    expect(shouldCheckOnboarding("/dashboard")).toBe(true);
  });

  it("gates unverified sessions except on invite/verify/reset pages", () => {
    const unverified = {
      userId: "u1",
      email: "a@example.com",
      fullName: null,
      emailVerified: false,
      twoFactorEnabled: false,
      sessionToken: "t",
    };
    expect(shouldGateForVerification(unverified, "/")).toBe(true);
    expect(shouldGateForVerification(unverified, "/settings")).toBe(true);
    expect(shouldGateForVerification(unverified, "/invite")).toBe(false);
    expect(shouldGateForVerification(unverified, "/verify-email")).toBe(false);
    expect(shouldGateForVerification(unverified, "/reset-password")).toBe(false);
    expect(
      shouldGateForVerification({ ...unverified, emailVerified: true }, "/"),
    ).toBe(false);
    expect(shouldGateForVerification(null, "/")).toBe(false);
  });
});
