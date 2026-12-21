<script setup lang="ts">
import { ref, watch, nextTick, onUnmounted } from "vue";
import Icon from "~/components/Icon.vue";

const props = withDefaults(defineProps<{
  isOpen: boolean;
  title?: string;
  maxWidth?: string;
  closeOnBackdrop?: boolean;
  ariaLabel?: string;
}>(), {
  title: "",
  maxWidth: "28rem",
  closeOnBackdrop: true,
  ariaLabel: "",
});

const emit = defineEmits<{
  (e: "close"): void;
}>();

const panelRef = ref<HTMLElement | null>(null);
const previouslyFocused = ref<HTMLElement | null>(null);
let scrollLocked = false;

function lockScroll() {
  if (typeof document !== "undefined" && document.body?.style) {
    document.body.style.overflow = "hidden";
    scrollLocked = true;
  }
}

function unlockScroll() {
  if (!scrollLocked) return;
  if (typeof document !== "undefined" && document.body?.style) {
    document.body.style.overflow = "";
  }
  scrollLocked = false;
}

function focusFirst() {
  const panel = panelRef.value;
  if (!panel) return;
  const focusable = panel.querySelector<HTMLElement>(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  );
  if (focusable) focusable.focus();
  else panel.focus();
}

function getFocusables(): HTMLElement[] {
  const panel = panelRef.value;
  if (!panel) return [];
  return Array.from(
    panel.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter((el) => !el.disabled);
}

function trapFocus(e: KeyboardEvent) {
  const focusables = getFocusables();
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.key === "Tab") {
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (e.key === "Escape") {
    e.preventDefault();
    emit("close");
  } else {
    trapFocus(e);
  }
}

function handleBackdrop() {
  if (props.closeOnBackdrop) emit("close");
}

let unmounted = false;

watch(() => props.isOpen, async (open) => {
  if (open) {
    previouslyFocused.value = document.activeElement as HTMLElement | null;
    lockScroll();
    await nextTick();
    if (unmounted || !props.isOpen) return;
    focusFirst();
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("keydown", handleKeydown);
    }
  } else {
    unlockScroll();
    if (typeof document !== "undefined" && document.removeEventListener) {
      document.removeEventListener("keydown", handleKeydown);
    }
    if (previouslyFocused.value && typeof previouslyFocused.value.focus === "function") {
      previouslyFocused.value.focus();
    }
    previouslyFocused.value = null;
  }
}, { immediate: true });

onUnmounted(() => {
  unmounted = true;
  unlockScroll();
  if (typeof document !== "undefined" && document.removeEventListener) {
    document.removeEventListener("keydown", handleKeydown);
  }
  if (previouslyFocused.value && typeof previouslyFocused.value.focus === "function") {
    previouslyFocused.value.focus();
  }
  previouslyFocused.value = null;
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="isOpen"
      class="hhb-modal-overlay"
      @click.self="handleBackdrop"
    >
      <div
        ref="panelRef"
        class="hhb-modal"
        role="dialog"
        aria-modal="true"
        :aria-label="ariaLabel || title || 'Dialog'"
        :style="{ maxWidth }"
        tabindex="-1"
      >
        <div v-if="title || $slots.header" class="hhb-modal__header">
          <slot name="header">
            <h2 class="hhb-modal-title">{{ title }}</h2>
          </slot>
          <button
            class="hhb-modal__close"
            aria-label="Close"
            @click="emit('close')"
          ><Icon name="x" :size="18" /></button>
        </div>
        <div class="hhb-modal__body">
          <slot />
        </div>
        <div v-if="$slots.footer" class="hhb-modal__footer">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.hhb-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--hhb-space-3);
  margin-bottom: var(--hhb-space-4);
}

.hhb-modal__close {
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  padding: 0;
  min-height: 32px;
  min-width: 32px;
  line-height: 1;
  border-radius: var(--hhb-radius-sm);
  transition: color var(--hhb-transition), background var(--hhb-transition);
}

.hhb-modal__close:hover {
  color: var(--hhb-color-text);
  background: var(--hhb-color-bg-sunken);
}

.hhb-modal__body {
  flex: 1;
}

.hhb-modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--hhb-space-2);
  margin-top: var(--hhb-space-5);
}

@media (pointer: coarse) {
  .hhb-modal__close {
    min-width: 44px;
    min-height: 44px;
    width: 44px;
    height: 44px;
  }
}
</style>
