import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createAuth, resolveTrustedOrigins } from "../../convex/betterAuth";

const fetchMock = vi.fn();

async function loadCreateAuth() {
  return { createAuth, resolveTrustedOrigins };
}

function authCtx() {
  return { runQuery: vi.fn(async () => null), runMutation: vi.fn(async () => null) };
}

describe("Better Auth configuration", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SITE_URL", "https://tallyduo.com");
    vi.stubEnv("BETTER_AUTH_SECRET", "a-production-grade-secret-value-at-least-32-chars");
    vi.stubEnv("CONVEX_SITE_URL", "https://marvelous-sparrow-497.convex.site");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("fails fast when required Better Auth env is missing", async () => {
    const { createAuth } = await loadCreateAuth();
    vi.stubEnv("SITE_URL", "");
    expect(() => createAuth(authCtx() as never)).toThrow("SITE_URL is not configured");

    vi.stubEnv("SITE_URL", "https://tallyduo.com");
    vi.stubEnv("BETTER_AUTH_SECRET", "");
    expect(() => createAuth(authCtx() as never)).toThrow("BETTER_AUTH_SECRET is not configured");

    vi.stubEnv("BETTER_AUTH_SECRET", "a-production-grade-secret-value-at-least-32-chars");
    vi.stubEnv("CONVEX_SITE_URL", "");
    expect(() => createAuth(authCtx() as never)).toThrow("CONVEX_SITE_URL is not configured");

    vi.stubEnv("CONVEX_SITE_URL", "http://evil.example.com");
    expect(() => createAuth(authCtx() as never)).toThrow("CONVEX_SITE_URL must use HTTPS");
    vi.stubEnv("CONVEX_SITE_URL", "https://marvelous-sparrow-497.convex.site");
    vi.stubEnv("SITE_URL", "http://evil.example.com");
    expect(() => createAuth(authCtx() as never)).toThrow("SITE_URL must use HTTPS");
  });

  it("enables email verification, uses the Convex site baseURL and omits localhost in production", async () => {
    const { createAuth, resolveTrustedOrigins } = await loadCreateAuth();
    const auth = createAuth(authCtx() as never) as {
      options: {
        baseURL: string;
        emailAndPassword: { enabled: boolean; requireEmailVerification: boolean };
        trustedOrigins: string[];
        plugins: unknown[];
      };
    };
    expect(auth.options.baseURL).toBe("https://marvelous-sparrow-497.convex.site");
    expect(auth.options.emailAndPassword.enabled).toBe(true);
    expect(auth.options.emailAndPassword.requireEmailVerification).toBe(true);
    expect(auth.options.trustedOrigins).toEqual(["https://tallyduo.com"]);
    expect(auth.options.plugins.length).toBeGreaterThanOrEqual(2);
    expect(auth.options.rateLimit).toMatchObject({
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-in/username": { window: 60, max: 5 },
        "/two-factor/verify-totp": { window: 60, max: 5 },
        "/two-factor/verify-backup-code": { window: 60, max: 5 },
      },
    });
    expect(auth.options.advanced?.ipAddress?.ipAddressHeaders).toEqual(["cf-connecting-ip"]);
    expect((auth.options.advanced?.ipAddress as { trustedProxies?: string[] } | undefined)?.trustedProxies?.length).toBeGreaterThan(10);
    expect(auth.options.disabledPaths).toContain("/is-username-available");
    expect(resolveTrustedOrigins("https://tallyduo.com")).toEqual(["https://tallyduo.com"]);
  });

  it("allows the localhost origin for local development only", async () => {
    vi.stubEnv("SITE_URL", "http://localhost:3000");
    const { createAuth, resolveTrustedOrigins } = await loadCreateAuth();
    expect(resolveTrustedOrigins("http://localhost:3000")).toEqual(["http://localhost:3000"]);
    expect(resolveTrustedOrigins("http://localhost:3001")).toEqual([
      "http://localhost:3001",
      "http://localhost:3000",
    ]);
    const auth = createAuth(authCtx() as never) as {
      options: { trustedOrigins: string[] };
    };
    expect(auth.options.trustedOrigins).toContain("http://localhost:3000");
  });

  it("HTML-escapes user names in verification and reset emails", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@tallyduo.com");
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { createAuth } = await loadCreateAuth();
    const auth = createAuth(authCtx() as never) as {
      options: {
        emailVerification: {
          sendVerificationEmail: (args: {
            user: { email: string; name: string };
            token: string;
          }) => Promise<void>;
        };
        emailAndPassword: {
          sendResetPassword: (args: {
            user: { email: string; name: string };
            token: string;
          }) => Promise<void>;
        };
      };
    };

    await auth.options.emailVerification.sendVerificationEmail({
      user: { email: "victim@example.com", name: "<script>alert(1)</script>" },
      token: "token/with+chars",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const verifyBody = JSON.parse(fetchMock.mock.calls[0][1].body as string) as { html: string };
    expect(verifyBody.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(verifyBody.html).not.toContain("<script>");
    expect(verifyBody.html).toContain(
      "https://tallyduo.com/verify-email?token=token%2Fwith%2Bchars",
    );

    await auth.options.emailAndPassword.sendResetPassword({
      user: { email: "victim@example.com", name: "A & B \"quoted\" 'single'" },
      token: "reset-token",
    });
    const resetBody = JSON.parse(fetchMock.mock.calls[1][1].body as string) as { html: string };
    expect(resetBody.html).toContain("A &amp; B &quot;quoted&quot; &#39;single&#39;");
    expect(resetBody.html).toContain("https://tallyduo.com/reset-password?token=reset-token");
  });
});
