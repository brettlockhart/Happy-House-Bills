import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  isRetryableResendStatus,
  logResendFailure,
  maskEmail,
  sanitizeResendMessage,
  sendResendEmail,
} from "../../convex/lib/resend";

const mockFetch = vi.fn();

const baseArgs = {
  to: "user@example.com",
  subject: "Test subject",
  html: "<p>Test</p>",
};

describe("convex/lib/resend", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("RESEND_API_KEY", "re_test_key");
    vi.stubEnv("RESEND_FROM_EMAIL", "noreply@tallyduo.com");
    vi.stubGlobal("fetch", mockFetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("sends email through Resend and returns the message id", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    });

    const result = await sendResendEmail(baseArgs);

    expect(result).toEqual({ ok: true, id: "email_123" });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.resend.com/emails",
      expect.objectContaining({
        method: "POST",
        headers: {
          Authorization: "Bearer re_test_key",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "noreply@tallyduo.com",
          to: "user@example.com",
          subject: "Test subject",
          html: "<p>Test</p>",
        }),
      }),
    );
  });

  it("honours a from override and custom headers", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    });

    await sendResendEmail({
      ...baseArgs,
      from: "TallyDuo <hello@tallyduo.com>",
      headers: { "List-Unsubscribe": "<https://app.tallyduo.com/settings/notifications>" },
    });

    const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
    expect(body.from).toBe("TallyDuo <hello@tallyduo.com>");
    expect(body.headers).toEqual({
      "List-Unsubscribe": "<https://app.tallyduo.com/settings/notifications>",
    });
  });

  it("uses a default from address when RESEND_FROM_EMAIL is unset", async () => {
    vi.stubEnv("RESEND_FROM_EMAIL", "");
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ id: "email_123" }),
    });

    await sendResendEmail(baseArgs);

    const body = JSON.parse(mockFetch.mock.calls[0]![1].body as string);
    expect(body.from).toBe("noreply@tallyduo.com");
  });

  it("returns a config error when RESEND_API_KEY is missing", async () => {
    vi.stubEnv("RESEND_API_KEY", "");

    const result = await sendResendEmail(baseArgs);

    expect(result).toEqual({
      ok: false,
      status: 0,
      name: "config_error",
      message: "RESEND_API_KEY not configured",
      retryable: false,
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403, 422])("does not retry a %i response", async (status) => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status,
      statusText: "Bad Request",
      json: async () => ({ name: "validation_error", message: "Invalid `to` field" }),
    });

    const result = await sendResendEmail(baseArgs);

    expect(result).toEqual({
      ok: false,
      status,
      name: "validation_error",
      message: "Invalid `to` field",
      retryable: false,
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("falls back to statusText when the error body is empty", async () => {
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
      json: async () => ({}),
    });

    const result = await sendResendEmail(baseArgs, { retryDelayMs: 0 });

    expect(result).toEqual({
      ok: false,
      status: 500,
      name: "resend_error",
      message: "Internal Server Error",
      retryable: true,
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it.each([429, 500, 503])("retries a %i response once and returns the retry result", async (status) => {
    mockFetch
      .mockResolvedValueOnce({
        ok: false,
        status,
        statusText: "Temporary failure",
        json: async () => ({ name: "temporary_error", message: "Try again" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ id: "email_retry_ok" }),
      });

    const result = await sendResendEmail(baseArgs, { retryDelayMs: 0 });

    expect(result).toEqual({ ok: true, id: "email_retry_ok" });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("retries a network error once and returns network_error", async () => {
    mockFetch.mockRejectedValue(new Error("socket hang up"));

    const result = await sendResendEmail(baseArgs, { retryDelayMs: 0 });

    expect(result).toEqual({
      ok: false,
      status: 0,
      name: "network_error",
      message: "socket hang up",
      retryable: true,
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("aborts a slow request and retries it as a timeout", async () => {
    mockFetch.mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          const signal = init?.signal;
          if (!signal) {
            reject(new Error("No AbortSignal provided"));
            return;
          }
          if (signal.aborted) {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            return;
          }
          signal.addEventListener("abort", () => {
            reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
          });
        }),
    );

    const result = await sendResendEmail(baseArgs, { retryDelayMs: 0, timeoutMs: 5 });

    expect(result).toEqual({
      ok: false,
      status: 0,
      name: "timeout_error",
      message: "Resend request timed out",
      retryable: true,
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("sanitizes email addresses from provider error messages", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      statusText: "Unprocessable Entity",
      json: async () => ({
        name: "validation_error",
        message: "Invalid recipient: alice@example.com",
      }),
    });

    const result = await sendResendEmail(baseArgs);

    expect(result).toMatchObject({
      ok: false,
      status: 422,
      message: "Invalid recipient: [redacted]",
    });
  });

  it("returns an empty id when the success body is not JSON", async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("not json");
      },
    });

    const result = await sendResendEmail(baseArgs);

    expect(result).toEqual({ ok: true, id: "" });
  });

  it("classifies retryable status codes", () => {
    expect(isRetryableResendStatus(429)).toBe(true);
    expect(isRetryableResendStatus(500)).toBe(true);
    expect(isRetryableResendStatus(503)).toBe(true);
    expect(isRetryableResendStatus(400)).toBe(false);
    expect(isRetryableResendStatus(401)).toBe(false);
    expect(isRetryableResendStatus(403)).toBe(false);
    expect(isRetryableResendStatus(422)).toBe(false);
  });

  it("masks recipient email addresses in logs", () => {
    expect(maskEmail("alice@example.com")).toBe("a***@example.com");
    expect(maskEmail("invalid")).toBe("***");
    expect(maskEmail("@example.com")).toBe("***");
  });

  it("redacts email addresses and truncates provider messages", () => {
    expect(sanitizeResendMessage("Invalid recipient: alice@example.com")).toBe(
      "Invalid recipient: [redacted]",
    );
    const longMessage = "x".repeat(250);
    const sanitized = sanitizeResendMessage(longMessage);
    expect(sanitized).toHaveLength(200);
    expect(sanitized.endsWith("...")).toBe(true);
  });

  it("logs structured failure details without secrets or the full recipient address", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    logResendFailure(
      "verification_email",
      {
        ok: false,
        status: 422,
        name: "validation_error",
        message: "Invalid recipient: alice@example.com",
        retryable: false,
      },
      { userId: "user_1", email: "alice@example.com" },
    );

    expect(errorSpy).toHaveBeenCalledWith("[email] Resend send failed", {
      flow: "verification_email",
      status: 422,
      name: "validation_error",
      message: "Invalid recipient: [redacted]",
      retryable: false,
      userId: "user_1",
      email: "a***@example.com",
    });
    const logged = JSON.stringify(errorSpy.mock.calls);
    expect(logged).not.toContain("re_test_key");
    expect(logged).not.toContain("alice@example.com");
    errorSpy.mockRestore();
  });
});
