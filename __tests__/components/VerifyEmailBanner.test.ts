/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import { ref } from "vue";

let mockEmailVerified = ref(false);
const mockSendVerificationEmail = vi.fn().mockResolvedValue({ data: {}, error: null });

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    emailVerified: mockEmailVerified,
    user: ref({ email: "user@example.com" }),
  }),
}));

vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => ({ sendVerificationEmail: mockSendVerificationEmail }),
}));

const VerifyEmailBanner = (await import("../../app/components/VerifyEmailBanner.vue")).default;

describe("VerifyEmailBanner.vue", () => {
  beforeEach(() => {
    mockEmailVerified = ref(false);
    mockSendVerificationEmail.mockClear();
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
