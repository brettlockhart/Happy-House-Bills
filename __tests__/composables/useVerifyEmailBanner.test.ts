import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ref } from "vue";

let mockEmailVerified = ref(false);
let mockUserEmail = ref<string | null>("user@example.com");
const mockSendVerificationEmail = vi.fn().mockResolvedValue({ data: {}, error: null });

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    emailVerified: mockEmailVerified,
    user: ref({ email: mockUserEmail.value }),
  }),
}));

vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => ({ sendVerificationEmail: mockSendVerificationEmail }),
}));

const { useVerifyEmailBanner } = await import("../../app/composables/useVerifyEmailBanner");

describe("useVerifyEmailBanner", () => {
  beforeEach(() => {
    mockEmailVerified = ref(false);
    mockUserEmail = ref("user@example.com");
    mockSendVerificationEmail.mockReset().mockResolvedValue({ data: {}, error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows the banner only for unverified, non-dismissed users", () => {
    const banner = useVerifyEmailBanner();
    expect(banner.showVerifyNag.value).toBe(true);

    banner.dismiss();
    expect(banner.verifyDismissed.value).toBe(true);
    expect(banner.showVerifyNag.value).toBe(false);

    mockEmailVerified = ref(true);
    const verifiedBanner = useVerifyEmailBanner();
    expect(verifiedBanner.showVerifyNag.value).toBe(false);
  });

  it("resends the verification email and marks it as sent", async () => {
    const banner = useVerifyEmailBanner();

    await banner.handleResendCode();

    expect(mockSendVerificationEmail).toHaveBeenCalledWith(
      expect.objectContaining({ email: "user@example.com" }),
    );
    expect(banner.resendSent.value).toBe(true);
    expect(banner.resendingCode.value).toBe(false);
    expect(banner.resendError.value).toBeNull();
  });

  it("clears the sent state after three seconds", async () => {
    vi.useFakeTimers();
    const banner = useVerifyEmailBanner();

    await banner.handleResendCode();
    expect(banner.resendSent.value).toBe(true);

    vi.advanceTimersByTime(3001);
    expect(banner.resendSent.value).toBe(false);
  });

  it("shows a generic error and logs the failure when resend fails", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSendVerificationEmail.mockRejectedValueOnce(new Error("provider exploded"));
    const banner = useVerifyEmailBanner();

    await banner.handleResendCode();

    expect(banner.resendError.value).toBe(
      "Could not send verification email. Please try again.",
    );
    expect(banner.resendError.value).not.toContain("provider exploded");
    expect(errorSpy).toHaveBeenCalled();
    expect(banner.resendSent.value).toBe(false);
    expect(banner.resendingCode.value).toBe(false);
  });

  it("does nothing when there is no user email", async () => {
    mockUserEmail = ref(null);
    const banner = useVerifyEmailBanner();

    await banner.handleResendCode();

    expect(mockSendVerificationEmail).not.toHaveBeenCalled();
    expect(banner.resendingCode.value).toBe(false);
  });
});
