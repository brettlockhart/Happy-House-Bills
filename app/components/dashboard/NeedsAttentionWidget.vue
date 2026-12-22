<script setup lang="ts">
import { useNeedsAttentionWidgetModel } from "~/composables/dashboardWidgetViewModels";
import Icon from "~/components/Icon.vue";

const { isLoading, pendingApprovalCount, needsReviewCount, hasNeedsAttention } =
  useNeedsAttentionWidgetModel();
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
