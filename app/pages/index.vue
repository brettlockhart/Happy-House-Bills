<script setup lang="ts">
import { computed } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useAuth } from "~/composables/useAuth";
import { useBalance, useExpenses, usePendingExpenses } from "~/composables/useExpenses";
import { useSettlements } from "~/composables/useSettlements";
import { useRecurring } from "~/composables/useRecurring";
import RecentActivity from "~/components/RecentActivity.vue";
import Icon from "~/components/Icon.vue";
import { formatCurrency, formatDate } from "~/utils/formatting";
import { buildRecentActivity } from "~/utils/recentActivity";

const { userId } = useAuth();
const { balance } = useBalance();
const { data: expenses } = useExpenses();
const { data: pendingExpenses } = usePendingExpenses();
const { data: settlements } = useSettlements();
const { items: recurringItems } = useRecurring();

const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({
  bypass: import.meta.dev,
}));

const householdName = computed(() => {
  const details = orgDetails.data.value as { name?: string } | null;
  return details?.name || "TallyDuo";
});

const balanceText = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "You're all settled up!";
  if (bal > 0) return `You owe ${formatCurrency(Math.abs(bal))}`;
  return `You are owed ${formatCurrency(Math.abs(bal))}`;
});

const balanceClass = computed(() => {
  const bal = balance.value;
  if (Math.abs(bal) < 0.01) return "dashboard-card--settled";
  return bal > 0 ? "dashboard-card--owe" : "dashboard-card--owed";
});

function getLocalMonthKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${date.getFullYear()}-${month}`;
}

function getLocalMonthLabel(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    month: "long",
    year: "numeric",
  }).format(date);
}

const monthLabel = computed(() => getLocalMonthLabel(new Date()));

const monthSpent = computed(() => {
  const monthKey = getLocalMonthKey(new Date());
  return (expenses.value || [])
    .filter(
      (expense) => expense.status === "approved" && expense.date.startsWith(monthKey),
    )
    .reduce((sum, expense) => sum + expense.amount, 0);
});

const pendingApprovalCount = computed(() => (pendingExpenses.value || []).length);
const needsReviewCount = computed(() =>
  (expenses.value || []).filter((expense) =>
    Boolean((expense as Record<string, unknown>).ocrNeedsReview),
  ).length,
);
const hasNeedsAttention = computed(
  () => pendingApprovalCount.value > 0 || needsReviewCount.value > 0,
);

const recentEntries = computed(() =>
  buildRecentActivity(expenses.value || [], settlements.value || [], userId.value ?? ""),
);

const upcomingRecurring = computed(() =>
  (recurringItems.value || [])
    .filter((item) => item.active && !item.deletedAt)
    .slice()
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue))
    .slice(0, 3),
);
</script>

<template>
  <div class="hhb-page dashboard">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>{{ householdName }}</h1>
      </div>
    </header>

    <section class="dashboard-grid" aria-label="Household summary">
      <article class="hhb-card hhb-card--pad dashboard-card" :class="balanceClass">
        <p class="dashboard-card__label">Household balance</p>
        <p class="dashboard-card__value">{{ balanceText }}</p>
        <NuxtLink to="/expenses" class="dashboard-card__link">
          View expenses <Icon name="arrow-right" :size="14" />
        </NuxtLink>
      </article>

      <article class="hhb-card hhb-card--pad dashboard-card">
        <p class="dashboard-card__label">Spent this month</p>
        <p class="dashboard-card__value">{{ formatCurrency(monthSpent) }}</p>
        <p class="dashboard-card__hint">{{ monthLabel }} · approved expenses</p>
      </article>

      <article class="hhb-card hhb-card--pad dashboard-card">
        <p class="dashboard-card__label">Needs attention</p>
        <div v-if="hasNeedsAttention" class="dashboard-attention">
          <NuxtLink
            v-if="pendingApprovalCount > 0"
            :to="{ path: '/expenses', query: { filter: 'pending' } }"
            class="dashboard-attention__link"
          >
            {{ pendingApprovalCount }} expense{{ pendingApprovalCount > 1 ? "s" : "" }} awaiting approval
          </NuxtLink>
          <NuxtLink
            v-if="needsReviewCount > 0"
            to="/receipts"
            class="dashboard-attention__link"
          >
            {{ needsReviewCount }} receipt{{ needsReviewCount > 1 ? "s" : "" }} to verify
          </NuxtLink>
        </div>
        <p v-else class="dashboard-card__hint">You're all caught up.</p>
      </article>
    </section>

    <section class="dashboard-section">
      <div class="dashboard-section__header">
        <h2 class="dashboard-section__title">Recent activity</h2>
        <NuxtLink to="/expenses" class="dashboard-section__link">View all</NuxtLink>
      </div>
      <RecentActivity :entries="recentEntries" />
    </section>

    <section v-if="upcomingRecurring.length > 0" class="dashboard-section">
      <div class="dashboard-section__header">
        <h2 class="dashboard-section__title">Upcoming bills</h2>
        <NuxtLink to="/recurring" class="dashboard-section__link">Manage recurring</NuxtLink>
      </div>
      <ul class="dashboard-upcoming" role="list">
        <li v-for="item in upcomingRecurring" :key="item._id" class="dashboard-upcoming__item">
          <span class="dashboard-upcoming__name">{{ item.name }}</span>
          <span class="dashboard-upcoming__amount">{{ formatCurrency(item.amount) }}</span>
          <span class="dashboard-upcoming__date">{{ formatDate(item.nextDue) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-5);
}

.dashboard-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--hhb-space-4);
}

.dashboard-card {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  min-height: 9.5rem;
}

.dashboard-card__label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--hhb-color-text-secondary);
}

.dashboard-card__value {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  line-height: 1.2;
  color: var(--hhb-color-text);
}

.dashboard-card__hint {
  margin-top: auto;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.dashboard-card__link {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  margin-top: auto;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-primary-dark);
  text-decoration: none;
}

.dashboard-card__link:hover {
  text-decoration: underline;
}

.dashboard-card--owe {
  border-color: var(--hhb-color-error);
  background: var(--hhb-color-error-subtle);
}

.dashboard-card--owe .dashboard-card__label,
.dashboard-card--owe .dashboard-card__value {
  color: var(--hhb-color-error);
}

.dashboard-card--owed {
  border-color: var(--hhb-color-success);
  background: var(--hhb-color-success-subtle);
}

.dashboard-card--owed .dashboard-card__label,
.dashboard-card--owed .dashboard-card__value {
  color: var(--hhb-color-success);
}

.dashboard-card--settled {
  background: var(--hhb-color-bg-alt);
}

.dashboard-attention {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.dashboard-attention__link {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-primary-dark);
  text-decoration: none;
}

.dashboard-attention__link:hover {
  text-decoration: underline;
}

.dashboard-section {
  padding: var(--hhb-space-5);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-xl);
  background: var(--hhb-color-bg-elevated);
}

.dashboard-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
}

.dashboard-section__title {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
}

.dashboard-section__link {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-primary-dark);
  text-decoration: none;
}

.dashboard-section__link:hover {
  text-decoration: underline;
}

.dashboard-upcoming {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.dashboard-upcoming__item {
  display: grid;
  grid-template-columns: 1fr auto auto;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) 0;
  border-bottom: 1px solid var(--hhb-color-border);
  font-size: var(--hhb-text-sm);
}

.dashboard-upcoming__item:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.dashboard-upcoming__name {
  font-weight: var(--hhb-font-medium);
}

.dashboard-upcoming__amount {
  font-weight: var(--hhb-font-semibold);
  font-variant-numeric: tabular-nums;
}

.dashboard-upcoming__date {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
}

@media (max-width: 800px) {
  .dashboard-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 640px) {
  .dashboard-section {
    padding: var(--hhb-space-4);
  }
}
</style>
