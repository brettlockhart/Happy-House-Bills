<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useMemberBalancesWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";
import { formatSignedAmount } from "~/utils/dashboardMetrics";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, errorMessage, isPaidPlanError, balances } =
  useMemberBalancesWidgetModel();
const summaryBalances = computed(() => balances.value.slice(0, 2));
const hasError = computed(() => Boolean(errorMessage.value));
</script>

<template>
  <DashboardListItem
    title="Member balances"
    size="medium"
    :link-to="hasError ? '/billing' : '/analytics'"
    :link-label="hasError ? 'View plans' : 'View analytics'"
    :expandable="balances.length > 0 && !isLoading && !hasError"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading member balances…
    </p>
    <p v-else-if="hasError" class="dashboard-list-item__meta">
      {{ isPaidPlanError ? "Paid plan feature — upgrade to see member balances." : "Unable to load balances." }}
    </p>
    <p v-else-if="summaryBalances.length === 0" class="dashboard-list-item__meta">
      No member balances yet.
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="(balance, index) in summaryBalances"
        :key="balance.userId"
        class="dashboard-list-item__row-item"
      >
        <span class="dashboard-list-item__row-name">Member {{ index + 1 }}</span>
        <span class="dashboard-list-item__row-value">
          {{ formatSignedAmount(balance.balance, formatCurrency) }}
        </span>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="(balance, index) in balances"
          :key="balance.userId"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">Member {{ index + 1 }}</span>
          <span class="dashboard-list-item__row-meta">
            Spent {{ formatCurrency(balance.totalSpent) }} · Share
            {{ formatCurrency(balance.shareTotal) }}
          </span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
