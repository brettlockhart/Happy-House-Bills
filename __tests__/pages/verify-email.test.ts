/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { onMounted } from "vue";
import { mount, flushPromises } from "@vue/test-utils";

(globalThis as unknown as { onMounted: typeof onMounted }).onMounted = onMounted;

const mockVerifyEmail = vi.fn();
const mockSendVerificationEmail = vi.fn();

vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => ({
    verifyEmail: mockVerifyEmail,
    sendVerificationEmail: mockSendVerificationEmail,
  }),
}));

const VerifyEmail = (await import("../../app/pages/verify-email.vue")).default;

function setLocation(href: string) {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { href, origin: "https://tallyduo.com" },
  });
}

describe("verify-email page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    mockVerifyEmail.mockResolvedValue({ data: { user: { emailVerified: true } }, error: null });
    mockSendVerificationEmail.mockResolvedValue({ data: {}, error: null });
  });

  it("verifies the token and redirects back to a pending invitation", async () => {
    window.sessionStorage.setItem("tallyduo:pending-invite-token", "invite-abc");
    setLocation("https://tallyduo.com/verify-email?token=verify-token");
    const wrapper = mount(VerifyEmail, { global: { stubs: { Icon: true } } });
    await flushPromises();

    expect(mockVerifyEmail).toHaveBeenCalledWith({ query: { token: "verify-token" } });
    expect(wrapper.text()).toContain("Email Verified!");
    expect(wrapper.text()).toContain("invitation will open next");
    const link = wrapper.find('a[href="/invite?token=invite-abc"]');
    expect(link.exists()).toBe(true);
  });

  it("redirects to TallyDuo when there is no pending invitation", async () => {
    setLocation("https://tallyduo.com/verify-email?token=verify-token");
    const wrapper = mount(VerifyEmail, { global: { stubs: { Icon: true } } });
    await flushPromises();
    expect(wrapper.find('a[href="/"]').exists()).toBe(true);
  });

  it("shows expired guidance and supports resending the verification link", async () => {
    setLocation("https://tallyduo.com/verify-email?token=old-token");
    mockVerifyEmail.mockResolvedValue({ data: null, error: { message: "Token expired" } });
    const wrapper = mount(VerifyEmail, { global: { stubs: { Icon: true } } });
    await flushPromises();

    expect(wrapper.text()).toContain("Link Expired");
    const input = wrapper.find("#verify-resend-email");
    (input.element as HTMLInputElement).value = "user@example.com";
    input.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(mockSendVerificationEmail).toHaveBeenCalledWith({
      email: "user@example.com",
      callbackURL: "https://tallyduo.com/verify-email",
    });
    expect(wrapper.text()).toContain("A new verification link has been sent");
  });

  it("shows an error when the token is missing", async () => {
    setLocation("https://tallyduo.com/verify-email");
    const wrapper = mount(VerifyEmail, { global: { stubs: { Icon: true } } });
    await flushPromises();
    expect(mockVerifyEmail).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Verification Failed");
  });
});
