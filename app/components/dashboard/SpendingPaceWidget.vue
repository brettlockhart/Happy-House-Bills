<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useSpendingPaceWidgetModel } from "~/composables/dashboardWidgetViewModels";

const { isLoading, headline, hint } = useSpendingPaceWidgetModel();
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Spending pace</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Comparing monthly spending…</p>
      <template v-else>
        <p class="dashboard-card__value">{{ headline }}</p>
        <p class="dashboard-card__hint">{{ hint }}</p>
      </template>
    </div>
    <NuxtLink to="/analytics" class="dashboard-card__link">
      View trends <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
