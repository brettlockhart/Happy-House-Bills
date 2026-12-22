<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useMemberBalancesWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";

const { isLoading, errorMessage, isPaidPlanError, contributions } =
  useMemberBalancesWidgetModel();
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">Member contributions</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">Loading contributions…</p>
      <div v-else-if="errorMessage" class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">
          {{ isPaidPlanError ? "Paid plan feature" : "Unable to load contributions" }}
        </p>
        <p>
          {{ isPaidPlanError ? "Upgrade to see member contributions." : "Please try again in a moment." }}
        </p>
      </div>
      <ul v-else-if="contributions.length > 0" class="dashboard-card__list" role="list">
        <li
          v-for="(member, index) in contributions"
          :key="member.userId"
          class="dashboard-card__row"
        >
          <span class="dashboard-card__row-icon" aria-hidden="true">
            <Icon name="users" :size="16" />
          </span>
          <div class="dashboard-card__row-main">
            <div class="dashboard-card__row-topline">
              <span class="dashboard-card__row-title">Member {{ index + 1 }}</span>
              <span class="dashboard-card__row-value">{{ formatCurrency(member.totalSpent) }}</span>
            </div>
            <div class="dashboard-card__row-meta">
              {{ member.expenseCount }} expense{{ member.expenseCount === 1 ? "" : "s" }} paid
            </div>
          </div>
        </li>
      </ul>
      <div v-else class="dashboard-widget-empty">
        <p class="dashboard-widget-empty__title">No contributions yet</p>
        <p>Recorded expenses will appear here.</p>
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
