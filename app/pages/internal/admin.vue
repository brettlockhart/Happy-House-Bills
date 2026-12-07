<script setup lang="ts">
import { ref, computed } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import ConfirmDialog from "~/components/ConfirmDialog.vue";

const convexClient = useConvexClient();
const { sessionToken } = useAuth();
const accessDenied = ref(false);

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

const users = ref<UserRow[]>([]);
const sessions = ref<SessionRow[]>([]);
const stats = ref<Stats | null>(null);
const securityEvents = ref<SecurityEvent[]>([]);
const securityStats = ref<SecurityStats | null>(null);
const ocrUsage = ref<OcrUsageRow[]>([]);
const ocrDefaultLimit = ref(500);
const ocrAbuseThreshold = ref(400);
const invites = ref<InviteRow[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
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
    try {
      await confirmDialog.value.action();
      await loadData();
    } catch (e: unknown) {
      error.value = (e as Error)?.message || "Action failed";
    }
  }
  confirmDialog.value.isOpen = false;
}

function handleCloseConfirm() {
  confirmDialog.value.isOpen = false;
}

const bypass = import.meta.dev;

async function loadData() {
  loading.value = true;
  error.value = null;
  const token = sessionToken.value;
  if (!token && !bypass) {
    accessDenied.value = true;
    loading.value = false;
    return;
  }
  try {
    users.value = await convexClient.query(api.admin.listUsers, { sessionToken: token ?? "" }) as UserRow[];
    sessions.value = await convexClient.query(api.admin.listSessions, { sessionToken: token ?? "" }) as SessionRow[];
    stats.value = await convexClient.query(api.admin.getStats, { sessionToken: token ?? "" }) as Stats;
    securityEvents.value = await convexClient.query(api.admin.listSecurityEvents, { sessionToken: token ?? "" }) as SecurityEvent[];
    securityStats.value = await convexClient.query(api.admin.getSecurityStats, { sessionToken: token ?? "" }) as SecurityStats;
    const ocrData = await convexClient.query(api.admin.getOcrUsage, { sessionToken: token ?? "" }) as { usage: OcrUsageRow[]; defaultLimit: number; abuseThreshold: number };
    ocrUsage.value = ocrData.usage;
    ocrDefaultLimit.value = ocrData.defaultLimit;
    ocrAbuseThreshold.value = ocrData.abuseThreshold;
    invites.value = await convexClient.query(api.admin.listInvites, { sessionToken: token ?? "" }) as InviteRow[];
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to load data";
  } finally {
    loading.value = false;
  }
}

const isLastAdmin = computed(() => stats.value?.adminCount === 1);

async function handleDeleteSession(sessionId: string) {
  try {
    await convexClient.mutation(api.admin.deleteSession, { sessionId: sessionId as never });
    await loadData();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to delete session";
  }
}

async function handleVerifyEmail(userId: string) {
  try {
    await convexClient.mutation(api.admin.setUserEmailVerified, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
    await loadData();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to verify email";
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
  try {
    await convexClient.mutation(api.admin.reenableUser, { userId: userId as never, sessionToken: sessionToken.value ?? "" });
    await loadData();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to re-enable user";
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
  if (!isAdmin && isLastAdmin.value) {
    error.value = "Cannot remove admin from the last admin. Promote another user first.";
    return;
  }
  try {
    await convexClient.mutation(api.admin.setUserAdmin, { userId: userId as never, isAdmin, sessionToken: sessionToken.value ?? "" });
    await loadData();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to update admin status";
  }
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleString();
}

// --- OCR Quota ---

async function handleGrantOcrIncrease(userId: string) {
  const amount = prompt("How many additional scans to grant?");
  if (!amount || isNaN(Number(amount))) return;
  const reason = prompt("Reason for granting additional scans? (optional)") || "";
  try {
    await convexClient.mutation(api.admin.grantOcrIncrease, {
      userId: userId as never,
      additionalScans: Number(amount),
      reason: reason || undefined,
      sessionToken: sessionToken.value ?? "",
    });
    await loadData();
  } catch (e: unknown) {
    error.value = (e as Error)?.message || "Failed to grant OCR increase";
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

function userStatusText(status: string): string {
  if (status === "disabled") return "Disabled";
  if (status === "archived") return "Archived";
  return "Active"; // includes undefined/null (legacy users)
}

function userStatusBadge(status: string): string {
  if (status === "disabled") return "admin-badge--warn";
  if (status === "archived") return "admin-badge--muted";
  return "admin-badge--ok"; // includes undefined/null
}

function isActive(status: string): boolean {
  return !status || status === "active";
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

function eventBadgeClass(type: string): string {
  if (type === "password_changed") return "admin-badge--ok";
  if (type.startsWith("reset_blocked") || type === "reset_rate_limited") return "admin-badge--warn";
  return "admin-badge--muted";
}

function inviteStatusBadge(status: string): string {
  if (status === "accepted") return "admin-badge admin-badge--ok";
  if (status === "cancelled") return "admin-badge admin-badge--warn";
  if (status === "expired") return "admin-badge admin-badge--muted";
  return "admin-badge admin-badge--muted";
}

function viewSessions(userId: string) {
  selectedUserId.value = selectedUserId.value === userId ? null : userId;
}

const filteredSessions = computed(() => {
  if (!selectedUserId.value) return sessions.value;
  return sessions.value.filter((s) => s.userId === selectedUserId.value);
});

onMounted(loadData);
</script>

<template>
  <div class="admin-page">
    <header class="admin-header">
      <div class="admin-header__nav">
        <NuxtLink to="/" class="admin-back">&larr; Dashboard</NuxtLink>
        <h1>Admin</h1>
      </div>
    </header>

    <div v-if="accessDenied" class="admin-error">
      <p>You don't have access to this page.</p>
      <NuxtLink to="/" class="admin-back">← Back to Dashboard</NuxtLink>
    </div>

    <div v-else-if="loading" class="admin-loading">Loading...</div>

    <div v-else-if="error" class="admin-error">{{ error }}</div>

    <div v-else class="admin-content">
      <!-- Stats -->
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

      <!-- Users table -->
      <section class="admin-section">
        <h2 class="admin-section__title">Users</h2>
        <div v-if="users.length === 0" class="admin-empty">No users yet.</div>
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
            <tr v-for="user in users" :key="user._id">
              <td class="admin-table__email">{{ user.email }}</td>
              <td>{{ user.fullName || user.firstName || '-' }}</td>
              <td>
                <span :class="user.emailVerified ? 'admin-badge--ok' : 'admin-badge--warn'">
                  {{ user.emailVerified ? 'Yes' : 'No' }}
                </span>
              </td>
              <td>
                <span :class="user.has2FA ? 'admin-badge--ok' : 'admin-badge--muted'">
                  {{ user.has2FA ? 'On' : 'Off' }}
                </span>
              </td>
              <td>
                <span :class="userStatusBadge(user.userStatus)">
                  {{ userStatusText(user.userStatus) }}
                </span>
              </td>
              <td class="admin-table__date">{{ formatDate(user.createdAt) }}</td>
              <td class="admin-table__actions">
                <button
                  v-if="!user.emailVerified"
                  class="admin-btn admin-btn--sm"
                  @click="handleVerifyEmail(user._id)"
                >
                  Verify
                </button>
                <button
                  class="admin-btn admin-btn--sm"
                  :class="{ 'admin-btn--danger': user.isAdmin }"
                  :disabled="user.isAdmin && isLastAdmin"
                  :title="user.isAdmin && isLastAdmin ? 'Cannot remove the last admin' : ''"
                  @click="handleToggleAdmin(user._id, !user.isAdmin)"
                >
                  {{ user.isAdmin ? 'Remove Admin' : 'Make Admin' }}
                </button>
                <button
                  class="admin-btn admin-btn--sm"
                  @click="viewSessions(user._id)"
                >
                  {{ selectedUserId === user._id ? 'Hide' : 'Sessions' }}
                </button>
                <!-- Lifecycle actions based on user status -->
                <button
                  v-if="isActive(user.userStatus)"
                  class="admin-btn admin-btn--sm admin-btn--danger"
                  @click="handleDisableUser(user._id)"
                >
                  Disable
                </button>
                <button
                  v-if="user.userStatus === 'disabled'"
                  class="admin-btn admin-btn--sm"
                  @click="handleReenableUser(user._id)"
                >
                  Re-enable
                </button>
                <button
                  v-if="user.userStatus === 'disabled'"
                  class="admin-btn admin-btn--sm admin-btn--danger"
                  @click="handleArchiveUser(user._id)"
                >
                  Archive
                </button>
                <button
                  v-if="user.userStatus === 'archived'"
                  class="admin-btn admin-btn--sm"
                  @click="handleReenableUser(user._id)"
                >
                  Restore
                </button>
                <button
                  v-if="user.userStatus === 'archived'"
                  class="admin-btn admin-btn--sm admin-btn--danger"
                  @click="handlePurgeUser(user._id)"
                >
                  Purge
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Sessions -->
      <section v-if="filteredSessions.length > 0" class="admin-section">
        <h2 class="admin-section__title">
          Sessions {{ selectedUserId ? '(filtered)' : '' }}
        </h2>
        <table class="admin-table">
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
            <tr v-for="session in filteredSessions" :key="session._id">
              <td class="admin-table__token">{{ session.token }}</td>
              <td class="admin-table__email">{{ session.userId.slice(0, 12) }}...</td>
              <td>
                <span :class="session.expired ? 'admin-badge--muted' : 'admin-badge--ok'">
                  {{ session.expired ? 'Expired' : 'Active' }}
                </span>
              </td>
              <td class="admin-table__date">{{ formatDate(session.expiresAt) }}</td>
              <td>
                <button
                  class="admin-btn admin-btn--sm admin-btn--danger"
                  @click="handleDeleteSession(session._id)"
                >
                  Revoke
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Security Events -->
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
          <table class="admin-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Email</th>
                <th>When</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="event in securityEvents" :key="event._id">
                <td>
                  <span class="admin-badge" :class="eventBadgeClass(event.type)">
                    {{ eventLabel(event.type) }}
                  </span>
                </td>
                <td class="admin-table__email">{{ event.email }}</td>
                <td class="admin-table__date">{{ formatDate(event.createdAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="admin-empty">No security events yet.</div>
      </section>

      <!-- OCR Quota Management -->
      <section class="admin-section">
        <h2 class="admin-section__title">OCR Quota</h2>
        <p class="admin-stat__label">
          Default limit: {{ ocrDefaultLimit }}/month · Abuse alert: {{ ocrAbuseThreshold }}+ scans/month
        </p>
        <div v-if="ocrUsage.length === 0" class="admin-empty">No OCR usage this month.</div>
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
                <span :class="row.nearLimit ? 'admin-badge--warn' : 'admin-badge--muted'">
                  {{ row.scansThisMonth }}
                </span>
                <span v-if="row.nearLimit" class="admin-badge admin-badge--warn">Near limit</span>
              </td>
              <td>{{ row.overrideScans }}</td>
              <td>{{ row.totalAllowed }}</td>
              <td class="admin-table__actions">
                <button
                  class="admin-btn admin-btn--sm"
                  @click="handleGrantOcrIncrease(row.userId)"
                >
                  Grant more
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- Invite Management -->
      <section class="admin-section">
        <h2 class="admin-section__title">Invitations</h2>
        <div v-if="invites.length === 0" class="admin-empty">No invitations sent.</div>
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
                <span :class="inviteStatusBadge(invite.status)">
                  {{ invite.status }}
                </span>
              </td>
              <td class="admin-table__email">
                <template v-if="invite.attemptedEmail">
                  {{ invite.attemptedEmail }}
                  <span class="admin-badge admin-badge--warn">Mismatch</span>
                </template>
                <template v-else>—</template>
              </td>
              <td class="admin-table__date">{{ formatDate(invite.expiresAt) }}</td>
              <td class="admin-table__actions">
                <button
                  v-if="invite.status === 'sent'"
                  class="admin-btn admin-btn--sm admin-btn--danger"
                  @click="handleCancelInvite(invite._id)"
                >
                  Cancel
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <button class="admin-btn" @click="loadData">Refresh</button>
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
  </div>
</template>

<style scoped>
.admin-page {
  max-width: 768px;
  margin: 0 auto;
  padding: var(--hhb-space-4);
  font-family: var(--hhb-font-sans);
}

.admin-header {
  padding: var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
  margin-bottom: var(--hhb-space-6);
}

.admin-header__nav {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-4);
}

.admin-back {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  text-decoration: none;
  white-space: nowrap;
}

.admin-back:hover {
  color: var(--hhb-color-primary);
}

.admin-content {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-6);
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
  gap: var(--hhb-space-1);
  flex-wrap: wrap;
}

.admin-btn {
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-sm);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  transition: all var(--hhb-transition);
  min-height: 36px;
}

.admin-btn:hover:not(:disabled) {
  background: var(--hhb-color-bg-alt);
}

.admin-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.admin-btn--sm {
  padding: var(--hhb-space-1) var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  min-height: 28px;
}

.admin-btn--danger {
  color: var(--hhb-color-error);
  border-color: var(--hhb-color-error);
}

.admin-btn--danger:hover:not(:disabled) {
  background: var(--hhb-color-error);
  color: white;
}

.admin-badge--ok {
  display: inline-block;
  padding: 1px 8px;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.admin-badge--warn {
  display: inline-block;
  padding: 1px 8px;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-warning-subtle);
  color: var(--hhb-color-warning);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.admin-badge--muted {
  display: inline-block;
  padding: 1px 8px;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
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

.admin-stat__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin-bottom: var(--hhb-space-2);
}

.admin-loading {
  padding: var(--hhb-space-8);
  text-align: center;
  color: var(--hhb-color-text-muted);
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
</style>