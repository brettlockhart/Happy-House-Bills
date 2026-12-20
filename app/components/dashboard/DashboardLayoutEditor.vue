<script setup lang="ts">
import { ref } from "vue";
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
  rowSpan: [widgetId: DashboardWidgetId, h: number];
  save: [];
  cancel: [];
  reset: [];
}>();

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetDescription(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).description;
}

function onSpanChange(widgetId: DashboardWidgetId, event: Event) {
  const value = Number((event.target as HTMLSelectElement).value);
  if (value === 1 || value === 2 || value === 3) {
    emit("span", widgetId, value);
  }
}

function onRowSpanChange(widgetId: DashboardWidgetId, event: Event) {
  const value = Number((event.target as HTMLSelectElement).value);
  if (Number.isInteger(value) && value >= 2 && value <= 6) {
    emit("rowSpan", widgetId, value);
  }
}

const editorRoot = ref<HTMLElement | null>(null);

function focusEditor() {
  editorRoot.value?.focus();
}

defineExpose({ focusEditor });
</script>

<template>
  <section
    ref="editorRoot"
    class="hhb-card hhb-card--pad dashboard-editor dashboard-list-editor"
    aria-labelledby="dashboard-editor-title"
    tabindex="-1"
  >
    <div class="dashboard-editor__header">
      <h2 id="dashboard-editor-title" class="dashboard-editor__title">Edit dashboard</h2>
      <p class="dashboard-editor__hint">
        Show, hide, reorder and resize widgets. Width applies to the grid view.
      </p>
    </div>

    <ul class="dashboard-editor__list" role="list">
      <li
        v-for="(widget, index) in props.widgets"
        :key="widget.widgetId"
        class="dashboard-editor__item"
        :class="{ 'is-hidden': !widget.visible }"
        :data-widget-id="widget.widgetId"
      >
        <div class="dashboard-editor__info">
          <p class="dashboard-editor__name">{{ widgetTitle(widget.widgetId) }}</p>
          <p class="dashboard-editor__desc">{{ widgetDescription(widget.widgetId) }}</p>
          <span class="dashboard-editor__status">
            {{ widget.visible ? "Visible" : "Hidden" }}
          </span>
        </div>

        <div class="dashboard-editor__controls">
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
            :disabled="index === props.widgets.length - 1"
            :aria-label="`Move ${widgetTitle(widget.widgetId)} down`"
            @click="emit('move', widget.widgetId, 1)"
          >
            Move down
          </button>

          <label
            :for="`dashboard-span-${widget.widgetId}`"
            class="dashboard-editor__span-label"
          >
            Grid width
          </label>
          <select
            :id="`dashboard-span-${widget.widgetId}`"
            class="dashboard-editor__select"
            :value="widget.span"
            :aria-label="`Width for ${widgetTitle(widget.widgetId)}`"
            @change="onSpanChange(widget.widgetId, $event)"
          >
            <option :value="1">1 column</option>
            <option :value="2">2 columns</option>
            <option :value="3">3 columns</option>
          </select>

          <label
            :for="`dashboard-height-${widget.widgetId}`"
            class="dashboard-editor__span-label"
          >
            Height
          </label>
          <select
            :id="`dashboard-height-${widget.widgetId}`"
            class="dashboard-editor__select"
            :value="widget.h"
            :aria-label="`Height for ${widgetTitle(widget.widgetId)}`"
            @change="onRowSpanChange(widget.widgetId, $event)"
          >
            <option v-for="rows in [2, 3, 4, 5, 6]" :key="rows" :value="rows">
              {{ rows }} rows
            </option>
          </select>
        </div>
      </li>
    </ul>

    <div class="dashboard-editor__actions">
      <button
        type="button"
        class="hhb-btn hhb-btn--primary"
        :disabled="props.saving"
        @click="emit('save')"
      >
        {{ props.saving ? "Saving…" : "Save" }}
      </button>
      <button
        type="button"
        class="hhb-btn hhb-btn--secondary"
        :disabled="props.saving"
        @click="emit('cancel')"
      >
        Cancel
      </button>
      <button
        type="button"
        class="hhb-btn hhb-btn--danger-outline"
        :disabled="props.saving"
        @click="emit('reset')"
      >
        Reset to default
      </button>
    </div>
  </section>
</template>

<style scoped>
.dashboard-editor {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.dashboard-editor:focus {
  outline: none;
}

.dashboard-editor__header {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
}

.dashboard-editor__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
}

.dashboard-editor__hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.dashboard-editor__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.dashboard-editor__item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg);
}

.dashboard-editor__item.is-hidden {
  border-style: dashed;
  background: var(--hhb-color-bg-alt);
}

.dashboard-editor__info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 12rem;
  flex: 1;
}

.dashboard-editor__name {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.dashboard-editor__desc {
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
}

.dashboard-editor__status {
  align-self: flex-start;
  margin-top: var(--hhb-space-1);
  padding: 0.1rem 0.5rem;
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius-full);
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.dashboard-editor__item.is-hidden .dashboard-editor__status {
  border-style: dashed;
  color: var(--hhb-color-text);
}

.dashboard-editor__controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

.dashboard-editor__span-label {
  font-size: var(--hhb-text-xs);
  font-weight: var(--hhb-font-medium);
  color: var(--hhb-color-text-secondary);
}

.dashboard-editor__select {
  min-height: 2.25rem;
  padding: var(--hhb-space-1) var(--hhb-space-2);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-input);
  background: var(--hhb-color-bg-elevated);
  color: var(--hhb-color-text);
  font-size: var(--hhb-text-sm);
}

.dashboard-editor__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-3);
}

@media (max-width: 640px) {
  .dashboard-editor__item {
    padding: var(--hhb-space-3);
  }

  .dashboard-editor__controls {
    width: 100%;
  }
}
</style>
