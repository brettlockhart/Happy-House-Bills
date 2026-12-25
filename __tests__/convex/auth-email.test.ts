import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  action: (config: { handler: (ctx: unknown, args: unknown) => Promise<unknown> }) => ({
    ...config,
    handler: config.handler.bind(config),
  }),
}));

vi.mock("../../convex/_generated/api", () => ({
  internal: {
    authQueries: {
      findByEmail: "internal.authQueries.findByEmail",
      getUserById: "internal.authQueries.getUserById",
      findSession: "internal.authQueries.findSession",
      checkAccountLock: "internal.authQueries.checkAccountLock",
      countRecentExportCodes: "internal.authQueries.countRecentExportCodes",
    },
    authMutations: {
      createUser: "internal.authMutations.createUser",
      createSession: "internal.authMutations.createSession",
      createEmailToken: "internal.authMutations.createEmailToken",
      checkResetRateLimit: "internal.authMutations.checkResetRateLimit",
      logSecurityEvent: "internal.authMutations.logSecurityEvent",
      createPasswordReset: "internal.authMutations.createPasswordReset",
      verifyPasswordResetToken: "internal.authMutations.verifyPasswordResetToken",
      updateUserPassword: "internal.authMutations.updateUserPassword",
      invalidateAllSessions: "internal.authMutations.invalidateAllSessions",
      createExportCode: "internal.authMutations.createExportCode",
    },
  },
  api: {
    functions: {
      expenses: { list: "api.functions.expenses.list" },
      settlements: { list: "api.functions.settlements.list" },
    },
  },
}));

vi.mock("convex/values", () => ({
  v: {
    string: () => ({ _isValidator: true }),
    optional: () => ({ _isValidator: true }),
  },
}));

const mockFetch = vi.fn();

interface MockUser {
  _id: string;
  email: string;
  emailVerified: boolean;
  createdAt?: number;
  firstName?: string | null;
  lastName?: string | null;
  fullName?: string | null;
}

function makeUser(overrides: Partial<MockUser> = {}): MockUser {
  return {
    _id: "user_1",
    email: "user@example.com",
    emailVerified: false,
    createdAt: Date.now() - 2 * 60 * 60 * 1000,
    ...overrides,
  };
}

function createMockCtx(options: {
  user?: MockUser;
  findByEmail?: MockUser | null;
  session?: { _id: string; userId: string; token: string; expiresAt: number } | null;
  resetRateLimit?: { allowed: boolean };
  accountLock?: { locked: boolean };
} = {}) {
  const user = options.user ?? makeUser();
  const findByEmail = options.findByEmail !== undefined ? options.findByEmail : user;
  const session = options.session ?? {
    _id: "sess_1",
    userId: user._id,
    token: "valid_token",
    expiresAt: Date.now() + 60 * 60 * 1000,
  };
  const resetRateLimit = options.resetRateLimit ?? { allowed: true };
  const accountLock = options.accountLock ?? { locked: false };

  return {
    auth: { getUserIdentity: async () => ({ subject: user._id }) },
    runQuery: vi.fn(async (ref: string) => {
      if (ref === "internal.authQueries.findByEmail") return findByEmail;
      if (ref === "internal.authQueries.getUserById") return user;
      if (ref === "internal.authQueries.findSession") return session;
      if (ref === "internal.authQueries.checkAccountLock") return accountLock;
      if (ref === "internal.authQueries.countRecentExportCodes") return 0;
      return null;
    }),
    runMutation: vi.fn(async (ref: string) => {
      if (ref === "internal.authMutations.createUser") return "user_1";
      if (ref === "internal.authMutations.createSession") return "sess_1";
      if (ref === "internal.authMutations.createEmailToken") return "token_1";
      if (ref === "internal.authMutations.checkResetRateLimit") return resetRateLimit;
      if (ref === "internal.authMutations.verifyPasswordResetToken") return "user_1";
      return undefined;
    }),
  };
}

function successResponse() {
  return {
    ok: true,
    status: 200,
    json: async () => ({ id: "email_123" }),
  };
}

function errorResponse(
  status = 422,
  name = "validation_error",
  message = "Invalid `to` field",
) {
  return {
    ok: false,
    status,
    statusText: "Unprocessable Entity",
    json: async () => ({ name, message }),
  };
}

let errorSpy: ReturnType<typeof vi.spyOn>;

describe("auth email Resend handling", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@tallyduo.com");
    vi.stubEnv("PUBLIC_URL", "https://tallyduo.com");
    vi.stubGlobal("fetch", mockFetch);
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("signUp sends a verification email with a token link", async () => {
    mockFetch.mockResolvedValueOnce(successResponse());
    const user = makeUser({ email: "new@example.com" });
    const ctx = createMockCtx({ user, findByEmail: null });
    const { signUp } = await import("../../convex/authAuth");

    const result = await signUp.handler(ctx as never, {
      email: "New@Example.com",
      password: "StrongPass1!",
      firstName: "New",
      lastName: "User",
    });

    expect(result.userId).toBe("user_1");
    expect(result.email).toBe("new@example.com");
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
    expect(body.from).toBe("noreply@tallyduo.com");
    expect(body.to).toBe("new@example.com");
    expect(body.subject).toBe("Verify your TallyDuo email");
    expect(body.html).toContain("verify-email?token=");
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("signUp still succeeds and logs when Resend rejects the verification email", async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(422));
    const user = makeUser({ email: "new@example.com" });
    const ctx = createMockCtx({ user, findByEmail: null });
    const { signUp } = await import("../../convex/authAuth");

    const result = await signUp.handler(ctx as never, {
      email: "new@example.com",
      password: "StrongPass1!",
    });

    expect(result.userId).toBe("user_1");
    expect(errorSpy).toHaveBeenCalledWith(
      "[email] Resend send failed",
      expect.objectContaining({
        flow: "verification_email",
        status: 422,
        name: "validation_error",
        message: "Invalid `to` field",
        retryable: false,
        userId: "user_1",
        email: "n***@example.com",
      }),
    );
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain("re_test_key");
    expect(logged).not.toContain("new@example.com");
  });

  it("sendVerificationCode sends a fresh verification email", async () => {
    mockFetch.mockResolvedValueOnce(successResponse());
    const ctx = createMockCtx();
    const { sendVerificationCode } = await import("../../convex/authAuth");

    const result = await sendVerificationCode.handler(ctx as never, {
      sessionToken: "valid_token",
    });

    expect(result).toEqual({ success: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
    expect(body.subject).toBe("Verify your TallyDuo email");
    expect(body.to).toBe("user@example.com");
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("sendVerificationCode throws a generic error when Resend rejects the email", async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(422));
    const ctx = createMockCtx();
    const { sendVerificationCode } = await import("../../convex/authAuth");

    await expect(
      sendVerificationCode.handler(ctx as never, { sessionToken: "valid_token" }),
    ).rejects.toThrow("Could not send verification email. Please try again.");
    expect(errorSpy).toHaveBeenCalledWith(
      "[email] Resend send failed",
      expect.objectContaining({
        flow: "verification_email",
        status: 422,
      }),
    );
  });

  it("requestPasswordReset sends the reset link", async () => {
    mockFetch.mockResolvedValueOnce(successResponse());
    const user = makeUser();
    const ctx = createMockCtx({ user, findByEmail: user });
    const { requestPasswordReset } = await import("../../convex/authAuth");

    const result = await requestPasswordReset.handler(ctx as never, {
      email: "User@Example.com",
    });

    expect(result).toEqual({ success: true });
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
    expect(body.to).toBe("user@example.com");
    expect(body.subject).toBe("Reset your TallyDuo password");
    expect(body.html).toContain("/reset-password?token=");
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("requestPasswordReset still returns success and logs when Resend fails", async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(422));
    const user = makeUser();
    const ctx = createMockCtx({ user, findByEmail: user });
    const { requestPasswordReset } = await import("../../convex/authAuth");

    const result = await requestPasswordReset.handler(ctx as never, {
      email: "user@example.com",
    });

    expect(result).toEqual({ success: true });
    expect(errorSpy).toHaveBeenCalledWith(
      "[email] Resend send failed",
      expect.objectContaining({
        flow: "password_reset_email",
        status: 422,
        email: "u***@example.com",
      }),
    );
  });

  it("resetPassword sends the password-changed notification", async () => {
    mockFetch.mockResolvedValueOnce(successResponse());
    const ctx = createMockCtx();
    const { resetPassword } = await import("../../convex/authAuth");

    const result = await resetPassword.handler(ctx as never, {
      token: "reset_token",
      newPassword: "NewPassword1!",
    });

    expect(result.userId).toBe("user_1");
    expect(result.sessionToken).toBeTruthy();
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
    expect(body.to).toBe("user@example.com");
    expect(body.subject).toBe("Your TallyDuo password was changed");
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("resetPassword still completes and logs when the notification fails", async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(422));
    const ctx = createMockCtx();
    const { resetPassword } = await import("../../convex/authAuth");

    const result = await resetPassword.handler(ctx as never, {
      token: "reset_token",
      newPassword: "NewPassword1!",
    });

    expect(result.userId).toBe("user_1");
    expect(errorSpy).toHaveBeenCalledWith(
      "[email] Resend send failed",
      expect.objectContaining({
        flow: "password_changed_email",
        status: 422,
        email: "u***@example.com",
      }),
    );
  });

  it("requestExportCode logs and throws a generic error when Resend fails", async () => {
    mockFetch.mockResolvedValueOnce(errorResponse(422));
    const ctx = createMockCtx({ user: makeUser({ emailVerified: true }) });
    const { requestExportCode } = await import("../../convex/authAuth");

    await expect(
      requestExportCode.handler(ctx as never, {}),
    ).rejects.toThrow("Could not send export verification code. Please try again.");
    expect(errorSpy).toHaveBeenCalledWith(
      "[email] Resend send failed",
      expect.objectContaining({
        flow: "export_verification_code",
        status: 422,
        email: "u***@example.com",
      }),
    );
  });
});
