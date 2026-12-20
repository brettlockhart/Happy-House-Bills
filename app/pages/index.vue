<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useDashboardLayout } from "~/composables/useDashboardLayout";
import { provideDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import DashboardGridEditorPanel from "~/components/dashboard/DashboardGridEditorPanel.vue";
import DashboardLayoutEditor from "~/components/dashboard/DashboardLayoutEditor.vue";
import DashboardWidgetGrid from "~/components/dashboard/DashboardWidgetGrid.vue";
import DashboardWidgetList from "~/components/dashboard/DashboardWidgetList.vue";
import Icon from "~/components/Icon.vue";

provideDashboardWidgetData();

const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({
  bypass: import.meta.dev,
}));

const householdName = computed(() => {
  const details = orgDetails.data.value as { name?: string } | null;
  return details?.name || "TallyDuo";
});

const {
  visibleWidgets,
  draftLayout,
  view,
  editMode,
  isSaving,
  error,
  startEditing,
  cancelEditing,
  toggleWidget,
  moveWidget,
  applyGridLayout,
  setWidgetSpan,
  setWidgetRowSpan,
  saveLayout,
  resetToDefault,
  setView,
} = useDashboardLayout();

const editorRef = ref<{ focusEditor: () => void } | null>(null);
const editButtonRef = ref<HTMLButtonElement | null>(null);
const hiddenWidgets = computed(() => draftLayout.value.filter((widget) => !widget.visible));

watch([editMode, view], async (values, previousValues) => {
  const [isEditing, currentView] = values;
  const wasEditing = previousValues?.[0] ?? false;
  const previousView = previousValues?.[1];
  await nextTick();
  if (isEditing) {
    if (!wasEditing || currentView !== previousView) {
      editorRef.value?.focusEditor();
    }
  } else if (wasEditing) {
    editButtonRef.value?.focus();
  }
});
</script>

<template>
  <div class="hhb-page dashboard">
    <header class="hhb-page-header">
      <div class="hhb-page-header__nav">
        <h1>{{ householdName }}</h1>
      </div>
      <div class="dashboard-header__actions">
        <div class="dashboard-view-toggle" role="group" aria-label="Dashboard view">
          <button
            type="button"
            class="dashboard-view-toggle__button"
            :class="{ 'is-active': view === 'grid' }"
            :aria-pressed="view === 'grid'"
            :disabled="isSaving"
            @click="setView('grid')"
          >
            <Icon name="layout-grid" :size="14" />
            Grid
          </button>
          <button
            type="button"
            class="dashboard-view-toggle__button"
            :class="{ 'is-active': view === 'list' }"
            :aria-pressed="view === 'list'"
            :disabled="isSaving"
            @click="setView('list')"
          >
            <Icon name="list" :size="14" />
            List
          </button>
        </div>
        <button
          v-if="!editMode"
          ref="editButtonRef"
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          @click="startEditing"
        >
          <Icon name="sliders" :size="14" />
          Edit dashboard
        </button>
      </div>
    </header>

    <p v-if="error" class="dashboard-error" role="alert">{{ error }}</p>

    <DashboardGridEditorPanel
      v-if="editMode && view === 'grid'"
      ref="editorRef"
      :saving="isSaving"
      @save="saveLayout"
      @cancel="cancelEditing"
      @reset="resetToDefault"
    />

    <DashboardLayoutEditor
      v-else-if="editMode && view === 'list'"
      ref="editorRef"
      :widgets="draftLayout"
      :saving="isSaving"
      @toggle="toggleWidget"
      @move="moveWidget"
      @span="setWidgetSpan"
      @row-span="setWidgetRowSpan"
      @save="saveLayout"
      @cancel="cancelEditing"
      @reset="resetToDefault"
    />

    <DashboardWidgetGrid
      v-if="view === 'grid'"
      :widgets="visibleWidgets"
      :hidden-widgets="hiddenWidgets"
      :edit-mode="editMode"
      @apply-layout="applyGridLayout"
    />
    <DashboardWidgetList v-else :widgets="visibleWidgets" />

    <div v-if="visibleWidgets.length === 0" class="hhb-card hhb-card--pad dashboard-empty" role="status">
      <h2 class="dashboard-empty__title">No widgets are visible</h2>
      <p class="dashboard-empty__text">
        Choose Edit dashboard to turn widgets back on.
      </p>
    </div>
  </div>
</template>

<style scoped>
.dashboard {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-5);
}

.dashboard-header__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}

.dashboard-view-toggle {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-btn);
  background: var(--hhb-color-bg-elevated);
}

.dashboard-view-toggle__button {
  display: inline-flex;
  align-items: center;
  gap: var(--hhb-space-1);
  min-height: 2rem;
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border: 1px solid transparent;
  border-radius: calc(var(--hhb-radius-btn) - 2px);
  background: transparent;
  color: var(--hhb-color-text-secondary);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  cursor: pointer;
}

.dashboard-view-toggle__button:hover:not(:disabled) {
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg-alt);
}

.dashboard-view-toggle__button.is-active {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
}

.dashboard-view-toggle__button:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
</style>
