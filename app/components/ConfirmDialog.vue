<script setup lang="ts">
import { ref, watch } from "vue";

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
  <Teleport to="body">
    <div v-if="isOpen" class="confirm-overlay" @click.self="handleClose">
      <div class="confirm-dialog" :class="`confirm-dialog--${variant || 'default'}`" role="alertdialog" aria-modal="true" :aria-label="title || 'Confirm'">
        <div class="confirm-dialog__header">
          <h2 class="confirm-dialog__title">{{ title || 'Confirm' }}</h2>
          <button class="confirm-dialog__close" aria-label="Close" @click="handleClose">&#10005;</button>
        </div>

        <div class="confirm-dialog__body">
          <p class="confirm-dialog__message">{{ message }}</p>

          <div v-if="requireText" class="confirm-dialog__text-input">
            <label class="confirm-dialog__label">
              Type <strong>{{ requireText }}</strong> to confirm
            </label>
            <input
              v-model="textValue"
              type="text"
              class="confirm-dialog__input"
              :placeholder="requireText"
              autocomplete="off"
              :disabled="isProcessing"
              @keydown.enter="handleConfirm"
            >
          </div>
        </div>

        <div class="confirm-dialog__actions">
          <button
            type="button"
            class="confirm-dialog__cancel"
            :disabled="isProcessing"
            @click="handleClose"
          >
            {{ cancelLabel || "Cancel" }}
          </button>
          <button
            type="button"
            class="confirm-dialog__confirm"
            :class="`confirm-dialog__confirm--${variant || 'default'}`"
            :disabled="!canConfirm || isProcessing"
            @click="handleConfirm"
          >
            {{ isProcessing ? "Working..." : confirmLabel || "Confirm" }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 1100;
  background: rgba(28, 25, 23, 0.5);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hhb-space-4);
}

.confirm-dialog {
  width: 100%;
  max-width: 28rem;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-lg);
  box-shadow: var(--hhb-shadow-xl);
  overflow: hidden;
}

.confirm-dialog--danger {
  border-color: var(--hhb-color-error);
}

.confirm-dialog__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--hhb-space-4) var(--hhb-space-5);
  border-bottom: 1px solid var(--hhb-color-border);
}

.confirm-dialog__title {
  font-size: var(--hhb-text-lg);
  font-weight: var(--hhb-font-semibold);
  margin: 0;
}

.confirm-dialog__close {
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  font-size: 1.25rem;
  padding: 0;
  min-height: 32px;
  min-width: 32px;
  line-height: 1;
}

.confirm-dialog__close:hover {
  color: var(--hhb-color-text);
}

.confirm-dialog__body {
  padding: var(--hhb-space-5);
}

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

.confirm-dialog__input {
  width: 100%;
  padding: var(--hhb-space-3);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-base);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg);
  min-height: 2.75rem;
}

.confirm-dialog__input:focus {
  outline: none;
  border-color: var(--hhb-color-primary);
  box-shadow: var(--hhb-ring);
}

.confirm-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--hhb-space-3);
  padding: var(--hhb-space-4) var(--hhb-space-5);
  border-top: 1px solid var(--hhb-color-border);
}

.confirm-dialog__cancel {
  padding: var(--hhb-space-2) var(--hhb-space-4);
  background: var(--hhb-color-bg);
  border: 1px solid var(--hhb-color-border-strong);
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  cursor: pointer;
  min-height: 40px;
  transition: background var(--hhb-transition);
}

.confirm-dialog__cancel:hover:not(:disabled) {
  background: var(--hhb-color-bg-alt);
}

.confirm-dialog__cancel:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.confirm-dialog__confirm {
  padding: var(--hhb-space-2) var(--hhb-space-4);
  border: none;
  border-radius: var(--hhb-radius);
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  font-family: var(--hhb-font-sans);
  cursor: pointer;
  min-height: 40px;
  transition: opacity var(--hhb-transition);
}

.confirm-dialog__confirm--default {
  background: var(--hhb-color-primary);
  color: var(--hhb-color-primary-contrast);
}

.confirm-dialog__confirm--default:hover:not(:disabled) {
  background: var(--hhb-color-primary-dark);
}

.confirm-dialog__confirm--danger {
  background: var(--hhb-color-error);
  color: white;
}

.confirm-dialog__confirm--danger:hover:not(:disabled) {
  opacity: 0.9;
}

.confirm-dialog__confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

@media (max-width: 640px) {
  .confirm-dialog__actions {
    flex-direction: column-reverse;
  }

  .confirm-dialog__cancel,
  .confirm-dialog__confirm {
    width: 100%;
  }
}
</style>