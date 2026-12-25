/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";

const route = { path: "/", query: {} as Record<string, string> };
(globalThis as unknown as { useRoute: () => typeof route }).useRoute = () => route;

const mockAuthClient = {
  signUp: { email: vi.fn() },
  signIn: { email: vi.fn() },
  requestPasswordReset: vi.fn(),
  sendVerificationEmail: vi.fn(),
  getSession: vi.fn(),
  twoFactor: {
    verifyTotp: vi.fn(),
    verifyBackupCode: vi.fn(),
  },
};

vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => mockAuthClient,
}));

const AuthForm = (await import("../../app/components/AuthForm.vue")).default;

function setInput(wrapper: ReturnType<typeof mount>, selector: string, value: string) {
  const input = wrapper.find(selector);
  (input.element as HTMLInputElement).value = value;
  input.element.dispatchEvent(new Event("input", { bubbles: true }));
}

function clickElement(element: Element) {
  element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
}

function submitForm(wrapper: ReturnType<typeof mount>) {
  wrapper.find("form").element.dispatchEvent(
    new Event("submit", { bubbles: true, cancelable: true }),
  );
}

describe("AuthForm flows", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.path = "/";
    route.query = {};
    window.sessionStorage.clear();
    mockAuthClient.sendVerificationEmail.mockResolvedValue({ data: {}, error: null });
    mockAuthClient.requestPasswordReset.mockResolvedValue({ data: {}, error: null });
  });

  it("signs up with Better Auth, shows verification guidance and emits authenticated", async () => {
    mockAuthClient.signUp.email.mockResolvedValue({
      data: { user: { id: "u1", email: "new@example.com", name: "New User", emailVerified: false } },
      error: null,
    });
    const wrapper = mount(AuthForm, { global: { stubs: { Icon: true } } });
    setInput(wrapper, 'input[autocomplete="email"]', "new@example.com");
    setInput(wrapper, 'input[autocomplete="current-password"]', "StrongPass1!");
    submitForm(wrapper);
    await flushPromises();

    expect(mockAuthClient.signUp.email).toHaveBeenCalledWith({
      email: "new@example.com",
      password: "StrongPass1!",
      name: "new",
    });
    expect(wrapper.text()).toContain("Check your email");
    expect(wrapper.text()).toContain("new@example.com");
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toMatchObject({
      email: "new@example.com",
      emailVerified: false,
    });
  });

  it("preserves an invite token through sign-up and verification resend", async () => {
    route.path = "/invite";
    route.query = { token: "invite-token-123" };
    mockAuthClient.signUp.email.mockResolvedValue({
      data: { user: { id: "u1", email: "invitee@example.com", name: "Invitee", emailVerified: false } },
      error: null,
    });
    const wrapper = mount(AuthForm, { global: { stubs: { Icon: true } } });
    setInput(wrapper, 'input[autocomplete="email"]', "invitee@example.com");
    setInput(wrapper, 'input[autocomplete="current-password"]', "StrongPass1!");
    submitForm(wrapper);
    await flushPromises();

    expect(window.sessionStorage.getItem("tallyduo:pending-invite-token")).toBe("invite-token-123");

    clickElement(wrapper.find(".auth-form__forgot").element);
    await flushPromises();
    expect(mockAuthClient.sendVerificationEmail).toHaveBeenCalledWith({
      email: "invitee@example.com",
      callbackURL: expect.stringContaining("/verify-email"),
    });
  });

  it("signs in and surfaces Better Auth errors", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({
      data: null,
      error: { message: "Invalid email or password" },
    });
    const wrapper = mount(AuthForm, { global: { stubs: { Icon: true } } });
    clickElement(wrapper.find(".auth-form__toggle-btn").element);
    setInput(wrapper, 'input[autocomplete="email"]', "user@example.com");
    setInput(wrapper, 'input[autocomplete="current-password"]', "WrongPass1!");
    submitForm(wrapper);
    await flushPromises();
    expect(wrapper.text()).toContain("Invalid email or password");
    expect(wrapper.text()).toContain("Welcome back");
  });

  it("handles a two-factor challenge during sign-in", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    });
    mockAuthClient.twoFactor.verifyTotp.mockResolvedValue({ data: {}, error: null });
    mockAuthClient.getSession.mockResolvedValue({
      data: {
        user: { id: "u1", email: "admin@example.com", name: "Admin", emailVerified: true },
        session: { token: "session-token" },
      },
      error: null,
    });
    const wrapper = mount(AuthForm, { global: { stubs: { Icon: true } } });
    clickElement(wrapper.find(".auth-form__toggle-btn").element);
    await nextTick();
    setInput(wrapper, 'input[autocomplete="email"]', "admin@example.com");
    setInput(wrapper, 'input[autocomplete="current-password"]', "StrongPass1!");
    submitForm(wrapper);
    await flushPromises();

    expect(mockAuthClient.signIn.email).toHaveBeenCalledTimes(1);
    expect(wrapper.emitted("authenticated")).toBeUndefined();
    expect(wrapper.text()).toContain("Two-factor authentication");

    const codeInput = wrapper.find("#auth-two-factor-code");
    (codeInput.element as HTMLInputElement).value = "123456";
    codeInput.element.dispatchEvent(new Event("input", { bubbles: true }));
    submitForm(wrapper);
    await flushPromises();

    expect(mockAuthClient.twoFactor.verifyTotp).toHaveBeenCalledWith({ code: "123456" });
    expect(wrapper.emitted("authenticated")?.[0]?.[0]).toMatchObject({
      userId: "u1",
      email: "admin@example.com",
      emailVerified: true,
      sessionToken: "session-token",
    });
  });

  it("can verify a backup code instead of a TOTP code", async () => {
    mockAuthClient.signIn.email.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    });
    mockAuthClient.twoFactor.verifyBackupCode.mockResolvedValue({ data: {}, error: null });
    mockAuthClient.getSession.mockResolvedValue({
      data: {
        user: { id: "u1", email: "admin@example.com", name: "Admin", emailVerified: true },
        session: { token: "session-token" },
      },
      error: null,
    });
    const wrapper = mount(AuthForm, { global: { stubs: { Icon: true } } });
    clickElement(wrapper.find(".auth-form__toggle-btn").element);
    await nextTick();
    setInput(wrapper, 'input[autocomplete="email"]', "admin@example.com");
    setInput(wrapper, 'input[autocomplete="current-password"]', "StrongPass1!");
    submitForm(wrapper);
    await flushPromises();
    const toggle = wrapper.findAll("button").find((button) => button.text().includes("Use a backup code"))!;
    clickElement(toggle.element);
    await nextTick();
    const codeInput = wrapper.find("#auth-two-factor-code");
    (codeInput.element as HTMLInputElement).value = "backup-code";
    codeInput.element.dispatchEvent(new Event("input", { bubbles: true }));
    submitForm(wrapper);
    await flushPromises();
    expect(mockAuthClient.twoFactor.verifyBackupCode).toHaveBeenCalledWith({ code: "backup-code" });
    expect(mockAuthClient.twoFactor.verifyTotp).not.toHaveBeenCalled();
  });

  it("requests a password reset link with redirect back to reset-password", async () => {
    const wrapper = mount(AuthForm, { global: { stubs: { Icon: true } } });
    clickElement(wrapper.find(".auth-form__toggle-btn").element);
    await nextTick();
    clickElement(wrapper.findAll("button").find((button) => button.text().includes("Forgot password"))!.element);
    await nextTick();
    setInput(wrapper, 'input[autocomplete="email"]', "user@example.com");
    clickElement(wrapper.findAll("button").find((button) => button.text().includes("Send Reset Link"))!.element);
    await flushPromises();

    expect(mockAuthClient.requestPasswordReset).toHaveBeenCalledWith({
      email: "user@example.com",
      redirectTo: expect.stringContaining("/reset-password"),
    });
    expect(wrapper.text()).toContain("Check your email");
  });
});
