/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { ref } from "vue";

let mockEmailVerified = ref(false);
let mockSessionToken = ref("session-token");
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

const VerifyEmailBanner = (await import("../../app/components/VerifyEmailBanner.vue")).default;

describe("VerifyEmailBanner.vue", () => {
  beforeEach(() => {
    mockEmailVerified = ref(false);
    mockSessionToken = ref("session-token");
    mockAction.mockClear();
  });

  it("shows the verification banner for unverified users", () => {
    const wrapper = mount(VerifyEmailBanner, {
      global: { stubs: { Icon: true } },
    });

    expect(wrapper.text()).toContain("Please verify your email to secure your account.");
    expect(wrapper.find("button").text()).toBe("Send verification email");
  });

  it("hides the banner for verified users", () => {
    mockEmailVerified.value = true;
    const wrapper = mount(VerifyEmailBanner, {
      global: { stubs: { Icon: true } },
    });

    expect(wrapper.find(".verify-nag").exists()).toBe(false);
  });
});
