<script setup lang="ts">
import { computed, ref, watch } from "vue";
import Modal from "~/components/Modal.vue";
import Icon from "~/components/Icon.vue";
import {
  DASHBOARD_WIDGET_CATEGORIES,
  DASHBOARD_WIDGET_REGISTRY,
  getDashboardWidgetCategory,
  type DashboardWidgetCategory,
} from "~/components/dashboard/registry";
import type { DashboardWidgetId, DashboardWidgetLayout } from "~/utils/dashboardLayout";

const props = defineProps<{
  isOpen: boolean;
  widgets: DashboardWidgetLayout[];
}>();

const emit = defineEmits<{
  close: [];
  toggle: [widgetId: DashboardWidgetId];
}>();

const searchQuery = ref("");
const activeCategory = ref<DashboardWidgetCategory | "all">("all");

watch(
  () => props.isOpen,
  (isOpen) => {
    if (!isOpen) {
      searchQuery.value = "";
      activeCategory.value = "all";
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

const filteredWidgets = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  return DASHBOARD_WIDGET_REGISTRY.filter((definition) => {
    if (activeCategory.value !== "all" && definition.category !== activeCategory.value) {
      return false;
    }
    if (!query) return true;
    const category = getDashboardWidgetCategory(definition.category);
    return [definition.title, definition.description, category.label]
      .some((value) => value.toLowerCase().includes(query));
  });
});

function selectCategory(category: DashboardWidgetCategory | "all") {
  activeCategory.value = category;
}

function isVisible(widgetId: DashboardWidgetId): boolean {
  return visibilityById.value.get(widgetId) ?? false;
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
      <p class="widget-library__intro">
        Browse all available widgets by category, search by name, and choose what appears on your dashboard.
      </p>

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
          :title="category.description"
          @click="selectCategory(category.id)"
        >
          {{ category.label }}
          <span class="widget-library__count">{{ categoryCount(category.id) }}</span>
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
              <p class="widget-library__name">{{ definition.title }}</p>
              <span class="widget-library__badge">{{ categoryLabel(definition.category) }}</span>
            </div>
            <p class="widget-library__desc">{{ definition.description }}</p>
            <span class="widget-library__status">
              {{ isVisible(definition.id) ? "Shown" : "Hidden" }}
            </span>
          </div>
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :aria-label="`${isVisible(definition.id) ? 'Hide' : 'Show'} ${definition.title}`"
            @click="emit('toggle', definition.id)"
          >
            <Icon :name="isVisible(definition.id) ? 'eye-off' : 'eye'" :size="14" />
            {{ isVisible(definition.id) ? "Hide" : "Show" }}
          </button>
        </li>
      </ul>

      <div v-else class="widget-library__empty">
        <p class="widget-library__empty-title">No widgets match your search</p>
        <p>Try a different search term or category.</p>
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

.widget-library__categories {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.widget-library__category {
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

.widget-library__category:hover {
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg-alt);
}

.widget-library__category.is-active {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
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

.widget-library__status {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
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
</style>
