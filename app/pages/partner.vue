<script setup lang="ts">
import { ref, computed } from "vue";
import { useAuth } from "~/composables/useAuth";
import { useMembers } from "~/composables/useTeams";
import { usePendingInvites, useOrgs } from "~/composables/useOrgs";
import { useExpenses } from "~/composables/useExpenses";
import { formatCurrencyAmount } from "~/composables/useCurrency";
import { formatRelativeDate } from "~/utils/formatting";

const { userId } = useAuth();
const { data: members } = useMembers();
const { data: pendingInvites } = usePendingInvites();
const { invitePartner } = useOrgs();
const { data: expenses } = useExpenses();

// Partner state
const partner = computed(() => {
  const me = userId.value;
  return (members.value as Array<{ userId: string; role: string; status: string }>)
    .find((m) => m.userId !== me);
});

const activeInvite = computed(() => {
  const invites = pendingInvites.value as Array<{ email: string; status: string; createdAt: number }>;
  return invites.length > 0 ? invites[0] : null;
});

const inviteEmail = ref("");
const inviteLoading = ref(false);
const inviteError = ref<string | null>(null);
const inviteSent = ref(false);

async function handleInvitePartner() {
  if (!inviteEmail.value.includes("@")) {
    inviteError.value = "Please enter a valid email address";
    return;
  }
  inviteLoading.value = true;
  inviteError.value = null;
  try {
    await invitePartner({
      email: inviteEmail.value.trim(),
      orgId: "",
      orgName: "TallyDuo",
    });
    inviteSent.value = true;
    inviteEmail.value = "";
  } catch (e: unknown) {
    inviteError.value = (e as Error)?.message || "Failed to send invitation";
  } finally {
    inviteLoading.value = false;
  }
}

async function handleResendInvite() {
  if (!activeInvite.value) return;
  inviteLoading.value = true;
  inviteError.value = null;
  try {
    await invitePartner({
      email: activeInvite.value.email,
      orgId: "",
      orgName: "TallyDuo",
    });
    inviteSent.value = true;
    setTimeout(() => { inviteSent.value = false; }, 3000);
  } catch (e: unknown) {
    inviteError.value = (e as Error)?.message || "Failed to resend invitation";
  } finally {
    inviteLoading.value = false;
  }
}

// Partner activity
const recentActivity = computed(() => {
  const allExpenses = (expenses.value as Array<Record<string, unknown>>)
    .map((e) => ({ ...e, type: "expense", _sortTime: e.createdAt as number }))
    .sort((a, b) => b._sortTime - a._sortTime)
    .slice(0, 15);
  return allExpenses;
});

function activityLabel(item: Record<string, unknown>): string {
  const isMine = item.enteredBy === userId.value;
  const who = isMine ? "You" : "Your partner";
  const action = item.type === "settlement" ? "recorded a settlement" : "added an expense";
  const amount = formatCurrencyAmount(item.amount as number);
  const store = item.store ? ` at ${item.store}` : "";
  return `${who} ${action} ${amount}${store}`;
}
</script>

<template>
  <div class="partner-page">
    <header class="partner-header">
      <h1>Partner</h1>
    </header>

    <!-- No partner, no invite — show invite form -->
    <div v-if="!partner && !activeInvite" class="partner-empty">
      <div class="partner-empty__icon" aria-hidden="true">&#128106;</div>
      <h2>Invite your partner</h2>
      <p class="partner-empty__desc">
        Share expenses together. Your partner will receive an email
        with a link to join your household on TallyDuo.
      </p>
      <div class="partner-invite-form">
        <input
          v-model="inviteEmail"
          type="email"
          class="hhb-input"
          placeholder="partner@example.com"
          :disabled="inviteLoading"
        >
        <button
          type="button"
          class="hhb-btn hhb-btn--primary"
          :disabled="inviteLoading || !inviteEmail.includes('@')"
          @click="handleInvitePartner"
        >
          {{ inviteLoading ? "Sending..." : "Send Invitation" }}
        </button>
      </div>
      <p v-if="inviteError" class="partner-error" role="alert">{{ inviteError }}</p>
      <p v-if="inviteSent" class="partner-success" role="status">
        Invitation sent! Your partner will receive an email shortly.
      </p>
    </div>

    <!-- Invite sent, waiting for acceptance -->
    <div v-else-if="!partner && activeInvite" class="partner-pending">
      <div class="partner-pending__icon" aria-hidden="true">&#9993;</div>
      <h2>Invitation Sent</h2>
      <p class="partner-pending__text">
        We sent an invitation to <strong>{{ activeInvite.email }}</strong>.
        We're waiting for your partner to accept.
      </p>
      <div class="partner-pending__actions">
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary"
          :disabled="inviteLoading"
          @click="handleResendInvite"
        >
          {{ inviteLoading ? "Sending..." : inviteSent ? "Resent!" : "Resend Invitation" }}
        </button>
      </div>
      <p v-if="inviteError" class="partner-error" role="alert">{{ inviteError }}</p>
    </div>

    <!-- Partner connected -->
    <div v-else class="partner-connected">
      <!-- Partner info card -->
      <section class="partner-card">
        <div class="partner-card__avatar" aria-hidden="true">&#128100;</div>
        <div class="partner-card__info">
          <span class="partner-card__name">{{ partner.userId }}</span>
          <span class="partner-card__status">
            <span class="partner-status-badge" :class="partner.status === 'active' ? 'partner-status-badge--active' : 'partner-status-badge--pending'">
              {{ partner.status }}
            </span>
          </span>
        </div>
      </section>

      <!-- Shared activity feed -->
      <section class="partner-activity">
        <h2 class="partner-section__title">Recent Activity</h2>
        <div v-if="recentActivity.length === 0" class="partner-empty-activity">
          No activity yet. Add your first expense to get started.
        </div>
        <ul v-else class="activity-list">
          <li v-for="item in recentActivity" :key="item._id as string" class="activity-item">
            <span class="activity-item__icon" aria-hidden="true">
              {{ item.type === "settlement" ? "&#8652;" : "&#128179;" }}
            </span>
            <div class="activity-item__content">
              <span class="activity-item__text">{{ activityLabel(item) }}</span>
              <span class="activity-item__date">{{ formatRelativeDate(item._sortTime) }}</span>
            </div>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<style scoped>
.partner-page {
  width: 100%;
  padding: var(--hhb-space-4);
}

.partner-header {
  margin-bottom: var(--hhb-space-6);
}

.partner-header h1 {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
  margin: 0;
}

/* Empty state — invite form */
.partner-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-10) var(--hhb-space-4);
}

.partner-empty__icon {
  font-size: 3rem;
  opacity: 0.5;
}

.partner-empty h2 {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.partner-empty__desc {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  max-width: 24rem;
  line-height: var(--hhb-leading-normal);
  margin: 0;
}

.partner-invite-form {
  display: flex;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-3);
}

.partner-invite-form .hhb-input {
  flex: 1;
  min-width: 16rem;
}

.partner-error {
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
}

.partner-success {
  color: var(--hhb-color-success);
  font-size: var(--hhb-text-sm);
  padding: var(--hhb-space-2) var(--hhb-space-4);
  background: var(--hhb-color-success-subtle);
  border-radius: var(--hhb-radius);
}

/* Pending state — invite sent */
.partner-pending {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-10) var(--hhb-space-4);
}

.partner-pending__icon {
  font-size: 3rem;
  color: var(--hhb-color-warning);
}

.partner-pending h2 {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.partner-pending__text {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  max-width: 24rem;
  line-height: var(--hhb-leading-normal);
  margin: 0;
}

.partner-pending__actions {
  display: flex;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-2);
}

/* Connected — partner info card */
.partner-card {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-4);
  padding: var(--hhb-space-5);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  margin-bottom: var(--hhb-space-6);
}

.partner-card__avatar {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary-subtle);
  font-size: 1.5rem;
}

.partner-card__info {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.partner-card__name {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
}

.partner-status-badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.partner-status-badge--active {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
}

.partner-status-badge--pending {
  background: var(--hhb-color-warning-subtle);
  color: var(--hhb-color-warning);
}

/* Activity feed */
.partner-activity {
  margin-top: var(--hhb-space-6);
}

.partner-section__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-4);
}

.partner-empty-activity {
  padding: var(--hhb-space-6);
  text-align: center;
  color: var(--hhb-color-text-muted);
  font-size: var(--hhb-text-sm);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.activity-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.activity-item {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
}

.activity-item:last-child {
  border-bottom: none;
}

.activity-item__icon {
  font-size: 1.25rem;
  width: 1.5rem;
  text-align: center;
}

.activity-item__content {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1;
}

.activity-item__text {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
}

.activity-item__date {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
}

@media (max-width: 640px) {
  .partner-invite-form {
    flex-direction: column;
  }
  .partner-invite-form .hhb-input {
    min-width: 0;
  }
}
</style>