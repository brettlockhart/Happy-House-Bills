<script setup lang="ts">
import { ref, watch } from "vue";
import Modal from "./Modal.vue";

const props = defineProps<{
  isOpen: boolean;
  email: string;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "grant", amount: number, reason: string): void;
}>();

const amount = ref<number | null>(null);
const reason = ref("");
const error = ref("");

watch(() => props.isOpen, (open) => {
  if (open) {
    amount.value = null;
    reason.value = "";
    error.value = "";
  }
});

function handleSubmit() {
  if (amount.value === null || isNaN(amount.value) || amount.value <= 0) {
    error.value = "Enter a positive number of scans.";
    return;
  }
  emit("grant", Math.floor(amount.value), reason.value.trim());
}
</script>

<template>
  <Modal
    :is-open="isOpen"
    title="Grant Additional OCR Scans"
    @close="emit('close')"
  >
    <p class="ocr-grant-modal__message">
      Grant additional receipt scans to <strong>{{ email }}</strong>.
    </p>

    <div class="hhb-stack" style="gap: var(--hhb-space-4)">
      <label class="hhb-field">
        <span class="hhb-label">Additional scans</span>
        <input
          v-model.number="amount"
          type="number"
          min="1"
          class="hhb-input"
          aria-label="Additional scans to grant"
          placeholder="100"
        >
      </label>
      <label class="hhb-field">
        <span class="hhb-label">Reason (optional)</span>
        <input
          v-model="reason"
          type="text"
          class="hhb-input"
          aria-label="Reason for granting scans"
          placeholder="Customer support request"
        >
      </label>
    </div>

    <p v-if="error" class="ocr-grant-modal__error">{{ error }}</p>

    <template #footer>
      <button class="hhb-btn hhb-btn--secondary" @click="emit('close')">
        Cancel
      </button>
      <button
        class="hhb-btn hhb-btn--primary"
        aria-label="Grant additional scans"
        @click="handleSubmit"
      >
        Grant
      </button>
    </template>
  </Modal>
</template>

<style scoped>
.ocr-grant-modal__message {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
  margin-bottom: var(--hhb-space-4);
}

.ocr-grant-modal__error {
  margin-top: var(--hhb-space-3);
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-error);
}
</style>
