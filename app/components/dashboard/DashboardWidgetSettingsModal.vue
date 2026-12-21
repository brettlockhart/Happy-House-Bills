<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Modal from "~/components/Modal.vue";
import { useGoals } from "~/composables/useGoals";
import { useExpenses } from "~/composables/useExpenses";
import { useDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import { getMonthlyCategorySpending } from "~/utils/dashboardMetrics";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import type {
  DashboardSettingsWidgetId,
  DashboardWidgetSettings,
  DashboardWidgetSettingsValue,
} from "~/utils/dashboardLayout";

const props = defineProps<{
  isOpen: boolean;
  widgetId: DashboardSettingsWidgetId | null;
  settings: DashboardWidgetSettings;
}>();

const emit = defineEmits<{
  close: [];
  apply: [widgetId: DashboardSettingsWidgetId, value: DashboardWidgetSettingsValue];
}>();

const selectedGoalId = ref("");
const selectedCategory = ref("");

const { activeGoals } = useGoals();
const shared = useDashboardWidgetData();
const { data: expenses } = shared?.expenses ?? useExpenses();

const expenseList = computed(
  () =>
    (expenses.value || []) as Array<{
      date: string;
      amount: number;
      status?: string;
      category?: string;
    }>,
);

const title = computed(() => {
  if (props.widgetId === "budget-goal") return "Goal progress settings";
  if (props.widgetId === "top-categories") return "Top categories settings";
  return "Widget settings";
});

const widgetTitle = computed(() =>
  props.widgetId ? getDashboardWidgetDefinition(props.widgetId).title : "Widget",
);

const goalOptions = computed(() => activeGoals.value ?? []);

const goalSelectValue = computed<string>({
  get: () => {
    const goalId = selectedGoalId.value;
    if (!goalId) return "";
    return goalOptions.value.some((goal) => goal._id === goalId) ? goalId : "";
  },
  set: (value: string) => {
    selectedGoalId.value = typeof value === "string" ? value : "";
  },
});

const monthlyCategoryNames = computed(() =>
  getMonthlyCategorySpending(expenseList.value).map((item) => item.category),
);

const categoryOptions = computed(() => {
  const options = [...monthlyCategoryNames.value];
  const current = selectedCategory.value.trim();
  if (current && !options.some((option) => option.toLowerCase() === current.toLowerCase())) {
    options.push(current);
  }
  return options;
});

const categorySelectValue = computed<string>({
  get: () => {
    const category = selectedCategory.value.trim();
    if (!category) return "";
    const match = categoryOptions.value.find(
      (option) => option.toLowerCase() === category.toLowerCase(),
    );
    return match ?? "";
  },
  set: (value: string) => {
    selectedCategory.value = typeof value === "string" ? value : "";
  },
});

function categoryOptionLabel(category: string): string {
  const hasMonthlySpending = monthlyCategoryNames.value.some(
    (option) => option.toLowerCase() === category.toLowerCase(),
  );
  return hasMonthlySpending ? category : `${category} (no spending this month)`;
}

watch(
  () => [props.isOpen, props.widgetId, props.settings] as const,
  ([isOpen, widgetId, settings]) => {
    if (!isOpen) {
      selectedGoalId.value = "";
      selectedCategory.value = "";
      return;
    }
    if (widgetId === "budget-goal") {
      selectedGoalId.value = settings["budget-goal"]?.goalId ?? "";
      selectedCategory.value = "";
    } else if (widgetId === "top-categories") {
      selectedCategory.value = settings["top-categories"]?.category ?? "";
      selectedGoalId.value = "";
    }
  },
  { immediate: true },
);

function apply() {
  const widgetId = props.widgetId;
  if (!widgetId) return;
  if (widgetId === "budget-goal") {
    emit("apply", "budget-goal", { goalId: goalSelectValue.value || null });
    return;
  }
  emit("apply", "top-categories", { category: categorySelectValue.value || null });
}
</script>

<template>
  <Modal
    :is-open="props.isOpen"
    :title="title"
    max-width="32rem"
    @close="emit('close')"
  >
    <form class="widget-settings" @submit.prevent="apply">
      <p class="widget-settings__intro">
        Choose what {{ widgetTitle }} features. Select Automatic to use the default summary.
      </p>

      <label
        v-if="props.widgetId === 'budget-goal'"
        class="widget-settings__field"
        for="dashboard-widget-setting-goal"
      >
        <span class="widget-settings__label">Featured goal</span>
        <select
          id="dashboard-widget-setting-goal"
          v-model="goalSelectValue"
          class="hhb-input"
          data-settings-goal-select
        >
          <option value="">Automatic (up to three active goals)</option>
          <option v-for="goal in goalOptions" :key="goal._id" :value="goal._id">
            {{ goal.name }}
          </option>
        </select>
        <span class="widget-settings__hint">
          Only active goals are listed. If a selected goal is removed, the card falls back to Automatic.
        </span>
      </label>

      <label
        v-else-if="props.widgetId === 'top-categories'"
        class="widget-settings__field"
        for="dashboard-widget-setting-category"
      >
        <span class="widget-settings__label">Featured category</span>
        <select
          id="dashboard-widget-setting-category"
          v-model="categorySelectValue"
          class="hhb-input"
          data-settings-category-select
        >
          <option value="">Automatic (top three categories)</option>
          <option
            v-for="category in categoryOptions"
            :key="category"
            :value="category"
          >
            {{ categoryOptionLabel(category) }}
          </option>
        </select>
        <span class="widget-settings__hint">
          Categories come from this month's approved spending. A selected category with no spending shows an empty state.
        </span>
      </label>
    </form>

    <template #footer>
      <button
        type="button"
        class="hhb-btn hhb-btn--secondary hhb-btn--sm"
        @click="emit('close')"
      >
        Cancel
      </button>
      <button
        type="button"
        class="hhb-btn hhb-btn--primary hhb-btn--sm"
        data-settings-apply
        @click="apply"
      >
        Apply
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.widget-settings {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.widget-settings__intro {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.widget-settings__field {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.widget-settings__label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.widget-settings__hint {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

@media (pointer: coarse) {
  .hhb-btn {
    min-height: 44px;
  }
}
</style>
