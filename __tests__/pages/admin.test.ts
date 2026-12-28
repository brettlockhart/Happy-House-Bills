/**
 * @vitest-env happy-dom
 */
import { ref, onMounted } from "vue";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";

(globalThis as unknown as { onMounted: typeof onMounted }).onMounted = onMounted;

const mockIsSignedIn = ref(true);
const mockSignOut = vi.fn();
const mockAuthClient = {
  signIn: { email: vi.fn(), username: vi.fn() },
  updateUser: vi.fn(),
  twoFactor: {
    enable: vi.fn(),
    verifyTotp: vi.fn(),
    verifyBackupCode: vi.fn(),
  },
};

const mockQuery = vi.fn();
const mockMutation = vi.fn();
const mockAction = vi.fn();

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({
    query: mockQuery,
    mutation: mockMutation,
    action: mockAction,
  }),
  useConvexQuery: (refArg: { _name: string }, argsFn: () => unknown) => {
    if (typeof argsFn === "function") argsFn();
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
    isSignedIn: mockIsSignedIn,
    signOut: mockSignOut,
  }),
}));

vi.mock("~/composables/useAuthClient", () => ({
  useAuthClient: () => mockAuthClient,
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
      createUser: { _name: "admin/createUser" },
      getAdminStatus: { _name: "admin/getAdminStatus" },
      listAuditLog: { _name: "admin/listAuditLog" },
      resendVerificationEmail: { _name: "admin/resendVerificationEmail" },
      sendPasswordResetEmail: { _name: "admin/sendPasswordResetEmail" },
      revokeAllUserSessions: { _name: "admin/revokeAllUserSessions" },
      resetUserTwoFactor: { _name: "admin/resetUserTwoFactor" },
      revokeAllAdminSessions: { _name: "admin/revokeAllAdminSessions" },
      getUserDetail: { _name: "admin/getUserDetail" },
      sendAdminReportNow: { _name: "admin/sendAdminReportNow" },
      claimAdminUsername: { _name: "admin/claimAdminUsername" },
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
  adminStatus?: Record<string, unknown>;
  auditLogs?: unknown[];
  userDetail?: unknown;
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
  const adminStatus = overrides?.adminStatus ?? { authenticated: true, isAdmin: true, email: "admin@example.com", emailVerified: true, twoFactorEnabled: true, twoFactorSetupRequired: false, username: "adminops", usernameSetupRequired: false };
  const auditLogs = overrides?.auditLogs ?? [];

  mockQuery.mockImplementation((fnRef: { _name: string }) => {
    switch (fnRef._name) {
      case "admin/getAdminStatus": return Promise.resolve(adminStatus);
      case "admin/listAuditLog": return Promise.resolve(auditLogs);
      case "admin/getUserDetail": return Promise.resolve(overrides?.userDetail ?? null);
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
  mockAction.mockResolvedValue({ success: true });
}

async function mountAdmin() {
  const Admin = (await import("../../app/pages/int/aa.vue")).default;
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
  const tabBtns = wrapper.findAll(".hhb-tabs__tab, .admin-nav__item");
  const tabBtn = tabBtns.find((b: { text: () => string }) => b.text().trim() === tabLabel);
  if (tabBtn) {
    (tabBtn as { element: { click: () => void } }).element.click();
    await flushPromises();
  }
}

describe("admin.vue — page rendering", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("separates app admins from app users", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).not.toContain("bob@example.com");
    await switchTab(wrapper, "Admins");
    expect(wrapper.text()).toContain("bob@example.com");
    expect(wrapper.text()).not.toContain("alice@example.com");
  });

  it("renders a Subscription button for each app user and app admin", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.findAll('button[aria-label*="Edit subscription"]').length).toBe(1);
    await switchTab(wrapper, "Admins");
    expect(wrapper.findAll('button[aria-label*="Edit subscription"]').length).toBe(1);
  });

  it("renders a kebab action menu for each app user and app admin", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.findAll('button[aria-label*="More actions for"]').length).toBe(1);
    await switchTab(wrapper, "Admins");
    expect(wrapper.findAll('button[aria-label*="More actions for"]').length).toBe(1);
  });
});

describe("admin.vue — subscription dialog (2.20)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("opens a dialog with role=dialog when Subscription is clicked", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const subButtons = wrapper.findAll('button[aria-label*="Edit subscription"]');
    expect(subButtons.length).toBe(1);
    subButtons[0].element.click();
    await flushPromises();
    await wrapper.vm.$nextTick();
    const dialog = wrapper.find('[role="dialog"]');
    expect(dialog.exists()).toBe(true);
    expect(dialog.attributes("aria-label")).toBe("Edit subscription status");
  });

  it("calls api.admin.updateSubscriptionStatus on Save", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    const subButtons = wrapper.findAll('button[aria-label*="Edit subscription"]');
    subButtons[0].element.click();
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
      }),
    );
  });
});

describe("admin.vue — auth settings form (2.19)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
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
      }),
    );
  });
});

describe("admin.vue — delete user (2.9)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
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
      }),
    );
  });
});

describe("admin.vue — OCR abuse alerts (2.16)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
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
    mockIsSignedIn.value = true;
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
    mockIsSignedIn.value = true;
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
    await setSearch(wrapper, "Ali");
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).not.toContain("bob@example.com");
  });

  it("shows empty-results message when search matches nothing", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "nonexistent");
    expect(wrapper.text()).toContain('No app users match "nonexistent"');
  });

  it("shows all users when search is cleared", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    await setSearch(wrapper, "alice");
    expect(wrapper.text()).toContain("alice@example.com");
    await setSearch(wrapper, "");
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).not.toContain("bob@example.com");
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
    mockIsSignedIn.value = true;
  });

  it("shows empty state with explanation when no users exist", async () => {
    setupMockQuery({ users: [] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.text()).toContain("No app users yet.");
    expect(wrapper.text()).toContain("Non-admin users will appear here when they sign up.");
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
    mockIsSignedIn.value = true;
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
    mockIsSignedIn.value = true;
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
    mockIsSignedIn.value = true;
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
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("shows error when deleteSession mutation fails", async () => {
    setupMockQuery();
    mockMutation.mockRejectedValue(new Error("Cannot delete session"));
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      if (fnRef._name === "admin/listSessions") {
        return Promise.resolve([{ _id: "sess_1", userId: "user_1", token: "abcdefgh...", expiresAt: Date.now() + 60000, expired: false, createdAt: Date.now() }]);
      }
      return defaultMockQuery(fnRef);
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const revokeBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Revoke");
    expect(revokeBtn).toBeDefined();
    revokeBtn!.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Cannot delete session");
  });

  it("shows error when verifyEmail mutation fails", async () => {
    setupMockQuery({
      users: [{ _id: "user_1", email: "alice@example.com", firstName: null, lastName: null, fullName: "Alice", emailVerified: false, has2FA: false, isAdmin: false, adminSource: null, userStatus: "active", subscriptionStatus: "none", subscriptionEndsAt: null, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() }],
    });
    mockMutation.mockRejectedValue(new Error("Verification failed"));
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const verifyBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Verify Email");
    expect(verifyBtn).toBeDefined();
    verifyBtn!.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Verification failed");
  });

  it("shows error when toggleAdmin mutation fails", async () => {
    mockMutation.mockRejectedValue(new Error("Admin update failed"));
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebabBtn = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const adminBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Make Admin");
    expect(adminBtn).toBeDefined();
    adminBtn!.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Admin update failed");
  });
});

describe("admin.vue — last admin guard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
  });

  it("prevents removing admin from the last admin", async () => {
    setupMockQuery();
    mockQuery.mockImplementation((fnRef: { _name: string }) => {
      switch (fnRef._name) {
        case "admin/getStats": return Promise.resolve({ totalUsers: 2, verifiedUsers: 2, usersWith2FA: 1, totalSessions: 1, activeSessions: 1, adminCount: 1 });
        case "admin/getAdminStatus": return Promise.resolve({ authenticated: true, isAdmin: true, email: "admin@example.com", emailVerified: true, twoFactorEnabled: true, twoFactorSetupRequired: false, username: "adminops", usernameSetupRequired: false });
    case "admin/listAuditLog": return Promise.resolve([]);
    case "admin/getUserDetail": return Promise.resolve(null);
    case "admin/listUsers": return Promise.resolve([
          { _id: "user_2", email: "bob@example.com", firstName: null, lastName: null, fullName: "Bob", emailVerified: true, has2FA: true, isAdmin: true, userStatus: "active", subscriptionStatus: "active", subscriptionEndsAt: null, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
        ]);
        default: return defaultMockQuery(fnRef);
      }
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    const kebabBtn = wrapper.find('button[aria-label="More actions for bob@example.com"]');
    kebabBtn.element.click();
    await flushPromises();
    const removeAdminBtn = wrapper.findAll("button").find((b: { text: () => string }) => b.text().trim() === "Remove Admin");
    expect(removeAdminBtn).toBeDefined();
    expect((removeAdminBtn as unknown as { element: HTMLButtonElement }).element.disabled).toBe(true);
  });
});

describe("admin.vue — auth settings validation", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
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

describe("admin.vue — dedicated /int/aa gate", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("shows a dedicated admin sign-in form when signed out", async () => {
    mockIsSignedIn.value = false;
    const wrapper = await mountAdmin();
    expect(wrapper.text()).toContain("Admin sign in");
    expect(wrapper.find("#admin-login-email").exists()).toBe(true);
    expect(wrapper.text()).not.toContain("alice@example.com");
  });

  it("signs in and transitions to a 2FA challenge when required", async () => {
    mockIsSignedIn.value = false;
    mockAuthClient.signIn.email.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    });
    const wrapper = await mountAdmin();
    const email = wrapper.find("#admin-login-email");
    (email.element as HTMLInputElement).value = "admin@example.com";
    email.element.dispatchEvent(new Event("input", { bubbles: true }));
    const password = wrapper.find("#admin-login-password");
    (password.element as HTMLInputElement).value = "StrongPass1!";
    password.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();

    expect(mockAuthClient.signIn.email).toHaveBeenCalledWith({
      email: "admin@example.com",
      password: "StrongPass1!",
    });
    expect(wrapper.text()).toContain("Two-factor authentication");
    expect(wrapper.find("#admin-2fa-code").exists()).toBe(true);

    mockAuthClient.twoFactor.verifyTotp.mockResolvedValue({ data: {}, error: null });
    const code = wrapper.find("#admin-2fa-code");
    (code.element as HTMLInputElement).value = "123456";
    code.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(mockAuthClient.twoFactor.verifyTotp).toHaveBeenCalledWith({ code: "123456" });
  });

  it("shows access denied to signed-in non-admins", async () => {
    setupMockQuery({
      adminStatus: { authenticated: true, isAdmin: false, email: "user@example.com", emailVerified: true, twoFactorEnabled: false, twoFactorSetupRequired: false },
    });
    const wrapper = await mountAdmin();
    expect(wrapper.text()).toContain("You don't have access to this page.");
    expect(wrapper.text()).not.toContain("alice@example.com");
  });

  it("blocks admins without 2FA and guides them to enrol", async () => {
    setupMockQuery({
      adminStatus: { authenticated: true, isAdmin: true, email: "admin@example.com", emailVerified: true, twoFactorEnabled: false, twoFactorSetupRequired: true },
    });
    const wrapper = await mountAdmin();
    expect(wrapper.text()).toContain("Enable two-factor authentication");
    expect(wrapper.find("#admin-2fa-password").exists()).toBe(true);
    expect(wrapper.text()).not.toContain("alice@example.com");

    mockAuthClient.twoFactor.enable.mockResolvedValue({
      data: { totpURI: "otpauth://totp/TallyDuo:admin", backupCodes: ["abc-def"] },
      error: null,
    });
    const password = wrapper.find("#admin-2fa-password");
    (password.element as HTMLInputElement).value = "StrongPass1!";
    password.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(mockAuthClient.twoFactor.enable).toHaveBeenCalledWith({ password: "StrongPass1!" });
    expect(wrapper.text()).toContain("otpauth://totp/TallyDuo:admin");
    expect(wrapper.text()).toContain("abc-def");
  });
});

describe("admin.vue — audit tab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
  });

  it("renders audit log entries", async () => {
    setupMockQuery({
      auditLogs: [
        {
          _id: "audit_1",
          adminUserId: "admin_1",
          adminEmail: "admin@example.com",
          action: "promoteAdmin",
          targetUserId: "user_2",
          targetEmail: "bob@example.com",
          summary: "Promoted bob@example.com to app admin",
          beforeState: JSON.stringify({ isAdmin: false }),
          afterState: JSON.stringify({ isAdmin: true }),
          createdAt: Date.now(),
        },
      ],
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Audit");
    expect(wrapper.text()).toContain("promoteAdmin");
    expect(wrapper.text()).toContain("Promoted bob@example.com to app admin");
    expect(wrapper.text()).toContain("admin@example.com");
  });

  it("shows an empty state when there are no audit entries", async () => {
    setupMockQuery({ auditLogs: [] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Audit");
    expect(wrapper.text()).toContain("No admin actions recorded yet.");
  });
});

describe("admin.vue — no Refresh buttons", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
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
    case "admin/getAdminStatus": return Promise.resolve({ authenticated: true, isAdmin: true, email: "admin@example.com", emailVerified: true, twoFactorEnabled: true, twoFactorSetupRequired: false, username: "adminops", usernameSetupRequired: false });
    case "admin/listAuditLog": return Promise.resolve([]);
    case "admin/getUserDetail": return Promise.resolve(null);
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
describe("admin.vue — Admins tab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("filters app admins separately from app users", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    const input = wrapper.find('input[aria-label="Search admins"]').element as HTMLInputElement;
    input.value = "bob";
    input.dispatchEvent(new Event("input"));
    await flushPromises();
    expect(wrapper.text()).toContain("bob@example.com");
    expect(wrapper.text()).not.toContain("alice@example.com");
  });

  it("shows an empty admins state when only app users exist", async () => {
    setupMockQuery({
      users: [
        { _id: "user_1", email: "alice@example.com", firstName: null, lastName: null, fullName: "Alice", emailVerified: true, has2FA: false, isAdmin: false, userStatus: "active", subscriptionStatus: "none", subscriptionEndsAt: null, disabledAt: null, disabledReason: null, archivedAt: null, createdAt: Date.now() },
      ],
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    expect(wrapper.text()).toContain("No app admins yet.");
    expect(wrapper.text()).toContain("Promote a user from the Users tab.");
  });
});

describe("admin.vue — Wave 1 tools", () => {
  const baseUser = (overrides: Record<string, unknown> = {}) => ({
    _id: "user_1",
    email: "alice@example.com",
    firstName: null,
    lastName: null,
    fullName: "Alice",
    emailVerified: true,
    has2FA: false,
    isAdmin: false,
    adminSource: null,
    userStatus: "active",
    subscriptionStatus: "none",
    subscriptionEndsAt: null,
    disabledAt: null,
    disabledReason: null,
    archivedAt: null,
    createdAt: Date.now(),
    ...overrides,
  });
  const bobAdmin = baseUser({
    _id: "user_2",
    email: "bob@example.com",
    fullName: "Bob",
    has2FA: true,
    isAdmin: true,
    adminSource: "role",
    subscriptionStatus: "active",
  });

  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("filters app users by verification, 2FA, status and subscription", async () => {
    setupMockQuery({
      users: [
        baseUser({ _id: "u1", email: "alice@example.com", emailVerified: true, has2FA: false, userStatus: "active", subscriptionStatus: "none" }),
        baseUser({ _id: "u2", email: "charlie@example.com", fullName: "Charlie", emailVerified: false, has2FA: true, userStatus: "disabled", subscriptionStatus: "active" }),
      ],
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const verifiedSelect = wrapper.find('select[aria-label="Filter users by email verification"]');
    (verifiedSelect.element as HTMLSelectElement).value = "unverified";
    verifiedSelect.element.dispatchEvent(new Event("change"));
    await flushPromises();
    expect(wrapper.text()).toContain("charlie@example.com");
    expect(wrapper.text()).not.toContain("alice@example.com");

    (verifiedSelect.element as HTMLSelectElement).value = "all";
    verifiedSelect.element.dispatchEvent(new Event("change"));
    const statusSelect = wrapper.find('select[aria-label="Filter users by status"]');
    (statusSelect.element as HTMLSelectElement).value = "disabled";
    statusSelect.element.dispatchEvent(new Event("change"));
    await flushPromises();
    expect(wrapper.text()).toContain("charlie@example.com");
    expect(wrapper.text()).not.toContain("alice@example.com");

    (statusSelect.element as HTMLSelectElement).value = "all";
    statusSelect.element.dispatchEvent(new Event("change"));
    const twoFactorSelect = wrapper.find('select[aria-label="Filter users by 2FA"]');
    (twoFactorSelect.element as HTMLSelectElement).value = "off";
    twoFactorSelect.element.dispatchEvent(new Event("change"));
    await flushPromises();
    expect(wrapper.text()).toContain("alice@example.com");
    expect(wrapper.text()).not.toContain("charlie@example.com");

    (twoFactorSelect.element as HTMLSelectElement).value = "all";
    twoFactorSelect.element.dispatchEvent(new Event("change"));
    const subSelect = wrapper.find('select[aria-label="Filter users by subscription"]');
    (subSelect.element as HTMLSelectElement).value = "active";
    subSelect.element.dispatchEvent(new Event("change"));
    await flushPromises();
    expect(wrapper.text()).toContain("charlie@example.com");
    expect(wrapper.text()).not.toContain("alice@example.com");
  });

  it("shows CSV export buttons on Users and Admins tabs", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    expect(wrapper.findAll("button").some((button) => button.text().trim() === "Export CSV")).toBe(true);
    await switchTab(wrapper, "Admins");
    expect(wrapper.findAll("button").some((button) => button.text().trim() === "Export CSV")).toBe(true);
  });

  it("expands the user row to show memberships, sessions, OCR and audit data", async () => {
    setupMockQuery({
      users: [baseUser()],
      userDetail: {
        user: {
          _id: "user_1",
          email: "alice@example.com",
          name: "Alice",
          emailVerified: true,
          twoFactorEnabled: false,
          isAdmin: false,
          adminSource: null,
          status: "active",
          disabledAt: null,
          disabledReason: null,
          archivedAt: null,
          subscriptionStatus: "none",
          subscriptionEndsAt: null,
          createdAt: Date.now(),
        },
        memberships: [
          { _id: "m1", orgId: "org_1", orgName: "Shared House", role: "member", status: "active", deletedAt: null, joinedAt: Date.now(), createdAt: Date.now() },
        ],
        sessions: [
          { _id: "s1", userId: "user_1", token: "abcdefgh...", expiresAt: Date.now() + 60000, expired: false, createdAt: Date.now() },
        ],
        ocr: { scansThisMonth: 12, additionalScans: 50, totalAllowed: 550 },
        recentSecurityEvents: [
          { _id: "e1", type: "password_changed", email: "alice@example.com", createdAt: Date.now() },
        ],
        recentAudit: [
          { _id: "a1", action: "sendPasswordResetEmail", summary: "Sent password reset email", adminEmail: "admin@example.com", createdAt: Date.now() },
        ],
      },
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebab = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebab.element.click();
    await flushPromises();
    const detailsBtn = wrapper.findAll("button").find((button) => button.text().trim() === "View details")!;
    detailsBtn.element.click();
    await flushPromises();
    const panel = wrapper.find("#admin-details-user_1");
    expect(panel.exists()).toBe(true);
    expect(panel.text()).toContain("Shared House");
    expect(panel.text()).toContain("12 used");
    expect(panel.text()).toContain("Sent password reset email");
    expect(panel.text()).toContain("abcdefgh...");
  });

  it("resends verification and sends password reset emails for a user", async () => {
    setupMockQuery({ users: [baseUser({ emailVerified: false })] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebab = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebab.element.click();
    await flushPromises();
    const resend = wrapper.findAll("button").find((button) => button.text().trim() === "Resend verification")!;
    resend.element.click();
    await flushPromises();
    expect(mockAction).toHaveBeenCalledWith(
      { _name: "admin/resendVerificationEmail" },
      { userId: "user_1" },
    );

    const reset = wrapper.findAll("button").find((button) => button.text().trim() === "Send password reset")!;
    reset.element.click();
    await flushPromises();
    expect(mockAction).toHaveBeenCalledWith(
      { _name: "admin/sendPasswordResetEmail" },
      { userId: "user_1" },
    );
  });

  it("confirms and revokes all sessions for a user", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const kebab = wrapper.find('button[aria-label="More actions for alice@example.com"]');
    kebab.element.click();
    await flushPromises();
    const revoke = wrapper.findAll("button").find((button) => button.text().trim() === "Revoke all sessions")!;
    revoke.element.click();
    await flushPromises();
    expect(wrapper.find(".mock-confirm").exists()).toBe(true);
    wrapper.find(".mock-confirm-btn").element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/revokeAllUserSessions" },
      { userId: "user_1" },
    );
  });

  it("confirms and resets 2FA for a user that has it enabled", async () => {
    setupMockQuery({ users: [bobAdmin] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    const kebab = wrapper.find('button[aria-label="More actions for bob@example.com"]');
    kebab.element.click();
    await flushPromises();
    const reset = wrapper.findAll("button").find((button) => button.text().trim() === "Reset 2FA")!;
    reset.element.click();
    await flushPromises();
    wrapper.find(".mock-confirm-btn").element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/resetUserTwoFactor" },
      { userId: "user_2" },
    );
  });

  it("shows admin access source and blocks removing env-managed admins", async () => {
    setupMockQuery({ users: [baseUser({ _id: "u_env", email: "envadmin@example.com", isAdmin: true, adminSource: "env", has2FA: true })] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    expect(wrapper.text()).toContain("Env allowlist");
    const kebab = wrapper.find('button[aria-label="More actions for envadmin@example.com"]');
    kebab.element.click();
    await flushPromises();
    const remove = wrapper.findAll("button").find((button) => button.text().trim() === "Remove Admin (env allowlist)")!;
    expect((remove.element as HTMLButtonElement).disabled).toBe(true);
  });

  it("drills into audit filtered by an admin and clears the filter", async () => {
    setupMockQuery({ users: [bobAdmin] });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    const kebab = wrapper.find('button[aria-label="More actions for bob@example.com"]');
    kebab.element.click();
    await flushPromises();
    const viewAudit = wrapper.findAll("button").find((button) => button.text().trim() === "View audit")!;
    viewAudit.element.click();
    await flushPromises();
    expect(wrapper.text()).toContain("Showing actions by");
    expect(wrapper.text()).toContain("bob@example.com");
    const clear = wrapper.findAll("button").find((button) => button.text().trim() === "Clear filter")!;
    clear.element.click();
    await flushPromises();
    expect(wrapper.text()).not.toContain("Showing actions by");
  });

  it("confirms and revokes other admin sessions from the Admins tab", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Admins");
    const revokeBtn = wrapper.findAll("button").find((button) => button.text().trim() === "Revoke other admin sessions")!;
    revokeBtn.element.click();
    await flushPromises();
    wrapper.find(".mock-confirm-btn").element.click();
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/revokeAllAdminSessions" },
      {},
    );
  });
});

describe("admin.vue — report and audit export", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("confirms and sends the admin report email", async () => {
    const wrapper = await mountAdmin();
    const btn = wrapper.findAll("button").find((button) => button.text().trim() === "Send admin report now")!;
    btn.element.click();
    await flushPromises();
    wrapper.find(".mock-confirm-btn").element.click();
    await flushPromises();
    expect(mockAction).toHaveBeenCalledWith(
      { _name: "admin/sendAdminReportNow" },
      {},
    );
  });

  it("offers audit CSV export on the Audit tab", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Audit");
    expect(wrapper.findAll("button").some((button) => button.text().trim() === "Export CSV")).toBe(true);
  });
});

describe("admin.vue — username-based admin login", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    mockAuthClient.signIn.username.mockResolvedValue({ data: {}, error: null });
    mockAuthClient.updateUser.mockResolvedValue({ data: {}, error: null });
    setupMockQuery();
  });

  it("prompts a new admin to choose a username before 2FA enrolment", async () => {
    setupMockQuery({
      adminStatus: {
        authenticated: true,
        isAdmin: true,
        email: "admin@example.com",
        emailVerified: true,
        twoFactorEnabled: false,
        twoFactorSetupRequired: true,
        username: null,
        usernameSetupRequired: true,
      },
    });
    const wrapper = await mountAdmin();
    expect(wrapper.text()).toContain("Choose your admin username");
    const input = wrapper.find("#admin-username-setup");
    (input.element as HTMLInputElement).value = "ops7f3k9";
    input.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(mockMutation).toHaveBeenCalledWith(
      { _name: "admin/claimAdminUsername" },
      { username: "ops7f3k9" },
    );
  });

  it("signs in with username through the username endpoint when no email is entered", async () => {
    mockIsSignedIn.value = false;
    const wrapper = await mountAdmin();
    const username = wrapper.find("#admin-login-email");
    (username.element as HTMLInputElement).value = "adminops";
    username.element.dispatchEvent(new Event("input", { bubbles: true }));
    const password = wrapper.find("#admin-login-password");
    (password.element as HTMLInputElement).value = "StrongPass1!";
    password.element.dispatchEvent(new Event("input", { bubbles: true }));
    wrapper.find("form").element.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(mockAuthClient.signIn.username).toHaveBeenCalledWith({
      username: "adminops",
      password: "StrongPass1!",
    });
    expect(mockAuthClient.signIn.email).not.toHaveBeenCalled();
  });
});

describe("admin.vue — expandable audit rows", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockIsSignedIn.value = true;
    setupMockQuery();
  });

  it("expands an audit row to a formatted before/after detail panel", async () => {
    setupMockQuery({
      auditLogs: [
        {
          _id: "audit_1",
          adminUserId: "admin_1",
          adminEmail: "admin@example.com",
          action: "promoteAdmin",
          targetUserId: "user_2",
          targetEmail: "bob@example.com",
          summary: "Promoted bob@example.com to app admin",
          beforeState: JSON.stringify({ isAdmin: false }),
          afterState: JSON.stringify({ isAdmin: true }),
          outcome: "completed",
          createdAt: Date.now(),
        },
      ],
    });
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Audit");
    const toggle = wrapper.find('button[aria-label="View audit details for promoteAdmin"]');
    expect(toggle.exists()).toBe(true);
    (toggle.element as HTMLButtonElement).click();
    await flushPromises();
    const panel = wrapper.find("#admin-audit-audit_1");
    expect(panel.exists()).toBe(true);
    expect(panel.text()).toContain("Before");
    expect(panel.text()).toContain("After");
    expect(panel.text()).toContain("Is Admin");
    expect(panel.text()).toContain("Promoted bob@example.com to app admin");
  });

  it("supports chevron expansion for user rows", async () => {
    const wrapper = await mountAdmin();
    await switchTab(wrapper, "Users");
    const chevron = wrapper.find('button[aria-label="View details for alice@example.com"]');
    expect(chevron.exists()).toBe(true);
    expect(chevron.attributes("aria-expanded")).toBe("false");
    (chevron.element as HTMLButtonElement).click();
    await flushPromises();
    expect(wrapper.find("#admin-details-user_1").exists()).toBe(true);
  });
});
