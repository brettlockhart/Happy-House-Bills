<script setup lang="ts">
import { ref, computed, watch } from "vue";
import { useConvexQuery, useConvexMutation } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import { useMembers, useTeams } from "~/composables/useTeams";
import { useOrgs, usePendingInvites } from "~/composables/useOrgs";
import { useExpenses } from "~/composables/useExpenses";
import { useCategories } from "~/composables/useAdvancedFeatures";
import { formatCurrencyAmount } from "~/composables/useCurrency";
import SplitPie from "~/components/SplitPie.vue";
import ConfirmDialog from "~/components/ConfirmDialog.vue";
import Icon from "~/components/Icon.vue";

const { userId } = useAuth();
const { data: members } = useMembers();
const { data: pendingInvites, error: pendingInvitesError } = usePendingInvites();
const { data: expenses } = useExpenses();
const teams = useTeams();
const orgs = useOrgs();
const { data: categories } = useCategories();

const orgDetailsQuery = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({
  bypass: import.meta.dev,
}));
const currentOrgId = computed(() => {
  const details = orgDetailsQuery.data.value as { orgId?: string } | null | undefined;
  return details?.orgId ?? userId.value ?? "";
});

const isHouseholdAdmin = computed(() => {
  const me = userId.value;
  const member = (members.value as Array<{ userId: string; role: string }>)
    .find((m) => m.userId === me);
  return member?.role === "admin";
});

// Split settings
const splitSettings = useConvexQuery(api.functions.orgs.getSplitSettings, () => ({
  bypass: import.meta.dev,
}));
const updateSplitMutation = useConvexMutation(api.functions.orgs.updateSplit);

const defaultSplit = ref(50);
const categorySplitsData = ref<Record<string, Record<string, number>> | null>(null);
const showCategorySplits = ref(false);
const savingSplit = ref(false);

const updateCategorySplitsMutation = useConvexMutation(api.functions.orgs.updateCategorySplits);
const categorySplitValues = ref<Record<string, number>>({});
const savingCategorySplits = ref(false);
const categorySplitError = ref<string | null>(null);
const categorySplitSaved = ref(false);

watch(() => splitSettings.data.value, (val) => {
  if (val) {
    defaultSplit.value = (val as { defaultSplit: number }).defaultSplit;
    categorySplitsData.value = (val as { categorySplits: Record<string, Record<string, number>> | null }).categorySplits;
    const cs = (val as { categorySplits: Record<string, number> | null }).categorySplits;
    if (cs && typeof cs === "object") {
      categorySplitValues.value = { ...cs };
    }
  }
}, { immediate: true });

watch(() => categories.value, (cats) => {
  for (const cat of cats) {
    if (!(cat.name in categorySplitValues.value)) {
      categorySplitValues.value[cat.name] = defaultSplit.value;
    }
  }
}, { immediate: true });

async function saveCategorySplits() {
  savingCategorySplits.value = true;
  categorySplitError.value = null;
  categorySplitSaved.value = false;
  try {
    await updateCategorySplitsMutation.mutate({
      splits: JSON.stringify(categorySplitValues.value),
      bypass: import.meta.dev,
    });
    categorySplitSaved.value = true;
    setTimeout(() => { categorySplitSaved.value = false; }, 2000);
  } catch (e: unknown) {
    categorySplitError.value = (e as Error)?.message || "Failed to save category splits";
  } finally {
    savingCategorySplits.value = false;
  }
}

// Split people for the pie chart
const splitPeople = computed(() => {
  const me = userId.value ?? "me";
  const partnerMember = (members.value as Array<{ userId: string }>)
    .find((m) => m.userId !== me);
  return [
    {
      id: me,
      name: "You",
      color: "var(--hhb-chart-1)",
      percent: defaultSplit.value,
    },
    {
      id: partnerMember?.userId ?? "partner",
      name: "Others",
      color: "var(--hhb-chart-2)",
      percent: 100 - defaultSplit.value,
    },
  ];
});

function handleSplitUpdate(people: Array<{ id: string; percent: number }>) {
  const me = people.find((p) => p.id === userId.value) || people[0];
  defaultSplit.value = me.percent;
}

async function saveSplit() {
  savingSplit.value = true;
  try {
    await updateSplitMutation.mutate({ split: defaultSplit.value, bypass: import.meta.dev });
  } catch {
    // Split save failed — user can retry
  } finally {
    savingSplit.value = false;
  }
}

// Partner state
const partner = computed(() => {
  const me = userId.value;
  return (members.value as Array<{ userId: string; role: string; status: string }>)
    .find((m) => m.userId !== me);
});

const activeInvite = computed(() => {
  if (pendingInvitesError.value) return null;
  const invites = pendingInvites.value as Array<{ email: string; role?: string; createdAt: number }>;
  return invites.length > 0 ? invites[0] : null;
});

const inviteEmail = ref("");
const inviteLoading = ref(false);
const inviteError = ref<string | null>(null);
const inviteSent = ref(false);
const inviteRole = ref<"admin" | "member" | "viewer">("member");
const inviteLink = ref<string | null>(null);

async function handleInvitePartner() {
  if (!inviteEmail.value.includes("@")) {
    inviteError.value = "Please enter a valid email address";
    return;
  }
  inviteLoading.value = true;
  inviteError.value = null;
  inviteLink.value = null;
  try {
    const result = await orgs.invitePartner({
      email: inviteEmail.value.trim(),
      orgId: currentOrgId.value,
      role: inviteRole.value,
    }) as { token: string };
    inviteSent.value = true;
    inviteLink.value = `${window.location.origin}/invite?token=${result.token}`;
    inviteEmail.value = "";
  } catch (e: unknown) {
    inviteError.value = (e as Error)?.message || "Failed to create invitation";
  } finally {
    inviteLoading.value = false;
  }
}

async function handleResendInvite() {
  if (!activeInvite.value) return;
  inviteLoading.value = true;
  inviteError.value = null;
  inviteLink.value = null;
  try {
    const result = await orgs.invitePartner({
      email: activeInvite.value.email,
      orgId: currentOrgId.value,
      role: inviteRole.value,
    }) as { token: string };
    inviteSent.value = true;
    inviteLink.value = `${window.location.origin}/invite?token=${result.token}`;
    setTimeout(() => { inviteSent.value = false; }, 3000);
  } catch (e: unknown) {
    inviteError.value = (e as Error)?.message || "Failed to resend invitation";
  } finally {
    inviteLoading.value = false;
  }
}

async function copyInviteLink() {
  if (!inviteLink.value) return;
  try {
    await navigator.clipboard.writeText(inviteLink.value);
  } catch {
    // Clipboard not available
  }
}

// 3.13 Update member role
const updatingRoleFor = ref<string | null>(null);
const roleError = ref<string | null>(null);

async function handleUpdateRole(memberUserId: string, newRole: "admin" | "member" | "viewer") {
  updatingRoleFor.value = memberUserId;
  roleError.value = null;
  try {
    await teams.updateMemberRole({ userId: memberUserId, role: newRole });
  } catch (e: unknown) {
    roleError.value = (e as Error)?.message || "Failed to update role";
  } finally {
    updatingRoleFor.value = null;
  }
}

// 3.14 Remove member
const showRemoveConfirm = ref(false);
const removeTarget = ref<{ userId: string; displayName: string } | null>(null);
const removeError = ref<string | null>(null);

function confirmRemoveMember(memberUserId: string) {
  removeTarget.value = { userId: memberUserId, displayName: memberUserId };
  removeError.value = null;
  showRemoveConfirm.value = true;
}

async function handleRemoveMember() {
  if (!removeTarget.value) return;
  try {
    await teams.removeMember({ userId: removeTarget.value.userId });
    showRemoveConfirm.value = false;
    removeTarget.value = null;
  } catch (e: unknown) {
    removeError.value = (e as Error)?.message || "Failed to remove member";
    showRemoveConfirm.value = false;
  }
}

// Partner summary
const partnerExpenseCount = computed(() => {
  const me = userId.value;
  return (expenses.value as Array<Record<string, unknown>>)
    .filter((e) => e.enteredBy !== me && e.enteredBy !== undefined)
    .length;
});

const partnerTotalAmount = computed(() => {
  const me = userId.value;
  return (expenses.value as Array<Record<string, unknown>>)
    .filter((e) => e.enteredBy !== me && e.enteredBy !== undefined)
    .reduce((sum, e) => sum + (e.amount as number), 0);
});

const myExpenseCount = computed(() => {
  const me = userId.value;
  return (expenses.value as Array<Record<string, unknown>>)
    .filter((e) => e.enteredBy === me)
    .length;
});

const myTotalAmount = computed(() => {
  const me = userId.value;
  return (expenses.value as Array<Record<string, unknown>>)
    .filter((e) => e.enteredBy === me)
    .reduce((sum, e) => sum + (e.amount as number), 0);
});
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Sharing with…</h1>
      </div>
    </header>

    <!-- No partner, no invite — show invite form -->
    <div v-if="!partner && !activeInvite" class="partner-empty">
      <div class="partner-empty__icon" aria-hidden="true"><Icon name="users" :size="48" /></div>
      <h2>Invite someone</h2>
      <p class="partner-empty__desc">
        Share expenses together. They'll receive an email
        with a link to join your group on TallyDuo.
      </p>
      <div class="partner-invite-form">
        <input
          v-model="inviteEmail"
          type="email"
          class="hhb-input"
          placeholder="name@example.com"
          :disabled="inviteLoading"
        >
        <select
          v-model="inviteRole"
          class="hhb-input partner-invite-form__role"
          :disabled="inviteLoading"
          aria-label="Role for invited member"
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
          <option value="viewer">Viewer</option>
        </select>
        <button
          type="button"
          class="hhb-btn hhb-btn--primary"
          :disabled="inviteLoading || !inviteEmail.includes('@')"
          @click="handleInvitePartner"
        >
          {{ inviteLoading ? "Creating..." : "Create Invitation" }}
        </button>
      </div>
      <p v-if="inviteError" class="partner-error" role="alert">{{ inviteError }}</p>
      <div v-if="inviteSent && inviteLink" class="partner-invite-link">
        <p class="partner-success" role="status">
          Invitation created! Share this link with them:
        </p>
        <div class="partner-invite-link__row">
          <input
            :value="inviteLink"
            readonly
            class="hhb-input"
            aria-label="Invitation link"
          >
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary"
            aria-label="Copy invitation link"
            @click="copyInviteLink"
          >
            Copy
          </button>
        </div>
      </div>
    </div>

    <!-- Invite sent, waiting for acceptance -->
    <div v-else-if="!partner && activeInvite" class="partner-pending">
      <div class="partner-pending__icon" aria-hidden="true"><Icon name="mail" :size="48" /></div>
      <h2>Invitation Sent</h2>
      <p class="partner-pending__text">
        We sent an invitation to <strong class="hhb-truncate hhb-truncate--inline" :title="activeInvite.email">{{ activeInvite.email }}</strong>.
        We're waiting for them to accept.
      </p>
      <div class="partner-pending__actions">
        <select
          v-model="inviteRole"
          class="hhb-input partner-pending__role"
          :disabled="inviteLoading"
          aria-label="Role for invited member"
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
          <option value="viewer">Viewer</option>
        </select>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary"
          :disabled="inviteLoading"
          @click="handleResendInvite"
        >
          {{ inviteLoading ? "Creating..." : inviteSent ? "Created!" : "Create New Invitation" }}
        </button>
      </div>
      <p v-if="inviteError" class="partner-error" role="alert">{{ inviteError }}</p>
      <div v-if="inviteLink" class="partner-invite-link">
        <p class="partner-success" role="status">
          Invitation created! Share this link with them:
        </p>
        <div class="partner-invite-link__row">
          <input
            :value="inviteLink"
            readonly
            class="hhb-input"
            aria-label="Invitation link"
          >
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary"
            aria-label="Copy invitation link"
            @click="copyInviteLink"
          >
            Copy
          </button>
        </div>
      </div>
    </div>

    <!-- Connected — show split + summary -->
    <div v-else class="partner-connected">
      <!-- Member info card -->
      <section class="partner-card">
        <div class="partner-card__avatar" aria-hidden="true"><Icon name="user" :size="24" /></div>
        <div class="partner-card__info">
          <span class="partner-card__name hhb-truncate" :title="partner.userId">{{ partner.userId }}</span>
          <span class="partner-card__status">
            <span class="partner-status-badge" :class="partner.status === 'active' ? 'partner-status-badge--active' : 'partner-status-badge--pending'">
              {{ partner.status }}
            </span>
          </span>
        </div>
      </section>

      <!-- Team Members management (admin only) -->
      <section v-if="isHouseholdAdmin" class="members-section">
        <h2 class="partner-section__title">Members</h2>
        <p class="partner-section__desc">Manage roles and remove members from your group.</p>
        <div
          v-for="member in (members as Array<{ userId: string; role: string; status: string }>)"
          :key="member.userId"
          class="member-row"
        >
          <div class="member-row__info">
            <span class="member-row__name hhb-truncate" :title="member.userId === userId ? 'You' : member.userId">{{ member.userId === userId ? 'You' : member.userId }}</span>
            <span class="member-row__role-badge">{{ member.role }}</span>
          </div>
          <div v-if="member.userId !== userId" class="member-row__actions">
            <select
              class="hhb-input member-row__select"
              :value="member.role"
              :disabled="updatingRoleFor === member.userId"
              :aria-label="`Change role for ${member.userId}`"
              @change="handleUpdateRole(member.userId, ($event.target as HTMLSelectElement).value as 'admin' | 'member' | 'viewer')"
            >
              <option value="admin">Admin</option>
              <option value="member">Member</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="button"
              class="hhb-btn hhb-btn--danger member-row__remove"
              :aria-label="`Remove ${member.userId} from group`"
              @click="confirmRemoveMember(member.userId)"
            >
              Remove
            </button>
          </div>
        </div>
        <p v-if="roleError" class="partner-error" role="alert">{{ roleError }}</p>
        <p v-if="removeError" class="partner-error" role="alert">{{ removeError }}</p>
      </section>

      <!-- Split pie chart -->
      <section class="split-section">
        <h2 class="partner-section__title">Default Split</h2>
        <p class="partner-section__desc">
          Drag the dividers to set how expenses are split by default.
          This applies to all new expenses unless overridden per expense or per category.
        </p>
        <SplitPie
          :people="splitPeople"
          :amount="100"
          label="Default Split"
          @update="handleSplitUpdate"
        />
        <button
          type="button"
          class="hhb-btn hhb-btn--primary"
          :disabled="savingSplit"
          @click="saveSplit"
        >
          {{ savingSplit ? "Saving..." : "Save Split" }}
        </button>
      </section>

      <!-- Category split (progressive disclosure) -->
      <section class="split-section">
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary"
          @click="showCategorySplits = !showCategorySplits"
        >
          {{ showCategorySplits ? "Hide" : "Set per-category split" }}
        </button>
        <div v-if="showCategorySplits" class="category-splits">
          <p class="partner-section__desc">
            Override the default split for specific categories. Most groups don't need this.
          </p>
          <div v-if="categories.length === 0" class="category-splits-placeholder">
            No categories available. Create categories first to set per-category splits.
          </div>
          <div v-else class="category-splits-list">
            <div v-for="cat in categories" :key="cat._id" class="category-split-row">
              <span class="category-split-row__name">{{ cat.name }}</span>
              <div class="category-split-row__slider">
                <input
                  v-model.number="categorySplitValues[cat.name]"
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  class="category-split-row__range"
                  :aria-label="`Your share for ${cat.name}`"
                >
                <span class="category-split-row__value">
                  You {{ categorySplitValues[cat.name] ?? defaultSplit }}% · Others {{ 100 - (categorySplitValues[cat.name] ?? defaultSplit) }}%
                </span>
              </div>
            </div>
            <button
              type="button"
              class="hhb-btn hhb-btn--primary"
              :disabled="savingCategorySplits"
              @click="saveCategorySplits"
            >
              {{ savingCategorySplits ? "Saving..." : "Save Category Splits" }}
            </button>
            <p v-if="categorySplitSaved" class="partner-success" role="status">Category splits saved!</p>
            <p v-if="categorySplitError" class="partner-error" role="alert">{{ categorySplitError }}</p>
          </div>
        </div>
      </section>

      <!-- Summary -->
      <section class="summary-section">
        <h2 class="partner-section__title">Summary</h2>
        <div class="summary-grid">
          <div class="summary-card">
            <span class="summary-card__label">Your expenses</span>
            <span class="summary-card__value">{{ myExpenseCount }}</span>
            <span class="summary-card__sub">{{ formatCurrencyAmount(myTotalAmount) }}</span>
          </div>
          <div class="summary-card">
            <span class="summary-card__label">Others' expenses</span>
            <span class="summary-card__value">{{ partnerExpenseCount }}</span>
            <span class="summary-card__sub">{{ formatCurrencyAmount(partnerTotalAmount) }}</span>
          </div>
        </div>
      </section>
    </div>

    <ConfirmDialog
      :is-open="showRemoveConfirm"
      title="Remove member"
      :message="`Are you sure you want to remove ${removeTarget?.displayName ?? 'this member'} from the group? They will lose access to all shared expenses and settings.`"
      confirm-label="Remove"
      variant="danger"
      @close="showRemoveConfirm = false"
      @confirm="handleRemoveMember"
    />
  </div>
</template>

<style scoped>
.partner-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-10) var(--hhb-space-4);
}

.partner-empty__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--hhb-color-text-muted);
  opacity: 0.6;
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

/* Pending state */
.partner-pending {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-10) var(--hhb-space-4);
}

.partner-pending__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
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
  margin: 0;
}

.partner-pending__actions {
  display: flex;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-2);
}

/* Connected — partner card */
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
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary);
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

/* Split section */
.split-section {
  margin-bottom: var(--hhb-space-6);
}

.partner-section__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0 0 var(--hhb-space-2);
}

.partner-section__desc {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin: 0 0 var(--hhb-space-4);
  line-height: var(--hhb-leading-normal);
}

.category-splits {
  margin-top: var(--hhb-space-4);
}

.category-splits-placeholder {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-muted);
  padding: var(--hhb-space-4);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  text-align: center;
}

.category-splits-list {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.category-split-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.category-split-row__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  min-width: 8rem;
}

.category-split-row__slider {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  flex: 1;
}

.category-split-row__range {
  flex: 1;
  accent-color: var(--hhb-color-primary);
  cursor: pointer;
}

.category-split-row__value {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
  min-width: 12rem;
  text-align: right;
}

/* Members management */
.members-section {
  margin-bottom: var(--hhb-space-6);
}

.member-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  margin-bottom: var(--hhb-space-2);
}

.member-row__info {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
}

.member-row__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
}

.member-row__role-badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary);
}

.member-row__actions {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
}

.member-row__select {
  width: auto;
  min-width: 6rem;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2394a3b8' d='M2 4l4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.75rem center;
  padding-right: 2rem;
}

.member-row__remove {
  font-size: var(--hhb-text-sm);
}

/* Invite link */
.partner-invite-link {
  margin-top: var(--hhb-space-3);
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.partner-invite-link__row {
  display: flex;
  gap: var(--hhb-space-2);
}

.partner-invite-link__row .hhb-input {
  flex: 1;
}

.partner-invite-form__role {
  width: auto;
  min-width: 7rem;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2394a3b8' d='M2 4l4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.75rem center;
  padding-right: 2rem;
}

.partner-pending__role {
  width: auto;
  min-width: 7rem;
  appearance: none;
  -webkit-appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2394a3b8' d='M2 4l4 4 4-4'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.75rem center;
  padding-right: 2rem;
}

/* Summary */
.summary-section {
  margin-top: var(--hhb-space-6);
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: var(--hhb-space-3);
}

.summary-card {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--hhb-space-4);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
}

.summary-card__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.summary-card__value {
  font-size: var(--hhb-text-2xl);
  font-weight: var(--hhb-font-bold);
}

.summary-card__sub {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

@media (max-width: 640px) {
  .partner-invite-form {
    flex-direction: column;
  }
  .partner-invite-form .hhb-input {
    min-width: 0;
  }
  .partner-card {
    flex-wrap: wrap;
  }
  .partner-card__info {
    min-width: 0;
  }
  .partner-card__name,
  .member-row__name {
    overflow-wrap: anywhere;
  }
  .member-row__info {
    min-width: 0;
    flex-wrap: wrap;
  }
  .summary-grid {
    grid-template-columns: 1fr;
  }
  .member-row {
    flex-direction: column;
    align-items: stretch;
  }
  .member-row__actions {
    flex-direction: column;
    width: 100%;
  }
  .member-row__select,
  .member-row__remove {
    width: 100%;
  }
  .category-split-row {
    flex-direction: column;
    align-items: stretch;
  }
  .category-split-row__name {
    min-width: 0;
  }
  .category-split-row__slider {
    width: 100%;
  }
  .category-split-row__value {
    text-align: left;
    min-width: 0;
    white-space: normal;
  }
  .partner-invite-link__row {
    flex-direction: column;
  }
  .partner-invite-link__row .hhb-btn {
    width: 100%;
  }
  .partner-pending__actions {
    flex-direction: column;
    width: 100%;
  }
  .partner-pending__actions .hhb-input,
  .partner-pending__actions .hhb-btn {
    width: 100%;
  }
}
</style>