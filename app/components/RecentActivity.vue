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
    <div v-if="entries.length === 0" class="hhb-empty-state recent-activity__empty">
      <span class="hhb-empty-state__icon" aria-hidden="true"><Icon name="receipt" :size="28" /></span>
      <p class="hhb-empty-state__title">No activity yet</p>
      <p class="hhb-empty-state__text">Add your first expense to see it here.</p>
    </div>

    <ul v-else class="recent-activity__list" role="list">
      <li
        v-for="entry in entries"
        :key="`${entry.type}-${entry.id}`"
        class="recent-activity__row"
      >
        <span class="recent-activity__avatar" aria-hidden="true">
          <Icon v-if="entry.type === 'settlement'" name="banknote" :size="16" />
          <Icon v-else :name="entry.categoryIcon || 'receipt'" :size="16" />
        </span>

        <div class="recent-activity__main">
          <div class="recent-activity__topline">
            <span class="recent-activity__title">{{ entry.description || entry.category || "Expense" }}</span>
            <span v-if="entry.isPending" class="hhb-badge hhb-badge--warning">Pending</span>
          </div>
          <div class="recent-activity__meta">
            <span class="recent-activity__date">{{ formatRelativeDate(entry.date) }}</span>
            <CategoryBadge
              v-if="entry.type === 'expense' && entry.category && entry.categoryColor"
              :category="entry.category"
              :color="entry.categoryColor"
              :icon="entry.categoryIcon"
            />
          </div>
        </div>

        <span
          class="recent-activity__amount"
          :class="{ 'recent-activity__amount--settlement': entry.type === 'settlement' }"
        >
          {{ formatCurrency(entry.amount) }}
        </span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.recent-activity__list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.recent-activity__row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) 0;
  border-bottom: 1px solid var(--hhb-color-border);
}

.recent-activity__row:last-child {
  border-bottom: none;
  padding-bottom: 0;
}

.recent-activity__row:first-child {
  padding-top: 0;
}

.recent-activity__avatar {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-secondary);
}

.recent-activity__main {
  flex: 1;
  min-width: 0;
}

.recent-activity__topline {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  min-width: 0;
}

.recent-activity__title {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.recent-activity__meta {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: 2px;
}

.recent-activity__date {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.recent-activity__amount {
  flex-shrink: 0;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  font-variant-numeric: tabular-nums;
}

.recent-activity__amount--settlement {
  color: var(--hhb-color-primary-dark);
}

.recent-activity__empty {
  padding: var(--hhb-space-6) var(--hhb-space-3);
}

@media (max-width: 640px) {
  .recent-activity__row {
    gap: var(--hhb-space-2);
  }
  .recent-activity__avatar {
    width: 2rem;
    height: 2rem;
  }
}
</style>
