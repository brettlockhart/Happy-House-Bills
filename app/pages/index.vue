<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import { useDashboardLayout } from "~/composables/useDashboardLayout";
import { provideDashboardWidgetData } from "~/composables/useDashboardWidgetData";
import DashboardLayoutEditor from "~/components/dashboard/DashboardLayoutEditor.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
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
  editMode,
  isSaving,
  error,
  startEditing,
  cancelEditing,
  toggleWidget,
  moveWidget,
  setWidgetSpan,
  saveLayout,
  resetToDefault,
} = useDashboardLayout();

const editorRef = ref<{ focusEditor: () => void } | null>(null);
const editButtonRef = ref<HTMLButtonElement | null>(null);

watch(editMode, async (isEditing, wasEditing) => {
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

    <DashboardLayoutEditor
      v-if="editMode"
      ref="editorRef"
      :widgets="draftLayout"
      :saving="isSaving"
      @toggle="toggleWidget"
      @move="moveWidget"
      @span="setWidgetSpan"
      @save="saveLayout"
      @cancel="cancelEditing"
      @reset="resetToDefault"
    />

    <section class="dashboard-grid" aria-label="Household summary">
      <div
        v-for="widget in visibleWidgets"
        :key="widget.widgetId"
        class="dashboard-widget"
        :class="`dashboard-widget--span-${widget.span}`"
        :style="{ '--widget-span': widget.span }"
        :data-widget-id="widget.widgetId"
        :data-span="widget.span"
      >
        <component :is="getDashboardWidgetDefinition(widget.widgetId).component" />
      </div>
    </section>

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
  align-items: center;
  gap: var(--hhb-space-2);
}
</style>
