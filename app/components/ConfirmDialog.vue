<script setup lang="ts">
import { ref, watch } from "vue";
import Modal from "./Modal.vue";

const props = defineProps<{
  isOpen: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "default" | "danger";
  requireText?: string;
}>();

const emit = defineEmits<{
  (e: "close" | "confirm"): void;
}>();

const textValue = ref("");
const isProcessing = ref(false);

watch(() => props.isOpen, (open) => {
  if (!open) {
    textValue.value = "";
    isProcessing.value = false;
  }
});

const canConfirm = computed(() => {
  if (props.requireText) {
    return textValue.value.trim().toUpperCase() === props.requireText.toUpperCase();
  }
  return true;
});

function handleConfirm() {
  if (!canConfirm.value || isProcessing.value) return;
  isProcessing.value = true;
  emit("confirm");
}

function handleClose() {
  if (isProcessing.value) return;
  textValue.value = "";
  emit("close");
}
</script>

<template>
  <Modal
    :is-open="isOpen"
    :title="title || 'Confirm'"
    @close="handleClose"
  >
    <p class="confirm-dialog__message">{{ message }}</p>

    <div v-if="requireText" class="confirm-dialog__text-input">
      <label class="confirm-dialog__label">
        Type <strong>{{ requireText }}</strong> to confirm
      </label>
      <input
        v-model="textValue"
        type="text"
        class="hhb-input"
        :placeholder="requireText"
        autocomplete="off"
        :disabled="isProcessing"
        @keydown.enter="handleConfirm"
      >
    </div>

    <template #footer>
      <button
        type="button"
        class="hhb-btn hhb-btn--secondary"
        :disabled="isProcessing"
        @click="handleClose"
      >
        {{ cancelLabel || "Cancel" }}
      </button>
      <button
        type="button"
        class="hhb-btn"
        :class="variant === 'danger' ? 'hhb-btn--danger' : 'hhb-btn--primary'"
        :disabled="!canConfirm || isProcessing"
        @click="handleConfirm"
      >
        {{ isProcessing ? "Working..." : confirmLabel || "Confirm" }}
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.confirm-dialog__message {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text);
  margin: 0 0 var(--hhb-space-4);
  line-height: var(--hhb-leading-normal);
}

.confirm-dialog__text-input {
  margin-top: var(--hhb-space-3);
}

.confirm-dialog__label {
  display: block;
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin-bottom: var(--hhb-space-2);
}
</style>
