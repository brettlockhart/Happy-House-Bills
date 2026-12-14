/**
 * @vitest-env happy-dom
 */
import { ref, onMounted } from "vue";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

(globalThis as unknown as { onMounted: typeof onMounted }).onMounted = onMounted;

const mockSessionToken = ref("admin-session-token");

const mockQuery = vi.fn();
const mockMutation = vi.fn();

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({
    query: mockQuery,
    mutation: mockMutation,
  }),
}));

vi.mock("~/composables/useAuth", () => ({
  useAuth: () => ({
    sessionToken: mockSessionToken,
  }),
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    admin: {
      listUsers: { _name: "admin/listUsers" },
      listSessions: { _name: "admin/listSessions" },
      getStats: { _name: "admin/getStats" },
      listSecurityEvents: { _name: "admin/listSecurityEvents" },
      getSecurityStats: { _name: "admin/getSecurityStats" },
      getOcrUsage: { _name: "admin/getOcrUsage" },
      getOcrAbuseAlerts: { _name: "admin/getOcrAbuseAlerts" },
      getAuthSettings: { _name: "admin/getAuthSettings" },
      listInvites: { _name: "admin/listInvites" },
      deleteUser: { _name: "admin/deleteUser" },
      deleteSession: { _name: "admin/deleteSession" },
      setUserEmailVerified: { _name: "admin/setUserEmailVerified" },
      setUserAdmin: { _name: "admin/setUserAdmin" },
      disableUser: { _name: "admin/disableUser" },
      reenableUser: { _name: "admin/reenableUser" },
      archiveUser: { _name: "admin/archiveUser" },
      purgeUser: { _name: "admin/purgeUser" },
      updateSubscriptionStatus: { _name: "admin/updateSubscriptionStatus" },
      updateAuthSettings: { _name: "admin/updateAuthSettings" },
      grantOcrIncrease: { _name: "admin/grantOcrIncrease" },
      cancelInvite: { _name: "admin/cancelInvite" },
      getSystemHealth: { _name: "admin/getSystemHealth" },
    },
  },
}));

vi.mock("~/components/ConfirmDialog.vue", () => ({
  default: {
    name: "ConfirmDialog",
    props: ["isOpen", "title", "message", "confirmLabel", "variant", "requireText"],
    emits: ["close", "confirm"],
    template: '<div v-if="isOpen" class="mock-confirm" role="alertdialog"><button class="mock-confirm-btn" @click="$emit(\'confirm\')">Confirm</button></div>',
  },
}));

function setupMockQuery(overrides?: {
  users?: unknown[];
  abuseAlerts?: unknown[];
  authSettings?: Record<string, unknown>;
}) {
  const users = overrides?.users ?? [
    { _id: "user_1", email: "alice@example.com", firstName: null, lastName: null, fullName: "Alice", emailVerified: true, has2FA: false, isAdmin: false, userStatus: "active", subscriptionStatus: "none", subscriptionEndsAt: null, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
    { _id: "user_2", email: "bob@example.com", firstName: null, lastName: null, fullName: "Bob", emailVerified: true, has2FA: true, isAdmin: true, userStatus: "active", subscriptionStatus: "active", subscriptionEndsAt: Date.now() + 86400000, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
  ];
  const authSettings = overrides?.authSettings ?? {
    minLength: 8,
    requireUppercase: true,
    requireLowercase: true,
    requireNumber: true,
    requireSymbol: false,
    minScore: 3,
    maxAttempts: 10,
    lockTimeMinutes: 15,
  };
  const abuseAlerts = overrides?.abuseAlerts ?? [];

  mockQuery.mockImplementation((fnRef: { _name: string }) => {
    switch (fnRef._name) {
      case "admin/listUsers": return Promise.resolve(users);
      case "admin/listSessions": return Promise.resolve([]);
      case "admin/getStats": return Promise.resolve({ totalUsers: 2, verifiedUsers: 2, usersWith2FA: 1, totalSessions: 1, activeSessions: 1, adminCount: 1 });
      case "admin/listSecurityEvents": return Promise.resolve([]);
      case "admin/getSecurityStats": return Promise.resolve({ totalEvents: 0, recentEvents: 0, resetRequests: 0, passwordChanges: 0, rateLimited: 0, blockedLocked: 0, blockedTooSoon: 0 });
      case "admin/getOcrUsage": return Promise.resolve({ usage: [], defaultLimit: 500, abuseThreshold: 400 });
      case "admin/getOcrAbuseAlerts": return Promise.resolve(abuseAlerts);
      case "admin/getAuthSettings": return Promise.resolve(authSettings);
      case "admin/listInvites": return Promise.resolve([]);
      case "admin/getSystemHealth": return Promise.resolve({
        status: "healthy",
        timestamp: Date.now(),
        metrics: { totalUsers: 5, activeUsers: 4, activeSessions: 2, expenseCount: 100, totalStorageBytes: 5368709120, indexAccessible: true },
        benchmark: { elapsedMs: 12, avgTimePerRecord: 0.12, recordCount: 100 },
      });
      default: return Promise.resolve([]);
    }
  });
  mockMutation.mockResolvedValue({ success: true });
}

async function mountAdmin() {
  const Admin = (await import("../../app/pages/internal/admin.vue")).default;
  const wrapper = mount(Admin, {
    attachTo: document.body,
    global: {
      stubs: {
        NuxtLink: { template: '<a><slot /></a>' },
        Teleport: { template: '<div><slot /></div>' },
      },
    },
  });
  await flushPromises();
  return wrapper;
}

async function switchTab(wrapper: Awaited<ReturnType<typeof mountAdmin>>, tabLabel: string) {
  const tabBtns = wrapper.findAll(".admin-tabs__btn");
  const tabBtn = tabBtns.find((b: { text: () => string }) => b.text().trim() === tabLabel);
  if (tabBtn) {
    (tabBtn as { element: { click: () => void } }).element.click();
    await flushPromises();
  }
}

describe("admin.vue — page rendering", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("renders the Users table with user rows", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).toContain("bob@example.com");
  });

  it("renders a Subscription button for each user", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const subButtons = wrapper.findAll('button[aria-label*="Edit subscription"]');
    expect(subButtons.length).toBe(2);
  });

  it("renders a Delete button for each active user", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const deleteButtons = wrapper.findAll('button[aria-label*="Delete user"]');
    expect(deleteButtons.length).toBe(2);
  });
});

describe("admin.vue — subscription dialog (2.20)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("opens a dialog with role=dialog when Subscription is clicked", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const subButtons = wrapper.findAll('button[aria-label*="Edit subscription"]');
    expect(subButtons.length).toBe(2);
    subButtons[1].element.click();
    await flushPromises();
    await wrapper.vm.$nextTick();
    const dialog = wrapper.find('[role="dialog"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.attributes("aria-label")).toBe("Edit subscription status");
  });

  it("calls api.admin.updateSubscriptionStatus on Save", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const subButtons = wrapper.findAll('button[aria-label*="Edit subscription"]');
    subButtons[1].element.click();
    await flushPromises();
    await wrapper.vm.$nextTick();
    const saveBtn = wrapper.find('button[aria-label="Save subscription status"]');
    expect(saveBtn.exists()).toBe(true);
    saveBtn.element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/updateSubscriptionStatus" },
      expect.objectContaining({
        subscriptionStatus: "active",
        sessionToken: "admin-session-token",
      }),
    );
  });
});

describe("admin.vue — auth settings form (2.19)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("renders the Auth Settings section with loaded form values", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Settings");
    expect(wrapper.text()).toContain("Auth Settings");
    const numberInputs = wrapper.findAll('input[type="number"]');
    expect(numberInputs.length).toBeGreaterThanOrEqual(4);
  });

  it("calls api.admin.updateAuthSettings on Save", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Settings");
    const saveBtn = wrapper.find('button[aria-label="Save auth settings"]');
    expect(saveBtn.exists()).toBe(true);
    saveBtn.element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/updateAuthSettings" },
      expect.objectContaining({
        minLength: 8,
        minScore: 3,
        maxAttempts: 10,
        lockTimeMinutes: 15,
        sessionToken: "admin-session-token",
      }),
    );
  });
});

describe("admin.vue — delete user (2.9)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("Delete button opens ConfirmDialog and confirm calls api.admin.deleteUser", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const deleteBtn = wrapper.find('button[aria-label*="Delete user alice@example.com"]');
    expect(deleteBtn.exists()).toBe(true);
    deleteBtn.element.click();
    await flushPromises();
    const confirmDialog = wrapper.find(".mock-confirm");
    expect(confirmDialog.exists()).toBe(true);
    confirmDialog.find(".mock-confirm-btn").element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/deleteUser" },
      expect.objectContaining({
        sessionToken: "admin-session-token",
      }),
    );
  });
});

describe("admin.vue — OCR abuse alerts (2.16)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
  });

  it("renders the OCR Abuse Alerts section when alerts exist", async () => {
    setupMockQuery({
      abuseAlerts: [
        { userId: "user_1", scans: 500 },
        { userId: "user_2", scans: 450 },
      ],
    });
    const wrapper = await mountAdmin();
    expect(wrapper.text()).toContain("OCR Abuse Alerts");
  });

  it("does not render the OCR Abuse Alerts section when no alerts", async () => {
    setupMockQuery({ abuseAlerts: [] });
    const wrapper = await mountAdmin();
    expect(wrapper.text()).not.toContain("OCR Abuse Alerts");
  });
});

describe("admin.vue — System Health (5.5)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
  });

  it("renders the System Health section with healthy badge", async () => {
    setupMockQuery();
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "System Health");
    expect(wrapper.find(".admin-system-health").exists()).toBe(true);
    expect(wrapper.find(".admin-health-badge--healthy").exists()).toBe(true);
    expect(wrapper.text()).toContain("5");
  });

  it("renders storage metric with formatted value", async () => {
    setupMockQuery();
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "System Health");
    expect(wrapper.text()).toContain("5.0 GB");
  });

  it("renders benchmark section with timing", async () => {
    setupMockQuery();
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "System Health");
    expect(wrapper.find(".admin-health-benchmark").exists()).toBe(true);
    expect(wrapper.text()).toContain("12 ms");
  });
});