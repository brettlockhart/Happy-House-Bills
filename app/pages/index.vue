<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useDashboardLayout } from "~/composables/useDashboardLayout";
import { provideDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import DashboardEditToolbar from "~/components/dashboard/DashboardEditToolbar.vue";
import DashboardWidgetGrid from "~/components/dashboard/DashboardWidgetGrid.vue";
import DashboardWidgetLibrary from "~/components/dashboard/DashboardWidgetLibrary.vue";
import DashboardMemberBalancesGate from "~/components/dashboard/DashboardMemberBalancesGate.vue";
import Icon from "~/components/Icon.vue";
import type { DashboardHybridSection } from "~/utils/dashboardLayout";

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
  visibleWidgets,
  view,
  hybridSections,
  editMode,
  isSaving,
  error,
  startEditing,
  cancelEditing,
  toggleWidget,
  reorderWidgets,
  reorderSection,
  moveWidgetToSection,
  moveSection,
  saveLayout,
  resetToDefault,
  setView,
} = useDashboardLayout();

const displayedLayout = computed(() => (editMode.value ? draftLayout.value : visibleWidgets.value));
const memberWidgetsNeeded = computed(() =>
  displayedLayout.value.some(
    (widget) => widget.widgetId === "member-balances" || widget.widgetId === "member-contributions",
  ),
);
const hiddenCount = computed(() => draftLayout.value.filter((widget) => !widget.visible).length);

function sectionLabel(sectionId: DashboardHybridSection): string {
  return sectionId === "grid" ? "Grid cards" : "List cards";
}

function sectionDescription(sectionId: DashboardHybridSection): string {
  return sectionId === "grid"
    ? "Compact overview cards arranged in a grid."
    : "Cards stacked as a single-column list.";
}

function widgetsForSection(sectionId: DashboardHybridSection) {
  return displayedLayout.value.filter((widget) => widget.section === sectionId);
}

const displayedSections = computed(() =>
  hybridSections.value.filter(
    (sectionId) => editMode.value || widgetsForSection(sectionId).length > 0,
  ),
);

const libraryOpen = ref(false);
const editorRef = ref<{ focusEditor: () => void } | null>(null);
const editButtonRef = ref<HTMLButtonElement | null>(null);

watch(editMode, async (isEditing, wasEditing) => {
  if (!isEditing) libraryOpen.value = false;
  await nextTick();
  if (isEditing) {
    editorRef.value?.focusEditor();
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
          @click="startEditing"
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
      @save="saveLayout"
      @cancel="cancelEditing"
      @reset="resetToDefault"
    />

    <DashboardWidgetLibrary
      :is-open="libraryOpen"
      :widgets="draftLayout"
      @toggle="toggleWidget"
      @close="libraryOpen = false"
    />

    <DashboardMemberBalancesGate :enabled="memberWidgetsNeeded">
      <div v-if="view === 'hybrid'" class="dashboard-hybrid">
      <section
        v-for="(sectionId, index) in displayedSections"
        :key="sectionId"
        class="dashboard-hybrid__section"
        :data-hybrid-section="sectionId"
        :aria-labelledby="`dashboard-hybrid-${sectionId}-title`"
      >
        <header class="dashboard-hybrid__header">
          <div class="dashboard-hybrid__heading">
            <h2 :id="`dashboard-hybrid-${sectionId}-title`" class="dashboard-hybrid__title">
              {{ sectionLabel(sectionId) }}
            </h2>
            <p class="dashboard-hybrid__desc">{{ sectionDescription(sectionId) }}</p>
          </div>
          <div v-if="editMode" class="dashboard-hybrid__section-controls">
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="index === 0"
              :aria-label="`Move ${sectionLabel(sectionId)} section up`"
              @click="moveSection(sectionId, -1)"
            >
              Move section up
            </button>
            <button
              type="button"
              class="hhb-btn hhb-btn--secondary hhb-btn--sm"
              :disabled="index === hybridSections.length - 1"
              :aria-label="`Move ${sectionLabel(sectionId)} section down`"
              @click="moveSection(sectionId, 1)"
            >
              Move section down
            </button>
          </div>
        </header>

        <DashboardWidgetGrid
          v-if="widgetsForSection(sectionId).length > 0"
          :widgets="widgetsForSection(sectionId)"
          :layout="sectionId"
          :edit-mode="editMode"
          :show-section-toggle="editMode"
          @reorder="reorderSection(sectionId, $event)"
          @toggle="toggleWidget"
          @section-toggle="moveWidgetToSection($event, sectionId === 'grid' ? 'list' : 'grid')"
        />

        <div
          v-if="editMode && widgetsForSection(sectionId).length === 0"
          class="hhb-empty dashboard-hybrid__empty"
        >
          <p class="hhb-empty__title">No cards in this section</p>
          <p class="hhb-empty__hint">
            Use a card's section button in the other section to move it here.
          </p>
        </div>
      </section>
      </div>

      <DashboardWidgetGrid
        v-else
        :widgets="displayedLayout"
        :layout="view"
        :edit-mode="editMode"
        @reorder="reorderWidgets"
        @toggle="toggleWidget"
      />
    </DashboardMemberBalancesGate>

    <div v-if="visibleWidgets.length === 0 && !editMode" class="hhb-card hhb-card--pad dashboard-empty" role="status">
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

.dashboard-hybrid {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-5);
}

.dashboard-hybrid__section {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.dashboard-hybrid__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-3);
}

.dashboard-hybrid__heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dashboard-hybrid__title {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.dashboard-hybrid__desc {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.dashboard-hybrid__section-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}
</style>
