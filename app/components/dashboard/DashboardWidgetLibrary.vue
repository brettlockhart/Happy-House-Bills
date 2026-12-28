<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Modal from "~/components/Modal.vue";
import Icon from "~/components/Icon.vue";
import { useSpelling } from "~/utils/spelling";
import {
  DASHBOARD_WIDGET_CATEGORIES,
  DASHBOARD_WIDGET_REGISTRY,
  getDashboardWidgetCategory,
  type DashboardWidgetCategory,
  type DashboardWidgetDefinition,
} from "~/components/dashboard/registry";
import {
  DASHBOARD_HYBRID_SECTIONS,
  getDashboardWidgetDefault,
  type DashboardHybridSection,
  type DashboardView,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
} from "~/utils/dashboardLayout";

type StatusFilter = "all" | "shown" | "hidden";

const STATUS_OPTIONS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "shown", label: "Shown" },
  { id: "hidden", label: "Hidden" },
];

const props = withDefaults(defineProps<{
  isOpen: boolean;
  widgets: DashboardWidgetLayout[];
  view: DashboardView;
  announcement?: string;
}>(), {
  announcement: "",
});

const emit = defineEmits<{
  close: [];
  toggle: [widgetId: DashboardWidgetId];
  sectionToggle: [widgetId: DashboardWidgetId, section: DashboardHybridSection];
  setVisibility: [widgetIds: DashboardWidgetId[], visible: boolean];
}>();

const searchQuery = ref("");
const activeCategory = ref<DashboardWidgetCategory | "all">("all");
const activeStatus = ref<StatusFilter>("all");

watch(
  () => props.isOpen,
  (isOpen) => {
    if (!isOpen) {
      searchQuery.value = "";
      activeCategory.value = "all";
      activeStatus.value = "all";
    }
  },
);

const categoryCounts = computed(() => {
  const counts = new Map<DashboardWidgetCategory, number>();
  for (const definition of DASHBOARD_WIDGET_REGISTRY) {
    counts.set(definition.category, (counts.get(definition.category) ?? 0) + 1);
  }
  return counts;
});

const visibilityById = computed(
  () => new Map(props.widgets.map((widget) => [widget.widgetId, widget.visible] as const)),
);

const sectionById = computed(
  () => new Map(props.widgets.map((widget) => [widget.widgetId, widget.section] as const)),
);

const { spell } = useSpelling();
const isHybrid = computed(() => props.view === "hybrid");

const baseFilteredWidgets = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return DASHBOARD_WIDGET_REGISTRY.filter((definition) => {
    if (activeCategory.value !== "all" && definition.category !== activeCategory.value) {
      return false;
    }
    if (!query) return true;
    const category = getDashboardWidgetCategory(definition.category);
    return [spell(definition.title), spell(definition.description), category.label].some((value) =>
      value.toLowerCase().includes(query),
    );
  });
});

const statusCounts = computed(() => {
  const widgets = baseFilteredWidgets.value;
  const shown = widgets.filter((definition) => isVisible(definition.id)).length;
  return {
    all: widgets.length,
    shown,
    hidden: widgets.length - shown,
  };
});

const filteredWidgets = computed<DashboardWidgetDefinition[]>(() => {
  if (activeStatus.value === "all") return baseFilteredWidgets.value;
  const wantVisible = activeStatus.value === "shown";
  return baseFilteredWidgets.value.filter(
    (definition) => isVisible(definition.id) === wantVisible,
  );
});

const shownListedCount = computed(
  () => filteredWidgets.value.filter((definition) => isVisible(definition.id)).length,
);

const hiddenListedCount = computed(
  () => filteredWidgets.value.length - shownListedCount.value,
);

const hybridTotals = computed(() => {
  const totals = {
    grid: { shown: 0, total: 0 },
    list: { shown: 0, total: 0 },
  };
  for (const widget of props.widgets) {
    const bucket = totals[widget.section];
    bucket.total += 1;
    if (widget.visible) bucket.shown += 1;
  }
  return totals;
});

const patternTotal = computed(() => {
  const shown = props.widgets.filter((widget) => widget.visible).length;
  return { shown, total: props.widgets.length };
});

const patternTotalLabel = computed(() => {
  const label = props.view === "list" ? "List pattern" : "Grid pattern";
  return `${label} · ${patternTotal.value.shown} shown / ${patternTotal.value.total} total`;
});

const emptyStateTitle = computed(() =>
  searchQuery.value.trim()
    ? "No widgets match your search"
    : "No widgets match your filters",
);

function selectCategory(category: DashboardWidgetCategory | "all") {
  activeCategory.value = category;
}

function selectStatus(status: StatusFilter) {
  activeStatus.value = status;
}

function statusCount(status: StatusFilter): number {
  return statusCounts.value[status];
}

function isVisible(widgetId: DashboardWidgetId): boolean {
  return visibilityById.value.get(widgetId) ?? false;
}

function sectionFor(widgetId: DashboardWidgetId): DashboardHybridSection {
  return sectionById.value.get(widgetId) ?? getDashboardWidgetDefault(widgetId).defaultSection;
}

function currentPattern(widgetId: DashboardWidgetId): "grid" | "list" {
  if (props.view === "hybrid") {
    const section = sectionFor(widgetId);
    return section === "grid" ? "grid" : "list";
  }
  return props.view;
}

function patternLabel(section: DashboardHybridSection): string {
  return section === "grid" ? "Grid" : "List";
}

function patternIcon(section: DashboardHybridSection): string {
  return section === "grid" ? "layout-grid" : "list";
}

function sectionOptionAria(
  title: string,
  widgetId: DashboardWidgetId,
  section: DashboardHybridSection,
): string {
  const label = patternLabel(section).toLowerCase();
  if (sectionFor(widgetId) === section) return `${title} in ${label} section`;
  return `Move ${title} to ${label} section`;
}

function sectionOptionTitle(
  widgetId: DashboardWidgetId,
  section: DashboardHybridSection,
): string {
  if (sectionFor(widgetId) === section) return "Current section";
  return `Move to ${patternLabel(section)} section`;
}

function selectSection(widgetId: DashboardWidgetId, section: DashboardHybridSection) {
  if (sectionFor(widgetId) === section) return;
  emit("sectionToggle", widgetId, section);
}

function setListedVisibility(visible: boolean) {
  const changing = filteredWidgets.value
    .filter((definition) => isVisible(definition.id) !== visible)
    .map((definition) => definition.id);
  if (changing.length === 0) return;
  emit("setVisibility", changing, visible);
}

function categoryLabel(category: DashboardWidgetCategory): string {
  return getDashboardWidgetCategory(category).label;
}

function categoryCount(category: DashboardWidgetCategory): number {
  return categoryCounts.value.get(category) ?? 0;
}
</script>

<template>
  <Modal
    :is-open="props.isOpen"
    title="Widget library"
    max-width="42rem"
    @close="emit('close')"
  >
    <div class="widget-library">
      <div
        class="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-dashboard-live-region
      >
        {{ props.announcement }}
      </div>
      <p class="widget-library__intro">
        Browse all available widgets by category and status, search by name, choose what appears, and move Hybrid cards between sections.
      </p>

      <div class="widget-library__totals" data-library-totals>
        <template v-if="isHybrid">
          <span class="widget-library__total" data-library-total="grid">
            Grid section · {{ hybridTotals.grid.shown }} shown / {{ hybridTotals.grid.total }} total
          </span>
          <span class="widget-library__total" data-library-total="list">
            List section · {{ hybridTotals.list.shown }} shown / {{ hybridTotals.list.total }} total
          </span>
        </template>
        <span v-else class="widget-library__total" :data-library-total="props.view">
          {{ patternTotalLabel }}
        </span>
      </div>

      <label class="widget-library__search">
        <span class="widget-library__search-label">Search widgets</span>
        <input
          v-model="searchQuery"
          type="search"
          class="hhb-input"
          placeholder="Search by name or category…"
          aria-label="Search widgets"
        >
      </label>

      <div class="widget-library__categories" role="group" aria-label="Widget categories">
        <button
          type="button"
          class="widget-library__category"
          :class="{ 'is-active': activeCategory === 'all' }"
          :aria-pressed="activeCategory === 'all'"
          data-library-category="all"
          @click="selectCategory('all')"
        >
          All
          <span class="widget-library__count">{{ DASHBOARD_WIDGET_REGISTRY.length }}</span>
        </button>
        <button
          v-for="category in DASHBOARD_WIDGET_CATEGORIES"
          :key="category.id"
          type="button"
          class="widget-library__category"
          :class="{ 'is-active': activeCategory === category.id }"
          :aria-pressed="activeCategory === category.id"
          :data-library-category="category.id"
          :title="category.description"
          @click="selectCategory(category.id)"
        >
          {{ category.label }}
          <span class="widget-library__count">{{ categoryCount(category.id) }}</span>
        </button>
      </div>

      <div class="widget-library__status-filters" role="group" aria-label="Visibility status">
        <button
          v-for="statusOption in STATUS_OPTIONS"
          :key="statusOption.id"
          type="button"
          class="widget-library__status-filter"
          :class="{ 'is-active': activeStatus === statusOption.id }"
          :aria-pressed="activeStatus === statusOption.id"
          :data-library-status-filter="statusOption.id"
          @click="selectStatus(statusOption.id)"
        >
          {{ statusOption.label }}
          <span
            class="widget-library__count"
            :data-library-status-count="statusOption.id"
          >
            {{ statusCount(statusOption.id) }}
          </span>
        </button>
      </div>

      <div class="widget-library__bulk" role="group" aria-label="Bulk visibility actions">
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm widget-library__bulk-button"
          data-library-bulk="show"
          :disabled="hiddenListedCount === 0"
          :aria-label="`Show all listed widgets (${hiddenListedCount} hidden)`"
          @click="setListedVisibility(true)"
        >
          Show all
          <span class="widget-library__bulk-count">{{ hiddenListedCount }}</span>
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm widget-library__bulk-button"
          data-library-bulk="hide"
          :disabled="shownListedCount === 0"
          :aria-label="`Hide all listed widgets (${shownListedCount} shown)`"
          @click="setListedVisibility(false)"
        >
          Hide all
          <span class="widget-library__bulk-count">{{ shownListedCount }}</span>
        </button>
      </div>

      <ul v-if="filteredWidgets.length > 0" class="widget-library__list" role="list">
        <li
          v-for="definition in filteredWidgets"
          :key="definition.id"
          class="widget-library__item"
          :data-library-widget-id="definition.id"
        >
          <div class="widget-library__info">
            <div class="widget-library__topline">
              <p class="widget-library__name">{{ spell(definition.title) }}</p>
              <span class="widget-library__badge">{{ categoryLabel(definition.category) }}</span>
            </div>
            <p class="widget-library__desc">{{ spell(definition.description) }}</p>
            <div class="widget-library__meta">
              <span
                class="widget-library__status"
                :class="
                  isVisible(definition.id)
                    ? 'widget-library__status--shown'
                    : 'widget-library__status--hidden'
                "
              >
                {{ isVisible(definition.id) ? "Shown" : "Hidden" }}
              </span>
              <div
                v-if="isHybrid"
                class="widget-library__section-segment"
                role="group"
                :aria-label="`Section for ${spell(definition.title)}`"
                :data-library-section-segment="definition.id"
              >
                <button
                  v-for="sectionOption in DASHBOARD_HYBRID_SECTIONS"
                  :key="sectionOption"
                  type="button"
                  class="widget-library__segment-button"
                  :class="{ 'is-active': sectionFor(definition.id) === sectionOption }"
                  :aria-pressed="sectionFor(definition.id) === sectionOption"
                  :data-library-section-option="sectionOption"
                  :aria-label="sectionOptionAria(spell(definition.title), definition.id, sectionOption)"
                  :title="sectionOptionTitle(definition.id, sectionOption)"
                  @click="selectSection(definition.id, sectionOption)"
                >
                  <Icon :name="patternIcon(sectionOption)" :size="14" />
                  {{ patternLabel(sectionOption) }}
                </button>
              </div>
              <span
                v-else
                class="widget-library__pattern"
                :data-library-pattern="currentPattern(definition.id)"
                :title="`${patternLabel(currentPattern(definition.id))} pattern`"
              >
                <Icon :name="patternIcon(currentPattern(definition.id))" :size="14" />
                {{ patternLabel(currentPattern(definition.id)) }} pattern
              </span>
            </div>
          </div>
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :aria-label="`${isVisible(definition.id) ? 'Hide' : 'Show'} ${spell(definition.title)}`"
            @click="emit('toggle', definition.id)"
          >
            <Icon :name="isVisible(definition.id) ? 'eye-off' : 'eye'" :size="14" />
            {{ isVisible(definition.id) ? "Hide" : "Show" }}
          </button>
        </li>
      </ul>

      <div v-else class="widget-library__empty">
        <p class="widget-library__empty-title">{{ emptyStateTitle }}</p>
        <p>Try a different search term, category or status filter.</p>
      </div>
    </div>

    <template #footer>
      <button
        type="button"
        class="hhb-btn hhb-btn--primary hhb-btn--sm"
        @click="emit('close')"
      >
        Done
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.widget-library {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.widget-library__intro {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.widget-library__totals {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.widget-library__total {
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.widget-library__search {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.widget-library__search-label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.widget-library__categories,
.widget-library__status-filters {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.widget-library__category,
.widget-library__status-filter {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  min-height: 2rem;
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  cursor: pointer;
}

.widget-library__status-filter {
  border-radius: var(--hhb-radius-sm);
}

.widget-library__category:hover,
.widget-library__status-filter:hover {
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg-alt);
}

.widget-library__category.is-active,
.widget-library__status-filter.is-active {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
}

.widget-library__bulk {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.widget-library__bulk-button {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
}

.widget-library__bulk-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.4rem;
  padding: 0 0.3rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}

.widget-library__count {
  font-weight: var(--hhb-font-semibold);
}

.widget-library__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.widget-library__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
}

.widget-library__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.widget-library__topline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

.widget-library__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.widget-library__badge {
  padding: 0.1rem 0.5rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.widget-library__desc {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.widget-library__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-top: 2px;
}

.widget-library__status,
.widget-library__pattern {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  padding: 0.1rem 0.5rem;
  border: 1px solid transparent;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
}

.widget-library__status--shown {
  border-color: transparent;
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
}

.widget-library__status--hidden {
  border-color: var(--hhb-color-border-strong);
  border-style: dashed;
}

.widget-library__pattern {
  border-color: var(--hhb-color-border);
  background: var(--hhb-color-bg);
}

.widget-library__section-segment {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-sm);
  background: var(--hhb-color-bg-alt);
  gap: 2px;
}

.widget-library__segment-button {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  min-height: 1.75rem;
  padding: 0.1rem 0.5rem;
  border: 1px solid transparent;
  border-radius: var(--hhb-radius-sm);
  background: transparent;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  cursor: pointer;
}

.widget-library__segment-button:hover {
  color: var(--hhb-color-text);
}

.widget-library__segment-button.is-active {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-bg);
  color: var(--hhb-color-primary-dark);
}

.widget-library__empty {
  padding: var(--hhb-space-5);
  border: 1px dashed var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  text-align: center;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
}

.widget-library__empty-title {
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

@media (max-width: 640px) {
  .widget-library__item {
    flex-direction: column;
    align-items: flex-start;
  }
}

@media (pointer: coarse) {
  .widget-library__category,
  .widget-library__status-filter,
  .widget-library__segment-button,
  .widget-library__bulk-button {
    min-height: 44px;
    min-width: 44px;
  }
}
</style>
