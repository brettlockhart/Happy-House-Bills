/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { onMounted } from "vue";
import { mount, flushPromises } from "@vue/test-utils";

(globalThis as unknown as { onMounted: typeof onMounted }).onMounted = onMounted;

const mockResetPassword = vi.fn();
vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => ({ resetPassword: mockResetPassword }),
}));

const ResetPassword = (await import("../../app/pages/reset-password.vue")).default;

function setLocation(href: string) {
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { href, origin: "https://tallyduo.com" },
  });
}

describe("reset-password page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResetPassword.mockResolvedValue({ data: { status: true }, error: null });
  });

  it("reads the reset token from the URL and resets the password via Better Auth", async () => {
    setLocation("https://tallyduo.com/reset-password?token=reset-token");
    const wrapper = mount(ResetPassword, { global: { stubs: { Icon: true } } });
    await flushPromises();
    const input = wrapper.find("#reset-password");
    (input.element as HTMLInputElement).value = "NewStrongPass1!";
    input.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();

    expect(mockResetPassword).toHaveBeenCalledWith({
      token: "reset-token",
      newPassword: "NewStrongPass1!",
    });
    expect(wrapper.text()).toContain("Password Reset!");
  });

  it("shows an error when no token is present", async () => {
    setLocation("https://tallyduo.com/reset-password");
    const wrapper = mount(ResetPassword, { global: { stubs: { Icon: true } } });
    await flushPromises();
    expect(wrapper.text()).toContain("No reset token found");
  });

  it("maps expired reset token errors to clear guidance", async () => {
    setLocation("https://tallyduo.com/reset-password?token=old-token");
    mockResetPassword.mockResolvedValue({
      data: null,
      error: { message: "Token has expired" },
    });
    const wrapper = mount(ResetPassword, { global: { stubs: { Icon: true } } });
    await flushPromises();
    const input = wrapper.find("#reset-password");
    (input.element as HTMLInputElement).value = "NewStrongPass1!";
    input.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(wrapper.text()).toContain("expired or was already used");
  });
});
