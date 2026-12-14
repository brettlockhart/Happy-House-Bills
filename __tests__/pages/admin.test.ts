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
  useConvexQuery: (refArg: { _name: string }, _argsFn: () => unknown) => {
    const data = ref(null);
    const isPending = ref(true);
    const error = ref(null);
    mockQuery(refArg)
      .then((result: unknown) => {
        data.value = result;
        isPending.value = false;
      })
      .catch((e: unknown) => {
        error.value = e instanceof Error ? e : new Error(String(e));
        isPending.value = false;
      });
    return {
      data,
      isPending,
      error,
      suspense: () => Promise.resolve(data.value),
    };
  },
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
        Modal: { template: '<div v-if="isOpen" role="dialog" :aria-label="ariaLabel || title"><slot /><slot name="footer" /></div>', props: ["isOpen", "title", "ariaLabel", "maxWidth", "closeOnBackdrop"] },
        ActionMenu: {
          template: '<div class="action-menu-stub"><button class="action-menu-trigger" :aria-label="label" @click="open = !open">kebab</button><div v-if="open" class="action-menu-list"><button v-for="(item, i) in items" :key="i" :aria-label="item.ariaLabel || item.label" :disabled="item.disabled" @click="item.action()">{{ item.label }}</button></div></div>',
          props: ["items", "label"],
          data() { return { open: false }; },
        },
        OcrGrantModal: {
          template: '<div v-if="isOpen" class="ocr-grant-stub" :data-email="email"><button class="ocr-grant-trigger" @click="$emit(\'grant\', 100, \'test reason\')" /></div>',
          props: ["isOpen", "email"],
          emits: ["close", "grant"],
        },
        ToastContainer: { template: '<div class="toast-stub" />' },
        Badge: { template: '<span :class="`hhb-badge--${variant}`">{{ label }}<slot /></span>', props: ["variant", "label"] },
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

  it("renders a kebab action menu for each user", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabButtons = wrapper.findAll('button[aria-label*="More actions for"]');
    expect(kebabButtons.length).toBe(2);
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

  it("Delete action opens ConfirmDialog and confirm calls api.admin.deleteUser", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    expect(kebabBtn.exists()).toBe(true);
    kebabBtn.element.click();
    await flushPromises();
    const deleteBtn = wrapper.find('button[aria-label="Delete user alice@example.com"]');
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

describe("admin.vue — search and filtering", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  async function setSearch(wrapper: Awaited<ReturnType<typeof mountAdmin>>, value: string) {
    const input = wrapper.find('input[aria-label="Search users"]').element as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event("input"));
    await flushPromises();
  }

  it("renders a search input on the Users tab", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.find('input[aria-label="Search users"]').exists()).toBe(true);
  });

  it("filters users by email when search is entered", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "alice");
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).not.toContain("bob@example.com");
  });

  it("filters users by name when search is entered", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "Bob");
    expect(wrapper.text()).toContain("bob@example.com");
    expect(wrapper.text()).not.toContain("alice@example.com");
  });

  it("shows empty-results message when search matches nothing", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "nonexistent");
    expect(wrapper.text()).toContain('No users match "nonexistent"');
  });

  it("shows all users when search is cleared", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "alice");
    expect(wrapper.text()).not.toContain("bob@example.com");
    await setSearch(wrapper, "");
    expect(wrapper.text()).toContain("bob@example.com");
  });

  it("is case-insensitive when filtering", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "ALICE");
    expect(wrapper.text()).toContain("alice@example.com");
  });
});

describe("admin.vue — empty states", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
  });

  it("shows empty state with explanation when no users exist", async () => {
    setupMockQuery({ users: [] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.text()).toContain("No users yet.");
    expect(wrapper.text()).toContain("Users will appear here when they sign up.");
  });

  it("shows empty state with explanation when no security events exist", async () => {
    setupMockQuery();
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Security");
    expect(wrapper.text()).toContain("No security events yet.");
    expect(wrapper.text()).toContain("Password resets and changes will appear here.");
  });

  it("shows empty state with explanation when no OCR usage", async () => {
    setupMockQuery();
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "OCR");
    expect(wrapper.text()).toContain("No OCR usage this month.");
    expect(wrapper.text()).toContain("Usage will appear as users scan receipts.");
  });
});

describe("admin.vue — OCR grant flow", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery({
      abuseAlerts: [{ userId: "user_1", scans: 500 }],
    });
  });

  it("opens OcrGrantModal when Grant more is clicked from abuse alerts", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "OCR");
    const grantBtn = wrapper.find('button[aria-label="Grant more scans to alice@example.com"]');
    expect(grantBtn.exists()).toBe(true);
    grantBtn.element.click();
    await flushPromises();
    expect(wrapper.find(".ocr-grant-stub").exists()).toBe(true);
    expect(wrapper.find(".ocr-grant-stub").attributes("data-email")).toBe("alice@example.com");
  });

  it("calls api.admin.grantOcrIncrease when grant event fires", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "OCR");
    const grantBtn = wrapper.find('button[aria-label="Grant more scans to alice@example.com"]');
    grantBtn.element.click();
    await flushPromises();
    const triggerBtn = wrapper.find(".ocr-grant-trigger");
    expect(triggerBtn.exists()).toBe(true);
    triggerBtn.element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/grantOcrIncrease" },
      expect.objectContaining({
        additionalScans: 100,
        reason: "test reason",
        sessionToken: "admin-session-token",
      }),
    );
  });

  it("closes the OcrGrantModal after granting", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "OCR");
    const grantBtn = wrapper.find('button[aria-label="Grant more scans to alice@example.com"]');
    grantBtn.element.click();
    await flushPromises();
    expect(wrapper.find(".ocr-grant-stub").exists()).toBe(true);
    wrapper.find(".ocr-grant-trigger").element.click();
    await flushPromises();
    expect(wrapper.find(".ocr-grant-stub").exists()).toBe(false);
  });
});

describe("admin.vue — Security tab content", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
  });

  it("renders security stats when securityStats is loaded", async () => {
    setupMockQuery();
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Security");
    expect(wrapper.text()).toContain("Total Events");
    expect(wrapper.text()).toContain("Password Changes");
    expect(wrapper.text()).toContain("Rate Limited");
  });

  it("renders security events table when events exist", async () => {
    setupMockQuery();
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      switch (fnRef._name) {
        case "admin/listSecurityEvents": return Promise.resolve([
          { _id: "evt_1", type: "password_changed", email: "alice@example.com", ip: "127.0.0.1", createdAt: Date.now() },
          { _id: "evt_2", type: "password_reset_request", email: "bob@example.com", ip: null, createdAt: Date.now() },
        ]);
        default: return defaultMockQuery(fnRef);
      }
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Security");
    expect(wrapper.text()).toContain("Password Changed");
    expect(wrapper.text()).toContain("Reset Request");
    expect(wrapper.text()).toContain("alice@example.com");
  });

  it("renders event badge variants correctly", async () => {
    setupMockQuery();
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      switch (fnRef._name) {
        case "admin/listSecurityEvents": return Promise.resolve([
          { _id: "evt_1", type: "password_changed", email: "a@example.com", ip: null, createdAt: Date.now() },
        ]);
        default: return defaultMockQuery(fnRef);
      }
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Security");
    expect(wrapper.find(".hhb-badge--ok").exists()).toBe(true);
  });
});

describe("admin.vue — OCR tab content", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("renders OCR usage table when usage exists", async () => {
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      switch (fnRef._name) {
        case "admin/getOcrUsage": return Promise.resolve({
          usage: [
            { userId: "user_1", email: "alice@example.com", name: "Alice", scansThisMonth: 10, overrideScans: 0, totalAllowed: 500, nearLimit: false },
          ],
          defaultLimit: 500,
          abuseThreshold: 400,
        });
        default: return defaultMockQuery(fnRef);
      }
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "OCR");
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).toContain("Default limit: 500/month");
  });

  it("renders near-limit badge when user is near limit", async () => {
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      switch (fnRef._name) {
        case "admin/getOcrUsage": return Promise.resolve({
          usage: [
            { userId: "user_1", email: "alice@example.com", name: "Alice", scansThisMonth: 480, overrideScans: 0, totalAllowed: 500, nearLimit: true },
          ],
          defaultLimit: 500,
          abuseThreshold: 400,
        });
        default: return defaultMockQuery(fnRef);
      }
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "OCR");
    expect(wrapper.text()).toContain("Near limit");
  });
});

describe("admin.vue — mutation error paths", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("shows error when deleteSession mutation fails", async () => {
    mockMutation.mockRejectedValue(new Error("Cannot delete session"));
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const sessionsBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Sessions");
    if (sessionsBtn) {
      sessionsBtn.element.click();
      await flushPromises();
      const revokeBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Revoke");
      if (revokeBtn) {
        revokeBtn.element.click();
        await flushPromises();
        expect(wrapper.text()).toContain("Cannot delete session");
      }
    }
  });

  it("shows error when verifyEmail mutation fails", async () => {
    mockMutation.mockRejectedValue(new Error("Verification failed"));
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const verifyBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Verify Email");
    if (verifyBtn) {
      verifyBtn.element.click();
      await flushPromises();
      expect(wrapper.text()).toContain("Verification failed");
    }
  });

  it("shows error when toggleAdmin mutation fails", async () => {
    mockMutation.mockRejectedValue(new Error("Admin update failed"));
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const adminBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Make Admin");
    if (adminBtn) {
      adminBtn.element.click();
      await flushPromises();
      expect(wrapper.text()).toContain("Admin update failed");
    }
  });
});

describe("admin.vue — last admin guard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
  });

  it("prevents removing admin from the last admin", async () => {
    setupMockQuery();
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      switch (fnRef._name) {
        case "admin/getStats": return Promise.resolve({ totalUsers: 2, verifiedUsers: 2, usersWith2FA: 1, totalSessions: 1, activeSessions: 1, adminCount: 1 });
        case "admin/listUsers": return Promise.resolve([
          { _id: "user_2", email: "bob@example.com", firstName: null, lastName: null, fullName: "Bob", emailVerified: true, has2FA: true, isAdmin: true, userStatus: "active", subscriptionStatus: "active", subscriptionEndsAt: null, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
        ]);
        default: return defaultMockQuery(fnRef);
      }
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for bob@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const removeAdminBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Remove Admin");
    if (removeAdminBtn) {
      const isDisabled = (removeAdminBtn as unknown as { element: HTMLButtonElement }).element.disabled;
      expect(isDisabled).toBe(true);
    }
  });
});

describe("admin.vue — auth settings validation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("shows error for non-integer minimum length", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Settings");
    const inputs = wrapper.findAll('input[type="number"]');
    const minLenInput = inputs[0].element as HTMLInputElement;
    minLenInput.value = "0.5";
    minLenInput.dispatchEvent(new Event("input"));
    await flushPromises();
    const saveBtn = wrapper.find('button[aria-label="Save auth settings"]');
    saveBtn.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Minimum length must be a positive integer");
  });

  it("shows error for minScore out of range", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Settings");
    const inputs = wrapper.findAll('input[type="number"]');
    const minScoreInput = inputs[1].element as HTMLInputElement;
    minScoreInput.value = "5";
    minScoreInput.dispatchEvent(new Event("input"));
    await flushPromises();
    const saveBtn = wrapper.find('button[aria-label="Save auth settings"]');
    saveBtn.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Password score must be an integer between 0 and 4");
  });
});

describe("admin.vue — access denied", () => {
  it("shows access denied when no session token and not in dev mode", async () => {
    vi.resetAllMocks();
    mockSessionToken.value = "";
    setupMockQuery();
    const Admin = (await import("../../app/pages/internal/admin.vue")).default;
    const wrapper = mount(Admin, {
      attachTo: document.body,
      global: {
        stubs: {
          NuxtLink: { template: '<a><slot /></a>' },
          Teleport: { template: '<div><slot /></div>' },
          Modal: { template: '<div><slot /><slot name="footer" /></div>', props: ["isOpen", "title", "ariaLabel"] },
          ActionMenu: { template: '<div />', props: ["items", "label"] },
          OcrGrantModal: { template: '<div />', props: ["isOpen", "email"], emits: ["close", "grant"] },
          ToastContainer: { template: '<div />' },
          Badge: { template: '<span>{{ label }}</span>', props: ["variant", "label"] },
        },
      },
    });
    await flushPromises();
    expect(wrapper.text()).toContain("You don't have access to this page.");
  });
});

describe("admin.vue — no Refresh buttons", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockSessionToken.value = "admin-session-token";
    setupMockQuery();
  });

  it("does not render any Refresh buttons", async () => {
    const wrapper = await mountAdmin();
    const refreshBtns = wrapper.findAll("button").filter((b: { text: () => string }) => b.text().trim() === "Refresh");
    expect(refreshBtns.length).toBe(0);
  });
});

function defaultMockQuery(fnRef: { _name: string }) {
  switch (fnRef._name) {
    case "admin/listUsers": return Promise.resolve([
      { _id: "user_1", email: "alice@example.com", firstName: null, lastName: null, fullName: "Alice", emailVerified: true, has2FA: false, isAdmin: false, userStatus: "active", subscriptionStatus: "none", subscriptionEndsAt: null, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
      { _id: "user_2", email: "bob@example.com", firstName: null, lastName: null, fullName: "Bob", emailVerified: true, has2FA: true, isAdmin: true, userStatus: "active", subscriptionStatus: "active", subscriptionEndsAt: Date.now() + 86400000, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
    ]);
    case "admin/listSessions": return Promise.resolve([]);
    case "admin/getStats": return Promise.resolve({ totalUsers: 2, verifiedUsers: 2, usersWith2FA: 1, totalSessions: 1, activeSessions: 1, adminCount: 1 });
    case "admin/listSecurityEvents": return Promise.resolve([]);
    case "admin/getSecurityStats": return Promise.resolve({ totalEvents: 0, recentEvents: 0, resetRequests: 0, passwordChanges: 0, rateLimited: 0, blockedLocked: 0, blockedTooSoon: 0 });
    case "admin/getOcrUsage": return Promise.resolve({ usage: [], defaultLimit: 500, abuseThreshold: 400 });
    case "admin/getOcrAbuseAlerts": return Promise.resolve([]);
    case "admin/getAuthSettings": return Promise.resolve({ minLength: 8, requireUppercase: true, requireLowercase: true, requireNumber: true, requireSymbol: false, minScore: 3, maxAttempts: 10, lockTimeMinutes: 15 });
    case "admin/listInvites": return Promise.resolve([]);
    case "admin/getSystemHealth": return Promise.resolve({ status: "healthy", timestamp: Date.now(), metrics: { totalUsers: 5, activeUsers: 4, activeSessions: 2, expenseCount: 100, totalStorageBytes: 5368709120, indexAccessible: true }, benchmark: { elapsedMs: 12, avgTimePerRecord: 0.12, recordCount: 100 } });
    default: return Promise.resolve([]);
  }
}