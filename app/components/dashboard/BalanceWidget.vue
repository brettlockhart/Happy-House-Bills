<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useBalanceWidgetModel } from "~/composables/dashboardWidgetViewModels";

const { isLoading, balanceText, balanceClass } = useBalanceWidgetModel();
</script>

<template>
  <NuxtLink
    to="/expenses"
    class="hhb-card hhb-card--pad dashboard-card dashboard-card--link"
    :class="balanceClass"
    :aria-busy="isLoading"
  >
    <h2 class="dashboard-card__label">Household balance</h2>
    <span v-if="isLoading" class="dashboard-card__loading">Loading balance…</span>
    <span v-else class="dashboard-card__value">{{ balanceText }}</span>
    <span class="dashboard-card__link">
      View expenses <Icon name="arrow-right" :size="14" />
    </span>
  </NuxtLink>
</template>
