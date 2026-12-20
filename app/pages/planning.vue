<script setup lang="ts">
import { computed, ref } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useCategories } from "~/composables/useAdvancedFeatures";
import { useGoals } from "~/composables/useGoals";
import { useRecurring } from "~/composables/useRecurring";
import { formatCurrency } from "~/utils/formatting";
import AppTabs from "~/components/AppTabs.vue";
import Icon from "~/components/Icon.vue";
import type { Id } from "~~/convex/_generated/dataModel";

type ForecastPeriod = "month" | "quarter" | "year";
const forecastPeriod = ref<ForecastPeriod>("month");
const forecastTabs = [
  { id: "month", label: "Month" },
  { id: "quarter", label: "Quarter" },
  { id: "year", label: "Year" },
] as const;

const forecastQuery = useConvexQuery(api.functions.predictions.forecast, () => ({
  period: forecastPeriod.value,
}));
const forecast = computed(() => forecastQuery.data.value as {
  forecast: number;
  confidence: string;
  period: string;
  historicalTotal: number;
  dataPoints: number;
} | null | undefined);

function setForecastPeriod(value: string) {
  forecastPeriod.value = value as ForecastPeriod;
}

const { goals, createGoal, deleteGoal, goalStatusLabel } = useGoals();
const { items: recurringItems } = useRecurring();
const { data: categories } = useCategories();

const targets = computed(() =>
  goals.value.filter((goal) => goal.type === "monthly_spending_limit"),
);

const allCategories = computed(
  () => (categories.value ?? []) as Array<{ _id: Id<"categories">; name: string; deletedAt?: number }>,
);
const categoryOptions = computed(() => allCategories.value.filter((cat) => !cat.deletedAt));

function categoryName(categoryId?: Id<"categories">) {
  if (!categoryId) return "All categories";
  const match = allCategories.value.find((cat) => cat._id === categoryId);
  if (!match) return "Category";
  return match.deletedAt ? `${match.name} (deleted)` : match.name;
}

const showTargetForm = ref(false);
const targetName = ref("");
const targetAmount = ref("");
const targetCategoryId = ref("");
const targetError = ref<string | null>(null);
const targetListError = ref<string | null>(null);
const savingTarget = ref(false);

function openTargetForm() {
  targetName.value = "";
  targetAmount.value = "";
  targetCategoryId.value = "";
  targetError.value = null;
  showTargetForm.value = true;
}

async function handleCreateTarget() {
  const amount = Number(targetAmount.value);
  if (!targetName.value.trim() || !Number.isFinite(amount) || amount <= 0) {
    targetError.value = "Enter a name and a positive target amount.";
    return;
  }
  savingTarget.value = true;
  targetError.value = null;
  try {
    await createGoal({
      name: targetName.value.trim(),
      type: "monthly_spending_limit",
      targetAmount: amount,
      categoryId: targetCategoryId.value ? (targetCategoryId.value as Id<"categories">) : undefined,
      alertAtPercent: 80,
    });
    showTargetForm.value = false;
  } catch (e: unknown) {
    targetError.value = (e as Error)?.message || "Failed to create target";
  } finally {
    savingTarget.value = false;
  }
}

async function handleDeleteTarget(goalId: Id<"goals">) {
  targetListError.value = null;
  try {
    await deleteGoal({ goalId });
  } catch (e: unknown) {
    targetListError.value = (e as Error)?.message || "Failed to delete spending target";
  }
}

const monthlyRecurringTotal = computed(() =>
  recurringItems.value
    .filter((item) => item.active)
    .reduce((sum, item) => {
      if (item.frequency === "weekly") return sum + (item.amount * 52) / 12;
      if (item.frequency === "fortnightly") return sum + (item.amount * 26) / 12;
      if (item.frequency === "yearly") return sum + item.amount / 12;
      return sum + item.amount;
    }, 0),
);
</script>

<template>
  <div class="hhb-page">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>Planning</h1>
      </div>
    </header>

    <p class="planning-intro">
      Lightweight spending targets and a forecast based on your group's recorded expenses — not full budgeting or accounting.
    </p>

    <section class="planning-section">
      <h2 class="planning-section__title">Forecast</h2>
      <p class="planning-section__desc">
        Average monthly spend based on approved expenses recorded recently. Use it as a simple guide, not a prediction of future bills.
      </p>
      <AppTabs
        :model-value="forecastPeriod"
        :tabs="forecastTabs"
        variant="segmented"
        aria-label="Forecast period"
        @update:model-value="setForecastPeriod"
      />
      <div class="planning-metrics">
        <div class="planning-metric">
          <span class="planning-metric__label">{{ forecast?.period === "year" ? "Yearly" : forecast?.period === "quarter" ? "Quarterly" : "Monthly" }} average</span>
          <span class="planning-metric__value">{{ formatCurrency(forecast?.forecast ?? 0) }}</span>
        </div>
        <div class="planning-metric">
          <span class="planning-metric__label">Historical total</span>
          <span class="planning-metric__value">{{ formatCurrency(forecast?.historicalTotal ?? 0) }}</span>
        </div>
        <div class="planning-metric">
          <span class="planning-metric__label">Confidence</span>
          <span class="planning-metric__value planning-metric__value--small">{{ forecast?.confidence ?? "low" }}</span>
        </div>
        <div class="planning-metric">
          <span class="planning-metric__label">Data points</span>
          <span class="planning-metric__value planning-metric__value--small">{{ forecast?.dataPoints ?? 0 }}</span>
        </div>
      </div>
      <p class="planning-note">
        Active recurring commitments: <strong>{{ formatCurrency(monthlyRecurringTotal) }}</strong> per month
        ({{ recurringItems.filter((item) => item.active).length }} active).
      </p>
    </section>

    <section class="planning-section">
      <div class="planning-section__header">
        <div>
          <h2 class="planning-section__title">Spending targets</h2>
          <p class="planning-section__desc">
            Optional monthly limits to watch against actual spending. These are simple targets, not envelopes or allocations.
          </p>
        </div>
        <button type="button" class="hhb-btn hhb-btn--primary hhb-btn--sm" @click="openTargetForm">
          <Icon name="plus" :size="16" /> Add target
        </button>
      </div>

      <form v-if="showTargetForm" class="planning-target-form" @submit.prevent="handleCreateTarget">
        <div class="hhb-field">
          <label class="hhb-label" for="target-name">Name</label>
          <input id="target-name" v-model="targetName" type="text" class="hhb-input" placeholder="e.g. Groceries" maxlength="100" required>
        </div>
        <div class="hhb-field">
          <label class="hhb-label" for="target-amount">Monthly amount</label>
          <input id="target-amount" v-model="targetAmount" type="number" class="hhb-input" min="1" step="0.01" placeholder="0.00" required>
        </div>
        <div class="hhb-field">
          <label class="hhb-label" for="target-category">Category (optional)</label>
          <select id="target-category" v-model="targetCategoryId" class="hhb-input">
            <option value="">All categories</option>
            <option v-for="cat in categoryOptions" :key="cat._id" :value="String(cat._id)">{{ cat.name }}</option>
          </select>
        </div>
        <div class="planning-target-form__actions">
          <button type="button" class="hhb-btn hhb-btn--secondary hhb-btn--sm" @click="showTargetForm = false">Cancel</button>
          <button type="submit" class="hhb-btn hhb-btn--primary hhb-btn--sm" :disabled="savingTarget">
            {{ savingTarget ? "Saving…" : "Save target" }}
          </button>
        </div>
        <p v-if="targetError" class="planning-error" role="alert">{{ targetError }}</p>
      </form>

      <p v-if="targetListError" class="planning-error" role="alert">{{ targetListError }}</p>

      <div v-if="targets.length === 0" class="hhb-empty">
        <span class="hhb-empty__icon" aria-hidden="true"><Icon name="target" :size="32" /></span>
        <p class="hhb-empty__title">No spending targets yet</p>
        <p class="hhb-empty__hint">Set a monthly limit for a category or the whole group to see progress at a glance.</p>
      </div>

      <ul v-else class="planning-targets" role="list">
        <li v-for="target in targets" :key="target._id" class="planning-target">
          <div class="planning-target__head">
            <div>
              <span class="planning-target__name">{{ target.name }}</span>
              <span class="planning-target__meta">{{ categoryName(target.categoryId) }} · {{ goalStatusLabel(target.status) }}</span>
            </div>
            <div class="planning-target__values">
              <span>{{ formatCurrency(target.currentAmount) }} / {{ formatCurrency(target.targetAmount) }}</span>
              <span class="planning-target__pct">{{ Math.round(target.progressPercent) }}%</span>
            </div>
          </div>
          <div class="planning-target__bar">
            <div
              class="planning-target__fill"
              :class="{ 'planning-target__fill--over': target.progressPercent >= 100 }"
              :style="{ width: `${Math.min(target.progressPercent, 100)}%` }"
            />
          </div>
          <div class="planning-target__foot">
            <span v-if="target.varianceAmount > 0">Over by {{ formatCurrency(target.varianceAmount) }}</span>
            <span v-else>{{ formatCurrency(Math.abs(target.varianceAmount)) }} remaining</span>
            <button
              type="button"
              class="hhb-btn hhb-btn--ghost hhb-btn--sm hhb-btn--icon"
              aria-label="Delete spending target"
              title="Delete target"
              @click="handleDeleteTarget(target._id)"
            >
              <Icon name="trash" :size="16" />
            </button>
          </div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.planning-intro {
  margin: 0 0 var(--hhb-space-5);
  max-width: 62ch;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.planning-section {
  padding-bottom: var(--hhb-space-6);
}

.planning-section + .planning-section {
  padding-top: var(--hhb-space-6);
  border-top: 1px solid var(--hhb-color-border);
}

.planning-section__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-4);
  margin-bottom: var(--hhb-space-4);
}

.planning-section__title {
  margin: 0 0 var(--hhb-space-2);
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
}

.planning-section__desc {
  margin: 0 0 var(--hhb-space-3);
  max-width: 62ch;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  line-height: var(--hhb-leading-normal);
}

.planning-metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
  gap: var(--hhb-space-3);
  margin-top: var(--hhb-space-4);
}

.planning-metric {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
}

.planning-metric__label {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.planning-metric__value {
  font-size: var(--hhb-text-xl);
  font-weight: var(--hhb-font-bold);
  color: var(--hhb-color-text);
}

.planning-metric__value--small {
  font-size: var(--hhb-text-base);
  text-transform: capitalize;
}

.planning-note {
  margin: var(--hhb-space-3) 0 0;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.planning-target-form {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr 1fr auto;
  gap: var(--hhb-space-3);
  align-items: end;
  padding: var(--hhb-space-4);
  margin-bottom: var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-alt);
}

.planning-target-form__actions {
  display: flex;
  gap: var(--hhb-space-2);
}

.planning-error {
  grid-column: 1 / -1;
  margin: 0 0 var(--hhb-space-3);
  color: var(--hhb-color-error);
  font-size: var(--hhb-text-sm);
}

.planning-targets {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.planning-target {
  padding: var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  background: var(--hhb-color-bg-elevated);
}

.planning-target__head {
  display: flex;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-3);
}

.planning-target__name {
  display: block;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
}

.planning-target__meta {
  display: block;
  margin-top: 2px;
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.planning-target__values {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  white-space: nowrap;
}

.planning-target__pct {
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.planning-target__bar {
  height: 0.5rem;
  width: 100%;
  overflow: hidden;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-sunken);
}

.planning-target__fill {
  height: 100%;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-primary);
  transition: width var(--hhb-transition-slow);
}

.planning-target__fill--over {
  background: var(--hhb-color-error);
}

.planning-target__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: var(--hhb-space-2);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

@media (max-width: 640px) {
  .planning-target-form {
    grid-template-columns: 1fr;
  }

  .planning-section__header {
    flex-direction: column;
  }
}
</style>
