<script setup lang="ts">
import { ref, watch, onUnmounted, computed } from "vue";
import { useConvexClient } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import type { Id } from "~~/convex/_generated/dataModel";
import Icon from "~/components/Icon.vue";
import { useModalFocus } from "~/composables/useModalFocus";

const props = defineProps<{
  modelValue: boolean;
  expenseId?: Id<"expenses"> | null;
  bypass?: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: boolean): void;
}>();

const client = useConvexClient();
const urls = ref<string[]>([]);
const loading = ref(false);
const currentUrl = ref(0);

const isOpen = computed({
  get: () => props.modelValue,
  set: (val) => emit("update:modelValue", val),
});
const dialogPanel = ref<HTMLElement | null>(null);
const { handleKeydown: trapFocus } = useModalFocus(dialogPanel, isOpen);

watch(() => props.modelValue, async (open) => {
  if (open && props.expenseId) {
    loading.value = true;
    currentUrl.value = 0;
    try {
      const result = await client.query(api.functions.expenses.getReceiptUrls, {
        expenseId: props.expenseId,
        bypass: import.meta.dev && props.bypass,
      });
      urls.value = (result as string[]) ?? [];
    } catch {
      urls.value = [];
    } finally {
      loading.value = false;
    }
  } else {
    urls.value = [];
    currentUrl.value = 0;
  }
}, { immediate: true });

function close() {
  isOpen.value = false;
}

function next() {
  if (currentUrl.value < urls.value.length - 1) currentUrl.value++;
}

function prev() {
  if (currentUrl.value > 0) currentUrl.value--;
}

async function downloadCurrent() {
  const url = urls.value[currentUrl.value];
  if (!url) return;
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    const ext = blob.type.split("/")[1] ?? "jpg";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `receipt-${props.expenseId ?? "image"}-${currentUrl.value + 1}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(a.href);
  } catch {
    // Download failed — user can retry
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (!isOpen.value) return;
  if (e.key === "Escape") close();
  if (e.key === "ArrowRight") next();
  if (e.key === "ArrowLeft") prev();
}

if (typeof window !== "undefined") {
  window.addEventListener("keydown", handleKeydown);
  onUnmounted(() => window.removeEventListener("keydown", handleKeydown));
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      ref="dialogPanel"
      class="receipt-viewer"
      role="dialog"
      aria-modal="true"
      aria-label="Receipt viewer"
      @click.self="close"
      @keydown="trapFocus"
    >
      <div class="receipt-viewer__content">
        <button
          class="receipt-viewer__close"
          aria-label="Close"
          @click="close"
        >
          <Icon name="x" :size="20" />
        </button>
        <div v-if="loading" class="receipt-viewer__empty">
          <p>Loading receipt…</p>
        </div>
        <div v-else-if="urls.length === 0" class="receipt-viewer__empty">
          <p>No receipt image available</p>
        </div>
        <template v-else>
          <img
            v-if="urls[currentUrl]"
            :src="urls[currentUrl]"
            alt="Receipt image"
            class="receipt-viewer__image"
          >
          <div v-if="urls.length > 1" class="receipt-viewer__nav">
            <button
              class="receipt-viewer__btn receipt-viewer__btn--prev"
              :disabled="currentUrl === 0"
              aria-label="Previous image"
              @click.stop="prev"
            >
              <Icon name="arrow-left" :size="20" />
            </button>
            <span class="receipt-viewer__counter">
              {{ currentUrl + 1 }} / {{ urls.length }}
            </span>
            <button
              class="receipt-viewer__btn receipt-viewer__btn--next"
              :disabled="currentUrl === urls.length - 1"
              aria-label="Next image"
              @click.stop="next"
            >
              <Icon name="arrow-right" :size="20" />
            </button>
          </div>
          <button
            class="receipt-viewer__btn receipt-viewer__download"
            aria-label="Download receipt image"
            @click.stop="downloadCurrent"
          >
            Download
          </button>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.receipt-viewer {
  position: fixed;
  inset: 0;
  z-index: var(--hhb-z-fullscreen);
  background: var(--hhb-color-scrim-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--hhb-space-4);
}

.receipt-viewer__content {
  position: relative;
  max-width: 90vw;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.receipt-viewer__close {
  position: absolute;
  top: -2.5rem;
  right: 0;
  background: none;
  border: none;
  color: var(--hhb-color-primary-contrast);
  cursor: pointer;
  padding: 0.5rem;
  line-height: 1;
}
.receipt-viewer__close:hover {
  opacity: 0.7;
}

.receipt-viewer__image {
  max-width: 90vw;
  max-height: 85vh;
  border-radius: var(--hhb-radius);
  object-fit: contain;
}

.receipt-viewer__empty {
  color: var(--hhb-color-primary-contrast);
  font-size: var(--hhb-text-sm);
}

.receipt-viewer__nav {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-3);
  margin-top: var(--hhb-space-3);
}

.receipt-viewer__btn {
  background: color-mix(in srgb, var(--hhb-color-primary-contrast) 15%, transparent);
  border: none;
  color: var(--hhb-color-primary-contrast);
  padding: 0.5rem 1rem;
  border-radius: var(--hhb-radius);
  cursor: pointer;
  font-size: var(--hhb-text-base);
  min-height: 0;
}
.receipt-viewer__btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.receipt-viewer__btn:not(:disabled):hover {
  background: color-mix(in srgb, var(--hhb-color-primary-contrast) 25%, transparent);
}

.receipt-viewer__counter {
  color: var(--hhb-color-primary-contrast);
  font-size: var(--hhb-text-sm);
  min-width: 3rem;
  text-align: center;
}

.receipt-viewer__download {
  margin-top: var(--hhb-space-3);
  background: var(--hhb-accent, var(--hhb-color-primary));
  color: var(--hhb-color-primary-contrast);
  font-weight: 600;
}
.receipt-viewer__download:hover {
  opacity: 0.9;
}
</style>