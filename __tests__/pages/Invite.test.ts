/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mount } from "@vue/test-utils";
import { ref } from "vue";

// Plain mutable query object; Invite.vue reads route.query.token synchronously.
const routeQuery = { token: "" };
(globalThis as unknown as { useRoute: () => { query: typeof routeQuery } }).useRoute = () => ({ query: routeQuery });

globalThis.navigateTo = vi.fn();

const mockAcceptInvite = vi.fn();
const mockAcceptTeamInvite = vi.fn();
const mockSendVerificationEmail = vi.fn().mockResolvedValue({ data: {}, error: null });
const authState = {
  isSignedIn: ref(true),
  userId: ref("user_1"),
  emailVerified: ref(true),
  user: ref({ email: "invitee@example.com" }),
};

vi.mock("~/composables/useOrgs", () => ({
  useOrgs: () => ({
    acceptInvite: mockAcceptInvite,
  }),
}));

vi.mock("~/composables/useTeams", () => ({
  useTeams: () => ({
    acceptTeamInvite: mockAcceptTeamInvite,
  }),
}));

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => authState,
}));

vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => ({ sendVerificationEmail: mockSendVerificationEmail }),
}));

vi.mock("~/composables/useSeedPreferences", () => ({
  useSeedPreferences: () => ({
    seedPreferencesForNewMembership: vi.fn().mockResolvedValue(undefined),
  }),
}));

vi.mock("~/components/AuthForm.vue", () => ({
  default: { template: "<div class=\"auth-form-stub\" />" },
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({
    query: vi.fn().mockResolvedValue(null),
    mutation: vi.fn().mockResolvedValue(undefined),
    action: vi.fn().mockResolvedValue(undefined),
  }),
  useConvexQuery: () => ({ data: { value: null }, isLoading: { value: false }, error: { value: null } }),
  useConvexMutation: () => ({ mutate: vi.fn().mockResolvedValue(undefined) }),
}));

const Invite = (await import("../../app/pages/invite.vue")).default;
const mountedWrappers: Array<{ unmount: () => void }> = [];
function mountInvite() {
  const wrapper = mount(Invite);
  mountedWrappers.push(wrapper);
  return wrapper;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 10));

describe("Invite.vue page", () => {
  afterEach(() => {
    while (mountedWrappers.length) mountedWrappers.pop()?.unmount();
  });

  beforeEach(() => {
    vi.resetAllMocks();
    globalThis.navigateTo.mockClear();
    mockAcceptInvite.mockReset();
    mockAcceptTeamInvite.mockReset();
    mockSendVerificationEmail.mockResolvedValue({ data: {}, error: null });
    authState.isSignedIn.value = true;
    authState.emailVerified.value = true;
    window.sessionStorage.clear();
    routeQuery.token = "";
  });

  it("shows invalid invitation error when no token", () => {
    const wrapper = mountInvite();
    expect(wrapper.find(".invite-error").exists()).toBe(true);
    expect(wrapper.text()).toContain("Invalid invitation");
    expect(wrapper.text()).toContain("No invitation token was provided");
  });

  it("shows loading state while accepting", async () => {
    routeQuery.token = "valid-token-123";
    mockAcceptInvite.mockImplementation(() => new Promise((resolve) => setTimeout(resolve, 100)));
    const wrapper = mountInvite();
    // Auto-accept sets loading synchronously on mount.
    expect(wrapper.find(".invite-loading").exists()).toBe(true);
    expect(wrapper.text()).toContain("Accepting invitation");
  });

  it("shows success state when invite accepted", async () => {
    routeQuery.token = "valid-token-123";
    mockAcceptInvite.mockResolvedValue({
      orgId: "org-doc-1",
      orgName: "Test Household",
      role: "member",
    });
    const wrapper = mountInvite();
    await tick();
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".invite-success").exists()).toBe(true);
    expect(wrapper.text()).toContain("Joined Test Household!");
    expect(wrapper.text()).toContain("tracking expenses together");
  });

  it("shows error state when accept fails", async () => {
    routeQuery.token = "valid-token-123";
    mockAcceptInvite.mockRejectedValue(new Error("Invalid invite token"));
    mockAcceptTeamInvite.mockRejectedValue(new Error("Invalid invite token"));
    const wrapper = mountInvite();
    await tick();
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".invite-error").exists()).toBe(true);
    expect(wrapper.text()).toContain("Invitation could not be accepted");
    expect(wrapper.text()).toContain("Invalid invite token");
  });

  it("shows error state when invite expired", async () => {
    routeQuery.token = "valid-token-123";
    mockAcceptInvite.mockRejectedValue(new Error("Invite has expired"));
    mockAcceptTeamInvite.mockRejectedValue(new Error("Invite has expired"));
    const wrapper = mountInvite();
    await tick();
    await wrapper.vm.$nextTick();
    expect(wrapper.find(".invite-error").exists()).toBe(true);
    expect(wrapper.text()).toContain("Invitation could not be accepted");
    expect(wrapper.text()).toContain("Invite has expired");
  });

  it("does not auto-accept and shows verification guidance for unverified invitees", async () => {
    routeQuery.token = "valid-token-123";
    authState.emailVerified.value = false;
    const wrapper = mountInvite();
    await tick();
    await wrapper.vm.$nextTick();
    expect(mockAcceptInvite).not.toHaveBeenCalled();
    expect(wrapper.text()).toContain("Verify your email to continue");
    expect(wrapper.text()).toContain("invitee@example.com");

    const resend = wrapper.find(".invite-btn");
    resend.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await tick();
    expect(mockSendVerificationEmail).toHaveBeenCalledWith({
      email: "invitee@example.com",
      callbackURL: expect.stringContaining("/verify-email"),
    });
  });

  it("shows sign-in form for signed-out visitors", async () => {
    routeQuery.token = "valid-token-123";
    authState.isSignedIn.value = false;
    const wrapper = mountInvite();
    await tick();
    await wrapper.vm.$nextTick();
    expect(mockAcceptInvite).not.toHaveBeenCalled();
    expect(wrapper.find(".auth-form-stub").exists()).toBe(true);
  });
});