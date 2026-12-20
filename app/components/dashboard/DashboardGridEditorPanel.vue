<script setup lang="ts">
import { computed, ref } from "vue";
import Icon from "~/components/Icon.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import type {
  DashboardWidgetId,
  DashboardWidgetLayout,
  DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

const props = withDefaults(defineProps<{
  widgets: DashboardWidgetLayout[];
  saving?: boolean;
}>(), {
  saving: false,
});

const emit = defineEmits<{
  toggle: [widgetId: DashboardWidgetId];
  move: [widgetId: DashboardWidgetId, direction: -1 | 1];
  span: [widgetId: DashboardWidgetId, span: DashboardWidgetSpan];
  save: [];
  cancel: [];
  reset: [];
}>();

const editorRoot = ref<HTMLElement | null>(null);

function focusEditor() {
  editorRoot.value?.focus();
}

defineExpose({ focusEditor });

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

const hiddenWidgets = computed(() =>
  props.widgets
    .map((widget, index) => ({ widget, index }))
    .filter(({ widget }) => !widget.visible),
);

function onSpanChange(widgetId: DashboardWidgetId, event: Event) {
  const value = Number((event.target as HTMLSelectElement).value);
  if (value === 1 || value === 2 || value === 3) {
    emit("span", widgetId, value);
  }
}
</script>

<template>
  <section
    ref="editorRoot"
    class="hhb-card hhb-card--pad dashboard-grid-editor"
    aria-labelledby="dashboard-grid-editor-title"
    tabindex="-1"
  >
    <div class="dashboard-grid-editor__header">
      <div class="dashboard-grid-editor__heading">
        <h2 id="dashboard-grid-editor-title" class="dashboard-grid-editor__title">
          Edit grid dashboard
        </h2>
        <p class="dashboard-grid-editor__hint">
          Drag cards by the left grip to reorder and resize from the side handles. Use the controls under each card for visibility, order and width.
        </p>
      </div>
      <div class="dashboard-grid-editor__actions">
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

    <div
      v-if="hiddenWidgets.length > 0"
      class="dashboard-grid-editor__hidden"
      role="group"
      aria-label="Hidden widgets"
    >
      <p class="dashboard-grid-editor__hidden-title">Hidden widgets</p>
      <ul class="dashboard-grid-editor__list" role="list">
        <li
          v-for="{ widget, index } in hiddenWidgets"
          :key="widget.widgetId"
          class="dashboard-grid-editor__item"
          :data-widget-id="widget.widgetId"
        >
          <span class="dashboard-grid-editor__name">{{ widgetTitle(widget.widgetId) }}</span>
          <span class="dashboard-grid-editor__status">Hidden</span>
          <div class="dashboard-grid-editor__controls">
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :aria-label="`Show ${widgetTitle(widget.widgetId)}`"
              @click="emit('toggle', widget.widgetId)"
            >
              <Icon name="eye" :size="14" />
              Show
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="index === 0"
              :aria-label="`Move ${widgetTitle(widget.widgetId)} up`"
              @click="emit('move', widget.widgetId, -1)"
            >
              <Icon name="arrow-up" :size="14" />
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="index === props.widgets.length - 1"
              :aria-label="`Move ${widgetTitle(widget.widgetId)} down`"
              @click="emit('move', widget.widgetId, 1)"
            >
              <Icon name="arrow-down" :size="14" />
            </button>
            <label
              :for="`dashboard-span-${widget.widgetId}`"
              class="dashboard-grid-editor__width-label"
            >
              Width
            </label>
            <select
              :id="`dashboard-span-${widget.widgetId}`"
              class="dashboard-grid-editor__select"
              :value="widget.span"
              :aria-label="`Width for ${widgetTitle(widget.widgetId)}`"
              @change="onSpanChange(widget.widgetId, $event)"
            >
              <option :value="1">1 column</option>
              <option :value="2">2 columns</option>
              <option :value="3">3 columns</option>
            </select>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.dashboard-grid-editor {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.dashboard-grid-editor:focus {
  outline: none;
}

.dashboard-grid-editor__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-3);
}

.dashboard-grid-editor__heading {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  min-width: 14rem;
  flex: 1;
}

.dashboard-grid-editor__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
}

.dashboard-grid-editor__hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.dashboard-grid-editor__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

.dashboard-grid-editor__hidden {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  padding-top: var(--hhb-space-3);
  border-top: 1px dashed var(--hhb-color-border-strong);
}

.dashboard-grid-editor__hidden-title {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-semibold);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--hhb-color-text-secondary);
}

.dashboard-grid-editor__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.dashboard-grid-editor__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: 1px dashed var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-alt);
}

.dashboard-grid-editor__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.dashboard-grid-editor__status {
  padding: 0.1rem 0.5rem;
  border: 1px dashed var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text);
}

.dashboard-grid-editor__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
  margin-left: auto;
}

.dashboard-grid-editor__width-label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.dashboard-grid-editor__select {
  min-height: 2rem;
  padding: var(--hhb-space-1) var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-input);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-xs);
}
</style>
