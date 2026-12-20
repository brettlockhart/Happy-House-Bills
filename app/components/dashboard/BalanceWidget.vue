<script setup lang="ts">
import { computed } from "vue";
import { useBalance } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import Icon from "~/components/Icon.vue";
import { formatCurrency } from "~/utils/formatting";

const shared = useDashboardWidgetData();
const { balance, isPending } = shared?.balance ?? useBalance();

const isLoading = computed(() => Boolean(isPending?.value));

const balanceText = computed(() => {
  const value = balance.value ?? 0;
  if (Math.abs(value) < 0.01) return "You're all settled up!";
  if (value > 0) return `You owe ${formatCurrency(Math.abs(value))}`;
  return `You are owed ${formatCurrency(Math.abs(value))}`;
});

const balanceClass = computed(() => {
  const value = balance.value ?? 0;
  if (Math.abs(value) < 0.01) return "dashboard-card--settled";
  return value > 0 ? "dashboard-card--owe" : "dashboard-card--owed";
});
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
