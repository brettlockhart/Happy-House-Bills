<script setup lang="ts">
import { ref } from "vue";
import Badge from "~/components/Badge.vue";

interface DetailMembership {
  _id: string;
  orgId: string;
  orgName: string | null;
  role: string;
  status: string;
  deletedAt: number | null;
  joinedAt: number | null;
  createdAt: number;
}

interface DetailSession {
  _id: string;
  userId: string;
  token: string;
  expiresAt: number;
  expired: boolean;
  createdAt: number;
}

interface DetailAudit {
  _id: string;
  action: string;
  summary: string;
  adminEmail: string;
  createdAt: number;
}

interface DetailSecurityEvent {
  _id: string;
  type: string;
  email: string;
  createdAt: number;
}

interface DetailUser {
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
}

interface UserDetail {
  user: DetailUser;
  memberships: DetailMembership[];
  sessions: DetailSession[];
  ocr: { scansThisMonth: number; additionalScans: number; totalAllowed: number };
  recentSecurityEvents: DetailSecurityEvent[];
  recentAudit: DetailAudit[];
}

const props = defineProps<{
  detail: UserDetail | null;
  loading?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{
  (e: "edit-subscription"): void;
}>();

const copiedField = ref<string | null>(null);

function adminSourceLabel(source: string | null): string {
  if (source === "env") return "Env allowlist";
  if (source === "role") return "Role";
  if (source === "both") return "Env + role";
  return "—";
}

function statusText(status: string): string {
  if (status === "disabled") return "Disabled";
  if (status === "archived") return "Archived";
  return "Active";
}

function statusVariant(status: string): "ok" | "warn" | "muted" {
  if (status === "disabled" || status === "archived") return "muted";
  return "ok";
}

function sessionVariant(expired: boolean): "ok" | "muted" {
  return expired ? "muted" : "ok";
}

function eventLabel(type: string): string {
  switch (type) {
    case "password_reset_request": return "Reset requested";
    case "password_changed": return "Password changed";
    case "reset_blocked_locked": return "Reset blocked (locked)";
    case "reset_blocked_too_soon": return "Reset blocked (too soon)";
    case "reset_rate_limited": return "Reset rate limited";
    default: return type.replace(/_/g, " ");
  }
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function copyValue(value: string, field: string) {
  try {
    await navigator.clipboard.writeText(value);
    copiedField.value = field;
    setTimeout(() => {
      if (copiedField.value === field) copiedField.value = null;
    }, 2000);
  } catch {
    // Clipboard may be unavailable in some browsers.
  }
}
</script>

<template>
  <div class="admin-user-detail">
    <div v-if="props.loading" class="admin-detail-empty">Loading details...</div>
    <div v-else-if="props.error" class="admin-detail-error" role="alert">{{ props.error }}</div>
    <div v-else-if="props.detail" class="admin-detail-grid">
      <section class="admin-detail-card">
        <h3 class="admin-detail-card__title">Account</h3>
        <dl class="admin-detail-list">
          <div class="admin-detail-list__row">
            <dt>Email</dt>
            <dd>
              <span class="admin-detail-value" :title="props.detail.user.email">{{ props.detail.user.email }}</span>
              <button type="button" class="admin-copy-btn" @click="copyValue(props.detail.user.email, 'email')">
                {{ copiedField === "email" ? "Copied" : "Copy" }}
              </button>
            </dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>User ID</dt>
            <dd>
              <span class="admin-detail-value admin-detail-value--mono" :title="props.detail.user._id">{{ props.detail.user._id }}</span>
              <button type="button" class="admin-copy-btn" @click="copyValue(props.detail.user._id, 'id')">
                {{ copiedField === "id" ? "Copied" : "Copy" }}
              </button>
            </dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>Name</dt>
            <dd>{{ props.detail.user.name || "—" }}</dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>Status</dt>
            <dd><Badge :variant="statusVariant(props.detail.user.status)" :label="statusText(props.detail.user.status)" /></dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>Email verified</dt>
            <dd><Badge :variant="props.detail.user.emailVerified ? 'ok' : 'warn'" :label="props.detail.user.emailVerified ? 'Yes' : 'No'" /></dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>Two-factor</dt>
            <dd><Badge :variant="props.detail.user.twoFactorEnabled ? 'ok' : 'muted'" :label="props.detail.user.twoFactorEnabled ? 'On' : 'Off'" /></dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>App admin</dt>
            <dd>{{ props.detail.user.isAdmin ? `Yes (${adminSourceLabel(props.detail.user.adminSource)})` : "No" }}</dd>
          </div>
          <div v-if="props.detail.user.disabledReason" class="admin-detail-list__row">
            <dt>Disabled reason</dt>
            <dd>{{ props.detail.user.disabledReason }}</dd>
          </div>
          <div v-if="props.detail.user.createdAt" class="admin-detail-list__row">
            <dt>Created</dt>
            <dd>{{ formatDate(props.detail.user.createdAt) }}</dd>
          </div>
        </dl>
      </section>

      <section class="admin-detail-card">
        <div class="admin-detail-card__header">
          <h3 class="admin-detail-card__title">Subscription</h3>
          <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="emit('edit-subscription')">
            Edit subscription
          </button>
        </div>
        <dl class="admin-detail-list">
          <div class="admin-detail-list__row">
            <dt>Status</dt>
            <dd><Badge variant="muted" :label="props.detail.user.subscriptionStatus" /></dd>
          </div>
          <div class="admin-detail-list__row">
            <dt>Ends</dt>
            <dd>{{ props.detail.user.subscriptionEndsAt ? formatDate(props.detail.user.subscriptionEndsAt) : "—" }}</dd>
          </div>
        </dl>
      </section>

      <section class="admin-detail-card">
        <h3 class="admin-detail-card__title">Households ({{ props.detail.memberships.length }})</h3>
        <div v-if="props.detail.memberships.length === 0" class="admin-detail-empty">No household memberships.</div>
        <ul v-else class="admin-detail-list admin-detail-list--plain">
          <li v-for="membership in props.detail.memberships" :key="membership._id" class="admin-detail-household">
            <div class="admin-detail-household__main">
              <span class="admin-detail-value" :title="membership.orgName || membership.orgId">{{ membership.orgName || membership.orgId }}</span>
              <span class="admin-detail-meta">
                {{ membership.joinedAt ? `Joined ${formatDate(membership.joinedAt)}` : "Not joined" }}
              </span>
            </div>
            <div class="admin-detail-badges">
              <Badge variant="muted" :label="membership.role" />
              <Badge :variant="membership.status === 'active' ? 'ok' : 'muted'" :label="membership.status" />
            </div>
          </li>
        </ul>
      </section>

      <section class="admin-detail-card">
        <h3 class="admin-detail-card__title">Sessions ({{ props.detail.sessions.length }})</h3>
        <div v-if="props.detail.sessions.length === 0" class="admin-detail-empty">No active or recent sessions.</div>
        <ul v-else class="admin-detail-list admin-detail-list--plain">
          <li v-for="session in props.detail.sessions" :key="session._id" class="admin-detail-session">
            <span class="admin-detail-value admin-detail-value--mono">{{ session.token }}</span>
            <Badge :variant="sessionVariant(session.expired)" :label="session.expired ? 'Expired' : 'Active'" />
            <span class="admin-detail-meta">Expires {{ formatDate(session.expiresAt) }}</span>
          </li>
        </ul>
      </section>

      <section class="admin-detail-card">
        <h3 class="admin-detail-card__title">OCR usage this month</h3>
        <div class="admin-detail-ocr">
          <div class="admin-detail-ocr__bar">
            <div
              class="admin-detail-ocr__fill"
              :style="{ width: `${Math.min(100, Math.round((props.detail.ocr.scansThisMonth / Math.max(props.detail.ocr.totalAllowed, 1)) * 100))}%` }"
            />
          </div>
          <p class="admin-detail-ocr__text">
            {{ props.detail.ocr.scansThisMonth }} used · {{ props.detail.ocr.additionalScans }} extra granted · {{ props.detail.ocr.totalAllowed }} total allowed
          </p>
        </div>
      </section>

      <section class="admin-detail-card">
        <h3 class="admin-detail-card__title">Recent admin actions</h3>
        <div v-if="props.detail.recentAudit.length === 0" class="admin-detail-empty">No admin actions for this user.</div>
        <ul v-else class="admin-detail-list admin-detail-list--plain">
          <li v-for="entry in props.detail.recentAudit" :key="entry._id" class="admin-detail-timeline">
            <Badge variant="muted" :label="entry.action" />
            <span class="admin-detail-timeline__summary">{{ entry.summary }}</span>
            <span class="admin-detail-meta">{{ formatDate(entry.createdAt) }}</span>
          </li>
        </ul>
      </section>

      <section class="admin-detail-card">
        <h3 class="admin-detail-card__title">Recent security events</h3>
        <div v-if="props.detail.recentSecurityEvents.length === 0" class="admin-detail-empty">No security events.</div>
        <ul v-else class="admin-detail-list admin-detail-list--plain">
          <li v-for="event in props.detail.recentSecurityEvents" :key="event._id" class="admin-detail-timeline">
            <Badge variant="muted" :label="eventLabel(event.type)" />
            <span class="admin-detail-meta">{{ formatDate(event.createdAt) }}</span>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.admin-user-detail {
  width: 100%;
}

.admin-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--hhb-space-4);
}

@media (max-width: 760px) {
  .admin-detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.admin-detail-card {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
  min-width: 0;
}

.admin-detail-card__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-2);
  flex-wrap: wrap;
}

.admin-detail-card__title {
  margin: 0;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.admin-detail-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.admin-detail-list--plain {
  list-style: none;
  padding: 0;
}

.admin-detail-list__row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  font-size: var(--hhb-text-sm);
}

.admin-detail-list__row dt {
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
  flex: 0 0 auto;
}

.admin-detail-list__row dd {
  margin: 0;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hhb-space-2);
  min-width: 0;
  text-align: right;
  flex-wrap: wrap;
}

.admin-detail-value {
  display: inline-block;
  max-width: 14rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

.admin-detail-value--mono {
  font-family: var(--hhb-font-mono);
  font-size: var(--hhb-text-xs);
}

.admin-copy-btn {
  border: 1px solid var(--hhb-color-border);
  background: transparent;
  color: var(--hhb-color-text-secondary);
  border-radius: var(--hhb-radius-sm);
  padding: 2px 6px;
  font-size: var(--hhb-text-xs);
  cursor: pointer;
}

.admin-copy-btn:hover {
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text);
}

.admin-detail-household,
.admin-detail-session,
.admin-detail-timeline {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-2);
  flex-wrap: wrap;
  font-size: var(--hhb-text-sm);
}

.admin-detail-household__main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.admin-detail-badges {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-1);
  flex-wrap: wrap;
}

.admin-detail-timeline__summary {
  flex: 1;
  min-width: 10rem;
  overflow-wrap: anywhere;
}

.admin-detail-meta {
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-xs);
}

.admin-detail-empty {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
}

.admin-detail-error {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
}

.admin-detail-ocr {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.admin-detail-ocr__bar {
  height: 0.5rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
  overflow: hidden;
}

.admin-detail-ocr__fill {
  height: 100%;
  background: var(--hhb-color-primary);
  border-radius: var(--hhb-radius-full);
}

.admin-detail-ocr__text {
  margin: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}
</style>
