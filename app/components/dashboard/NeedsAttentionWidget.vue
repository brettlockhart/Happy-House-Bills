<script setup lang="ts">
import { computed } from "vue";
import { useExpenses, usePendingExpenses } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";

const shared = useDashboardWidgetData();
const { data: expenses, isLoading: expensesLoading } = shared?.expenses ?? useExpenses();
const { data: pendingExpenses, isLoading: pendingLoading } =
  shared?.pendingExpenses ?? usePendingExpenses();

const isLoading = computed(
  () => Boolean(expensesLoading?.value) || Boolean(pendingLoading?.value),
);

const pendingApprovalCount = computed(() => (pendingExpenses.value || []).length);

const needsReviewCount = computed(() =>
  (expenses.value || []).filter((expense) =>
    Boolean((expense as Record<string, unknown>).ocrNeedsReview),
  ).length,
);

const hasNeedsAttention = computed(
  () => pendingApprovalCount.value > 0 || needsReviewCount.value > 0,
);
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Needs attention</h2>
    <p v-if="isLoading" class="dashboard-card__loading">Checking for items to review…</p>
    <div v-else class="dashboard-card__body">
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
    </div>
    <NuxtLink to="/expenses" class="dashboard-card__link">
      View expenses <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
