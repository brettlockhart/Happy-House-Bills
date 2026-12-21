<script setup lang="ts">
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";
import CategoryBadge from "~/components/CategoryBadge.vue";
import Icon from "~/components/Icon.vue";
import type { RecentActivityEntry } from "~/utils/recentActivity";

defineProps<{
  entries: RecentActivityEntry[];
}>();
</script>

<template>
  <div class="recent-activity">
    <div v-if="entries.length === 0" class="recent-activity__empty">
      <span class="recent-activity__empty-icon" aria-hidden="true">
        <Icon name="receipt" :size="24" />
      </span>
      <p class="recent-activity__empty-title">No activity yet</p>
      <p class="recent-activity__empty-text">Add your first expense to see it here.</p>
    </div>

    <ul v-else class="dashboard-card__list" role="list">
      <li
        v-for="entry in entries"
        :key="`${entry.type}-${entry.id}`"
        class="dashboard-card__row recent-activity__row"
      >
        <span class="dashboard-card__row-icon recent-activity__avatar" aria-hidden="true">
          <Icon v-if="entry.type === 'settlement'" name="banknote" :size="16" />
          <Icon v-else :name="entry.categoryIcon || 'receipt'" :size="16" />
        </span>

        <div class="dashboard-card__row-main">
          <div class="dashboard-card__row-topline">
            <span class="dashboard-card__row-title">
              {{ entry.description || entry.category || "Expense" }}
            </span>
            <span v-if="entry.isPending" class="hhb-badge hhb-badge--warning">Pending</span>
          </div>
          <div class="dashboard-card__row-meta">
            <span>{{ formatRelativeDate(entry.date) }}</span>
            <CategoryBadge
              v-if="entry.type === 'expense' && entry.category && entry.categoryColor"
              :category="entry.category"
              :color="entry.categoryColor"
              :icon="entry.categoryIcon"
            />
          </div>
        </div>

        <span
          class="dashboard-card__row-value"
          :class="{ 'recent-activity__amount--settlement': entry.type === 'settlement' }"
        >
          {{ formatCurrency(entry.amount) }}
        </span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.recent-activity {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.recent-activity__amount--settlement {
  color: var(--hhb-color-primary-dark);
}

.recent-activity__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--hhb-space-1);
  flex: 1;
  padding: var(--hhb-space-2) 0;
  text-align: center;
}

.recent-activity__empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-secondary);
}

.recent-activity__empty-title {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.recent-activity__empty-text {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}
</style>
