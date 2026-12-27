<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useExpenses, usePendingExpenses } from "~/composables/useExpenses";
import { useSettlements } from "~/composables/useSettlements";
import { useCategories } from "~/composables/useAdvancedFeatures";
import { formatCurrency, formatRelativeDate } from "~/utils/formatting";
import CategoryBadge from "~/components/CategoryBadge.vue";
import CategoryPicker from "~/components/CategoryPicker.vue";
import ReceiptViewer from "~/components/ReceiptViewer.vue";
import Icon from "~/components/Icon.vue";
import type { Id, Doc } from "~~/convex/_generated/dataModel";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";

interface EntryLineItem {
  description: string;
  quantity?: number;
  unitPrice?: number;
  totalPrice?: number;
  categoryHint?: string;
}

type Category = Doc<"categories">;

const props = withDefaults(defineProps<{
  currentUserId?: string;
  hideTypeFilter?: boolean;
}>(), {
  currentUserId: "",
  hideTypeFilter: false,
});

const emit = defineEmits<{
  (e: "edit", expense: {
    id: Id<"expenses">;
    amount: number;
    date: string;
    category: string;
    categoryId?: Id<"categories">;
    notes?: string;
    store?: string;
    share?: number;
    isPersonal?: boolean;
    lineItems?: EntryLineItem[];
  }): void;
}>();

const { data: expenses, updateExpense } = useExpenses();
const { approveExpense, rejectExpense } = usePendingExpenses();
const { confirmSettlement, cancelSettlement } = useSettlements();
const { data: settlements } = useSettlements();
const { data: categories } = useCategories();
const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({ bypass: import.meta.dev }));
const requireApproval = computed(() => {
  const val = orgDetails.data.value as { requireApproval?: boolean } | null;
  return val?.requireApproval ?? true;
});

watch(requireApproval, (val) => {
  if (!val && filterType.value === "pending") {
    filterType.value = "all";
  }
});

// --- Sort & filter state ---
type SortKey = "date" | "amount" | "category" | "store";
const sortKey = ref<SortKey>("date");
const sortDesc = ref(true);
type FilterType = "all" | "expenses" | "settlements" | "pending";
const filterType = defineModel<FilterType>("filterType", { default: "all" });
const categoryFilter = ref<string>("");
const searchQuery = ref("");

// --- Inline categorise ---
const categoryPickerOpen = ref(false);
const categorisingExpenseId = ref<Id<"expenses"> | null>(null);

// --- Receipt viewer ---
const receiptViewerOpen = ref(false);
const receiptViewerExpenseId = ref<Id<"expenses"> | null>(null);
const correctionBypass = import.meta.dev;

// --- Available categories for filter dropdown ---
const availableCategories = computed(() => {
  const cats = (categories.value || []) as Category[];
  return cats
    .filter((c) => !c.deletedAt)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
});

const entries = computed(() => {
  const all: Array<{
    type: "expense" | "settlement";
    id: Id<"expenses"> | Id<"settlements">;
    date: string;
    amount: number;
    description: string;
    category?: string;
    categoryColor?: string;
    categoryIcon?: string;
    categoryId?: Id<"categories">;
    isPending: boolean;
    isSettled?: boolean;
    isMine: boolean;
    isPersonal: boolean;
    hasReceipt: boolean;
    notes?: string;
    paidBy: string;
    store?: string;
    lineItems?: EntryLineItem[];
    needsReview?: boolean;
  }> = [];

  for (const exp of expenses.value) {
    all.push({
      type: "expense",
      id: exp._id,
      date: exp.date,
      amount: exp.amount,
      description: exp.notes || exp.category,
      category: exp.category,
      categoryId: exp.categoryId,
      categoryColor: exp.categoryColor,
      categoryIcon: exp.categoryIcon,
      isPending: exp.status === "pending",
      isMine: exp.enteredBy === props.currentUserId,
      isPersonal: !!(exp as Record<string, unknown>).isPersonal,
      hasReceipt: !!(exp as Record<string, unknown>).receiptImageId,
      paidBy: exp.paidBy,
      store: exp.store,
      lineItems: exp.lineItems as EntryLineItem[] | undefined,
      needsReview: exp.ocrNeedsReview,
    });
  }

  for (const sett of settlements.value) {
    const settStatus = (sett as Record<string, unknown>).status as string | undefined;
    all.push({
      type: "settlement",
      id: sett._id,
      date: sett.date,
      amount: sett.amount,
      description: sett.fromUser === props.currentUserId
        ? "You paid"
        : "You received",
      isPending: settStatus === "pending",
      isSettled: settStatus === "settled",
      isMine: sett.fromUser === props.currentUserId,
      hasReceipt: false,
      isPersonal: false,
      notes: (sett as Record<string, unknown>).notes as string | undefined,
      paidBy: sett.fromUser,
    });
  }

  let filtered = all;

  // Type filter
  if (filterType.value !== "all") {
    filtered = filtered.filter((e) => {
      if (filterType.value === "expenses") return e.type === "expense";
      if (filterType.value === "settlements") return e.type === "settlement";
      if (filterType.value === "pending") return e.type === "expense" && e.isPending;
      return true;
    });
  }

  // Category filter
  if (categoryFilter.value) {
    filtered = filtered.filter(
      (e) => e.type === "expense" && e.categoryId === categoryFilter.value,
    );
  }

  // Search filter
  const query = searchQuery.value.trim().toLowerCase();
  if (query) {
    filtered = filtered.filter((e) =>
      [
        e.description,
        e.notes,
        e.store,
        e.category,
        String(e.amount),
      ].some((value) => (value ?? "").toLowerCase().includes(query)),
    );
  }

  // Sort
  const dir = sortDesc.value ? -1 : 1;
  return [...filtered].sort((a, b) => {
    let cmp = 0;
    if (sortKey.value === "date") {
      cmp = new Date(a.date).getTime() - new Date(b.date).getTime();
    } else if (sortKey.value === "amount") {
      cmp = a.amount - b.amount;
    } else if (sortKey.value === "category") {
      cmp = (a.category || "").localeCompare(b.category || "");
    } else if (sortKey.value === "store") {
      cmp = (a.store || "").localeCompare(b.store || "");
    }
    return cmp * dir;
  });
});

const hasFilters = computed(() =>
  filterType.value !== "all" || categoryFilter.value !== "" || searchQuery.value.trim() !== "",
);

function clearFilters() {
  filterType.value = "all";
  categoryFilter.value = "";
  searchQuery.value = "";
}

function toggleSortDir() {
  sortDesc.value = !sortDesc.value;
}

// --- Line item expansion ---
const expandedKeys = ref<string[]>([]);
function entryKey(entry: { type: string; id: string }) {
  return `${entry.type}-${entry.id}`;
}
function isExpanded(key: string) {
  return expandedKeys.value.includes(key);
}
function toggleExpanded(key: string) {
  if (isExpanded(key)) {
    expandedKeys.value = expandedKeys.value.filter((k) => k !== key);
  } else {
    expandedKeys.value = [...expandedKeys.value, key];
  }
}

// --- Actions ---
async function handleApprove(expense: { id: Id<"expenses"> | Id<"settlements">; type: "expense" | "settlement" }) {
  if (expense.type === "expense") {
    await approveExpense({ expenseId: expense.id as Id<"expenses"> });
  }
}

async function handleReject(expense: { id: Id<"expenses"> | Id<"settlements">; type: "expense" | "settlement" }) {
  if (expense.type === "expense") {
    await rejectExpense({ expenseId: expense.id as Id<"expenses"> });
  }
}

async function handleConfirmSettlement(entry: { id: string }) {
  await confirmSettlement({ settlementId: entry.id as Id<"settlements"> });
}

async function handleCancelSettlement(entry: { id: string }) {
  await cancelSettlement({ settlementId: entry.id as Id<"settlements"> });
}

function handleEdit(entry: { type: string; id: string }) {
  const exp = expenses.value.find((e) => e._id === entry.id);
  if (!exp) return;
  emit("edit", {
    id: exp._id as Id<"expenses">,
    amount: exp.amount,
    date: exp.date,
    category: exp.category,
    categoryId: exp.categoryId,
    notes: exp.notes,
    store: exp.store,
    share: exp.share,
    isPersonal: (exp as Record<string, unknown>).isPersonal as boolean | undefined,
    lineItems: exp.lineItems as EntryLineItem[] | undefined,
  });
}

// --- Inline categorise ---
function openCategoryPicker(entry: { type: string; id: string }) {
  if (entry.type !== "expense") return;
  categorisingExpenseId.value = entry.id as Id<"expenses">;
  categoryPickerOpen.value = true;
}

function openReceiptViewer(entry: { type: string; id: string }) {
  if (entry.type !== "expense") return;
  receiptViewerExpenseId.value = entry.id as Id<"expenses">;
  receiptViewerOpen.value = true;
}

async function handleQuickCategorise(category: Category) {
  if (!categorisingExpenseId.value) return;
  await updateExpense({
    expenseId: categorisingExpenseId.value,
    category: category.name,
    categoryId: category._id,
  });
  categorisingExpenseId.value = null;
}
</script>

<template>
  <div class="hhb-entry-list">
    <!-- Toolbar -->
    <div v-if="entries.length > 0 || hasFilters" class="hhb-toolbar">
      <div class="hhb-toolbar__group hhb-toolbar__group--search">
        <input
          v-model="searchQuery"
          type="search"
          class="hhb-input hhb-toolbar__search"
          placeholder="Search expenses…"
          aria-label="Search expenses"
        >
      </div>
      <div class="hhb-toolbar__group">
        <label class="hhb-toolbar__label">Sort</label>
        <select v-model="sortKey" class="hhb-input hhb-toolbar__select">
          <option value="date">Date</option>
          <option value="amount">Amount</option>
          <option value="category">Category</option>
          <option value="store">Store</option>
        </select>
        <button
          type="button"
          class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-toolbar__dir"
          :aria-label="sortDesc ? 'Sort descending' : 'Sort ascending'"
          @click="toggleSortDir"
        >
          <Icon
            name="chevron-down"
            :size="16"
            :class="{ 'hhb-toolbar__dir--asc': !sortDesc }"
          />
        </button>
      </div>

      <div class="hhb-toolbar__group">
        <select v-if="!props.hideTypeFilter" v-model="filterType" class="hhb-input hhb-toolbar__select">
          <option value="all">All entries</option>
          <option value="expenses">Expenses</option>
          <option value="settlements">Settlements</option>
          <option v-if="requireApproval" value="pending">Pending</option>
        </select>

        <select v-model="categoryFilter" class="hhb-input hhb-toolbar__select">
          <option value="">All categories</option>
          <option v-for="cat in availableCategories" :key="cat._id" :value="cat._id">
            {{ cat.name }}
          </option>
        </select>

        <button
          v-if="hasFilters"
          type="button"
          class="hhb-btn hhb-btn--sm hhb-btn--ghost"
          @click="clearFilters"
        >
          Clear
        </button>
      </div>
    </div>

    <div v-if="entries.length === 0" class="hhb-empty-state">
      <span class="hhb-empty-state__icon" aria-hidden="true"><Icon name="receipt" :size="32" /></span>
      <p class="hhb-empty-state__title">{{ hasFilters ? "No entries match your filters" : "No expenses yet" }}</p>
      <p class="hhb-empty-state__text">{{ hasFilters ? "Try clearing the filters above." : "Add your first expense to start tracking. Upload a receipt or enter it manually." }}</p>
    </div>

    <ul v-else class="hhb-entries" role="list">
        <li
          v-for="entry in entries"
          :key="entryKey(entry)"
          class="hhb-entry"
          :class="{ 'hhb-entry--settled': entry.type === 'settlement' && entry.isSettled }"
        >
          <div
            v-if="entry.type === 'settlement' && entry.isSettled"
            class="hhb-settlement-divider"
          >
            <span class="hhb-settlement-divider__text">Settled up to here</span>
          </div>
          <div class="hhb-entry__row">
            <span
              class="hhb-entry__avatar"
              :class="`hhb-entry__avatar--${entry.type}`"
              aria-hidden="true"
            >
              <Icon v-if="entry.type === 'settlement'" name="banknote" :size="16" />
              <Icon v-else :name="entry.categoryIcon || 'receipt'" :size="16" />
            </span>

            <div class="hhb-entry-main">
              <div class="hhb-entry__topline">
                <span class="hhb-entry-type" :class="entry.type">
                  {{ entry.type === "settlement" ? "Settlement" : (entry.description || "Expense") }}
                </span>
                <span v-if="entry.type === 'settlement' && entry.isSettled" class="hhb-badge hhb-badge--settled">Settled</span>
                <span v-else-if="entry.isPending" class="hhb-badge hhb-badge--warning">Pending</span>
              <span v-if="entry.isPersonal" class="hhb-badge hhb-badge--personal">Personal</span>
              <span v-if="entry.needsReview" class="hhb-badge hhb-badge--warning">Verify OCR</span>
            </div>
            <div class="hhb-entry__meta">
              <span class="hhb-entry-date">{{ formatRelativeDate(entry.date) }}</span>
              <button
                v-if="entry.type === 'expense' && entry.categoryColor && entry.isMine"
                type="button"
                class="hhb-category-quickchange"
                title="Click to change category"
                @click.stop="openCategoryPicker(entry)"
              >
                <CategoryBadge
                  :category="entry.category || ''"
                  :color="entry.categoryColor"
                  :icon="entry.categoryIcon"
                />
              </button>
              <CategoryBadge
                v-else-if="entry.categoryColor"
                :category="entry.category || ''"
                :color="entry.categoryColor"
                :icon="entry.categoryIcon"
              />
            </div>
            <p v-if="entry.notes" class="hhb-entry-notes">{{ entry.notes }}</p>
          </div>

          <div class="hhb-entry__right">
            <span
              class="hhb-entry-amount"
              :class="entry.type === 'settlement' ? 'hhb-entry-amount--settlement' : ''"
            >
              {{ formatCurrency(entry.amount) }}
            </span>
            <div class="hhb-entry-actions">
              <button
                v-if="entry.type === 'expense' && entry.hasReceipt"
                type="button"
                class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__receipt"
                aria-label="View receipt"
                title="View receipt"
                @click.stop="openReceiptViewer(entry)"
              >
                <Icon name="paperclip" :size="16" />
              </button>
              <button
                v-if="entry.type === 'expense' && entry.isMine"
                type="button"
                class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__edit"
                aria-label="Edit expense"
                title="Edit"
                @click.stop="handleEdit(entry)"
              >
                <Icon name="pencil" :size="16" />
              </button>
              <template v-if="entry.isPending && entry.type === 'expense' && !entry.isMine && requireApproval">
                <button
                  class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__approve"
                  aria-label="Approve expense"
                  @click="handleApprove(entry)"
                >
                  <Icon name="check" :size="16" />
                </button>
                <button
                  class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__reject"
                  aria-label="Reject expense"
                  @click="handleReject(entry)"
                >
                  <Icon name="x" :size="16" />
                </button>
              </template>
              <template v-if="entry.type === 'settlement' && entry.isPending && !entry.isMine">
                <button
                  class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__approve"
                  aria-label="Confirm settlement"
                  title="Confirm you received this payment"
                  @click="handleConfirmSettlement(entry)"
                >
                  <Icon name="check" :size="16" />
                </button>
                <button
                  class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__reject"
                  aria-label="Cancel settlement"
                  title="Cancel this settlement"
                  @click="handleCancelSettlement(entry)"
                >
                  <Icon name="x" :size="16" />
                </button>
              </template>
              <template v-if="entry.type === 'settlement' && entry.isPending && entry.isMine">
                <button
                  class="hhb-btn hhb-btn--sm hhb-btn--ghost hhb-entry__reject"
                  aria-label="Cancel settlement"
                  title="Cancel this settlement"
                  @click="handleCancelSettlement(entry)"
                >
                  <Icon name="x" :size="16" />
                </button>
              </template>
            </div>
          </div>
        </div>

        <div
          v-if="entry.type === 'expense' && entry.lineItems && entry.lineItems.length > 0"
          class="hhb-entry__expand"
        >
          <button
            type="button"
            class="hhb-entry__toggle"
            :aria-expanded="isExpanded(entryKey(entry))"
            @click="toggleExpanded(entryKey(entry))"
          >
            <span class="hhb-entry__chevron" :class="{ 'is-open': isExpanded(entryKey(entry)) }">▸</span>
            {{ entry.lineItems.length }} item{{ entry.lineItems.length > 1 ? "s" : "" }}
          </button>

          <ul v-if="isExpanded(entryKey(entry))" class="hhb-line-items">
            <li
              v-for="(item, i) in entry.lineItems"
              :key="i"
              class="hhb-line-item"
            >
              <span class="hhb-line-item__desc">{{ item.description }}</span>
              <span class="hhb-line-item__qty">
                <template v-if="item.quantity && item.unitPrice">
                  {{ item.quantity }} × {{ formatCurrency(item.unitPrice) }}
                </template>
              </span>
              <span class="hhb-line-item__price">{{ item.totalPrice != null ? formatCurrency(item.totalPrice) : "—" }}</span>
            </li>
          </ul>
        </div>
      </li>
    </ul>

    <CategoryPicker
      v-model="categoryPickerOpen"
      @select="handleQuickCategorise"
    />

    <ReceiptViewer
      v-model="receiptViewerOpen"
      :expense-id="receiptViewerExpenseId"
      :bypass="correctionBypass"
    />
  </div>
</template>

<style scoped>
.hhb-entry-list {
  width: 100%;
}

/* Toolbar */
.hhb-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
  align-items: center;
  padding: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-radius: var(--hhb-radius);
  border: 1px solid var(--hhb-color-border);
}
.hhb-toolbar__group {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-1);
}

.hhb-toolbar__group--search {
  flex: 1 1 12rem;
  min-width: 10rem;
}

.hhb-toolbar__search {
  width: 100%;
  font-size: var(--hhb-text-sm);
  padding: var(--hhb-space-1) var(--hhb-space-3);
}
.hhb-toolbar__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
}
.hhb-toolbar__select {
  width: auto;
  min-width: 5rem;
  font-size: var(--hhb-text-sm);
  padding: var(--hhb-space-1) var(--hhb-space-2);
}
.hhb-toolbar__dir {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--hhb-text-base);
  padding: var(--hhb-space-1) var(--hhb-space-2);
}

.hhb-toolbar__dir--asc {
  transform: rotate(180deg);
}

/* Quick category change button */
.hhb-category-quickchange {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  border-radius: var(--hhb-radius-sm);
  transition: opacity var(--hhb-transition);
}
.hhb-category-quickchange:hover {
  opacity: 0.7;
}

.hhb-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-8) var(--hhb-space-4);
  text-align: center;
}
.hhb-empty-state__icon {
  display: inline-flex;
  opacity: 0.55;
}
.hhb-empty-state__title {
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}
.hhb-empty-state__text {
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
}

.hhb-entries {
  list-style: none;
  margin: 0;
  padding: 0;
}

.hhb-entry {
  border-bottom: 1px solid var(--hhb-color-border);
  transition: background var(--hhb-transition);
}
.hhb-entry:last-child {
  border-bottom: none;
}
.hhb-entry:hover {
  background: var(--hhb-color-bg-alt);
}

.hhb-entry__row {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-5);
}
@media (max-width: 640px) {
  .hhb-entry__row {
    flex-wrap: wrap;
    padding: var(--hhb-space-3) var(--hhb-space-3);
    gap: var(--hhb-space-2);
  }
  .hhb-entry__avatar {
    width: 2rem;
    height: 2rem;
  }
  .hhb-entry__topline,
  .hhb-entry__meta {
    flex-wrap: wrap;
  }
  .hhb-entry-type {
    white-space: normal;
  }
  .hhb-entries {
    font-size: var(--hhb-text-sm);
  }
  .hhb-toolbar {
    flex-direction: column;
    align-items: stretch;
  }
  .hhb-toolbar__group {
    flex-wrap: wrap;
  }
}

.hhb-entry__avatar {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-base);
}
.hhb-entry__avatar--settlement {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-primary-dark);
}

.hhb-entry-main {
  flex: 1;
  min-width: 0;
}
.hhb-entry__topline {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
}
.hhb-entry-type {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hhb-entry-type.settlement {
  color: var(--hhb-color-primary-dark);
}
.hhb-entry__meta {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: 2px;
}
.hhb-entry-date {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}
.hhb-entry-notes {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  margin-top: 2px;
  line-height: 1.3;
}

.hhb-entry__right {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  flex-shrink: 0;
}
.hhb-entry-amount {
  font-weight: var(--hhb-font-semibold);
  font-size: var(--hhb-text-base);
  font-variant-numeric: tabular-nums;
}
.hhb-entry-amount--settlement {
  color: var(--hhb-color-primary-dark);
}

.hhb-entry-actions {
  display: flex;
  gap: var(--hhb-space-1);
}
.hhb-entry__approve { color: var(--hhb-color-success); }
.hhb-entry__reject { color: var(--hhb-color-error); }
.hhb-entry__edit { color: var(--hhb-color-text-secondary); }
.hhb-entry__receipt { color: var(--hhb-color-text-secondary); opacity: 0.6; }
.hhb-entry__receipt:hover { opacity: 1; }
.hhb-entry__delete { color: var(--hhb-color-error); opacity: 0.6; }
.hhb-badge--personal {
  background: var(--hhb-color-bg-sunken);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
  padding: 0.1rem 0.4rem;
  border-radius: var(--hhb-radius-sm);
}
.hhb-badge--settled {
  background: var(--hhb-color-success-subtle);
  color: var(--hhb-color-success);
  font-size: var(--hhb-text-xs);
  padding: 0.1rem 0.4rem;
  border-radius: var(--hhb-radius-sm);
}
.hhb-entry--settled {
  opacity: 0.6;
}
.hhb-settlement-divider {
  display: flex;
  align-items: center;
  padding: var(--hhb-space-2) var(--hhb-space-5);
  border-bottom: 1px solid var(--hhb-color-border);
}
.hhb-settlement-divider__text {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.hhb-entry__delete:hover { opacity: 1; }

/* Collapsible line items */
.hhb-entry__expand {
  padding: 0 var(--hhb-space-5) var(--hhb-space-3);
}
.hhb-entry__toggle {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  background: none;
  border: none;
  padding: 0;
  min-height: 0;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
}
.hhb-entry__toggle:hover {
  color: var(--hhb-color-primary-dark);
}
.hhb-entry__chevron {
  display: inline-block;
  transition: transform var(--hhb-transition);
}
.hhb-entry__chevron.is-open {
  transform: rotate(90deg);
}

.hhb-line-items {
  list-style: none;
  margin: var(--hhb-space-2) 0 0;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-bg-alt);
  border-left: 2px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-sm);
}
.hhb-line-item {
  display: flex;
  align-items: baseline;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-1) 0;
  font-size: var(--hhb-text-xs);
}
.hhb-line-item__desc {
  flex: 1;
  color: var(--hhb-color-text);
}
.hhb-line-item__qty {
  color: var(--hhb-color-text-muted);
  white-space: nowrap;
}
.hhb-line-item__price {
  color: var(--hhb-color-text);
  font-weight: var(--hhb-font-medium);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
</style>
