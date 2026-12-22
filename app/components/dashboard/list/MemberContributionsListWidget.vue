<script setup lang="ts">
import { computed } from "vue";
import DashboardListItem from "~/components/dashboard/DashboardListItem.vue";
import { useMemberBalancesWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";

const props = withDefaults(defineProps<{ editMode?: boolean }>(), { editMode: false });

const { isLoading, errorMessage, isPaidPlanError, contributions } =
  useMemberBalancesWidgetModel();
const summaryEntries = computed(() => contributions.value.slice(0, 2));
const hasError = computed(() => Boolean(errorMessage.value));
</script>

<template>
  <DashboardListItem
    title="Member contributions"
    size="medium"
    :link-to="hasError ? '/billing' : '/analytics'"
    :link-label="hasError ? 'View plans' : 'View analytics'"
    :expandable="contributions.length > 0 && !isLoading && !hasError"
    :edit-mode="props.editMode"
  >
    <p v-if="isLoading" class="dashboard-list-item__meta" aria-busy="true">
      Loading contributions…
    </p>
    <p v-else-if="hasError" class="dashboard-list-item__meta">
      {{ isPaidPlanError ? "Paid plan feature — upgrade to see member contributions." : "Unable to load contributions." }}
    </p>
    <p v-else-if="summaryEntries.length === 0" class="dashboard-list-item__meta">
      No contributions yet.
    </p>
    <ul v-else class="dashboard-list-item__rows" role="list">
      <li
        v-for="(member, index) in summaryEntries"
        :key="member.userId"
        class="dashboard-list-item__row-item"
      >
        <span class="dashboard-list-item__row-name">Member {{ index + 1 }}</span>
        <span class="dashboard-list-item__row-meta">
          {{ member.expenseCount }} expense{{ member.expenseCount === 1 ? "" : "s" }}
        </span>
        <span class="dashboard-list-item__row-value">
          {{ formatCurrency(member.totalSpent) }}
        </span>
      </li>
    </ul>
    <template #details>
      <ul class="dashboard-list-item__rows" role="list">
        <li
          v-for="(member, index) in contributions"
          :key="member.userId"
          class="dashboard-list-item__row-item"
        >
          <span class="dashboard-list-item__row-name">Member {{ index + 1 }}</span>
          <span class="dashboard-list-item__row-meta">
            {{ member.expenseCount }} expense{{ member.expenseCount === 1 ? "" : "s" }} paid
          </span>
          <span class="dashboard-list-item__row-value">
            {{ formatCurrency(member.totalSpent) }}
          </span>
        </li>
      </ul>
    </template>
  </DashboardListItem>
</template>
