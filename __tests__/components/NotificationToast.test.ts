/**
 * @vitest-env happy-dom
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";

const mockState = vi.hoisted(() => ({
  notifications: null as unknown,
  markRead: vi.fn(),
}));

const mockAction = vi.fn();
const mockMutation = vi.fn();

vi.mock("~/composables/useNotifications", async () => {
  const { ref: vueRef } = await import("vue");
  mockState.notifications = vueRef([]);
  return {
    useNotifications: () => ({
      notifications: { data: mockState.notifications },
      markRead: mockState.markRead,
    }),
  };
});

vi.mock("~/composables/useNotificationPreferences", () => ({
  useNotificationPreferences: () => ({
    preferences: { value: { batchWindowMs: 5000 } },
  }),
  isWithinQuietHours: () => false,
  isTypeEnabled: () => true,
}));

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({ action: mockAction }),
  useConvexMutation: () => ({ mutate: mockMutation }),
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    functions: {
      orgs: { acceptInvite: { _name: "orgs/acceptInvite" } },
      expenses: {
        approve: { _name: "expenses/approve" },
        reject: { _name: "expenses/reject" },
      },
    },
  },
}));

vi.mock("~~/convex/_generated/dataModel", () => ({
  Doc: {} as never,
}));

const NotificationToast = (await import("../../app/components/NotificationToast.vue")).default;

describe("NotificationToast.vue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (mockState.notifications as { value: unknown[] }).value = [];
    mockAction.mockResolvedValue({ orgId: "org_1" });
  });

  it("accepts invites through the public orgs.acceptInvite action", async () => {
    const wrapper = mount(NotificationToast, {
      global: { stubs: { Icon: true, Teleport: true, TransitionGroup: true } },
    });
    (mockState.notifications as { value: unknown[] }).value = [
      {
        _id: "notif_1",
        type: "invite_sent",
        title: "Invitation sent",
        body: "You sent an invitation",
        read: false,
        data: { inviteToken: "invite-token-123" },
      },
    ];
    await nextTick();
    await flushPromises();

    const acceptButton = wrapper.findAll("button").find((button) => button.text() === "Accept");
    expect(acceptButton?.exists()).toBe(true);
    acceptButton!.element.dispatchEvent(new Event("click", { bubbles: true, cancelable: true }));
    await flushPromises();

    expect(mockAction).toHaveBeenCalledWith(
      { _name: "orgs/acceptInvite" },
      { token: "invite-token-123" },
    );
    expect(mockMutation).not.toHaveBeenCalled();
    expect(mockState.markRead).toHaveBeenCalledWith("notif_1");
  });
});
