<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useDashboardLayout } from "~/composables/useDashboardLayout";
import { provideDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import DashboardEditToolbar from "~/components/dashboard/DashboardEditToolbar.vue";
import DashboardHybridBoard from "~/components/dashboard/DashboardHybridBoard.vue";
import DashboardWidgetGrid from "~/components/dashboard/DashboardWidgetGrid.vue";
import DashboardWidgetLibrary from "~/components/dashboard/DashboardWidgetLibrary.vue";
import DashboardWidgetSettingsModal from "~/components/dashboard/DashboardWidgetSettingsModal.vue";
import DashboardMemberBalancesGate from "~/components/dashboard/DashboardMemberBalancesGate.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import Icon from "~/components/Icon.vue";
import type {
  DashboardHybridSection,
  DashboardSettingsWidgetId,
  DashboardWidgetId,
  DashboardWidgetSettingsValue,
} from "~/utils/dashboardLayout";

interface DashboardToast {
  message: string;
  kind: "save" | "reset" | "error";
  action?: "undo";
}

const TOAST_DURATION_MS = 5000;

provideDashboardWidgetData();

const orgDetails = useConvexQuery(api.functions.orgs.getOrgDetails, () => ({
  bypass: import.meta.dev,
}));

const householdName = computed(() => {
  const details = orgDetails.data.value as { name?: string } | null;
  return details?.name || "TallyDuo";
});

const {
  draftLayout,
  widgetSettings,
  visibleWidgets,
  view,
  hybridSections,
  editMode,
  isSaving,
  error,
  startEditing,
  cancelEditing,
  toggleWidget,
  setWidgetsVisibility,
  reorderWidgets,
  reorderSection,
  moveWidgetToSection,
  moveWidgetToSectionAt,
  setWidgetSetting,
  moveSection,
  saveLayout,
  resetToDefault,
  undoLastAction,
  clearUndo,
  setView,
} = useDashboardLayout();

const displayedLayout = computed(() => (editMode.value ? draftLayout.value : visibleWidgets.value));
const memberWidgetsNeeded = computed(() =>
  displayedLayout.value.some(
    (widget) => widget.widgetId === "member-balances" || widget.widgetId === "member-contributions",
  ),
);
const hiddenCount = computed(() => draftLayout.value.filter((widget) => !widget.visible).length);
const gridLayout = computed<"grid" | "list">(() => (view.value === "list" ? "list" : "grid"));

function widgetsForSection(sectionId: DashboardHybridSection) {
  return displayedLayout.value.filter((widget) => widget.section === sectionId);
}

const displayedSections = computed(() =>
  hybridSections.value.filter(
    (sectionId) => editMode.value || widgetsForSection(sectionId).length > 0,
  ),
);

const libraryOpen = ref(false);
const settingsWidgetId = ref<DashboardSettingsWidgetId | null>(null);
const editorRef = ref<{ focusEditor: () => void } | null>(null);
const editButtonRef = ref<HTMLButtonElement | null>(null);
const announcement = ref("");
let announcementToken = 0;
const toast = ref<DashboardToast | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function announce(message: string) {
  const token = ++announcementToken;
  if (announcement.value === message) {
    announcement.value = "";
    nextTick(() => {
      if (token === announcementToken) {
        announcement.value = message;
      }
    });
    return;
  }
  announcement.value = message;
}

function handleStartEditing() {
  dismissToast(true);
  startEditing();
}

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function sectionTitle(sectionId: DashboardHybridSection): string {
  return sectionId === "grid" ? "Grid" : "List";
}

function clearToastTimer() {
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
}

function dismissToast(alsoClearUndo = false) {
  clearToastTimer();
  toast.value = null;
  if (alsoClearUndo) clearUndo();
}

function showToast(nextToast: DashboardToast) {
  clearToastTimer();
  toast.value = nextToast;
  toastTimer = setTimeout(() => {
    toast.value = null;
    toastTimer = null;
    clearUndo();
  }, TOAST_DURATION_MS);
}

function handleToggleWidget(widgetId: DashboardWidgetId) {
  const wasVisible =
    draftLayout.value.find((widget) => widget.widgetId === widgetId)?.visible ?? false;
  toggleWidget(widgetId);
  announce(`${widgetTitle(widgetId)} ${wasVisible ? "hidden" : "shown"}.`);
}

function handleSetVisibility(widgetIds: DashboardWidgetId[], visible: boolean) {
  setWidgetsVisibility(widgetIds, visible);
  if (widgetIds.length === 0) return;
  const noun = widgetIds.length === 1 ? "widget" : "widgets";
  announce(`${widgetIds.length} ${noun} ${visible ? "shown" : "hidden"}.`);
}

function handleSectionToggle(widgetId: DashboardWidgetId, section: DashboardHybridSection) {
  moveWidgetToSection(widgetId, section);
  announce(`${widgetTitle(widgetId)} moved to ${sectionTitle(section)} section.`);
}

function handleMoveWidget(
  widgetId: DashboardWidgetId,
  section: DashboardHybridSection,
  index: number,
) {
  const originalSection = draftLayout.value.find(
    (widget) => widget.widgetId === widgetId,
  )?.section;
  moveWidgetToSectionAt(widgetId, section, index);
  if (originalSection !== section) {
    announce(`${widgetTitle(widgetId)} moved to ${sectionTitle(section)} section.`);
  } else if (originalSection) {
    announce(`${widgetTitle(widgetId)} reordered.`);
  }
}

function openWidgetSettings(widgetId: DashboardWidgetId) {
  if (!editMode.value) return;
  if (widgetId !== "budget-goal" && widgetId !== "top-categories") return;
  settingsWidgetId.value = widgetId;
}

function closeWidgetSettings() {
  settingsWidgetId.value = null;
}

function applyWidgetSettings(
  widgetId: DashboardSettingsWidgetId,
  value: DashboardWidgetSettingsValue,
) {
  setWidgetSetting(widgetId, value);
  settingsWidgetId.value = null;
  announce(`${widgetTitle(widgetId)} settings updated.`);
}

async function handleSave() {
  if (isSaving.value) return;
  const saved = await saveLayout();
  if (!saved) {
    announce("Dashboard could not be saved.");
    return;
  }
  showToast({ message: "Dashboard saved", kind: "save", action: "undo" });
  announce("Dashboard saved.");
}

async function handleReset() {
  if (isSaving.value) return;
  const reset = await resetToDefault();
  if (!reset) {
    announce("Dashboard could not be reset to default.");
    return;
  }
  showToast({ message: "Dashboard reset to default", kind: "reset", action: "undo" });
  announce("Dashboard reset to default.");
}

async function handleUndo() {
  if (!toast.value || toast.value.action !== "undo" || isSaving.value) return;
  const undone = await undoLastAction();
  if (!undone) {
    showToast({ message: "Unable to undo change", kind: "error" });
    announce("Unable to undo change.");
    return;
  }
  dismissToast();
  announce("Change undone.");
}

watch(editMode, async (isEditing, wasEditing) => {
  if (!isEditing) {
    libraryOpen.value = false;
    settingsWidgetId.value = null;
  }
  await nextTick();
  if (isEditing) {
    editorRef.value?.focusEditor();
  } else if (wasEditing) {
    editButtonRef.value?.focus();
  }
});

watch(
  () => view.value,
  () => {
    libraryOpen.value = false;
    settingsWidgetId.value = null;
  },
);

onBeforeUnmount(() => {
  dismissToast(true);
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
          <button
            type="button"
            class="dashboard-view-toggle__button"
            :class="{ 'is-active': view === 'hybrid' }"
            :aria-pressed="view === 'hybrid'"
            :disabled="isSaving"
            @click="setView('hybrid')"
          >
            <Icon name="layout-hybrid" :size="14" />
            Hybrid
          </button>
        </div>
        <button
          v-if="!editMode"
          ref="editButtonRef"
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          @click="handleStartEditing"
        >
          <Icon name="sliders" :size="14" />
          Edit dashboard
        </button>
      </div>
    </header>

    <p v-if="error" class="dashboard-error" role="alert">{{ error }}</p>

    <DashboardEditToolbar
      v-if="editMode"
      ref="editorRef"
      :saving="isSaving"
      :hidden-count="hiddenCount"
      @open-library="libraryOpen = true"
      @save="handleSave"
      @cancel="cancelEditing"
      @reset="handleReset"
    />

    <DashboardWidgetLibrary
      :is-open="libraryOpen"
      :widgets="draftLayout"
      :view="view"
      :announcement="announcement"
      @toggle="handleToggleWidget"
      @section-toggle="handleSectionToggle"
      @set-visibility="handleSetVisibility"
      @close="libraryOpen = false"
    />

    <DashboardWidgetSettingsModal
      v-if="settingsWidgetId !== null"
      :is-open="true"
      :widget-id="settingsWidgetId"
      :settings="widgetSettings"
      @close="closeWidgetSettings"
      @apply="applyWidgetSettings"
    />

    <DashboardMemberBalancesGate :enabled="memberWidgetsNeeded">
      <DashboardHybridBoard
        v-if="view === 'hybrid'"
        :sections="displayedSections"
        :widgets="displayedLayout"
        :edit-mode="editMode"
        :widget-settings="widgetSettings"
        @reorder-section="reorderSection"
        @toggle="handleToggleWidget"
        @section-toggle="handleSectionToggle"
        @move-section="moveSection"
        @settings="openWidgetSettings"
        @move-widget="handleMoveWidget"
      />

      <DashboardWidgetGrid
        v-else
        :widgets="displayedLayout"
        :layout="gridLayout"
        :edit-mode="editMode"
        :widget-settings="widgetSettings"
        @reorder="reorderWidgets"
        @toggle="handleToggleWidget"
        @settings="openWidgetSettings"
      />
    </DashboardMemberBalancesGate>

    <div v-if="visibleWidgets.length === 0 && !editMode" class="hhb-card hhb-card--pad dashboard-empty" role="status">
      <h2 class="dashboard-empty__title">No widgets are visible</h2>
      <p class="dashboard-empty__text">
        Choose Edit dashboard to turn widgets back on.
      </p>
    </div>

    <div
      v-if="toast"
      class="dashboard-toast"
      :class="`dashboard-toast--${toast.kind}`"
      data-dashboard-toast
    >
      <Icon :name="toast.kind === 'error' ? 'alert-triangle' : 'check'" :size="18" />
      <span class="dashboard-toast__message">{{ toast.message }}</span>
      <button
        v-if="toast.action === 'undo'"
        type="button"
        class="dashboard-toast__action"
        :disabled="isSaving"
        data-dashboard-toast-undo
        @click="handleUndo"
      >
        Undo
      </button>
    </div>

    <div
      v-if="!libraryOpen"
      class="sr-only dashboard-live-region"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-dashboard-live-region
    >
      {{ announcement }}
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

.dashboard-toast {
  position: fixed;
  right: var(--hhb-space-4);
  bottom: var(--hhb-space-4);
  z-index: var(--hhb-z-toast, 80);
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  max-width: min(24rem, calc(100vw - 2rem));
  padding: var(--hhb-space-3) var(--hhb-space-4);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  background: var(--hhb-color-bg-elevated, var(--hhb-color-bg));
  color: var(--hhb-color-text);
  box-shadow: var(--hhb-shadow-md, 0 8px 24px rgb(0 0 0 / 12%));
  font-size: var(--hhb-text-sm);
}

.dashboard-toast--error {
  border-color: var(--hhb-color-error);
}

.dashboard-toast__message {
  flex: 1;
  font-weight: var(--hhb-font-medium);
}

.dashboard-toast__action {
  min-height: 2rem;
  padding: var(--hhb-space-1) var(--hhb-space-3);
  border: 1px solid var(--hhb-color-primary);
  border-radius: var(--hhb-radius-sm);
  background: var(--hhb-color-primary-subtle);
  color: var(--hhb-color-primary-dark);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  cursor: pointer;
}

.dashboard-toast__action:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

@media (pointer: coarse) {
  .dashboard-view-toggle__button,
  .dashboard-toast__action {
    min-height: 44px;
    min-width: 44px;
  }
}
</style>
