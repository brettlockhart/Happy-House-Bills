<script setup lang="ts">
import { useExpenseDialog } from "~/composables/useExpenseDialog";
import Icon from "~/components/Icon.vue";

const { openAdd } = useExpenseDialog();
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card">
    <h2 class="dashboard-card__label">Quick actions</h2>
    <div class="dashboard-card__body">
      <div class="dashboard-card__list">
        <button
          type="button"
          class="dashboard-card__row dashboard-card__action"
          @click="openAdd()"
        >
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="plus" :size="16" />
          </span>
          <span class="dashboard-card__row-title">Add expense</span>
          <Icon name="arrow-right" :size="14" />
        </button>
        <NuxtLink to="/receipts" class="dashboard-card__row dashboard-card__action">
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="receipt" :size="16" />
          </span>
          <span class="dashboard-card__row-title">Scan a receipt</span>
          <Icon name="arrow-right" :size="14" />
        </NuxtLink>
        <NuxtLink
          to="/expenses?settle=1"
          class="dashboard-card__row dashboard-card__action"
        >
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="banknote" :size="16" />
          </span>
          <span class="dashboard-card__row-title">Settle up</span>
          <Icon name="arrow-right" :size="14" />
        </NuxtLink>
      </div>
    </div>
    <NuxtLink to="/expenses" class="dashboard-card__link">
      Open expenses <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
