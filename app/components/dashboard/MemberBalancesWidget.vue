<script setup lang="ts">
import { computed } from "vue";
import {
  useDashboardMemberBalances,
  useMemberBalances,
  type MemberBalanceEntry,
} from "~/composables/useMemberBalances";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";
import { formatSignedAmount } from "~/utils/dashboardMetrics";

const balancesQuery = useDashboardMemberBalances() ?? useMemberBalances();
const isLoading = computed(() => balancesQuery.isLoading.value);
const errorMessage = computed(() => balancesQuery.error.value?.message ?? null);
const isPaidPlanError = computed(() => /paid subscription/i.test(errorMessage.value ?? ""));

const balances = computed<MemberBalanceEntry[]>(() => {
  const data = balancesQuery.data.value as { balances?: unknown } | null | undefined;
  if (!data || !Array.isArray(data.balances)) return [];
  return (data.balances as MemberBalanceEntry[]).slice(0, 3);
});
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Member balances</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading member balances…</p>
      <div v-else-if="errorMessage" class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">
          {{ isPaidPlanError ? "Paid plan feature" : "Unable to load balances" }}
        </p>
        <p>
          {{ isPaidPlanError ? "Upgrade to see member balances." : "Please try again in a moment." }}
        </p>
      </div>
      <ul v-else-if="balances.length > 0" class="dashboard-card__list" role="list">
        <li v-for="(balance, index) in balances" :key="balance.userId" class="dashboard-card__row">
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="users" :size="16" />
          </span>
          <div class="dashboard-card__row-main">
            <div class="dashboard-card__row-topline">
              <span class="dashboard-card__row-title">Member {{ index + 1 }}</span>
              <span class="dashboard-card__row-value">
                {{ formatSignedAmount(balance.balance, formatCurrency) }}
              </span>
            </div>
            <div class="dashboard-card__row-meta">
              Spent {{ formatCurrency(balance.totalSpent) }} · Share {{ formatCurrency(balance.shareTotal) }}
            </div>
          </div>
        </li>
      </ul>
      <div v-else class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">No member balances</p>
        <p>Shared expenses will show balances here.</p>
      </div>
    </div>
    <NuxtLink
      :to="errorMessage ? '/billing' : '/analytics'"
      class="dashboard-card__link"
    >
      {{ errorMessage ? "View plans" : "View analytics" }}
      <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
