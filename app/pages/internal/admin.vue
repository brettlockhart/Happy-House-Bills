<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useConvexClient, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import { useToast } from "~/composables/useToast";
import ConfirmDialog from "~/components/ConfirmDialog.vue";
import Modal from "~/components/Modal.vue";
import ActionMenu from "~/components/ActionMenu.vue";
import OcrGrantModal from "~/components/OcrGrantModal.vue";
import Badge from "~/components/Badge.vue";
import ToastContainer from "~/components/ToastContainer.vue";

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
const { sessionToken } = useAuth();
const { notify } = useToast();
const bypass = import.meta.dev;
const accessDenied = computed(() => !sessionToken.value && !bypass);

interface UserRow {
  _id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  fullName: string | null;
  emailVerified: boolean;
  has2FA: boolean;
  isAdmin: boolean;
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

const tokenArgs = () => ({ sessionToken: sessionToken.value ?? "" });

const usersQuery = useConvexQuery(api.admin.listUsers, tokenArgs);
const sessionsQuery = useConvexQuery(api.admin.listSessions, tokenArgs);
const statsQuery = useConvexQuery(api.admin.getStats, tokenArgs);
const securityEventsQuery = useConvexQuery(api.admin.listSecurityEvents, tokenArgs);
const securityStatsQuery = useConvexQuery(api.admin.getSecurityStats, tokenArgs);
const ocrUsageQuery = useConvexQuery(api.admin.getOcrUsage, tokenArgs);
const ocrAbuseAlertsQuery = useConvexQuery(api.admin.getOcrAbuseAlerts, tokenArgs);
const authSettingsQuery = useConvexQuery(api.admin.getAuthSettings, tokenArgs);
const invitesQuery = useConvexQuery(api.admin.listInvites, tokenArgs);
const systemHealthQuery = useConvexQuery(api.admin.getSystemHealth, tokenArgs);

const users = computed(() => (usersQuery.data.value as UserRow[] | undefined) ?? []);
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
const activeTab = ref<"overview" | "users" | "security" | "ocr" | "settings" | "health">("overview");

const usersSearch = ref("");
const sessionsSearch = ref("");
const securitySearch = ref("");

const filteredUsers = computed(() => {
  const q = usersSearch.value.trim().toLowerCase();
  if (!q) return users.value;
  return users.value.filter((u) =>
    u.email.toLowerCase().includes(q) ||
    (u.fullName || "").toLowerCase().includes(q) ||
    (u.firstName || "").toLowerCase().includes(q) ||
    (u.lastName || "").toLowerCase().includes(q),
  );
});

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

const tabs = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Users" },
  { id: "security", label: "Security" },
  { id: "ocr", label: "OCR" },
  { id: "settings", label: "Settings" },
  { id: "health", label: "System Health" },
] as const;

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}
const mutationError = ref<string | null>(null);
const queryError = computed(() => {
  const queries = [usersQuery, sessionsQuery, statsQuery, securityEventsQuery, securityStatsQuery, ocrUsageQuery, ocrAbuseAlertsQuery, authSettingsQuery, invitesQuery, systemHealthQuery];
  for (const q of queries) {
    if (q.error.value) return q.error.value.message;
  }
  return null;
});
const error = computed(() => mutationError.value || queryError.value);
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
const selectedUserId = ref<string | null>(null);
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
    await convexClient.mutation(api.admin.deleteSession, { sessionId: sessionId as never, sessionToken: sessionToken.value ?? "" });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to delete session";
  }
}

async function handleVerifyEmail(userId: string) {
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.setUserEmailVerified, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
  } catch (e: unknown) {
    mutationError.value = (e as Error)?.message || "Failed to verify email";
    notify("Failed to verify email", "error");
  }
}

async function handleDisableUser(userId: string) {
  showConfirm({
    title: "Disable User",
    message: "This user will be unable to sign in. You can re-enable or archive them later.",
    confirmLabel: "Disable",
    variant: "danger",
    action: async () => {
      await convexClient.mutation(api.admin.disableUser, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
    },
  });
}

async function handleReenableUser(userId: string) {
  mutationError.value = null;
  try {
    await convexClient.mutation(api.admin.reenableUser, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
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
      await convexClient.mutation(api.admin.archiveUser, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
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
      await convexClient.mutation(api.admin.deleteUser, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
    },
  });
}

async function handlePurgeUser(userId: string) {
  showConfirm({
    title: "Permanently Delete User",
    message: "This will permanently delete the user and all their data. This cannot be undone.",
    confirmLabel: "Permanently Delete",
    variant: "danger",
    requireText: "PURGE",
    action: async () => {
      await convexClient.mutation(api.admin.purgeUser, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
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
    await convexClient.mutation(api.admin.setUserAdmin, { userId: userId as never, isAdmin, sessionToken: sessionToken.value ?? "" });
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
      userId: ocrGrantDialog.value.userId as never,
      additionalScans: amount,
      reason: reason || undefined,
      sessionToken: sessionToken.value ?? "",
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
        sessionToken: sessionToken.value ?? "",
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
      sessionToken: sessionToken.value ?? "",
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
      userId: dlg.userId as never,
      subscriptionStatus: dlg.status,
      subscriptionEndsAt: endsAt,
      sessionToken: sessionToken.value ?? "",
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

function userStatusBadgeVariant(status: string): "ok" | "warn" | "muted" {
  if (status === "disabled") return "warn";
  if (status === "archived") return "muted";
  return "ok";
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

  if (!user.emailVerified) {
    items.push({ label: "Verify Email", action: () => handleVerifyEmail(user._id) });
  }

  const adminLabel = user.isAdmin ? "Remove Admin" : "Make Admin";
  const adminDisabled = user.isAdmin && isLastAdmin.value;
  items.push({
    label: adminLabel,
    action: () => handleToggleAdmin(user._id, !user.isAdmin),
    disabled: adminDisabled,
  });

  items.push({
    label: selectedUserId.value === user._id ? "Hide Sessions" : "Sessions",
    action: () => viewSessions(user._id),
  });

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
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Admin</h1>
      </div>
    </header>

    <div v-if="accessDenied" class="admin-error">
      <p>You don't have access to this page.</p>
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

    <div v-else class="admin-content">
      <!-- Tab navigation -->
      <nav class="admin-tabs" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          class="admin-tabs__btn"
          :class="{ 'admin-tabs__btn--active': activeTab === tab.id }"
          role="tab"
          :aria-selected="activeTab === tab.id"
          @click="activeTab = tab.id"
        >
          {{ tab.label }}
        </button>
      </nav>

      <!-- Overview tab -->
      <div v-if="activeTab === 'overview'" role="tabpanel" class="admin-tab-panel">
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
              {{ systemHealth.status === "healthy" ? "\u2713 Healthy" : "\u26A0 Degraded" }}
            </span>
            <button class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="activeTab = 'health'">View details &rarr;</button>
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
          <button class="hhb-btn hhb-btn--secondary hhb-btn--sm admin-refresh-btn" @click="activeTab = 'security'">View security details &rarr;</button>
        </section>

        <!-- Invitations on overview -->
        <section class="admin-section">
          <h2 class="admin-section__title">Invitations</h2>
          <div v-if="invites.length === 0" class="admin-empty">
            No invitations sent.
            <span class="admin-empty__hint">Invitations will appear here when users invite partners.</span>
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
                <td class="admin-table__email">{{ invite.invitedEmail }}</td>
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

      <!-- Users tab -->
      <div v-if="activeTab === 'users'" role="tabpanel" class="admin-tab-panel">
        <section class="admin-section">
          <div class="hhb-row" style="justify-content: space-between; flex-wrap: wrap; gap: var(--hhb-space-3)">
            <h2 class="admin-section__title">Users</h2>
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
          <div v-if="users.length === 0" class="admin-empty">
            No users yet.
            <span class="admin-empty__hint">Users will appear here when they sign up.</span>
          </div>
          <div v-else-if="filteredUsers.length === 0" class="admin-empty">
            No users match "{{ usersSearch }}".
            <span class="admin-empty__hint">Try a different search term.</span>
          </div>
          <table v-else class="admin-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Name</th>
                <th>Verified</th>
                <th>2FA</th>
                <th>Status</th>
                <th>Created</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="user in filteredUsers" :key="user._id">
                <td class="admin-table__email">{{ user.email }}</td>
                <td>{{ user.fullName || user.firstName || '-' }}</td>
                <td>
                  <Badge :variant="user.emailVerified ? 'ok' : 'warn'" :label="user.emailVerified ? 'Yes' : 'No'" />
                </td>
                <td>
                  <Badge :variant="user.has2FA ? 'ok' : 'muted'" :label="user.has2FA ? 'On' : 'Off'" />
                </td>
                <td>
                  <Badge :variant="userStatusBadgeVariant(user.userStatus)" :label="userStatusText(user.userStatus)" />
                </td>
                <td class="admin-table__date">{{ formatDate(user.createdAt) }}</td>
                <td class="admin-table__actions">
                  <button
                    class="hhb-btn hhb-btn--secondary hhb-btn--sm"
                    :aria-label="`Edit subscription for ${user.email}`"
                    @click="handleEditSubscription(user)"
                  >
                    Subscription
                  </button>
                  <ActionMenu
                    :items="userActionItems(user)"
                    :label="`More actions for ${user.email}`"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- Sessions -->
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
                <td class="admin-table__email">{{ session.userId.slice(0, 12) }}...</td>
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
                  <td class="admin-table__email">{{ event.email }}</td>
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
                <td class="admin-table__email">{{ row.email }}</td>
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
                <td class="admin-table__email">{{ alert.email }}</td>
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
                {{ systemHealth.status === "healthy" ? "\u2713 Healthy" : "\u26A0 Degraded" }}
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
</template>

<style scoped>
.admin-content {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-6);
}

.admin-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
  border-bottom: 1px solid var(--hhb-color-border);
  padding-bottom: var(--hhb-space-3);
}

.admin-tabs__btn {
  padding: var(--hhb-space-2) var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-full);
  background: transparent;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: color var(--hhb-transition), background var(--hhb-transition),
    border-color var(--hhb-transition);
  min-height: 44px;
}

.admin-tabs__btn:hover {
  color: var(--hhb-color-primary-contrast);
  background: var(--hhb-color-primary);
  border-color: var(--hhb-color-primary-light);
}

.admin-tabs__btn--active {
  color: var(--hhb-color-primary-contrast);
  background: var(--hhb-color-primary);
  border-color: var(--hhb-color-primary);
  font-weight: var(--hhb-font-semibold);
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