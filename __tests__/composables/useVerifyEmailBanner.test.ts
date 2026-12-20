import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ref } from "vue";

let mockEmailVerified = ref(false);
let mockSessionToken = ref<string | null>("session-token");
const mockAction = vi.fn().mockResolvedValue({ success: true });

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    emailVerified: mockEmailVerified,
    sessionToken: mockSessionToken,
  }),
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({ action: mockAction }),
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    authAuth: {
      sendVerificationCode: "sendVerificationCode",
    },
  },
}));

const { useVerifyEmailBanner } = await import("../../app/composables/useVerifyEmailBanner");

describe("useVerifyEmailBanner", () => {
  beforeEach(() => {
    mockEmailVerified = ref(false);
    mockSessionToken = ref("session-token");
    mockAction.mockReset().mockResolvedValue({ success: true });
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

    expect(mockAction).toHaveBeenCalledWith("sendVerificationCode", {
      sessionToken: "session-token",
    });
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
    mockAction.mockRejectedValueOnce(new Error("provider exploded"));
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

  it("does nothing when there is no session token", async () => {
    mockSessionToken = ref(null);
    const banner = useVerifyEmailBanner();

    await banner.handleResendCode();

    expect(mockAction).not.toHaveBeenCalled();
    expect(banner.resendingCode.value).toBe(false);
  });
});
