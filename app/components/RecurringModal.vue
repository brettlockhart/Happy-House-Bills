<script setup lang="ts">
import { reactive, ref, computed, watch } from "vue";
import { useCategories } from "~/composables/useAdvancedFeatures";
import { useModalFocus } from "~/composables/useModalFocus";
import type { RecurringExpense } from "~/composables/useRecurring";
import type { Id } from "~~/convex/_generated/dataModel";

interface RecurringPayload {
  name: string;
  amount: number;
  category: string;
  categoryId?: Id<"categories">;
  frequency: "weekly" | "fortnightly" | "monthly" | "yearly";
  nextDue: string;
  store?: string;
  notes?: string;
  isPersonal?: boolean;
}

const props = defineProps<{
  isOpen: boolean;
  item?: RecurringExpense | null;
  saving?: boolean;
  error?: string | null;
}>();

const emit = defineEmits<{
  close: [];
  save: [payload: RecurringPayload];
}>();

const { data: categories } = useCategories();
const dialogPanel = ref<HTMLElement | null>(null);
const { handleKeydown } = useModalFocus(dialogPanel, computed(() => props.isOpen));

const categoryOptions = computed(() =>
  ((categories.value ?? []) as Array<{ _id: Id<"categories">; name: string; deletedAt?: number }>)
    .filter((c) => !c.deletedAt),
);

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

const form = reactive({
  name: "",
  amount: "",
  categoryId: "" as string,
  frequency: "monthly" as RecurringPayload["frequency"],
  nextDue: todayIso(),
  store: "",
  notes: "",
  isPersonal: false,
});

const selectedCategoryName = computed(() => {
  const match = categoryOptions.value.find((c) => c._id === form.categoryId);
  return match?.name ?? "Other";
});

function resetForm() {
  const item = props.item;
  form.name = item?.name ?? "";
  form.amount = item ? String(item.amount) : "";
  form.categoryId = item?.categoryId ? String(item.categoryId) : (categoryOptions.value[0]?._id ? String(categoryOptions.value[0]._id) : "");
  form.frequency = item?.frequency ?? "monthly";
  form.nextDue = item?.nextDue ?? todayIso();
  form.store = item?.store ?? "";
  form.notes = item?.notes ?? "";
  form.isPersonal = !!item?.isPersonal;
}

watch(
  () => [props.isOpen, props.item] as const,
  ([open]) => {
    if (open) resetForm();
  },
  { immediate: true },
);

watch(categoryOptions, (options) => {
  if (props.isOpen && !form.categoryId && options.length) {
    form.categoryId = String(options[0]!._id);
  }
});

function handleSubmit() {
  const amount = Number(form.amount);
  if (!form.name.trim() || !Number.isFinite(amount) || amount <= 0 || !form.nextDue) return;
  emit("save", {
    name: form.name.trim(),
    amount,
    category: selectedCategoryName.value,
    categoryId: form.categoryId ? (form.categoryId as Id<"categories">) : undefined,
    frequency: form.frequency,
    nextDue: form.nextDue,
    store: form.store.trim() || undefined,
    notes: form.notes.trim() || undefined,
    isPersonal: form.isPersonal || undefined,
  });
}
</script>

<template>
  <div v-if="props.isOpen" class="hhb-modal-overlay" @click.self="emit('close')">
    <div
      ref="dialogPanel"
      class="hhb-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="recurring-modal-title"
      @keydown="handleKeydown"
      @keydown.esc="emit('close')"
    >
      <h2 id="recurring-modal-title" class="hhb-modal-title">
        {{ props.item ? "Edit Recurring Expense" : "Add Recurring Expense" }}
      </h2>
      <form class="hhb-stack" @submit.prevent="handleSubmit">
        <div class="hhb-field">
          <label class="hhb-label" for="recurring-name">Name</label>
          <input
            id="recurring-name"
            v-model="form.name"
            type="text"
            class="hhb-input"
            placeholder="e.g. Rent"
            maxlength="100"
            required
          >
        </div>

        <div class="recurring-form-row">
          <div class="hhb-field">
            <label class="hhb-label" for="recurring-amount">Amount</label>
            <input
              id="recurring-amount"
              v-model="form.amount"
              type="number"
              class="hhb-input"
              min="0.01"
              step="0.01"
              placeholder="0.00"
              required
            >
          </div>
          <div class="hhb-field">
            <label class="hhb-label" for="recurring-frequency">Frequency</label>
            <select id="recurring-frequency" v-model="form.frequency" class="hhb-input">
              <option value="weekly">Weekly</option>
              <option value="fortnightly">Fortnightly</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
        </div>

        <div class="recurring-form-row">
          <div class="hhb-field">
            <label class="hhb-label" for="recurring-category">Category</label>
            <select id="recurring-category" v-model="form.categoryId" class="hhb-input">
              <option v-for="cat in categoryOptions" :key="cat._id" :value="String(cat._id)">
                {{ cat.name }}
              </option>
            </select>
          </div>
          <div class="hhb-field">
            <label class="hhb-label" for="recurring-next-due">Next due date</label>
            <input id="recurring-next-due" v-model="form.nextDue" type="date" class="hhb-input" required>
          </div>
        </div>

        <div class="hhb-field">
          <label class="hhb-label" for="recurring-store">Store / payee <span class="recurring-optional">(optional)</span></label>
          <input id="recurring-store" v-model="form.store" type="text" class="hhb-input" maxlength="200" placeholder="e.g. Landlord">
        </div>

        <div class="hhb-field">
          <label class="hhb-label" for="recurring-notes">Notes <span class="recurring-optional">(optional)</span></label>
          <input id="recurring-notes" v-model="form.notes" type="text" class="hhb-input" maxlength="500">
        </div>

        <label class="recurring-checkbox">
          <input v-model="form.isPersonal" type="checkbox">
          <span>Personal expense (not shared with the group)</span>
        </label>

        <p v-if="props.error" class="recurring-error" role="alert">{{ props.error }}</p>

        <div class="recurring-actions">
          <button type="button" class="hhb-btn hhb-btn--secondary" @click="emit('close')">Cancel</button>
          <button type="submit" class="hhb-btn hhb-btn--primary" :disabled="props.saving">
            {{ props.saving ? "Saving…" : props.item ? "Save" : "Add" }}
          </button>
        </div>
      </form>
    </div>
  </div>
</template>

<style scoped>
.recurring-form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--hhb-space-3);
}

.recurring-optional {
  color: var(--hhb-color-text-muted);
  font-weight: var(--hhb-font-normal);
}

.recurring-checkbox {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.recurring-error {
  margin: 0;
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
}

.recurring-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hhb-space-2);
}

@media (max-width: 480px) {
  .recurring-form-row {
    grid-template-columns: 1fr;
  }
}
</style>
