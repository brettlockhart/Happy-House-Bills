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
    class="hhb-card hhb-card--pad dashboard-edit-toolbar"
    aria-labelledby="dashboard-edit-toolbar-title"
    tabindex="-1"
  >
    <div class="dashboard-edit-toolbar__heading">
      <h2 id="dashboard-edit-toolbar-title" class="dashboard-edit-toolbar__title">
        Editing dashboard
      </h2>
      <p class="dashboard-edit-toolbar__hint">
        Drag cards to reorder, use the arrow keys on a focused card, or use the eye button to hide or show a card. All cards are shown while editing.
      </p>
    </div>
    <div class="dashboard-edit-toolbar__actions">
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
  </section>
</template>

<style scoped>
.dashboard-edit-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-3);
}

.dashboard-edit-toolbar:focus {
  outline: none;
}

.dashboard-edit-toolbar__heading {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-1);
  min-width: 14rem;
  flex: 1;
}

.dashboard-edit-toolbar__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
}

.dashboard-edit-toolbar__hint {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.dashboard-edit-toolbar__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--hhb-space-2);
}
</style>
