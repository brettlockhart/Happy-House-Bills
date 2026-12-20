<script setup lang="ts">
import { ref, computed } from "vue";
import { useRecurring, type RecurringExpense } from "~/composables/useRecurring";
import { formatCurrency } from "~/utils/formatting";
import Icon from "~/components/Icon.vue";
import AppTabs from "~/components/AppTabs.vue";
import RecurringModal from "~/components/RecurringModal.vue";
import ConfirmDialog from "~/components/ConfirmDialog.vue";

const { items, createRecurring, updateRecurring, removeRecurring, createOccurrence } = useRecurring();

const activeFilter = ref("all");
const filterTabs = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "paused", label: "Paused" },
] as const;

const filteredItems = computed(() =>
  items.value.filter((item) => {
    if (activeFilter.value === "active") return item.active;
    if (activeFilter.value === "paused") return !item.active;
    return true;
  }),
);

const showForm = ref(false);
const editingItem = ref<RecurringExpense | null>(null);
const saving = ref(false);
const formError = ref<string | null>(null);
const message = ref<string | null>(null);
const busyId = ref<string | null>(null);
const deleteTarget = ref<RecurringExpense | null>(null);

function setFilterTab(value: string) {
  activeFilter.value = value;
}

function openCreate() {
  editingItem.value = null;
  formError.value = null;
  showForm.value = true;
}

function openEdit(item: RecurringExpense) {
  editingItem.value = item;
  formError.value = null;
  showForm.value = true;
}

async function handleSave(payload: {
  name: string;
  amount: number;
  category: string;
  categoryId?: RecurringExpense["categoryId"];
  frequency: RecurringExpense["frequency"];
  nextDue: string;
  store?: string;
  notes?: string;
  isPersonal?: boolean;
}) {
  saving.value = true;
  formError.value = null;
  try {
    if (editingItem.value) {
      await updateRecurring({ id: editingItem.value._id, ...payload });
    } else {
      await createRecurring(payload);
    }
    showForm.value = false;
    editingItem.value = null;
  } catch (e: unknown) {
    formError.value = (e as Error)?.message || "Failed to save recurring expense";
  } finally {
    saving.value = false;
  }
}

async function toggleActive(item: RecurringExpense) {
  busyId.value = item._id;
  try {
    await updateRecurring({ id: item._id, active: !item.active });
  } finally {
    busyId.value = null;
  }
}

async function addNow(item: RecurringExpense) {
  busyId.value = item._id;
  try {
    await createOccurrence({ id: item._id });
    message.value = `Added ${item.name} and advanced next due date.`;
  } catch (e: unknown) {
    message.value = (e as Error)?.message || "Failed to add recurring expense";
  } finally {
    busyId.value = null;
  }
}

function askDelete(item: RecurringExpense) {
  deleteTarget.value = item;
}

async function confirmDelete() {
  const item = deleteTarget.value;
  deleteTarget.value = null;
  if (!item) return;
  await removeRecurring({ id: item._id });
}

function frequencyLabel(frequency: RecurringExpense["frequency"]) {
  const labels: Record<RecurringExpense["frequency"], string> = {
    weekly: "Weekly",
    fortnightly: "Fortnightly",
    monthly: "Monthly",
    yearly: "Yearly",
  };
  return labels[frequency];
}
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Recurring</h1>
      </div>
      <button type="button" class="hhb-btn hhb-btn--primary" @click="openCreate">
        <Icon name="plus" :size="16" /> Add recurring
      </button>
    </header>

    <p class="recurring-intro">
      Track repeating bills, rent, subscriptions and other regular costs. Add an occurrence with one click; the next due date advances automatically.
    </p>

    <div v-if="message" class="recurring-banner" role="status">
      <span>{{ message }}</span>
      <button type="button" class="hhb-btn hhb-btn--ghost hhb-btn--sm" aria-label="Dismiss" @click="message = null">
        <Icon name="x" :size="14" />
      </button>
    </div>

    <AppTabs :model-value="activeFilter" :tabs="filterTabs" variant="segmented" aria-label="Filter recurring expenses" @update:model-value="setFilterTab" />

    <div v-if="filteredItems.length === 0" class="hhb-empty">
      <span class="hhb-empty__icon" aria-hidden="true"><Icon name="repeat" :size="32" /></span>
      <p class="hhb-empty__title">No recurring expenses yet</p>
      <p class="hhb-empty__hint">Add rent, subscriptions or regular bills so they are easy to record each time.</p>
      <button type="button" class="hhb-btn hhb-btn--primary" @click="openCreate">
        <Icon name="plus" :size="16" /> Add recurring
      </button>
    </div>

    <ul v-else class="recurring-list" role="list">
      <li v-for="item in filteredItems" :key="item._id" class="recurring-item">
        <div class="recurring-item__main">
          <span class="recurring-item__icon" aria-hidden="true"><Icon name="repeat" :size="18" /></span>
          <div class="recurring-item__info">
            <div class="recurring-item__title-row">
              <span class="recurring-item__name">{{ item.name }}</span>
              <span v-if="!item.active" class="hhb-badge">Paused</span>
            </div>
            <div class="recurring-item__meta">
              <span>{{ formatCurrency(item.amount) }}</span>
              <span>·</span>
              <span>{{ frequencyLabel(item.frequency) }}</span>
              <span>·</span>
              <span>{{ item.category }}</span>
              <span>·</span>
              <span>Next: {{ item.nextDue }}</span>
            </div>
          </div>
        </div>
        <div class="recurring-item__actions">
          <button
            v-if="item.active"
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :disabled="busyId === item._id"
            @click="addNow(item)"
          >
            Add now
          </button>
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :disabled="busyId === item._id"
            @click="toggleActive(item)"
          >
            {{ item.active ? "Pause" : "Resume" }}
          </button>
          <button
            type="button"
            class="hhb-btn hhb-btn--ghost hhb-btn--sm hhb-btn--icon"
            aria-label="Edit recurring expense"
            title="Edit"
            @click="openEdit(item)"
          >
            <Icon name="pencil" :size="16" />
          </button>
          <button
            type="button"
            class="hhb-btn hhb-btn--ghost hhb-btn--sm hhb-btn--icon"
            aria-label="Delete recurring expense"
            title="Delete"
            @click="askDelete(item)"
          >
            <Icon name="trash" :size="16" />
          </button>
        </div>
      </li>
    </ul>

    <RecurringModal
      :is-open="showForm"
      :item="editingItem"
      :saving="saving"
      :error="formError"
      @close="showForm = false"
      @save="handleSave"
    />
    <ConfirmDialog
      :is-open="!!deleteTarget"
      title="Delete recurring expense?"
      :message="deleteTarget ? `Delete “${deleteTarget.name}”? Past expenses are not affected.` : ''"
      confirm-label="Delete"
      variant="danger"
      @close="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.recurring-intro {
  margin: 0 0 var(--hhb-space-4);
  max-width: 62ch;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.recurring-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  margin-bottom: var(--hhb-space-4);
  border: 1px solid var(--hhb-color-success);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
}

.recurring-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.recurring-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-4);
  padding: var(--hhb-space-4);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
}

.recurring-item__main {
  display: flex;
  align-items: flex-start;
  gap: var(--hhb-space-3);
  min-width: 0;
}

.recurring-item__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  flex-shrink: 0;
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary);
}

.recurring-item__info {
  min-width: 0;
}

.recurring-item__title-row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
}

.recurring-item__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.recurring-item__meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-1);
  margin-top: var(--hhb-space-1);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.recurring-item__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--hhb-space-2);
  flex-shrink: 0;
}

@media (max-width: 640px) {
  .recurring-item {
    flex-direction: column;
    align-items: stretch;
  }

  .recurring-item__actions {
    justify-content: flex-start;
  }
}
</style>
