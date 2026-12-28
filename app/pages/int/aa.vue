<script setup lang="ts">
import { ref, computed, watch, inject } from "vue";
import { useConvexClient, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import { useAuthClient } from "~/composables/useAuthClient";
import { useToast } from "~/composables/useToast";
import { buildAuditCsv, buildUsersCsv, downloadCsv } from "~/utils/adminCsv";
import { totpQrDataUri } from "~/utils/totpQr";
import ConfirmDialog from "~/components/ConfirmDialog.vue";
import Modal from "~/components/Modal.vue";
import ActionMenu from "~/components/ActionMenu.vue";
import OcrGrantModal from "~/components/OcrGrantModal.vue";
import Badge from "~/components/Badge.vue";
import ToastContainer from "~/components/ToastContainer.vue";
import Icon from "~/components/Icon.vue";
import AppTabs from "~/components/AppTabs.vue";
import AdminUserDetailPanel from "~/components/AdminUserDetailPanel.vue";

interface SystemHealth {
  status: "healthy" | "degraded";
  timestamp: number;
  metrics: {
    totalUsers: number;
    activeUsers: number;
    activeSessions: number;
    expenseCount: number;
    totalStorageBytes: number;
    indexAccessible: boolean;
  };
  benchmark: {
    elapsedMs: number;
    avgTimePerRecord: number;
    recordCount: number;
  };
}

const convexClient = useConvexClient();
const { isSignedIn, signOut } = useAuth();
const authClient = useAuthClient();
const { notify } = useToast();
const refetchSession = inject<() => Promise<void> | void>("tallyduo-refetch-session", () => {});

interface UserRow {
  _id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  emailVerified: boolean;
  has2FA: boolean;
  isAdmin: boolean;
  adminSource?: "env" | "role" | "both" | null;
  userStatus: string;
  subscriptionStatus: string;
  subscriptionEndsAt: number | null;
  disabledAt: number | null;
  disabledReason: string | null;
  archivedAt: number | null;
  createdAt: number;
}

interface SessionRow {
  _id: string;
  userId: string;
  token: string;
  expiresAt: number;
  expired: boolean;
  createdAt: number;
}

interface Stats {
  totalUsers: number;
  verifiedUsers: number;
  usersWith2FA: number;
  totalSessions: number;
  activeSessions: number;
  adminCount: number;
}

interface SecurityEvent {
  _id: string;
  type: string;
  email: string;
  ip: string | null;
  createdAt: number;
}

interface SecurityStats {
  totalEvents: number;
  recentEvents: number;
  resetRequests: number;
  passwordChanges: number;
  rateLimited: number;
  blockedLocked: number;
  blockedTooSoon: number;
}

interface OcrUsageRow {
  userId: string;
  email: string;
  name: string;
  scansThisMonth: number;
  overrideScans: number;
  totalAllowed: number;
  nearLimit: boolean;
}

interface OcrAbuseAlert {
  userId: string;
  scans: number;
}

interface AuthSettings {
  minLength: number;
  requireUppercase: boolean;
  requireLowercase: boolean;
  requireNumber: boolean;
  requireSymbol: boolean;
  minScore: number;
  maxAttempts: number;
  lockTimeMinutes: number;
}

interface InviteRow {
  _id: string;
  orgId: string;
  invitedBy: string;
  invitedEmail: string;
  status: string;
  attemptedEmail: string | null;
  attemptedAt: number | null;
  expiresAt: number;
  createdAt: number;
}

interface AuditLogRow {
  _id: string;
  adminUserId: string;
  adminEmail: string;
  action: string;
  targetUserId: string | null;
  targetEmail: string | null;
  summary: string;
  beforeState: string | null;
  afterState: string | null;
  outcome?: string;
  createdAt: number;
}

interface UserDetail {
  user: {
    _id: string;
    email: string;
    name: string | null;
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    isAdmin: boolean;
    adminSource: "env" | "role" | "both" | null;
    status: string;
    disabledAt: number | null;
    disabledReason: string | null;
    archivedAt: number | null;
    subscriptionStatus: string;
    subscriptionEndsAt: number | null;
    createdAt: number | null;
  };
  memberships: Array<{
    _id: string;
    orgId: string;
    orgName: string | null;
    role: string;
    status: string;
    deletedAt: number | null;
    joinedAt: number | null;
    createdAt: number;
  }>;
  sessions: SessionRow[];
  ocr: { scansThisMonth: number; additionalScans: number; totalAllowed: number };
  recentSecurityEvents: Array<{ _id: string; type: string; email: string; createdAt: number }>;
  recentAudit: Array<{
    _id: string;
    action: string;
    summary: string;
    adminEmail: string;
    createdAt: number;
  }>;
}

interface AdminStatus {
  authenticated: boolean;
  isAdmin: boolean;
  email: string | null;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  twoFactorSetupRequired: boolean;
  username?: string | null;
  usernameSetupRequired?: boolean;
  passwordSetupRequired?: boolean;
}

const emptyArgs = () => ({});

const auditAdminFilter = ref<string | null>(null);
const expandedUserId = ref<string | null>(null);
const expandedAuditId = ref<string | null>(null);
const selectedUserId = ref<string | null>(null);

const adminStatusQuery = useConvexQuery(api.admin.getAdminStatus, emptyArgs);
const usersQuery = useConvexQuery(api.admin.listUsers, emptyArgs);
const sessionsQuery = useConvexQuery(api.admin.listSessions, () => ({
  userId: selectedUserId.value ?? undefined,
}));
const statsQuery = useConvexQuery(api.admin.getStats, emptyArgs);
const securityEventsQuery = useConvexQuery(api.admin.listSecurityEvents, emptyArgs);
const securityStatsQuery = useConvexQuery(api.admin.getSecurityStats, emptyArgs);
const ocrUsageQuery = useConvexQuery(api.admin.getOcrUsage, emptyArgs);
const ocrAbuseAlertsQuery = useConvexQuery(api.admin.getOcrAbuseAlerts, emptyArgs);
const authSettingsQuery = useConvexQuery(api.admin.getAuthSettings, emptyArgs);
const invitesQuery = useConvexQuery(api.admin.listInvites, emptyArgs);
const systemHealthQuery = useConvexQuery(api.admin.getSystemHealth, emptyArgs);
const auditLogQuery = useConvexQuery(api.admin.listAuditLog, () => ({
  adminUserId: auditAdminFilter.value ?? undefined,
  limit: 500,
}));
const userDetailQuery = useConvexQuery(api.admin.getUserDetail, () => ({
  userId: expandedUserId.value ?? "",
}));

const adminStatus = computed(
  () => (adminStatusQuery.data.value as AdminStatus | undefined) ?? null,
);
const adminStatusLoaded = computed(() => !adminStatusQuery.isPending.value);
const auditLogs = computed(() => (auditLogQuery.data.value as AuditLogRow[] | undefined) ?? []);
const userDetail = computed(
  () => (userDetailQuery.data.value as UserDetail | null | undefined) ?? null,
);
const userDetailLoading = computed(() => userDetailQuery.isPending.value);
const userDetailError = computed(() => userDetailQuery.error.value?.message ?? null);
const auditAdminEmail = computed(() => {
  if (!auditAdminFilter.value) return null;
  return users.value.find((user) => user._id === auditAdminFilter.value)?.email ?? auditAdminFilter.value;
});

const users = computed(() => (usersQuery.data.value as UserRow[] | undefined) ?? []);
const adminRows = computed(() => users.value.filter((user) => user.isAdmin));
const appUserRows = computed(() => users.value.filter((user) => !user.isAdmin));
const sessions = computed(() => (sessionsQuery.data.value as SessionRow[] | undefined) ?? []);
const stats = computed(() => (statsQuery.data.value as Stats | undefined) ?? null);
const securityEvents = computed(() => (securityEventsQuery.data.value as SecurityEvent[] | undefined) ?? []);
const securityStats = computed(() => (securityStatsQuery.data.value as SecurityStats | undefined) ?? null);
const ocrUsage = computed(() => {
  const data = ocrUsageQuery.data.value as { usage?: OcrUsageRow[]; defaultLimit?: number; abuseThreshold?: number } | undefined;
  return data?.usage ?? [];
});
const ocrDefaultLimit = computed(() => {
  const data = ocrUsageQuery.data.value as { defaultLimit?: number } | undefined;
  return data?.defaultLimit ?? 500;
});
const ocrAbuseThreshold = computed(() => {
  const data = ocrUsageQuery.data.value as { abuseThreshold?: number } | undefined;
  return data?.abuseThreshold ?? 400;
});
const ocrAbuseAlerts = computed(() => (ocrAbuseAlertsQuery.data.value as OcrAbuseAlert[] | undefined) ?? []);
const authSettings = computed(() => (authSettingsQuery.data.value as AuthSettings | undefined) ?? null);
const invites = computed(() => (invitesQuery.data.value as InviteRow[] | undefined) ?? []);
const systemHealth = computed(() => (systemHealthQuery.data.value as SystemHealth | undefined) ?? null);

const authSettingsForm = ref<AuthSettings>({
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSymbol: false,
  minScore: 3,
  maxAttempts: 10,
  lockTimeMinutes: 15,
});
watch(() => authSettingsQuery.data.value, (val) => {
  if (val) {
    authSettingsForm.value = { ...(val as AuthSettings) };
  }
}, { immediate: true });
const authSettingsSaving = ref(false);

const SUBSCRIPTION_STATUSES = ["none", "active", "trialing", "past_due", "cancelled", "expired", "local_test"] as const;
type SubscriptionStatus = typeof SUBSCRIPTION_STATUSES[number];

const subscriptionDialog = ref<{
  isOpen: boolean;
  userId: string;
  email: string;
  status: SubscriptionStatus;
  endsAt: string;
}>({
  isOpen: false,
  userId: "",
  email: "",
  status: "none",
  endsAt: "",
});
const subscriptionSaving = ref(false);

const ocrGrantDialog = ref<{
  isOpen: boolean;
  userId: string;
  email: string;
}>({
  isOpen: false,
  userId: "",
  email: "",
});

const systemHealthLoading = computed(() => systemHealthQuery.isPending.value);
const systemHealthError = computed(() => systemHealthQuery.error.value?.message ?? null);
const activeTab = ref<"overview" | "admins" | "users" | "audit" | "security" | "ocr" | "settings" | "health">("overview");

// --- Dedicated /int/aa admin gate and 2FA ---
const adminLoginForm = ref({ email: "", password: "" });
const adminLoginError = ref<string | null>(null);
const adminLoginLoading = ref(false);
const twoFactorChallengeRequired = ref(false);
const twoFactorChallengeCode = ref("");
const twoFactorChallengeUseBackup = ref(false);
const twoFactorChallengeLoading = ref(false);
const twoFactorChallengeError = ref<string | null>(null);
const twoFactorSetupPassword = ref("");
const twoFactorSetupData = ref<{ totpURI: string; backupCodes: string[] } | null>(null);
const twoFactorSetupCode = ref("");
const twoFactorSetupLoading = ref(false);
const twoFactorSetupError = ref<string | null>(null);
const twoFactorSetupComplete = ref(false);
const twoFactorQrDataUri = computed(() =>
  twoFactorSetupData.value ? totpQrDataUri(twoFactorSetupData.value.totpURI) : null,
);
const usernameSetupValue = ref("");
const usernameSetupLoading = ref(false);
const usernameSetupError = ref<string | null>(null);
const auditSearch = ref("");

function reloadAdminPage() {
  if (typeof window !== "undefined") {
    const location = window.location as unknown as { reload?: () => void } | undefined;
    if (typeof location?.reload === "function") {
      location.reload();
    }
  }
}

async function refreshAdminAuthState() {
  await refetchSession();
  reloadAdminPage();
}

async function handleAdminSignIn() {
  adminLoginError.value = null;
  const email = adminLoginForm.value.email.trim();
  const password = adminLoginForm.value.password;
  if (!email || !password) {
    adminLoginError.value = "Email and password are required.";
    return;
  }
  adminLoginLoading.value = true;
  try {
    const response = email.includes("@")
      ? await authClient.signIn.email({ email, password })
      : await authClient.signIn.username({ username: email, password });
    if (response.error) {
      throw new Error(response.error.message || "Sign in failed");
    }
    const data = response.data as { twoFactorRedirect?: boolean } | null | undefined;
    if (data?.twoFactorRedirect) {
      twoFactorChallengeRequired.value = true;
      twoFactorChallengeCode.value = "";
      twoFactorChallengeError.value = null;
      return;
    }
    await refreshAdminAuthState();
  } catch (e: unknown) {
    adminLoginError.value = (e as Error)?.message || "Sign in failed";
  } finally {
    adminLoginLoading.value = false;
  }
}

async function handleAdminTwoFactorChallenge() {
  twoFactorChallengeError.value = null;
  const code = twoFactorChallengeCode.value.trim();
  if (!code) {
    twoFactorChallengeError.value = "Enter your authentication code.";
    return;
  }
  twoFactorChallengeLoading.value = true;
  try {
    const response = twoFactorChallengeUseBackup.value
      ? await authClient.twoFactor.verifyBackupCode({ code })
      : await authClient.twoFactor.verifyTotp({ code });
    if (response.error) {
      throw new Error(response.error.message || "Invalid authentication code");
    }
    twoFactorChallengeRequired.value = false;
    await refreshAdminAuthState();
  } catch (e: unknown) {
    twoFactorChallengeError.value = (e as Error)?.message || "Invalid authentication code";
  } finally {
    twoFactorChallengeLoading.value = false;
  }
}

async function handleSaveAdminUsername() {
  usernameSetupError.value = null;
  const value = usernameSetupValue.value.trim();
  if (!/^[a-zA-Z0-9]{6,24}$/.test(value)) {
    usernameSetupError.value = "Username must be 6-24 letters or numbers.";
    return;
  }
  usernameSetupLoading.value = true;
  try {
    await convexClient.mutation(api.admin.claimAdminUsername, { username: value });
    await refreshAdminAuthState();
  } catch (e: unknown) {
    usernameSetupError.value = (e as Error)?.message || "Could not set username";
  } finally {
    usernameSetupLoading.value = false;
  }
}

async function handleEnableAdminTwoFactor() {
  twoFactorSetupError.value = null;
  if (!twoFactorSetupPassword.value) {
    twoFactorSetupError.value = "Enter your password to continue.";
    return;
  }
  twoFactorSetupLoading.value = true;
  try {
    const response = await authClient.twoFactor.enable({ password: twoFactorSetupPassword.value });
    if (response.error) {
      throw new Error(response.error.message || "Could not start 2FA setup");
    }
    const data = response.data as { totpURI?: string; backupCodes?: string[] | string } | null;
    const backupCodes = Array.isArray(data?.backupCodes)
      ? data.backupCodes
      : typeof data?.backupCodes === "string"
        ? [data.backupCodes]
        : [];
    twoFactorSetupData.value = { totpURI: data?.totpURI ?? "", backupCodes };
    twoFactorSetupPassword.value = "";
  } catch (e: unknown) {
    twoFactorSetupError.value = (e as Error)?.message || "Could not start 2FA setup";
  } finally {
    twoFactorSetupLoading.value = false;
  }
}

async function handleVerifyAdminTwoFactorSetup() {
  twoFactorSetupError.value = null;
  const code = twoFactorSetupCode.value.trim();
  if (!code) {
    twoFactorSetupError.value = "Enter the 6-digit code from your authenticator app.";
    return;
  }
  twoFactorSetupLoading.value = true;
  try {
    const response = await authClient.twoFactor.verifyTotp({ code });
    if (response.error) {
      throw new Error(response.error.message || "Invalid authentication code");
    }
    twoFactorSetupComplete.value = true;
    await refreshAdminAuthState();
  } catch (e: unknown) {
    twoFactorSetupError.value = (e as Error)?.message || "Invalid authentication code";
  } finally {
    twoFactorSetupLoading.value = false;
  }
}

const showAdminSignInGate = computed(
  () => !isSignedIn.value && !twoFactorChallengeRequired.value,
);
const adminStatusReady = computed(
  () => isSignedIn.value && adminStatusLoaded.value && adminStatus.value !== null,
);
const adminTwoFactorEnabled = computed(
  () => twoFactorSetupComplete.value || adminStatus.value?.twoFactorEnabled === true,
);
const showAdminNotAllowedGate = computed(
  () => adminStatusReady.value && adminStatus.value?.isAdmin !== true,
);
const showAdminUsernameSetupGate = computed(
  () =>
    adminStatusReady.value &&
    adminStatus.value?.isAdmin === true &&
    adminStatus.value?.usernameSetupRequired === true,
);
const showAdminPasswordSetupGate = computed(
  () =>
    adminStatusReady.value &&
    adminStatus.value?.isAdmin === true &&
    adminStatus.value?.passwordSetupRequired === true,
);
const showAdminTwoFactorSetupGate = computed(
  () =>
    adminStatusReady.value &&
    adminStatus.value?.isAdmin === true &&
    !showAdminUsernameSetupGate.value &&
    !showAdminPasswordSetupGate.value &&
    !adminTwoFactorEnabled.value,
);
const adminConsoleReady = computed(
  () =>
    adminStatusReady.value &&
    adminStatus.value?.isAdmin === true &&
    !showAdminUsernameSetupGate.value &&
    !showAdminPasswordSetupGate.value &&
    adminTwoFactorEnabled.value,
);

const usersSearch = ref("");
const adminsSearch = ref("");
const sessionsSearch = ref("");
const securitySearch = ref("");
const usersFilters = ref({
  status: "all",
  verified: "all",
  twoFactor: "all",
  subscription: "all",
});
const adminsFilters = ref({
  status: "all",
  verified: "all",
  twoFactor: "all",
  subscription: "all",
});

function matchesUserFilters(
  user: UserRow,
  filters: { status: string; verified: string; twoFactor: string; subscription: string },
): boolean {
  if (filters.status !== "all" && user.userStatus !== filters.status) return false;
  if (filters.verified === "verified" && !user.emailVerified) return false;
  if (filters.verified === "unverified" && user.emailVerified) return false;
  if (filters.twoFactor === "on" && !user.has2FA) return false;
  if (filters.twoFactor === "off" && user.has2FA) return false;
  if (filters.subscription !== "all" && user.subscriptionStatus !== filters.subscription) return false;
  return true;
}
const newUserForm = ref({ email: "", name: "", password: "" });
const creatingUser = ref(false);

async function handleCreateUser() {
  const form = newUserForm.value;
  mutationError.value = null;
  if (!form.email.trim() || !form.password) {
    mutationError.value = "Email and password are required.";
    return;
  }
  creatingUser.value = true;
  try {
    await convexClient.action(api.admin.createUser, {
      email: form.email.trim(),
      name: form.name.trim() || form.email.split("@")[0] || "Test user",
      password: form.password,
    });
    newUserForm.value = { email: "", name: "", password: "" };
    notify("User created. Verification email sent.", "success");
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to create user";
    notify("Failed to create user", "error");
  } finally {
    creatingUser.value = false;
  }
}

const filteredUsers = computed(() => {
  const q = usersSearch.value.trim().toLowerCase();
  return appUserRows.value.filter((u) => {
    if (!matchesUserFilters(u, usersFilters.value)) return false;
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.fullName || "").toLowerCase().includes(q) ||
      (u.firstName || "").toLowerCase().includes(q)
    );
  });
});

const filteredAdmins = computed(() => {
  const q = adminsSearch.value.trim().toLowerCase();
  return adminRows.value.filter((u) => {
    if (!matchesUserFilters(u, adminsFilters.value)) return false;
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.fullName || "").toLowerCase().includes(q) ||
      (u.firstName || "").toLowerCase().includes(q)
    );
  });
});

function exportUserRowsCsv(rows: UserRow[], filename: string) {
  downloadCsv(filename, buildUsersCsv(rows));
  notify(`Exported ${rows.length} row${rows.length === 1 ? "" : "s"} to CSV`, "success");
}

function handleExportUsersCsv() {
  exportUserRowsCsv(filteredUsers.value, "tallyduo-app-users.csv");
}

function handleExportAdminsCsv() {
  exportUserRowsCsv(filteredAdmins.value, "tallyduo-app-admins.csv");
}

function toggleUserExpansion(user: UserRow) {
  expandedUserId.value = expandedUserId.value === user._id ? null : user._id;
}

function toggleAuditExpansion(entryId: string) {
  expandedAuditId.value = expandedAuditId.value === entryId ? null : entryId;
}

function viewAdminAudit(user: UserRow) {
  auditAdminFilter.value = user._id;
  activeTab.value = "audit";
}

function clearAuditAdminFilter() {
  auditAdminFilter.value = null;
}

function activeFilterSearchLabel(search: string): string {
  const trimmed = search.trim();
  return trimmed ? `"${trimmed}"` : "the current filters";
}

function handleExportAuditCsv() {
  downloadCsv("tallyduo-admin-audit-log.csv", buildAuditCsv(filteredAuditLogs.value));
  notify(`Exported ${filteredAuditLogs.value.length} audit row${filteredAuditLogs.value.length === 1 ? "" : "s"} to CSV`, "success");
}

function handleSendAdminReport() {
  showConfirm({
    title: "Send Admin Report",
    message: "Send the weekly admin report email to all app admins now?",
    confirmLabel: "Send Report",
    action: async () => {
      await convexClient.action(api.admin.sendAdminReportNow, {});
    },
  });
}

const filteredSessionsBySearch = computed(() => {
  const q = sessionsSearch.value.trim().toLowerCase();
  if (!q) return filteredSessions.value;
  return filteredSessions.value.filter((s) =>
    s.userId.toLowerCase().includes(q) ||
    s.token.toLowerCase().includes(q),
  );
});

const filteredSecurityEvents = computed(() => {
  const q = securitySearch.value.trim().toLowerCase();
  if (!q) return securityEvents.value;
  return securityEvents.value.filter((e) =>
    e.type.toLowerCase().includes(q) ||
    eventLabel(e.type).toLowerCase().includes(q) ||
    e.email.toLowerCase().includes(q),
  );
});

const filteredAuditLogs = computed(() => {
  const q = auditSearch.value.trim().toLowerCase();
  if (!q) return auditLogs.value;
  return auditLogs.value.filter((entry) =>
    entry.adminEmail.toLowerCase().includes(q) ||
    entry.action.toLowerCase().includes(q) ||
    entry.summary.toLowerCase().includes(q) ||
    (entry.targetEmail ?? "").toLowerCase().includes(q) ||
    (entry.targetUserId ?? "").toLowerCase().includes(q),
  );
});

const tabs = [
  { id: "overview", label: "Overview", icon: "layout-grid", description: "Platform health, key metrics and quick actions." },
  { id: "admins", label: "Admins", icon: "users", description: "Dedicated app-level administrator accounts." },
  { id: "users", label: "Users", icon: "user", description: "Household user accounts, subscriptions and support tools." },
  { id: "audit", label: "Audit", icon: "list", description: "Immutable record of every app-admin action." },
  { id: "security", label: "Security", icon: "shield", description: "Authentication activity, lockouts and resets." },
  { id: "ocr", label: "OCR", icon: "camera", description: "Receipt OCR usage and monthly quota overrides." },
  { id: "settings", label: "Settings", icon: "settings", description: "Password policy and admin console configuration." },
  { id: "health", label: "System Health", icon: "activity", description: "Database, storage and service diagnostics." },
] as const;

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}
const mutationError = ref<string | null>(null);
const accessDenied = computed(() => {
  if (!isSignedIn.value) return true;
  if (showAdminTwoFactorSetupGate.value || showAdminUsernameSetupGate.value || showAdminPasswordSetupGate.value) return false;
  if (adminStatus.value && !adminStatus.value.isAdmin) return true;
  const messages = [
    usersQuery.error.value?.message,
    sessionsQuery.error.value?.message,
    statsQuery.error.value?.message,
    systemHealthQuery.error.value?.message,
  ].filter((message): message is string => Boolean(message));
  return messages.some((message) => message.toLowerCase().includes("unauthorized"));
});
const queryError = computed(() => {
  const queries = [usersQuery, sessionsQuery, statsQuery, securityEventsQuery, securityStatsQuery, ocrUsageQuery, ocrAbuseAlertsQuery, authSettingsQuery, invitesQuery, systemHealthQuery, auditLogQuery];
  for (const q of queries) {
    if (q.error.value) return q.error.value.message;
  }
  return null;
});
const error = computed(() => queryError.value);
const loading = computed(() =>
  usersQuery.isPending.value ||
  sessionsQuery.isPending.value ||
  statsQuery.isPending.value ||
  securityEventsQuery.isPending.value ||
  securityStatsQuery.isPending.value ||
  ocrUsageQuery.isPending.value ||
  ocrAbuseAlertsQuery.isPending.value ||
  authSettingsQuery.isPending.value ||
  invitesQuery.isPending.value,
);
const confirmDialog = ref<{
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  variant: "default" | "danger";
  requireText?: string;
  action: (() => Promise<void>) | null;
}>({
  isOpen: false,
  title: "",
  message: "",
  confirmLabel: "",
  variant: "default",
  action: null,
});

function showConfirm(opts: {
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: "default" | "danger";
  requireText?: string;
  action: () => Promise<void>;
}) {
  confirmDialog.value = {
    isOpen: true,
    title: opts.title,
    message: opts.message,
    confirmLabel: opts.confirmLabel || "Confirm",
    variant: opts.variant || "default",
    requireText: opts.requireText,
    action: opts.action,
  };
}

async function handleConfirmAction() {
  if (confirmDialog.value.action) {
    mutationError.value = null;
    try {
      await confirmDialog.value.action();
    } catch (e: unknown) {
      mutationError.value = (e as Error)?.message || "Action failed";
      notify("Action failed", "error");
    }
  }
  confirmDialog.value.isOpen = false;
}

function handleCloseConfirm() {
  confirmDialog.value.isOpen = false;
}

const isLastAdmin = computed(() => stats.value?.adminCount === 1);

async function handleDeleteSession(sessionId: string) {
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.deleteSession, { sessionId: sessionId });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to delete session";
  }
}

async function handleVerifyEmail(userId: string) {
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.setUserEmailVerified, { userId: userId });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to verify email";
    notify("Failed to verify email", "error");
  }
}

async function handleResendVerification(userId: string) {
  mutationError.value = null;
  try {
    await convexClient.action(api.admin.resendVerificationEmail, { userId });
    notify("Verification email sent", "success");
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to resend verification email";
    notify("Failed to resend verification email", "error");
  }
}

async function handleSendPasswordReset(userId: string) {
  mutationError.value = null;
  try {
    await convexClient.action(api.admin.sendPasswordResetEmail, { userId });
    notify("Password reset email sent", "success");
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to send password reset email";
    notify("Failed to send password reset email", "error");
  }
}

function handleRevokeAllSessions(user: UserRow) {
  showConfirm({
    title: "Revoke All Sessions",
    message: `This signs ${user.email} out of every session. They will need to sign in again.`,
    confirmLabel: "Revoke All Sessions",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.revokeAllUserSessions, { userId: user._id });
    },
  });
}

function handleResetTwoFactor(user: UserRow) {
  showConfirm({
    title: "Reset Two-Factor Authentication",
    message: `This disables 2FA for ${user.email}, revokes their sessions and deletes their authenticator setup. They will need to enrol again.`,
    confirmLabel: "Reset 2FA",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.resetUserTwoFactor, { userId: user._id });
    },
  });
}

function handleRevokeOtherAdminSessions() {
  showConfirm({
    title: "Revoke Other Admin Sessions",
    message: "This signs every other app admin out of all their sessions. Your own session stays active.",
    confirmLabel: "Revoke Other Admin Sessions",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.revokeAllAdminSessions, {});
    },
  });
}

async function handleDisableUser(userId: string) {
  showConfirm({
    title: "Disable User",
    message: "This user will be unable to sign in. You can re-enable or archive them later.",
    confirmLabel: "Disable",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.disableUser, { userId: userId });
    },
  });
}

async function handleReenableUser(userId: string) {
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.reenableUser, { userId: userId });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to re-enable user";
    notify("Failed to re-enable user", "error");
  }
}

async function handleArchiveUser(userId: string) {
  showConfirm({
    title: "Archive User",
    message: "This user will be moved to the archive and can be purged later. This is reversible.",
    confirmLabel: "Archive",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.archiveUser, { userId: userId });
    },
  });
}

async function handleDeleteUser(userId: string) {
  showConfirm({
    title: "Delete User",
    message: "This will permanently remove the user and their sessions. This cannot be undone.",
    confirmLabel: "Delete",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.deleteUser, { userId: userId });
    },
  });
}

async function handlePurgeUser(userId: string) {
  showConfirm({
    title: "Permanently Delete User",
    message: "This permanently deletes the user's sign-in account, profile and legacy auth data. Their household memberships and expense records are not deleted. This cannot be undone.",
    confirmLabel: "Permanently Delete",
    variant: "danger",
    requireText: "PURGE",
    action: async () => {
      await convexClient.mutation(api.admin.purgeUser, { userId: userId });
    },
  });
}

async function handleToggleAdmin(userId: string, isAdmin: boolean) {
  mutationError.value = null;
  if (!isAdmin && isLastAdmin.value) {
    mutationError.value = "Cannot remove admin from the last admin. Promote another user first.";
    notify("Cannot remove the last admin", "error");
    return;
  }
  try {
    await convexClient.mutation(api.admin.setUserAdmin, { userId: userId, isAdmin });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to update admin status";
    notify("Failed to update admin status", "error");
  }
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString();
}

// --- OCR Quota ---

function openOcrGrantModal(userId: string, email: string) {
  ocrGrantDialog.value = { isOpen: true, userId, email };
}

function handleCloseOcrGrant() {
  ocrGrantDialog.value.isOpen = false;
}

async function handleOcrGrant(amount: number, reason: string) {
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.grantOcrIncrease, {
      userId: ocrGrantDialog.value.userId,
      additionalScans: amount,
      reason: reason || undefined,
    });
    ocrGrantDialog.value.isOpen = false;
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to grant OCR increase";
    notify("Failed to grant OCR increase", "error");
  }
}

// --- Invite Management ---

async function handleCancelInvite(inviteId: string) {
  showConfirm({
    title: "Cancel Invitation",
    message: "This will invalidate the invitation link. The invited person won't be able to join with this link.",
    confirmLabel: "Cancel Invitation",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.cancelInvite, {
        inviteId: inviteId as never,
      });
    },
  });
}

async function handleSaveAuthSettings() {
  const form = authSettingsForm.value;
  if (!Number.isInteger(form.minLength) || form.minLength < 1) {
    mutationError.value = "Minimum length must be a positive integer.";
    return;
  }
  if (!Number.isInteger(form.minScore) || form.minScore < 0 || form.minScore > 4) {
    mutationError.value = "Password score must be an integer between 0 and 4.";
    return;
  }
  if (!Number.isInteger(form.maxAttempts) || form.maxAttempts < 1) {
    mutationError.value = "Max attempts must be a positive integer.";
    return;
  }
  if (!Number.isInteger(form.lockTimeMinutes) || form.lockTimeMinutes < 1) {
    mutationError.value = "Lock time must be a positive integer (minutes).";
    return;
  }
  authSettingsSaving.value = true;
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.updateAuthSettings, {
      minLength: form.minLength,
      requireUppercase: form.requireUppercase,
      requireLowercase: form.requireLowercase,
      requireNumber: form.requireNumber,
      requireSymbol: form.requireSymbol,
      minScore: form.minScore,
      maxAttempts: form.maxAttempts,
      lockTimeMinutes: form.lockTimeMinutes,
    });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to save auth settings";
    notify("Failed to save auth settings", "error");
  } finally {
    authSettingsSaving.value = false;
  }
}

function handleEditSubscription(user: UserRow) {
  const current = (user.subscriptionStatus as SubscriptionStatus) || "none";
  subscriptionDialog.value = {
    isOpen: true,
    userId: user._id,
    email: user.email,
    status: SUBSCRIPTION_STATUSES.includes(current) ? current : "none",
    endsAt: user.subscriptionEndsAt ? new Date(user.subscriptionEndsAt).toISOString().slice(0, 10) : "",
  };
}

function handleCloseSubscription() {
  subscriptionDialog.value.isOpen = false;
}

async function handleSaveSubscription() {
  const dlg = subscriptionDialog.value;
  if (!dlg.userId) return;
  if (!SUBSCRIPTION_STATUSES.includes(dlg.status)) {
    mutationError.value = "Invalid subscription status.";
    return;
  }
  let endsAt: number | undefined;
  if (dlg.endsAt) {
    const parsed = new Date(dlg.endsAt + "T23:59:59Z").getTime();
    if (isNaN(parsed)) {
      mutationError.value = "Invalid subscription end date.";
      return;
    }
    endsAt = parsed;
  }
  subscriptionSaving.value = true;
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.updateSubscriptionStatus, {
      userId: dlg.userId,
      subscriptionStatus: dlg.status,
      subscriptionEndsAt: endsAt,
    });
    subscriptionDialog.value.isOpen = false;
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to update subscription status";
    notify("Failed to update subscription status", "error");
  } finally {
    subscriptionSaving.value = false;
  }
}

function userStatusText(status: string): string {
  if (status === "disabled") return "Disabled";
  if (status === "archived") return "Archived";
  return "Active"; // includes undefined/null (legacy users)
}

function adminSourceLabel(source?: string | null): string {
  if (source === "env") return "Env allowlist";
  if (source === "role") return "Role";
  if (source === "both") return "Env + role";
  return "—";
}

function userStatusBadgeVariant(status: string): "ok" | "warn" | "muted" {
  if (status === "disabled") return "warn";
  if (status === "archived") return "muted";
  return "ok";
}

function subscriptionBadgeVariant(status: string): "ok" | "warn" | "info" | "muted" {
  if (status === "active") return "ok";
  if (status === "trialing") return "info";
  if (status === "past_due") return "warn";
  return "muted";
}

function userInitial(email: string): string {
  return (email.trim()[0] ?? "?").toUpperCase();
}

function auditStateRows(state: string | null): Array<{ label: string; value: string }> {
  if (!state) return [];
  try {
    const parsed = JSON.parse(state) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    return Object.entries(parsed as Record<string, unknown>).map(([key, value]) => ({
      label: key
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (character) => character.toUpperCase()),
      value:
        value === null || value === undefined
          ? "—"
          : typeof value === "string"
            ? value
            : JSON.stringify(value),
    }));
  } catch {
    return [];
  }
}

function inviteBadgeVariant(status: string): "ok" | "warn" | "muted" {
  if (status === "accepted") return "ok";
  if (status === "cancelled") return "warn";
  return "muted";
}

function isActive(status: string): boolean {
  return !status || status === "active";
}

function userActionItems(user: UserRow) {
  const items: Array<{
    label: string;
    action: () => void;
    variant?: "default" | "danger";
    disabled?: boolean;
    ariaLabel?: string;
  }> = [];

  items.push({
    label: expandedUserId.value === user._id ? "Hide details" : "View details",
    action: () => toggleUserExpansion(user),
  });
  items.push({ label: "Edit subscription", action: () => handleEditSubscription(user) });

  if (!user.emailVerified) {
    items.push({ label: "Verify Email", action: () => handleVerifyEmail(user._id) });
    items.push({ label: "Resend verification", action: () => handleResendVerification(user._id) });
  }

  items.push({ label: "Send password reset", action: () => handleSendPasswordReset(user._id) });

  const envManagedAdmin = user.isAdmin && (user.adminSource === "env" || user.adminSource === "both");
  const adminLabel = user.isAdmin
    ? envManagedAdmin
      ? "Remove Admin (env allowlist)"
      : "Remove Admin"
    : "Make Admin";
  const adminDisabled = (user.isAdmin && isLastAdmin.value) || envManagedAdmin;
  items.push({
    label: adminLabel,
    action: () => handleToggleAdmin(user._id, !user.isAdmin),
    disabled: adminDisabled,
  });

  if (user.isAdmin) {
    items.push({ label: "View audit", action: () => viewAdminAudit(user) });
  }

  items.push({
    label: selectedUserId.value === user._id ? "Hide Sessions" : "Sessions",
    action: () => viewSessions(user._id),
  });

  items.push({
    label: "Revoke all sessions",
    action: () => handleRevokeAllSessions(user),
    variant: "danger",
  });

  if (user.has2FA && user.email !== adminStatus.value?.email) {
    items.push({
      label: "Reset 2FA",
      action: () => handleResetTwoFactor(user),
      variant: "danger",
    });
  }

  if (isActive(user.userStatus)) {
    items.push({
      label: "Disable",
      action: () => handleDisableUser(user._id),
      variant: "danger",
    });
    items.push({
      label: "Delete",
      action: () => handleDeleteUser(user._id),
      variant: "danger",
      disabled: user.isAdmin && isLastAdmin.value,
      ariaLabel: `Delete user ${user.email}`,
    });
  }

  if (user.userStatus === "disabled") {
    items.push({ label: "Re-enable", action: () => handleReenableUser(user._id) });
    items.push({
      label: "Archive",
      action: () => handleArchiveUser(user._id),
      variant: "danger",
    });
    items.push({
      label: "Delete",
      action: () => handleDeleteUser(user._id),
      variant: "danger",
      disabled: user.isAdmin && isLastAdmin.value,
      ariaLabel: `Delete user ${user.email}`,
    });
  }

  if (user.userStatus === "archived") {
    items.push({ label: "Restore", action: () => handleReenableUser(user._id) });
    items.push({
      label: "Purge",
      action: () => handlePurgeUser(user._id),
      variant: "danger",
      ariaLabel: `Purge user ${user.email}`,
    });
  }

  return items;
}

function eventLabel(type: string): string {
  const labels: Record<string, string> = {
    password_reset_request: "Reset Request",
    password_changed: "Password Changed",
    reset_rate_limited: "Rate Limited",
    reset_blocked_locked: "Blocked (Locked)",
    reset_blocked_too_soon: "Blocked (Too Soon)",
  };
  return labels[type] || type;
}

function eventBadgeVariant(type: string): "ok" | "warn" | "muted" {
  if (type === "password_changed") return "ok";
  if (type.startsWith("reset_blocked") || type === "reset_rate_limited") return "warn";
  return "muted";
}

function sessionBadgeVariant(expired: boolean): "ok" | "muted" {
  return expired ? "muted" : "ok";
}

function viewSessions(userId: string) {
  selectedUserId.value = selectedUserId.value === userId ? null : userId;
}

const filteredSessions = computed(() => {
  if (!selectedUserId.value) return sessions.value;
  return sessions.value.filter((s) => s.userId === selectedUserId.value);
});

const ocrAbuseAlertsEnriched = computed(() => {
  return ocrAbuseAlerts.value.map((a) => {
    const user = users.value.find((u) => u._id === a.userId);
    return {
      userId: a.userId,
      email: user?.email ?? a.userId.slice(0, 12) + "...",
      scans: a.scans,
    };
  });
});
</script>

<template>
  <div class="admin-shell" :class="{ 'admin-shell--console': adminConsoleReady }">
    <header class="admin-topbar">
      <div class="admin-topbar__brand">
        <NuxtLink to="/int/aa" class="admin-brand" aria-label="TallyDuo Admin home">
          <span class="admin-brand__mark" aria-hidden="true"><Icon name="brand" :size="20" /></span>
          <span class="admin-brand__name">TallyDuo</span>
        </NuxtLink>
        <span class="admin-badge">Admin console</span>
      </div>
      <div class="admin-topbar__actions">
        <span
          v-if="isSignedIn"
          class="admin-topbar__identity"
          :title="`Signed in as ${adminStatus?.username || adminStatus?.email || 'admin'}`"
        >
          Signed in as <strong>{{ adminStatus?.username || adminStatus?.email || "admin" }}</strong>
        </span>
        <NuxtLink v-if="!isSignedIn" to="/" class="admin-topbar__link">Public app</NuxtLink>
        <button
          v-if="isSignedIn"
          type="button"
          class="admin-topbar__link"
          @click="signOut()"
        >
          Sign out
        </button>
      </div>
    </header>
    <div class="admin-body">
      <main class="admin-main">
        <div class="admin-main__inner">

    <!-- Dedicated admin sign-in gate -->
    <div v-if="showAdminSignInGate" class="admin-gate">
      <div class="admin-gate__card">
        <h2 class="admin-gate__title">Admin sign in</h2>
        <p class="admin-gate__desc">
          Sign in with your TallyDuo admin account. Two-factor authentication is required.
        </p>
        <p v-if="adminLoginError" class="admin-gate__error" role="alert">{{ adminLoginError }}</p>
        <form class="admin-gate__form" @submit.prevent="handleAdminSignIn">
          <div class="admin-gate__field">
            <label class="hhb-label" for="admin-login-email">Admin username or bootstrap email</label>
            <input
              id="admin-login-email"
              v-model="adminLoginForm.email"
              type="text"
              class="hhb-input"
              autocomplete="username"
              placeholder="Username (or email for first-time setup)"
              required
            >
          </div>
          <div class="admin-gate__field">
            <label class="hhb-label" for="admin-login-password">Password</label>
            <input
              id="admin-login-password"
              v-model="adminLoginForm.password"
              type="password"
              class="hhb-input"
              autocomplete="current-password"
              required
            >
          </div>
          <button
            type="submit"
            class="hhb-btn hhb-btn--primary admin-gate__submit"
            :disabled="adminLoginLoading"
          >
            {{ adminLoginLoading ? "Signing in..." : "Sign in" }}
          </button>
        </form>
        <p class="admin-gate__hint">
          Need to verify your email or reset your password?
          <a href="/verify-email">Verify email</a> · <a href="/">Main site</a>
        </p>
      </div>
    </div>

    <!-- 2FA challenge during admin sign-in -->
    <div v-else-if="twoFactorChallengeRequired" class="admin-gate">
      <div class="admin-gate__card">
        <h2 class="admin-gate__title">Two-factor authentication</h2>
        <p class="admin-gate__desc">
          {{ twoFactorChallengeUseBackup
            ? "Enter one of your backup codes."
            : "Enter the 6-digit code from your authenticator app." }}
        </p>
        <p v-if="twoFactorChallengeError" class="admin-gate__error" role="alert">{{ twoFactorChallengeError }}</p>
        <form class="admin-gate__form" @submit.prevent="handleAdminTwoFactorChallenge">
          <div class="admin-gate__field">
            <label class="hhb-label" for="admin-2fa-code">
              {{ twoFactorChallengeUseBackup ? "Backup code" : "Authentication code" }}
            </label>
            <input
              id="admin-2fa-code"
              v-model="twoFactorChallengeCode"
              type="text"
              class="hhb-input"
              inputmode="numeric"
              :autocomplete="twoFactorChallengeUseBackup ? 'one-time-code' : 'one-time-code'"
              required
            >
          </div>
          <button
            type="submit"
            class="hhb-btn hhb-btn--primary admin-gate__submit"
            :disabled="twoFactorChallengeLoading"
          >
            {{ twoFactorChallengeLoading ? "Verifying..." : "Verify" }}
          </button>
        </form>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary admin-gate__link"
          @click="twoFactorChallengeUseBackup = !twoFactorChallengeUseBackup; twoFactorChallengeCode = ''; twoFactorChallengeError = null"
        >
          {{ twoFactorChallengeUseBackup ? "Use authenticator code instead" : "Use a backup code" }}
        </button>
      </div>
    </div>

    <!-- Signed in, waiting for admin status -->
    <div v-else-if="isSignedIn && !adminStatusLoaded" class="admin-content">
      <div class="hhb-skeleton hhb-skeleton--lg" style="max-width: 12rem" />
      <div class="admin-skeleton-rows">
        <div v-for="n in 4" :key="n" class="admin-skeleton-row">
          <span class="hhb-skeleton" style="max-width: 14rem" />
          <span class="hhb-skeleton" style="max-width: 8rem" />
          <span class="hhb-skeleton hhb-skeleton--sm" style="max-width: 4rem" />
          <span class="hhb-skeleton hhb-skeleton--sm" style="max-width: 6rem" />
        </div>
      </div>
    </div>

    <!-- Admin password setup incomplete -->
    <div v-else-if="showAdminPasswordSetupGate" class="admin-gate">
      <div class="admin-gate__card">
        <h2 class="admin-gate__title">Finish your admin setup</h2>
        <p class="admin-gate__desc">
          Use the one-time setup link sent to your email to set your admin password, then sign in again.
        </p>
        <a href="/reset-password" class="hhb-btn hhb-btn--primary admin-gate__submit">Open setup page</a>
        <button type="button" class="hhb-btn hhb-btn--secondary admin-gate__link" @click="signOut()">Sign out</button>
      </div>
    </div>

    <!-- Admin must choose a username before entering the console -->
    <div v-else-if="showAdminUsernameSetupGate" class="admin-gate">
      <div class="admin-gate__card">
        <h2 class="admin-gate__title">Choose your admin username</h2>
        <p class="admin-gate__desc">
          App admins sign in at /int/aa with a username, password and 2FA code. Your email will only be used for verification, recovery and notifications.
        </p>
        <p v-if="usernameSetupError" class="admin-gate__error" role="alert">{{ usernameSetupError }}</p>
        <form class="admin-gate__form" @submit.prevent="handleSaveAdminUsername">
          <div class="admin-gate__field">
            <label class="hhb-label" for="admin-username-setup">Username</label>
            <input
              id="admin-username-setup"
              v-model="usernameSetupValue"
              type="text"
              class="hhb-input"
              autocomplete="username"
              placeholder="6-24 letters or numbers"
              minlength="6"
              maxlength="24"
              required
            >
          </div>
          <button type="submit" class="hhb-btn hhb-btn--primary admin-gate__submit" :disabled="usernameSetupLoading">
            {{ usernameSetupLoading ? "Saving..." : "Save username" }}
          </button>
        </form>
      </div>
    </div>

    <!-- Signed in but not an app admin -->
    <div v-else-if="showAdminNotAllowedGate || accessDenied" class="admin-error">
      <p>You don't have access to this page.</p>
      <button type="button" class="hhb-btn hhb-btn--secondary" @click="signOut()">Sign out</button>
    </div>

    <!-- Admin without 2FA must enrol before entering the console -->
    <div v-else-if="showAdminTwoFactorSetupGate" class="admin-gate">
      <div class="admin-gate__card">
        <h2 class="admin-gate__title">Enable two-factor authentication</h2>
        <p class="admin-gate__desc">
          App administrators must enable two-factor authentication before using the admin console.
        </p>
        <p v-if="twoFactorSetupError" class="admin-gate__error" role="alert">{{ twoFactorSetupError }}</p>

        <form v-if="!twoFactorSetupData" class="admin-gate__form" @submit.prevent="handleEnableAdminTwoFactor">
          <div class="admin-gate__field">
            <label class="hhb-label" for="admin-2fa-password">Confirm your password</label>
            <input
              id="admin-2fa-password"
              v-model="twoFactorSetupPassword"
              type="password"
              class="hhb-input"
              autocomplete="current-password"
              required
            >
          </div>
          <button
            type="submit"
            class="hhb-btn hhb-btn--primary admin-gate__submit"
            :disabled="twoFactorSetupLoading"
          >
            {{ twoFactorSetupLoading ? "Preparing..." : "Set up 2FA" }}
          </button>
        </form>

        <div v-else class="admin-gate__setup">
          <p class="admin-gate__desc">
            Add this account to your authenticator app using the URI below, then confirm with a code.
          </p>
          <div
            v-if="twoFactorQrDataUri"
            class="admin-gate__qr"
            role="img"
            aria-label="QR code for authenticator setup"
            :style="{ backgroundImage: `url(${twoFactorQrDataUri})` }"
          />
          <code class="admin-gate__uri">{{ twoFactorSetupData.totpURI }}</code>
          <div v-if="twoFactorSetupData.backupCodes.length" class="admin-gate__backup">
            <h3 class="admin-gate__subtitle">Backup codes</h3>
            <p class="admin-gate__desc">Store these somewhere safe. Each can be used once.</p>
            <ul class="admin-gate__codes">
              <li v-for="code in twoFactorSetupData.backupCodes" :key="code">{{ code }}</li>
            </ul>
          </div>
          <form class="admin-gate__form" @submit.prevent="handleVerifyAdminTwoFactorSetup">
            <div class="admin-gate__field">
              <label class="hhb-label" for="admin-2fa-setup-code">Authentication code</label>
              <input
                id="admin-2fa-setup-code"
                v-model="twoFactorSetupCode"
                type="text"
                class="hhb-input"
                inputmode="numeric"
                autocomplete="one-time-code"
                required
              >
            </div>
            <button
              type="submit"
              class="hhb-btn hhb-btn--primary admin-gate__submit"
              :disabled="twoFactorSetupLoading"
            >
              {{ twoFactorSetupLoading ? "Verifying..." : "Verify and enable 2FA" }}
            </button>
          </form>
        </div>
      </div>
    </div>

    <div v-else-if="loading" class="admin-content">
      <div class="hhb-skeleton hhb-skeleton--lg" style="max-width: 12rem" />
      <div class="admin-skeleton-rows">
        <div v-for="n in 4" :key="n" class="admin-skeleton-row">
          <span class="hhb-skeleton" style="max-width: 14rem" />
          <span class="hhb-skeleton" style="max-width: 8rem" />
          <span class="hhb-skeleton hhb-skeleton--sm" style="max-width: 4rem" />
          <span class="hhb-skeleton hhb-skeleton--sm" style="max-width: 6rem" />
        </div>
      </div>
    </div>

    <div v-else-if="error" class="admin-error">{{ error }}</div>

    <div v-else-if="adminConsoleReady" class="admin-content">
      <div v-if="mutationError" class="admin-error admin-error--inline" role="alert">
        <span>{{ mutationError }}</span>
        <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="mutationError = null">
          Dismiss
        </button>
      </div>
      <AppTabs v-model="activeTab" :tabs="tabs" aria-label="Admin sections" />

      <!-- Overview tab -->
      <div v-if="activeTab === 'overview'" role="tabpanel" class="admin-tab-panel">
        <div class="hhb-row" style="justify-content: flex-end">
          <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="handleSendAdminReport">
            Send admin report now
          </button>
        </div>
        <div v-if="stats" class="admin-stats">
          <div class="admin-stat">
            <span class="admin-stat__label">Total Users</span>
            <span class="admin-stat__value">{{ stats.totalUsers }}</span>
          </div>
          <div class="admin-stat">
            <span class="admin-stat__label">Verified</span>
            <span class="admin-stat__value">{{ stats.verifiedUsers }}</span>
          </div>
          <div class="admin-stat">
            <span class="admin-stat__label">Admins</span>
            <span class="admin-stat__value">{{ stats.adminCount }}</span>
          </div>
          <div class="admin-stat">
            <span class="admin-stat__label">Active Sessions</span>
            <span class="admin-stat__value">{{ stats.activeSessions }}</span>
          </div>
        </div>

        <!-- Quick stats: System Health summary -->
        <section v-if="systemHealth" class="admin-section">
          <h2 class="admin-section__title">System Status</h2>
          <div class="admin-health-status">
            <span
              class="admin-health-badge"
              :class="{ 'admin-health-badge--healthy': systemHealth.status === 'healthy', 'admin-health-badge--degraded': systemHealth.status === 'degraded' }"
            >
              <Icon :name="systemHealth.status === 'healthy' ? 'check' : 'alert-triangle'" :size="14" />
              {{ systemHealth.status === "healthy" ? "Healthy" : "Degraded" }}
            </span>
          </div>
        </section>

        <!-- Quick stats: OCR abuse alerts summary -->
        <section v-if="ocrAbuseAlertsEnriched.length > 0" class="admin-section">
          <h2 class="admin-section__title">OCR Abuse Alerts</h2>
          <p class="admin-stat__label">{{ ocrAbuseAlertsEnriched.length }} user(s) exceeded {{ ocrAbuseThreshold }} scans this month.</p>
          <button class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="activeTab = 'ocr'">View OCR details &rarr;</button>
        </section>

        <!-- Quick stats: Security summary -->
        <section v-if="securityStats" class="admin-section">
          <h2 class="admin-section__title">Security Summary</h2>
          <div class="admin-stats">
            <div class="admin-stat">
              <span class="admin-stat__label">Total Events</span>
              <span class="admin-stat__value">{{ securityStats.totalEvents }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Last 24h</span>
              <span class="admin-stat__value">{{ securityStats.recentEvents }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Rate Limited</span>
              <span class="admin-stat__value">{{ securityStats.rateLimited }}</span>
            </div>
          </div>
        </section>

        <!-- Invitations on overview -->
        <section class="admin-section">
          <h2 class="admin-section__title">Invitations</h2>
          <div v-if="invites.length === 0" class="admin-empty">
            No invitations sent.
            <span class="admin-empty__hint">Invitations will appear here when users invite members.</span>
          </div>
          <table v-else class="admin-table">
            <thead>
              <tr>
                <th>Invited email</th>
                <th>Status</th>
                <th>Attempted email</th>
                <th>Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="invite in invites" :key="invite._id">
                <td class="admin-table__email"><span class="hhb-truncate" :title="invite.invitedEmail">{{ invite.invitedEmail }}</span></td>
                <td>
                  <Badge :variant="inviteBadgeVariant(invite.status)" :label="invite.status" />
                </td>
                <td class="admin-table__email">
                  <template v-if="invite.attemptedEmail">
                    {{ invite.attemptedEmail }}
                    <Badge variant="warn" label="Mismatch" />
                  </template>
                  <template v-else>&mdash;</template>
                </td>
                <td class="admin-table__date">{{ formatDate(invite.expiresAt) }}</td>
                <td class="admin-table__actions">
                  <button
                    v-if="invite.status === 'sent'"
                    class="hhb-btn hhb-btn--danger hhb-btn--sm"
                    @click="handleCancelInvite(invite._id)"
                  >
                    Cancel
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

      </div>

      <!-- Admins tab -->
      <div v-if="activeTab === 'admins'" role="tabpanel" class="admin-tab-panel">
        <section class="admin-section">
          <div class="hhb-row" style="justify-content: space-between; flex-wrap: wrap; gap: var(--hhb-space-3)">
            <div>
              <h2 class="admin-section__title">App admins</h2>
              <p class="admin-section__desc">
                Users with full access to this admin console. Promote users from the Users tab.
              </p>
            </div>
            <div class="admin-search">
              <input
                v-model="adminsSearch"
                type="search"
                class="admin-search__input"
                placeholder="Search by email or name..."
                aria-label="Search admins"
              >
            </div>
          </div>
          <div class="admin-filters">
            <select v-model="adminsFilters.status" class="admin-filter-select" aria-label="Filter admins by status">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
              <option value="archived">Archived</option>
            </select>
            <select v-model="adminsFilters.verified" class="admin-filter-select" aria-label="Filter admins by email verification">
              <option value="all">Any verification</option>
              <option value="verified">Verified</option>
              <option value="unverified">Unverified</option>
            </select>
            <select v-model="adminsFilters.twoFactor" class="admin-filter-select" aria-label="Filter admins by 2FA">
              <option value="all">Any 2FA</option>
              <option value="on">2FA on</option>
              <option value="off">2FA off</option>
            </select>
            <select v-model="adminsFilters.subscription" class="admin-filter-select" aria-label="Filter admins by subscription">
              <option value="all">Any subscription</option>
              <option value="none">None</option>
              <option value="active">Active</option>
              <option value="trialing">Trialing</option>
              <option value="past_due">Past due</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
              <option value="local_test">Local test</option>
            </select>
            <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="handleExportAdminsCsv">
              Export CSV
            </button>
            <button type="button" class="hhb-btn hhb-btn--danger hhb-btn--sm" @click="handleRevokeOtherAdminSessions">
              Revoke other admin sessions
            </button>
          </div>
          <div v-if="adminRows.length === 0" class="admin-empty">
            No app admins yet.
            <span class="admin-empty__hint">Promote a user from the Users tab.</span>
          </div>
          <div v-else-if="filteredAdmins.length === 0" class="admin-empty">
            No app admins match {{ activeFilterSearchLabel(adminsSearch) }}.
            <span class="admin-empty__hint">Try a different search term or clear the filters.</span>
          </div>
          <table v-else class="admin-table admin-table--responsive">
            <thead>
              <tr>
                <th>User</th>
                <th>Status</th>
                <th>Plan</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="user in filteredAdmins" :key="user._id">
                <tr>
                  <td data-label="User">
                    <div class="admin-user-cell">
                      <span class="admin-user-avatar" aria-hidden="true">{{ userInitial(user.email) }}</span>
                      <div class="admin-user-cell__body">
                        <span class="admin-user-cell__email hhb-truncate" :title="user.email">{{ user.email }}</span>
                        <span v-if="user.fullName || user.firstName" class="admin-user-cell__name">{{ user.fullName || user.firstName }}</span>
                        <span class="admin-user-cell__chips">
                          <Badge :variant="user.emailVerified ? 'ok' : 'warn'" :label="user.emailVerified ? 'Verified' : 'Unverified'" />
                          <Badge :variant="user.has2FA ? 'ok' : 'muted'" :label="user.has2FA ? '2FA on' : '2FA off'" />
                          <Badge :variant="user.adminSource === 'env' || user.adminSource === 'both' ? 'warn' : 'muted'" :label="adminSourceLabel(user.adminSource)" />
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Status">
                    <Badge :variant="userStatusBadgeVariant(user.userStatus)" :label="userStatusText(user.userStatus)" />
                  </td>
                  <td data-label="Plan">
                    <Badge :variant="subscriptionBadgeVariant(user.subscriptionStatus)" :label="user.subscriptionStatus" />
                  </td>
                  <td class="admin-table__actions">
                    <button
                      class="hhb-btn hhb-btn--secondary hhb-btn--sm admin-action-subscription"
                      :aria-label="`Edit subscription for ${user.email}`"
                      @click="handleEditSubscription(user)"
                    >
                      Subscription
                    </button>
                    <ActionMenu :items="userActionItems(user)" :label="`More actions for ${user.email}`" />
                    <button
                      type="button"
                      class="admin-chevron-btn"
                      :class="{ 'is-expanded': expandedUserId === user._id }"
                      :aria-expanded="expandedUserId === user._id"
                      :aria-controls="`admin-details-${user._id}`"
                      :aria-label="expandedUserId === user._id ? `Hide details for ${user.email}` : `View details for ${user.email}`"
                      @click="toggleUserExpansion(user)"
                    >
                      <Icon name="chevron-down" :size="18" />
                    </button>
                  </td>
                </tr>
                <tr v-if="expandedUserId === user._id" :id="`admin-details-${user._id}`" class="admin-expand-row">
                  <td colspan="4">
                    <AdminUserDetailPanel
                      :detail="userDetail?.user._id === user._id ? userDetail : null"
                      :loading="userDetailLoading"
                      :error="userDetailError"
                      @edit-subscription="handleEditSubscription(user)"
                    />
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </section>
      </div>

      <!-- Users tab -->
      <div v-if="activeTab === 'users'" role="tabpanel" class="admin-tab-panel">
        <section class="admin-section">
          <div class="hhb-row" style="justify-content: space-between; flex-wrap: wrap; gap: var(--hhb-space-3)">
            <div>
              <h2 class="admin-section__title">App users</h2>
              <p class="admin-section__desc">
                Non-admin accounts. App admins are listed separately in the Admins tab.
              </p>
            </div>
            <div class="admin-search">
              <input
                v-model="usersSearch"
                type="search"
                class="admin-search__input"
                placeholder="Search by email or name..."
                aria-label="Search users"
              >
            </div>
          </div>
          <div class="admin-filters">
            <select v-model="usersFilters.status" class="admin-filter-select" aria-label="Filter users by status">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
              <option value="archived">Archived</option>
            </select>
            <select v-model="usersFilters.verified" class="admin-filter-select" aria-label="Filter users by email verification">
              <option value="all">Any verification</option>
              <option value="verified">Verified</option>
              <option value="unverified">Unverified</option>
            </select>
            <select v-model="usersFilters.twoFactor" class="admin-filter-select" aria-label="Filter users by 2FA">
              <option value="all">Any 2FA</option>
              <option value="on">2FA on</option>
              <option value="off">2FA off</option>
            </select>
            <select v-model="usersFilters.subscription" class="admin-filter-select" aria-label="Filter users by subscription">
              <option value="all">Any subscription</option>
              <option value="none">None</option>
              <option value="active">Active</option>
              <option value="trialing">Trialing</option>
              <option value="past_due">Past due</option>
              <option value="cancelled">Cancelled</option>
              <option value="expired">Expired</option>
              <option value="local_test">Local test</option>
            </select>
            <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="handleExportUsersCsv">
              Export CSV
            </button>
          </div>
          <form class="admin-create-user" @submit.prevent="handleCreateUser">
            <h3 class="admin-section__subtitle">Add test user</h3>
            <div class="admin-create-user__row">
              <input
                v-model="newUserForm.email"
                type="email"
                class="admin-search__input"
                placeholder="Email"
                aria-label="New user email"
                required
              >
              <input
                v-model="newUserForm.name"
                type="text"
                class="admin-search__input"
                placeholder="Name (optional)"
                aria-label="New user name"
              >
              <input
                v-model="newUserForm.password"
                type="password"
                class="admin-search__input"
                placeholder="Temporary password"
                aria-label="New user password"
                minlength="8"
                required
              >
              <button
                type="submit"
                class="hhb-btn hhb-btn--primary hhb-btn--sm"
                :disabled="creatingUser"
              >
                {{ creatingUser ? "Adding..." : "Add user" }}
              </button>
            </div>
          </form>
          <div v-if="appUserRows.length === 0" class="admin-empty">
            No app users yet.
            <span class="admin-empty__hint">Non-admin users will appear here when they sign up.</span>
          </div>
          <div v-else-if="filteredUsers.length === 0" class="admin-empty">
            No app users match {{ activeFilterSearchLabel(usersSearch) }}.
            <span class="admin-empty__hint">Try a different search term or clear the filters.</span>
          </div>
          <table v-else class="admin-table admin-table--responsive">
            <thead>
              <tr>
                <th>User</th>
                <th>Status</th>
                <th>Plan</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="user in filteredUsers" :key="user._id">
                <tr>
                  <td data-label="User">
                    <div class="admin-user-cell">
                      <span class="admin-user-avatar" aria-hidden="true">{{ userInitial(user.email) }}</span>
                      <div class="admin-user-cell__body">
                        <span class="admin-user-cell__email hhb-truncate" :title="user.email">{{ user.email }}</span>
                        <span v-if="user.fullName || user.firstName" class="admin-user-cell__name">{{ user.fullName || user.firstName }}</span>
                        <span class="admin-user-cell__chips">
                          <Badge :variant="user.emailVerified ? 'ok' : 'warn'" :label="user.emailVerified ? 'Verified' : 'Unverified'" />
                          <Badge :variant="user.has2FA ? 'ok' : 'muted'" :label="user.has2FA ? '2FA on' : '2FA off'" />
                        </span>
                      </div>
                    </div>
                  </td>
                  <td data-label="Status">
                    <Badge :variant="userStatusBadgeVariant(user.userStatus)" :label="userStatusText(user.userStatus)" />
                  </td>
                  <td data-label="Plan">
                    <Badge :variant="subscriptionBadgeVariant(user.subscriptionStatus)" :label="user.subscriptionStatus" />
                  </td>
                  <td class="admin-table__actions">
                    <button
                      class="hhb-btn hhb-btn--secondary hhb-btn--sm admin-action-subscription"
                      :aria-label="`Edit subscription for ${user.email}`"
                      @click="handleEditSubscription(user)"
                    >
                      Subscription
                    </button>
                    <ActionMenu :items="userActionItems(user)" :label="`More actions for ${user.email}`" />
                    <button
                      type="button"
                      class="admin-chevron-btn"
                      :class="{ 'is-expanded': expandedUserId === user._id }"
                      :aria-expanded="expandedUserId === user._id"
                      :aria-controls="`admin-details-${user._id}`"
                      :aria-label="expandedUserId === user._id ? `Hide details for ${user.email}` : `View details for ${user.email}`"
                      @click="toggleUserExpansion(user)"
                    >
                      <Icon name="chevron-down" :size="18" />
                    </button>
                  </td>
                </tr>
                <tr v-if="expandedUserId === user._id" :id="`admin-details-${user._id}`" class="admin-expand-row">
                  <td colspan="4">
                    <AdminUserDetailPanel
                      :detail="userDetail?.user._id === user._id ? userDetail : null"
                      :loading="userDetailLoading"
                      :error="userDetailError"
                      @edit-subscription="handleEditSubscription(user)"
                    />
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </section>

      </div>

      <!-- Sessions -->
      <div v-if="(activeTab === 'users' || activeTab === 'admins') && filteredSessions.length > 0" role="tabpanel" class="admin-tab-panel">
        <section v-if="filteredSessions.length > 0" class="admin-section">
          <div class="hhb-row" style="justify-content: space-between; flex-wrap: wrap; gap: var(--hhb-space-3)">
            <h2 class="admin-section__title">
              Sessions {{ selectedUserId ? '(filtered)' : '' }}
            </h2>
            <div class="admin-search">
              <input
                v-model="sessionsSearch"
                type="search"
                class="admin-search__input"
                placeholder="Search by user ID or token..."
                aria-label="Search sessions"
              >
            </div>
          </div>
          <table v-if="filteredSessionsBySearch.length > 0" class="admin-table">
            <thead>
              <tr>
                <th>Token</th>
                <th>User</th>
                <th>Status</th>
                <th>Expires</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="session in filteredSessionsBySearch" :key="session._id">
                <td class="admin-table__token">{{ session.token }}</td>
                <td class="admin-table__email"><span class="hhb-truncate" :title="session.userId">{{ session.userId.slice(0, 12) }}...</span></td>
                <td>
                  <Badge :variant="sessionBadgeVariant(session.expired)" :label="session.expired ? 'Expired' : 'Active'" />
                </td>
                <td class="admin-table__date">{{ formatDate(session.expiresAt) }}</td>
                <td>
                  <button
                    class="hhb-btn hhb-btn--danger hhb-btn--sm"
                    @click="handleDeleteSession(session._id)"
                  >
                    Revoke
                  </button>
                </td>
              </tr>
             </tbody>
          </table>
          <div v-else class="admin-empty">
            No sessions match "{{ sessionsSearch }}".
            <span class="admin-empty__hint">Try a different search term.</span>
          </div>
        </section>
      </div>

      <!-- Audit tab -->
      <div v-if="activeTab === 'audit'" role="tabpanel" class="admin-tab-panel">
        <section class="admin-section">
          <div class="hhb-row" style="justify-content: space-between; flex-wrap: wrap; gap: var(--hhb-space-3)">
            <h2 class="admin-section__title">Admin audit log</h2>
            <div class="admin-search">
              <input
                v-model="auditSearch"
                type="search"
                class="admin-search__input"
                placeholder="Search by actor, action, target or summary..."
                aria-label="Search audit log"
              >
              <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="handleExportAuditCsv">
                Export CSV
              </button>
            </div>
          </div>
          <div v-if="auditAdminFilter" class="admin-filter-chip">
            Showing actions by <strong>{{ auditAdminEmail }}</strong>
            <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="clearAuditAdminFilter">
              Clear filter
            </button>
          </div>
          <div v-if="auditLogs.length === 0" class="admin-empty">
            No admin actions recorded yet.
            <span class="admin-empty__hint">Privileged admin actions will appear here.</span>
          </div>
          <div v-else-if="filteredAuditLogs.length === 0" class="admin-empty">
            No audit entries match "{{ auditSearch }}".
          </div>
          <table v-else class="admin-table admin-table--responsive admin-table--responsive-wide">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Summary</th>
                <th class="admin-col-chevron"><span class="hhb-sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="entry in filteredAuditLogs" :key="entry._id">
                <tr>
                  <td class="admin-table__date" data-label="Time">{{ formatDate(entry.createdAt) }}</td>
                  <td class="admin-table__email" data-label="Actor">
                    <span class="hhb-truncate" :title="entry.adminEmail">{{ entry.adminEmail }}</span>
                  </td>
                  <td data-label="Action">
                    <span class="admin-audit-action">
                      <Badge variant="muted" :label="entry.action" />
                      <Badge
                        v-if="entry.outcome && entry.outcome !== 'completed'"
                        :variant="entry.outcome === 'failed' ? 'warn' : 'info'"
                        :label="entry.outcome"
                      />
                    </span>
                  </td>
                  <td class="admin-audit-summary" data-label="Summary">{{ entry.summary }}</td>
                  <td class="admin-table__actions admin-table__chevron">
                    <button
                      type="button"
                      class="admin-chevron-btn"
                      :class="{ 'is-expanded': expandedAuditId === entry._id }"
                      :aria-expanded="expandedAuditId === entry._id"
                      :aria-controls="`admin-audit-${entry._id}`"
                      :aria-label="expandedAuditId === entry._id ? `Hide audit details for ${entry.action}` : `View audit details for ${entry.action}`"
                      @click="toggleAuditExpansion(entry._id)"
                    >
                      <Icon name="chevron-down" :size="18" />
                    </button>
                  </td>
                </tr>
                <tr v-if="expandedAuditId === entry._id" :id="`admin-audit-${entry._id}`" class="admin-expand-row">
                  <td colspan="5">
                    <div class="admin-audit-expand">
                      <div class="admin-audit-expand__meta">
                        <div>
                          <span class="admin-audit-expand__label">Summary</span>
                          <p class="admin-audit-expand__value">{{ entry.summary }}</p>
                        </div>
                        <div>
                          <span class="admin-audit-expand__label">Actor</span>
                          <p class="admin-audit-expand__value hhb-truncate" :title="entry.adminEmail">{{ entry.adminEmail }}</p>
                        </div>
                        <div>
                          <span class="admin-audit-expand__label">Target</span>
                          <p class="admin-audit-expand__value hhb-truncate" :title="entry.targetEmail || entry.targetUserId || ''">
                            {{ entry.targetEmail || entry.targetUserId || "—" }}
                          </p>
                        </div>
                        <div>
                          <span class="admin-audit-expand__label">Outcome</span>
                          <p class="admin-audit-expand__value">{{ entry.outcome || "completed" }}</p>
                        </div>
                      </div>
                      <div class="admin-audit-expand__states">
                        <div v-if="entry.beforeState" class="admin-audit-state">
                          <h4>Before</h4>
                          <dl v-if="auditStateRows(entry.beforeState).length > 0" class="admin-audit-kv">
                            <div v-for="row in auditStateRows(entry.beforeState)" :key="`before-${row.label}`" class="admin-audit-kv__row">
                              <dt>{{ row.label }}</dt>
                              <dd>{{ row.value }}</dd>
                            </div>
                          </dl>
                          <pre v-else>{{ entry.beforeState }}</pre>
                        </div>
                        <div v-if="entry.afterState" class="admin-audit-state">
                          <h4>After</h4>
                          <dl v-if="auditStateRows(entry.afterState).length > 0" class="admin-audit-kv">
                            <div v-for="row in auditStateRows(entry.afterState)" :key="`after-${row.label}`" class="admin-audit-kv__row">
                              <dt>{{ row.label }}</dt>
                              <dd>{{ row.value }}</dd>
                            </div>
                          </dl>
                          <pre v-else>{{ entry.afterState }}</pre>
                        </div>
                        <p v-if="!entry.beforeState && !entry.afterState" class="admin-audit-expand__empty">
                          No additional state was recorded for this action.
                        </p>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </section>
      </div>

      <!-- Security tab -->
      <div v-if="activeTab === 'security'" role="tabpanel" class="admin-tab-panel">
        <section v-if="securityStats" class="admin-section">
          <h2 class="admin-section__title">Security Activity</h2>
          <div class="admin-stats">
            <div class="admin-stat">
              <span class="admin-stat__label">Total Events</span>
              <span class="admin-stat__value">{{ securityStats.totalEvents }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Last 24h</span>
              <span class="admin-stat__value">{{ securityStats.recentEvents }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Reset Requests</span>
              <span class="admin-stat__value">{{ securityStats.resetRequests }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Password Changes</span>
              <span class="admin-stat__value">{{ securityStats.passwordChanges }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Rate Limited</span>
              <span class="admin-stat__value">{{ securityStats.rateLimited }}</span>
            </div>
            <div class="admin-stat">
              <span class="admin-stat__label">Blocked (Locked)</span>
              <span class="admin-stat__value">{{ securityStats.blockedLocked }}</span>
            </div>
          </div>

          <div v-if="securityEvents.length > 0" class="admin-events">
            <div class="admin-search" style="margin-bottom: var(--hhb-space-3)">
              <input
                v-model="securitySearch"
                type="search"
                class="admin-search__input"
                placeholder="Search by type or email..."
                aria-label="Search security events"
              >
            </div>
            <table v-if="filteredSecurityEvents.length > 0" class="admin-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Email</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="event in filteredSecurityEvents" :key="event._id">
                  <td>
                    <Badge :variant="eventBadgeVariant(event.type)" :label="eventLabel(event.type)" />
                  </td>
                  <td class="admin-table__email"><span class="hhb-truncate" :title="event.email">{{ event.email }}</span></td>
                  <td class="admin-table__date">{{ formatDate(event.createdAt) }}</td>
                </tr>
              </tbody>
            </table>
            <div v-else class="admin-empty">
              No events match "{{ securitySearch }}".
              <span class="admin-empty__hint">Try a different search term.</span>
            </div>
          </div>
          <div v-else class="admin-empty">
            No security events yet.
            <span class="admin-empty__hint">Password resets and changes will appear here.</span>
          </div>
        </section>
      </div>

      <!-- OCR tab -->
      <div v-if="activeTab === 'ocr'" role="tabpanel" class="admin-tab-panel">
        <!-- OCR Quota Management -->
        <section class="admin-section">
          <h2 class="admin-section__title">OCR Quota</h2>
          <p class="admin-stat__label">
            Default limit: {{ ocrDefaultLimit }}/month &middot; Abuse alert: {{ ocrAbuseThreshold }}+ scans/month
          </p>
          <div v-if="ocrUsage.length === 0" class="admin-empty">
            No OCR usage this month.
            <span class="admin-empty__hint">Usage will appear as users scan receipts.</span>
          </div>
          <table v-else class="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Scans this month</th>
                <th>Override</th>
                <th>Total allowed</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in ocrUsage" :key="row.userId" :class="{ 'ocr-near-limit': row.nearLimit }">
                <td class="admin-table__email"><span class="hhb-truncate" :title="row.email">{{ row.email }}</span></td>
                <td>
                  <Badge :variant="row.nearLimit ? 'warn' : 'muted'" :label="String(row.scansThisMonth)" />
                  <Badge v-if="row.nearLimit" variant="warn" label="Near limit" />
                </td>
                <td>{{ row.overrideScans }}</td>
                <td>{{ row.totalAllowed }}</td>
                <td class="admin-table__actions">
                  <button
                    class="hhb-btn hhb-btn--secondary hhb-btn--sm"
                    @click="openOcrGrantModal(row.userId, row.email)"
                  >
                    Grant more
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- OCR Abuse Alerts -->
        <section v-if="ocrAbuseAlertsEnriched.length > 0" class="admin-section">
          <h2 class="admin-section__title">OCR Abuse Alerts</h2>
          <p class="admin-stat__label">
            Users who have exceeded {{ ocrAbuseThreshold }} scans this month.
          </p>
          <table class="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Scans this month</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="alert in ocrAbuseAlertsEnriched" :key="alert.userId">
                <td class="admin-table__email"><span class="hhb-truncate" :title="alert.email">{{ alert.email }}</span></td>
                <td>
                  <Badge variant="warn" :label="String(alert.scans)" />
                </td>
                <td class="admin-table__actions">
                  <button
                    class="hhb-btn hhb-btn--secondary hhb-btn--sm"
                    :aria-label="`Grant more scans to ${alert.email}`"
                    @click="openOcrGrantModal(alert.userId, alert.email)"
                  >
                    Grant more
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>

      <!-- Settings tab -->
      <div v-if="activeTab === 'settings'" role="tabpanel" class="admin-tab-panel">
        <!-- Auth Settings (password policy) -->
        <section v-if="authSettings" class="admin-section">
          <h2 class="admin-section__title">Auth Settings</h2>
          <p class="admin-stat__label">Password policy and account lockout configuration.</p>

          <div class="admin-form">
            <div class="admin-form__row">
              <label class="hhb-field">
                <span class="admin-form__label">Minimum length</span>
                <input
                  v-model.number="authSettingsForm.minLength"
                  type="number"
                  min="1"
                  class="hhb-input admin-form__input"
                  :aria-label="'Minimum password length'"
                  :disabled="authSettingsSaving"
                >
              </label>
              <label class="hhb-field">
                <span class="admin-form__label">Min score (0–4)</span>
                <input
                  v-model.number="authSettingsForm.minScore"
                  type="number"
                  min="0"
                  max="4"
                  class="hhb-input admin-form__input"
                  :aria-label="'Minimum password score'"
                  :disabled="authSettingsSaving"
                >
              </label>
              <label class="hhb-field">
                <span class="admin-form__label">Max sign-in attempts</span>
                <input
                  v-model.number="authSettingsForm.maxAttempts"
                  type="number"
                  min="1"
                  class="hhb-input admin-form__input"
                  :aria-label="'Maximum sign-in attempts before lock'"
                  :disabled="authSettingsSaving"
                >
              </label>
              <label class="hhb-field">
                <span class="admin-form__label">Lock time (minutes)</span>
                <input
                  v-model.number="authSettingsForm.lockTimeMinutes"
                  type="number"
                  min="1"
                  class="hhb-input admin-form__input"
                  :aria-label="'Account lock time in minutes'"
                  :disabled="authSettingsSaving"
                >
              </label>
            </div>

            <div class="admin-form__checks">
              <label class="admin-form__check">
                <input
                  v-model="authSettingsForm.requireUppercase"
                  type="checkbox"
                  :disabled="authSettingsSaving"
                >
                Require uppercase
              </label>
              <label class="admin-form__check">
                <input
                  v-model="authSettingsForm.requireLowercase"
                  type="checkbox"
                  :disabled="authSettingsSaving"
                >
                Require lowercase
              </label>
              <label class="admin-form__check">
                <input
                  v-model="authSettingsForm.requireNumber"
                  type="checkbox"
                  :disabled="authSettingsSaving"
                >
                Require number
              </label>
              <label class="admin-form__check">
                <input
                  v-model="authSettingsForm.requireSymbol"
                  type="checkbox"
                  :disabled="authSettingsSaving"
                >
                Require symbol
              </label>
            </div>

            <div class="admin-form__actions">
              <button
                type="button"
                class="hhb-btn hhb-btn--secondary hhb-btn--sm"
                :disabled="authSettingsSaving"
                @click="authSettingsForm = { ...authSettings! }"
              >
                Reset
              </button>
              <button
                type="button"
                class="hhb-btn hhb-btn--secondary hhb-btn--sm"
                :disabled="authSettingsSaving"
                :aria-label="'Save auth settings'"
                @click="handleSaveAuthSettings"
              >
                {{ authSettingsSaving ? "Saving..." : "Save" }}
              </button>
            </div>
          </div>
        </section>
      </div>

      <!-- System Health tab -->
      <div v-if="activeTab === 'health'" role="tabpanel" class="admin-tab-panel">
        <section v-if="!accessDenied" class="admin-section admin-system-health">
          <h2 class="admin-section__title">System Health</h2>
          <p v-if="systemHealthLoading" class="admin-empty">Loading system health...</p>
          <p v-else-if="systemHealthError" class="admin-error">{{ systemHealthError }}</p>
          <template v-else-if="systemHealth">
            <div class="admin-health-status">
              <span
                class="admin-health-badge"
                :class="{ 'admin-health-badge--healthy': systemHealth.status === 'healthy', 'admin-health-badge--degraded': systemHealth.status === 'degraded' }"
              >
                <Icon :name="systemHealth.status === 'healthy' ? 'check' : 'alert-triangle'" :size="14" />
                {{ systemHealth.status === "healthy" ? "Healthy" : "Degraded" }}
              </span>
              <span class="admin-health-time">
                Checked {{ new Date(systemHealth.timestamp).toLocaleTimeString() }}
              </span>
            </div>

            <div class="admin-health-grid">
              <div class="admin-health-stat">
                <span class="admin-health-stat__label">Total Users</span>
                <span class="admin-health-stat__value">{{ systemHealth.metrics.totalUsers }}</span>
              </div>
              <div class="admin-health-stat">
                <span class="admin-health-stat__label">Active Users</span>
                <span class="admin-health-stat__value">{{ systemHealth.metrics.activeUsers }}</span>
              </div>
              <div class="admin-health-stat">
                <span class="admin-health-stat__label">Active Sessions</span>
                <span class="admin-health-stat__value">{{ systemHealth.metrics.activeSessions }}</span>
              </div>
              <div class="admin-health-stat">
                <span class="admin-health-stat__label">Expenses</span>
                <span class="admin-health-stat__value">{{ systemHealth.metrics.expenseCount }}</span>
              </div>
              <div class="admin-health-stat">
                <span class="admin-health-stat__label">Storage Used</span>
                <span class="admin-health-stat__value">{{ formatBytes(systemHealth.metrics.totalStorageBytes) }}</span>
              </div>
              <div class="admin-health-stat">
                <span class="admin-health-stat__label">Index Status</span>
                <span
                  class="admin-health-stat__value"
                  :class="{ 'admin-health-stat__value--ok': systemHealth.metrics.indexAccessible, 'admin-health-stat__value--warn': !systemHealth.metrics.indexAccessible }"
                >
                  {{ systemHealth.metrics.indexAccessible ? "Accessible" : "Degraded" }}
                </span>
              </div>
            </div>

            <div class="admin-health-benchmark">
              <h3 class="admin-health-benchmark__title">Benchmark</h3>
              <div class="admin-health-benchmark-row">
                <span>Records scanned</span>
                <span>{{ systemHealth.benchmark.recordCount }}</span>
              </div>
              <div class="admin-health-benchmark-row">
                <span>Elapsed</span>
                <span>{{ systemHealth.benchmark.elapsedMs }} ms</span>
              </div>
              <div class="admin-health-benchmark-row">
                <span>Avg time / record</span>
                <span>{{ systemHealth.benchmark.avgTimePerRecord.toFixed(2) }} ms</span>
              </div>
            </div>
          </template>
        </section>
      </div>
    </div>

    <!-- Confirmation dialog -->
    <ConfirmDialog
      :is-open="confirmDialog.isOpen"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :confirm-label="confirmDialog.confirmLabel"
      :variant="confirmDialog.variant"
      :require-text="confirmDialog.requireText"
      @close="handleCloseConfirm"
      @confirm="handleConfirmAction"
    />

    <!-- Subscription edit dialog -->
    <Modal
      :is-open="subscriptionDialog.isOpen"
      title="Edit Subscription"
      aria-label="Edit subscription status"
      @close="handleCloseSubscription"
    >
      <p class="admin-sub-modal__message">
        Update subscription for <strong>{{ subscriptionDialog.email }}</strong>.
        This gates paid features for the user.
      </p>

      <form @submit.prevent="handleSaveSubscription">
        <div class="admin-form__row">
          <label class="hhb-field">
            <span class="admin-form__label">Status</span>
            <select
              v-model="subscriptionDialog.status"
              class="hhb-input admin-form__input"
              :disabled="subscriptionSaving"
              aria-label="Subscription status"
            >
              <option v-for="s in SUBSCRIPTION_STATUSES" :key="s" :value="s">{{ s }}</option>
            </select>
          </label>
          <label class="hhb-field">
            <span class="admin-form__label">Ends at (optional)</span>
            <input
              v-model="subscriptionDialog.endsAt"
              type="date"
              class="hhb-input admin-form__input"
              :disabled="subscriptionSaving"
              aria-label="Subscription end date"
            >
          </label>
        </div>
      </form>

      <template #footer>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          :disabled="subscriptionSaving"
          @click="handleCloseSubscription"
        >
          Cancel
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--primary hhb-btn--sm"
          :disabled="subscriptionSaving"
          :aria-label="'Save subscription status'"
          @click="handleSaveSubscription"
        >
          {{ subscriptionSaving ? "Saving..." : "Save" }}
        </button>
      </template>
    </Modal>

    <!-- OCR grant modal -->
    <OcrGrantModal
      :is-open="ocrGrantDialog.isOpen"
      :email="ocrGrantDialog.email"
      @close="handleCloseOcrGrant"
      @grant="handleOcrGrant"
    />

    <!-- Toast notifications -->
    <ToastContainer />
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.admin-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
  font-family: var(--hhb-font-sans);
}

.admin-topbar {
  position: sticky;
  top: 0;
  z-index: var(--hhb-z-sticky);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-4);
  min-height: 3.75rem;
  padding: 0 var(--hhb-space-5);
  background: linear-gradient(90deg, #221c1b 0%, #2c2221 55%, #3a1d25 100%);
  color: #fff;
  border-bottom: 2px solid var(--hhb-color-primary);
  box-shadow: var(--hhb-shadow-md);
}

.admin-topbar__brand {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  min-width: 0;
}

.admin-brand {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  color: #fff;
  text-decoration: none;
  font-weight: var(--hhb-font-bold);
  font-size: var(--hhb-text-lg);
}

.admin-brand:hover { text-decoration: none; }

.admin-brand__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  border-radius: var(--hhb-radius);
  background: linear-gradient(135deg, var(--hhb-color-primary-light), var(--hhb-color-primary-dark));
  color: #fff;
}

.admin-badge {
  display: inline-flex;
  align-items: center;
  padding: 0.15rem 0.6rem;
  border-radius: var(--hhb-radius-full);
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #FFD7DD;
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  letter-spacing: var(--hhb-letter-wide);
  text-transform: uppercase;
  white-space: nowrap;
}

.admin-topbar__actions {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-4);
  min-width: 0;
}

.admin-topbar__identity {
  max-width: 18rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--hhb-text-sm);
  color: rgba(255, 255, 255, 0.82);
}

.admin-topbar__link {
  color: #fff;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  text-decoration: none;
  padding: 0.35rem 0.65rem;
  border-radius: var(--hhb-radius);
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(255, 255, 255, 0.06);
  cursor: pointer;
}

.admin-topbar__link:hover {
  text-decoration: none;
  background: rgba(255, 255, 255, 0.14);
}

.admin-topbar__link:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

.admin-body {
  display: flex;
  flex: 1;
  min-height: 0;
  align-items: flex-start;
}

.admin-sidebar {
  position: sticky;
  top: 3.75rem;
  flex: 0 0 15rem;
  width: 15rem;
  min-height: calc(100vh - 3.75rem);
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-4) var(--hhb-space-3);
  background: var(--hhb-color-bg-elevated);
  border-right: 1px solid var(--hhb-color-border);
}

.admin-sidebar__heading {
  padding: 0 var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  text-transform: uppercase;
  letter-spacing: var(--hhb-letter-wide);
  color: var(--hhb-color-text-muted);
}

.admin-sidebar__nav {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.admin-nav__item {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  width: 100%;
  padding: 0.55rem var(--hhb-space-3);
  border: 1px solid transparent;
  border-left: 3px solid transparent;
  border-radius: var(--hhb-radius);
  background: transparent;
  color: var(--hhb-color-sidebar-text);
  font-family: inherit;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  text-align: left;
  cursor: pointer;
  transition: background var(--hhb-transition), color var(--hhb-transition);
}

.admin-nav__item:hover {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
}

.admin-nav__item.is-active {
  background: var(--hhb-color-primary-subtle);
  border-left-color: var(--hhb-color-primary);
  color: var(--hhb-color-primary-dark);
  font-weight: var(--hhb-font-semibold);
}

.admin-nav__item:focus-visible {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 2px;
}

.admin-nav__icon {
  display: inline-flex;
  color: var(--hhb-color-sidebar-icon);
}

.admin-nav__item.is-active .admin-nav__icon {
  color: var(--hhb-color-primary);
}

.admin-sidebar__footer {
  margin-top: auto;
  padding: var(--hhb-space-3) var(--hhb-space-2) 0;
  border-top: 1px solid var(--hhb-color-border);
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.admin-sidebar__env {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text-secondary);
}

.admin-sidebar__hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.admin-main {
  flex: 1;
  min-width: 0;
  padding: var(--hhb-space-6);
}

.admin-main__inner {
  width: 100%;
  max-width: var(--hhb-content-width-wide, 1200px);
  margin: 0 auto;
}

.admin-page-header {
  padding: 0;
  margin: 0 0 var(--hhb-space-5);
}

.admin-content {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-5);
}

@media (max-width: 900px) {
  .admin-topbar {
    padding: 0 var(--hhb-space-3);
    gap: var(--hhb-space-2);
  }

  .admin-topbar__identity,
  .admin-badge {
    display: none;
  }

  .admin-body {
    flex-direction: column;
  }

  .admin-sidebar {
    position: static;
    width: 100%;
    flex: 0 0 auto;
    min-height: 0;
    padding: var(--hhb-space-2) var(--hhb-space-3);
    border-right: none;
    border-bottom: 1px solid var(--hhb-color-border);
    flex-direction: row;
    align-items: center;
    gap: var(--hhb-space-2);
    overflow-x: auto;
  }

  .admin-sidebar__heading,
  .admin-sidebar__footer {
    display: none;
  }

  .admin-sidebar__nav {
    flex-direction: row;
    gap: var(--hhb-space-1);
  }

  .admin-nav__item {
    width: auto;
    white-space: nowrap;
    border-left: none;
    border-bottom: 3px solid transparent;
    border-radius: var(--hhb-radius) var(--hhb-radius) 0 0;
  }

  .admin-nav__item.is-active {
    border-left-color: transparent;
    border-bottom-color: var(--hhb-color-primary);
  }

  .admin-main {
    padding: var(--hhb-space-4) var(--hhb-space-3);
  }
}

.admin-gate {
  display: flex;
  justify-content: center;
  padding: var(--hhb-space-6) var(--hhb-space-4);
}

.admin-gate__card {
  width: 100%;
  max-width: 28rem;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-6);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
}

.admin-gate__title {
  margin: 0;
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
}

.admin-gate__desc {
  margin: 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  line-height: var(--hhb-leading-normal);
}

.admin-gate__error {
  margin: 0;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-error-subtle);
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
}

.admin-gate__form {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.admin-gate__field {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.admin-gate__submit {
  width: 100%;
  min-height: 44px;
}

.admin-gate__link {
  align-self: center;
}

.admin-gate__hint {
  margin: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  text-align: center;
}

.admin-gate__setup {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.admin-gate__qr {
  width: 12rem;
  height: 12rem;
  max-width: 100%;
  margin: 0 auto;
  background-color: #fff;
  background-size: contain;
  background-repeat: no-repeat;
  background-position: center;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.admin-gate__uri {
  display: block;
  padding: var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  font-size: var(--hhb-text-xs);
  word-break: break-all;
}

.admin-gate__subtitle {
  margin: 0 0 var(--hhb-space-1);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
}

.admin-gate__codes {
  margin: 0;
  padding-left: var(--hhb-space-5);
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-sm);
}

.admin-audit-details {
  min-width: 0;
  max-width: 100%;
}

.admin-audit-details pre {
  margin: var(--hhb-space-1) 0 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--hhb-text-xs);
  max-width: 100%;
}

.admin-audit-details__block + .admin-audit-details__block {
  margin-top: var(--hhb-space-2);
}

.admin-audit-action {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
}

.admin-audit-summary {
  overflow-wrap: anywhere;
  min-width: 12rem;
}

.admin-audit-details summary {
  cursor: pointer;
  color: var(--hhb-color-primary-dark);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}

.admin-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
  align-items: center;
  margin: var(--hhb-space-3) 0;
}

.admin-filter-select {
  padding: var(--hhb-space-1) var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
  min-height: 36px;
}

.admin-filter-chip {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  font-size: var(--hhb-text-sm);
}

.admin-user-detail {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.admin-user-detail__section {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.admin-user-detail__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  gap: var(--hhb-space-2) var(--hhb-space-4);
  margin: 0;
}

.admin-user-detail__grid dt {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.admin-user-detail__grid dd {
  margin: 0;
  font-size: var(--hhb-text-sm);
  word-break: break-word;
}

.admin-user-detail__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-sm);
}

.admin-user-detail__list li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}
</style>
<style scoped>
.admin-content {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-6);
}

.admin-tab-panel {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.admin-refresh-btn {
  align-self: flex-start;
}

.admin-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: var(--hhb-space-3);
}

@media (max-width: 640px) {
  .admin-stats {
    grid-template-columns: repeat(2, 1fr);
  }
}

.admin-stat {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.admin-stat__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.admin-stat__value {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
}

.admin-section {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.admin-section__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.admin-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--hhb-text-sm);
}

.admin-table th {
  text-align: left;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-bottom: 2px solid var(--hhb-color-border);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text-secondary);
}

.admin-table td {
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border-bottom: 1px solid var(--hhb-color-border);
}

.admin-table tbody tr {
  transition: background var(--hhb-transition);
}

.admin-table tbody tr:hover {
  background: var(--hhb-color-bg-alt);
}

.admin-table__email {
  font-weight: var(--hhb-font-medium);
}

.admin-table__date {
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
}

.admin-table__token {
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-xs);
}

.admin-table__actions {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  flex-wrap: wrap;
  justify-content: flex-end;
}

.admin-user-cell {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-3);
  min-width: 0;
}

.admin-user-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-bold);
}

.admin-user-cell__body {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.admin-user-cell__email {
  font-weight: var(--hhb-font-semibold);
  max-width: 20rem;
}

.admin-user-cell__name {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  overflow-wrap: anywhere;
}

.admin-user-cell__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.2rem;
  margin-top: 0.1rem;
}

.admin-chevron-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
}

.admin-chevron-btn:hover {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
}

.admin-chevron-btn:focus-visible {
  outline: 2px solid var(--hhb-color-primary);
  outline-offset: 2px;
}

.admin-chevron-btn .hhb-icon,
.admin-chevron-btn svg {
  transition: transform var(--hhb-transition);
}

.admin-chevron-btn.is-expanded .hhb-icon,
.admin-chevron-btn.is-expanded svg {
  transform: rotate(180deg);
}

.admin-col-chevron {
  width: 3rem;
  text-align: right;
}

.hhb-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.admin-table--responsive {
  border-collapse: separate;
  border-spacing: 0;
}

.admin-expand-row td {
  padding: var(--hhb-space-4);
  background: var(--hhb-color-bg-alt);
  border-bottom: 2px solid var(--hhb-color-border);
}

.admin-audit-expand {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.admin-audit-expand__meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hhb-space-3);
}

.admin-audit-expand__label {
  display: block;
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  text-transform: uppercase;
  letter-spacing: var(--hhb-letter-wide);
  color: var(--hhb-color-text-muted);
  margin-bottom: 0.15rem;
}

.admin-audit-expand__value {
  margin: 0;
  font-size: var(--hhb-text-sm);
  overflow-wrap: anywhere;
}

.admin-audit-expand__states {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hhb-space-3);
}

.admin-audit-state {
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-elevated);
  min-width: 0;
}

.admin-audit-state h4 {
  margin: 0 0 var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  text-transform: uppercase;
  letter-spacing: var(--hhb-letter-wide);
  color: var(--hhb-color-text-secondary);
}

.admin-audit-state pre {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--hhb-text-xs);
}

.admin-audit-kv {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.admin-audit-kv__row {
  display: flex;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  font-size: var(--hhb-text-sm);
}

.admin-audit-kv__row dt {
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
}

.admin-audit-kv__row dd {
  margin: 0;
  text-align: right;
  overflow-wrap: anywhere;
  min-width: 0;
}

.admin-audit-expand__empty {
  margin: 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
}

@media (max-width: 760px) {
  .admin-audit-expand__meta,
  .admin-audit-expand__states {
    grid-template-columns: minmax(0, 1fr);
  }

  .admin-user-cell__email {
    max-width: 100%;
  }

  .admin-table--responsive td.admin-table__chevron::before {
    content: "Details";
  }
}

.admin-table__email {
  max-width: 20rem;
}

.admin-table__email .hhb-truncate {
  max-width: 100%;
}

.admin-table {
  table-layout: auto;
}

.admin-table td,
.admin-table th {
  vertical-align: middle;
}

@media (max-width: 1000px) {
  .admin-col-secondary {
    display: none;
  }
}

@media (max-width: 760px) {
  .admin-table--responsive thead {
    display: none;
  }

  .admin-table--responsive,
  .admin-table--responsive tbody,
  .admin-table--responsive tr,
  .admin-table--responsive td {
    display: block;
    width: 100%;
  }

  .admin-table--responsive tbody {
    display: flex;
    flex-direction: column;
    gap: var(--hhb-space-3);
  }

  .admin-table--responsive tr {
    padding: var(--hhb-space-3);
    border: 1px solid var(--hhb-color-border);
    border-radius: var(--hhb-radius-lg);
    background: var(--hhb-color-bg-elevated);
    box-shadow: var(--hhb-shadow-sm);
  }

  .admin-table--responsive tr:hover {
    background: var(--hhb-color-bg-elevated);
  }

  .admin-table--responsive td {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--hhb-space-3);
    padding: 0.35rem 0;
    border-bottom: none;
    text-align: right;
  }

  .admin-table--responsive td::before {
    content: attr(data-label);
    flex: 0 0 auto;
    text-align: left;
    font-size: var(--hhb-text-xs);
    font-weight: var(--hhb-font-semibold);
    color: var(--hhb-color-text-muted);
  }

  .admin-table--responsive td.admin-table__actions {
    justify-content: flex-end;
    padding-top: var(--hhb-space-2);
    margin-top: var(--hhb-space-2);
    border-top: 1px solid var(--hhb-color-border);
    flex-wrap: wrap;
  }

  .admin-table--responsive td.admin-table__actions::before {
    content: "Actions";
    margin-right: auto;
  }

  .admin-action-subscription {
    display: none;
  }
}

.admin-empty {
  padding: var(--hhb-space-6);
  text-align: center;
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-sm);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.ocr-near-limit {
  background: var(--hhb-color-warning-subtle);
}

.admin-form {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
  padding: var(--hhb-space-4);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.admin-form__row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  gap: var(--hhb-space-3);
}

.admin-form__label {
  display: block;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin-bottom: var(--hhb-space-1);
}

.admin-form__input {
  width: 100%;
  min-height: 2.5rem;
}

.admin-form__checks {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-4);
}

.admin-form__check {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
  cursor: pointer;
}

.admin-form__check input[type="checkbox"] {
  width: 1.125rem;
  height: 1.125rem;
  cursor: pointer;
  accent-color: var(--hhb-color-primary);
}

.admin-form__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hhb-space-3);
}

.admin-stat__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin-bottom: var(--hhb-space-2);
}

.admin-skeleton-rows {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-3);
}

.admin-skeleton-row {
  display: flex;
  gap: var(--hhb-space-3);
  align-items: center;
}

.admin-search {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  max-width: 24rem;
}

.admin-search__input {
  width: 100%;
  min-height: 2.5rem;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-sm);
  font-family: inherit;
  transition: border-color var(--hhb-transition), box-shadow var(--hhb-transition);
}

.admin-search__input::placeholder {
  color: var(--hhb-color-text-muted);
}

.admin-search__input:focus {
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.admin-create-user {
  margin: var(--hhb-space-3) 0;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
}

.admin-create-user__row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
  align-items: center;
}

.admin-create-user__row .admin-search__input {
  width: auto;
  flex: 1 1 10rem;
}

.admin-empty__hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
  margin-top: var(--hhb-space-1);
}

.admin-error {
  padding: var(--hhb-space-4);
  color: var(--hhb-color-error);
  background: var(--hhb-color-error-subtle);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
}

@media (max-width: 640px) {
  .admin-stats {
    grid-template-columns: repeat(2, 1fr);
  }
  .admin-table {
    font-size: var(--hhb-text-xs);
  }
  .admin-table th,
  .admin-table td {
    padding: var(--hhb-space-1) var(--hhb-space-2);
  }
}

.admin-sub-modal__message {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
  margin: 0 0 var(--hhb-space-4);
  line-height: var(--hhb-leading-normal);
}

/* System Health */
.admin-system-health {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.admin-health-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
}

.admin-health-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
}

.admin-health-badge--healthy {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
}

.admin-health-badge--degraded {
  background: var(--hhb-color-warning-subtle);
  color: var(--hhb-color-warning);
}

.admin-health-time {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

.admin-health-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: var(--hhb-space-3);
}

.admin-health-stat {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-radius: var(--hhb-radius);
  border: 1px solid var(--hhb-color-border);
}

.admin-health-stat__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  text-transform: uppercase;
  letter-spacing: var(--hhb-letter-wide);
}

.admin-health-stat__value {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-text);
}

.admin-health-stat__value--ok {
  color: var(--hhb-color-success);
}

.admin-health-stat__value--warn {
  color: var(--hhb-color-warning);
}

.admin-health-benchmark {
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-radius: var(--hhb-radius);
  border: 1px solid var(--hhb-color-border);
}

.admin-health-benchmark__title {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-2);
  color: var(--hhb-color-text);
}

.admin-health-benchmark-row {
  display: flex;
  justify-content: space-between;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  padding: var(--hhb-space-1) 0;
}
</style>