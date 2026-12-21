<script setup lang="ts">
import { computed, ref } from "vue";
import DashboardHybridBoard from "~/components/dashboard/DashboardHybridBoard.vue";
import DashboardWidgetGrid from "~/components/dashboard/DashboardWidgetGrid.vue";
import DashboardWidgetLibrary from "~/components/dashboard/DashboardWidgetLibrary.vue";
import DashboardWidgetSettingsModal from "~/components/dashboard/DashboardWidgetSettingsModal.vue";
import {
  createDefaultLayout,
  moveDashboardWidgetToSection,
  reorderSectionWidgets,
  reorderWidgets,
  setDashboardWidgetSection,
  setDashboardWidgetSetting,
  setDashboardWidgetsVisibility,
  toggleDashboardWidgetVisibility,
  type DashboardHybridSection,
  type DashboardSettingsWidgetId,
  type DashboardView,
  type DashboardWidgetId,
  type DashboardWidgetSettings,
  type DashboardWidgetSettingsValue,
} from "~/utils/dashboardLayout";

const params = new URLSearchParams(window.location.search);
const requestedView = params.get("view");
const view = ref<DashboardView>(
  requestedView === "hybrid" || requestedView === "list" ? requestedView : "grid",
);
const emptyList = params.get("emptyList") === "1";
const layout = ref(
  createDefaultLayout().map((widget) =>
    emptyList && widget.section === "list" ? { ...widget, section: "grid" as const } : widget,
  ),
);
const editMode = ref(false);
const libraryOpen = ref(false);
const settingsWidgetId = ref<DashboardSettingsWidgetId | null>(null);
const widgetSettings = ref<DashboardWidgetSettings>({});

const displayedLayout = computed(() =>
  editMode.value ? layout.value : layout.value.filter((widget) => widget.visible),
);

function handleToggle(widgetId: DashboardWidgetId) {
  layout.value = toggleDashboardWidgetVisibility(layout.value, widgetId);
}

function handleSetVisibility(widgetIds: DashboardWidgetId[], visible: boolean) {
  layout.value = setDashboardWidgetsVisibility(layout.value, widgetIds, visible);
}

function handleReorder(orderedIds: DashboardWidgetId[]) {
  layout.value = reorderWidgets(layout.value, orderedIds);
}

function handleReorderSection(section: DashboardHybridSection, orderedIds: DashboardWidgetId[]) {
  layout.value = reorderSectionWidgets(layout.value, section, orderedIds);
}

function handleSectionToggle(widgetId: DashboardWidgetId, section: DashboardHybridSection) {
  layout.value = setDashboardWidgetSection(layout.value, widgetId, section);
}

function handleMoveWidget(
  widgetId: DashboardWidgetId,
  section: DashboardHybridSection,
  index: number,
) {
  layout.value = moveDashboardWidgetToSection(layout.value, widgetId, section, index);
}

function openSettings(widgetId: DashboardWidgetId) {
  if (widgetId === "budget-goal" || widgetId === "top-categories") {
    settingsWidgetId.value = widgetId;
  }
}

function applySettings(widgetId: DashboardSettingsWidgetId, value: DashboardWidgetSettingsValue) {
  widgetSettings.value = setDashboardWidgetSetting(widgetSettings.value, widgetId, value);
  settingsWidgetId.value = null;
}
</script>

<template>
  <main class="hhb-page dashboard-harness">
    <header class="dashboard-harness__header">
      <h1>HearthGrid harness</h1>
      <div class="dashboard-harness__actions">
        <button
          v-if="!editMode"
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          data-harness-edit
          @click="editMode = true"
        >
          Edit dashboard
        </button>
        <button
          v-if="editMode"
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          data-harness-library
          @click="libraryOpen = true"
        >
          Widget library
        </button>
        <button
          v-if="editMode"
          type="button"
          class="hhb-btn hhb-btn--primary hhb-btn--sm"
          data-harness-save
          @click="editMode = false"
        >
          Save
        </button>
      </div>
    </header>

    <DashboardHybridBoard
      v-if="view === 'hybrid'"
      :sections="['grid', 'list']"
      :widgets="displayedLayout"
      :edit-mode="editMode"
      :widget-settings="widgetSettings"
      @reorder-section="handleReorderSection"
      @toggle="handleToggle"
      @section-toggle="handleSectionToggle"
      @move-section="() => undefined"
      @settings="openSettings"
      @move-widget="handleMoveWidget"
    />

    <DashboardWidgetGrid
      v-else
      :widgets="displayedLayout"
      :layout="view === 'list' ? 'list' : 'grid'"
      :edit-mode="editMode"
      :widget-settings="widgetSettings"
      @reorder="handleReorder"
      @toggle="handleToggle"
      @settings="openSettings"
    />

    <DashboardWidgetLibrary
      :is-open="libraryOpen"
      :widgets="layout"
      :view="view"
      @toggle="handleToggle"
      @section-toggle="handleSectionToggle"
      @set-visibility="handleSetVisibility"
      @close="libraryOpen = false"
    />

    <DashboardWidgetSettingsModal
      v-if="settingsWidgetId !== null"
      :is-open="true"
      :widget-id="settingsWidgetId"
      :settings="widgetSettings"
      @close="settingsWidgetId = null"
      @apply="applySettings"
    />
  </main>
</template>

<style scoped>
.dashboard-harness {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.dashboard-harness__header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.dashboard-harness__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
