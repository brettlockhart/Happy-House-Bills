<script setup lang="ts">
import { computed, ref } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";
import { spellText } from "~/utils/spelling";
import AppTabs from "~/components/AppTabs.vue";
import Icon from "~/components/Icon.vue";

interface ActivityEvent {
  id: string;
  action: string;
  resource: string;
  resourceId?: string;
  userId: string;
  metadata: Record<string, unknown>;
  createdAt: number;
}

const activityQuery = useConvexQuery(api.functions.activity.list, { limit: 100 });
const events = computed(() => (activityQuery.data.value as ActivityEvent[] | undefined) ?? []);
const loading = computed(() => activityQuery.isPending.value);

const activeFilter = ref("all");
const filterTabs = [
  { id: "all", label: "All" },
  { id: "expenses", label: "Expenses" },
  { id: "settlements", label: "Settlements" },
  { id: "group", label: "Group" },
] as const;

function eventGroup(action: string): string {
  if (["createExpense", "updateExpense", "deleteExpense", "updateExpenseShare", "batchImport"].includes(action)) {
    return "expenses";
  }
  if (["createSettlement", "confirmSettlement", "cancelSettlement"].includes(action)) {
    return "settlements";
  }
  return "group";
}

const filteredEvents = computed(() =>
  events.value.filter((event) => activeFilter.value === "all" || eventGroup(event.action) === activeFilter.value),
);

function setFilterTab(value: string) {
  activeFilter.value = value;
}

function eventIcon(action: string): string {
  switch (action) {
    case "createExpense":
      return "receipt";
    case "updateExpense":
      return "pencil";
    case "deleteExpense":
      return "trash";
    case "updateExpenseShare":
      return "users";
    case "batchImport":
      return "upload";
    case "createSettlement":
      return "banknote";
    case "confirmSettlement":
      return "check";
    case "cancelSettlement":
      return "x";
    case "updateApprovalSettings":
    case "updateBudgetPeriod":
    case "settleUpReminder":
      return "settings";
    default:
      return "activity";
  }
}

function eventText(event: ActivityEvent): string {
  const meta = event.metadata ?? {};
  switch (event.action) {
    case "createExpense":
      return `Added an expense${meta.store ? ` at ${String(meta.store)}` : ""}${typeof meta.amount === "number" ? ` (${formatCurrency(meta.amount)})` : ""}`;
    case "updateExpense":
      return "Updated an expense";
    case "deleteExpense":
      return "Deleted an expense";
    case "updateExpenseShare":
      return "Updated an expense split";
    case "batchImport":
      return `Imported ${String(meta.count ?? 0)} expense${Number(meta.count) === 1 ? "" : "s"}`;
    case "createSettlement":
      return `Recorded a settlement${typeof meta.amount === "number" ? ` (${formatCurrency(meta.amount)})` : ""}`;
    case "confirmSettlement":
      return `Confirmed a settlement${typeof meta.amount === "number" ? ` (${formatCurrency(meta.amount)})` : ""}`;
    case "cancelSettlement":
      return spellText("Cancelled a settlement");
    case "updateApprovalSettings":
      return "Updated approval rules";
    case "updateBudgetPeriod":
      return "Updated the budget period";
    case "settleUpReminder":
      return "Sent a settle-up reminder";
    case "transferOwnership":
      return "Transferred group ownership";
    case "deleteAccount":
      return "Deleted the account";
    default:
      return `Updated ${event.resource}`;
  }
}

function formatTimestamp(ts: number): string {
  const relative = formatRelativeDate(ts);
  if (relative !== "Today" && relative !== "Yesterday" && /ago$/.test(relative)) {
    return relative;
  }
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + (relative === "Today" ? "" : ` · ${relative}`);
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Activity</h1>
      </div>
    </header>

    <p class="activity-intro">
      Recent changes in your group — expenses, settlements and settings.
    </p>

    <AppTabs
      :model-value="activeFilter"
      :tabs="filterTabs"
      variant="segmented"
      aria-label="Activity filters"
      @update:model-value="setFilterTab"
    />

    <p v-if="loading" class="activity-hint">Loading activity…</p>

    <div v-else-if="filteredEvents.length === 0" class="hhb-empty">
      <span class="hhb-empty__icon" aria-hidden="true"><Icon name="activity" :size="32" /></span>
      <p class="hhb-empty__title">No activity yet</p>
      <p class="hhb-empty__hint">Expenses, settlements and group changes will appear here.</p>
    </div>

    <ul v-else class="activity-list" role="list">
      <li v-for="event in filteredEvents" :key="event.id" class="activity-item">
        <span class="activity-item__icon" aria-hidden="true"><Icon :name="eventIcon(event.action)" :size="16" /></span>
        <div class="activity-item__body">
          <p class="activity-item__text">{{ eventText(event) }}</p>
          <p class="activity-item__meta">{{ formatTimestamp(event.createdAt) }}</p>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.activity-intro {
  margin: 0 0 var(--hhb-space-4);
  max-width: 62ch;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.activity-hint {
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
}

.activity-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
  overflow: hidden;
}

.activity-item {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  border-bottom: 1px solid var(--hhb-color-border);
}

.activity-item:last-child {
  border-bottom: none;
}

.activity-item__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  flex-shrink: 0;
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-secondary);
}

.activity-item__body {
  min-width: 0;
}

.activity-item__text {
  margin: 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
}

.activity-item__meta {
  margin: 2px 0 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}
</style>
