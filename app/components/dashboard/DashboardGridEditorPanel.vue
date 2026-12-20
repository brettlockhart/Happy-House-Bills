<script setup lang="ts">
import { ref } from "vue";

const props = withDefaults(defineProps<{
  saving?: boolean;
}>(), {
  saving: false,
});

const emit = defineEmits<{
  save: [];
  cancel: [];
  reset: [];
}>();

const editorRoot = ref<HTMLElement | null>(null);

function focusEditor() {
  editorRoot.value?.focus();
}

defineExpose({ focusEditor });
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
          Drag cards by the left grip to reorder, resize from the side handles, or drag cards to the hidden widgets tray below the grid. Keyboard users can switch to List view for full button and select controls.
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
</style>
