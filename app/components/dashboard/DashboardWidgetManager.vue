<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import Icon from "~/components/Icon.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import type { DashboardWidgetId, DashboardWidgetLayout } from "~/utils/dashboardLayout";

const props = withDefaults(defineProps<{
  widgets: DashboardWidgetLayout[];
  saving?: boolean;
}>(), {
  saving: false,
});

const emit = defineEmits<{
  toggle: [widgetId: DashboardWidgetId];
  move: [widgetId: DashboardWidgetId, direction: -1 | 1];
  save: [];
  cancel: [];
  reset: [];
}>();

const editorRoot = ref<HTMLElement | null>(null);
const visibleTabRef = ref<HTMLButtonElement | null>(null);
const hiddenTabRef = ref<HTMLButtonElement | null>(null);
const activeTab = ref<"visible" | "hidden">("visible");

function focusEditor() {
  editorRoot.value?.focus();
}

defineExpose({ focusEditor });

const visibleWidgets = computed(() => props.widgets.filter((widget) => widget.visible));
const hiddenWidgets = computed(() => props.widgets.filter((widget) => !widget.visible));
const activeWidgets = computed(() =>
  activeTab.value === "visible" ? visibleWidgets.value : hiddenWidgets.value,
);

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetDescription(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).description;
}

function selectTab(tab: "visible" | "hidden") {
  activeTab.value = tab;
}

async function onTabKeydown(event: KeyboardEvent, tab: "visible" | "hidden") {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const next = tab === "visible" ? "hidden" : "visible";
  activeTab.value = next;
  await nextTick();
  if (next === "visible") visibleTabRef.value?.focus();
  else hiddenTabRef.value?.focus();
}

function tabId(tab: "visible" | "hidden") {
  return `dashboard-manager-tab-${tab}`;
}

function panelId(tab: "visible" | "hidden") {
  return `dashboard-manager-panel-${tab}`;
}
</script>

<template>
  <section
    ref="editorRoot"
    class="hhb-card hhb-card--pad dashboard-manager"
    aria-labelledby="dashboard-manager-title"
    tabindex="-1"
  >
    <div class="dashboard-manager__header">
      <div class="dashboard-manager__heading">
        <h2 id="dashboard-manager-title" class="dashboard-manager__title">Edit dashboard</h2>
        <p class="dashboard-manager__hint">
          Reorder cards by dragging them in grid view or using the move buttons, and manage visibility from the tabs.
        </p>
      </div>
      <div class="dashboard-manager__actions">
        <button
          type="button"
          class="hhb-btn hhb-btn--primary hhb-btn--sm"
          :disabled="props.saving"
          @click="emit('save')"
        >
          {{ props.saving ? "Saving…" : "Save" }}
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          :disabled="props.saving"
          @click="emit('cancel')"
        >
          Cancel
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--danger-outline hhb-btn--sm"
          :disabled="props.saving"
          @click="emit('reset')"
        >
          Reset to default
        </button>
      </div>
    </div>

    <div class="dashboard-manager__tabs" role="tablist" aria-label="Widget visibility">
      <button
        :id="tabId('visible')"
        ref="visibleTabRef"
        type="button"
        role="tab"
        class="dashboard-manager__tab"
        :class="{ 'is-active': activeTab === 'visible' }"
        :aria-selected="activeTab === 'visible'"
        :aria-controls="panelId('visible')"
        :tabindex="activeTab === 'visible' ? 0 : -1"
        @click="selectTab('visible')"
        @keydown="onTabKeydown($event, 'visible')"
      >
        Shown
        <span class="dashboard-manager__count">{{ visibleWidgets.length }}</span>
      </button>
      <button
        :id="tabId('hidden')"
        ref="hiddenTabRef"
        type="button"
        role="tab"
        class="dashboard-manager__tab"
        :class="{ 'is-active': activeTab === 'hidden' }"
        :aria-selected="activeTab === 'hidden'"
        :aria-controls="panelId('hidden')"
        :tabindex="activeTab === 'hidden' ? 0 : -1"
        @click="selectTab('hidden')"
        @keydown="onTabKeydown($event, 'hidden')"
      >
        Hidden
        <span class="dashboard-manager__count">{{ hiddenWidgets.length }}</span>
      </button>
    </div>

    <div
      :id="panelId(activeTab)"
      role="tabpanel"
      :aria-labelledby="tabId(activeTab)"
      class="dashboard-manager__panel"
    >
      <p v-if="activeWidgets.length === 0" class="dashboard-manager__empty">
        {{
          activeTab === "visible"
            ? "No widgets are shown. Switch to Hidden to add widgets back."
            : "All widgets are shown on the dashboard."
        }}
      </p>
      <ul v-else class="dashboard-manager__list" role="list">
        <li
          v-for="(widget, index) in activeWidgets"
          :key="widget.widgetId"
          class="dashboard-manager__item"
          :data-widget-id="widget.widgetId"
        >
          <div class="dashboard-manager__info">
            <p class="dashboard-manager__name">{{ widgetTitle(widget.widgetId) }}</p>
            <p class="dashboard-manager__desc">{{ widgetDescription(widget.widgetId) }}</p>
          </div>
          <div class="dashboard-manager__controls">
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :aria-label="`${widget.visible ? 'Hide' : 'Show'} ${widgetTitle(widget.widgetId)}`"
              @click="emit('toggle', widget.widgetId)"
            >
              <Icon :name="widget.visible ? 'eye-off' : 'eye'" :size="14" />
              {{ widget.visible ? "Hide" : "Show" }}
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="index === 0"
              :aria-label="`Move ${widgetTitle(widget.widgetId)} up`"
              @click="emit('move', widget.widgetId, -1)"
            >
              Move up
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="index === activeWidgets.length - 1"
              :aria-label="`Move ${widgetTitle(widget.widgetId)} down`"
              @click="emit('move', widget.widgetId, 1)"
            >
              Move down
            </button>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.dashboard-manager {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.dashboard-manager:focus {
  outline: none;
}

.dashboard-manager__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-3);
}

.dashboard-manager__heading {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  min-width: 14rem;
  flex: 1;
}

.dashboard-manager__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
}

.dashboard-manager__hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.dashboard-manager__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

.dashboard-manager__tabs {
  display: inline-flex;
  align-self: flex-start;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-btn);
  background: var(--hhb-color-bg-elevated);
}

.dashboard-manager__tab {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-2);
  min-height: 2.25rem;
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border: 1px solid transparent;
  border-radius: calc(var(--hhb-radius-btn) - 2px);
  background: transparent;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  cursor: pointer;
}

.dashboard-manager__tab:hover {
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg-alt);
}

.dashboard-manager__tab.is-active {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
}

.dashboard-manager__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 1.5rem;
  height: 1.5rem;
  padding: 0 0.35rem;
  border-radius: var(--hhb-radius-full);
  background: var(--hhb-color-bg-alt);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
}

.dashboard-manager__panel {
  display: flex;
  flex-direction: column;
}

.dashboard-manager__empty {
  padding: var(--hhb-space-3);
  border: 1px dashed var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
}

.dashboard-manager__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.dashboard-manager__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-2) var(--hhb-space-3);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
}

.dashboard-manager__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 12rem;
  flex: 1;
}

.dashboard-manager__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.dashboard-manager__desc {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.dashboard-manager__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

@media (max-width: 640px) {
  .dashboard-manager__item {
    padding: var(--hhb-space-2);
  }

  .dashboard-manager__controls {
    width: 100%;
  }
}
</style>
