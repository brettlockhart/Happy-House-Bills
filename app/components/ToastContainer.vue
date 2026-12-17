<script setup lang="ts">
import { useToast } from "~/composables/useToast";
import Icon from "~/components/Icon.vue";

const { toasts, dismiss } = useToast();
</script>

<template>
  <Teleport to="body">
    <div class="toast-container" aria-live="polite" aria-atomic="true">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast"
          :class="`toast--${toast.variant}`"
          role="status"
        >
          <span class="toast__icon" aria-hidden="true">
            <Icon :name="toast.variant === 'error' ? 'alert-triangle' : toast.variant === 'info' ? 'info' : 'check'" :size="16" />
          </span>
          <span class="toast__message">{{ toast.message }}</span>
          <button
            class="toast__close"
            aria-label="Dismiss"
            @click="dismiss(toast.id)"
          ><Icon name="x" :size="14" /></button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-container {
  position: fixed;
  top: var(--hhb-space-4);
  right: var(--hhb-space-4);
  z-index: var(--hhb-z-toast);
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
  max-width: 24rem;
  pointer-events: none;
}

.toast {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-3) var(--hhb-space-4);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  box-shadow: var(--hhb-shadow-lg);
  font-size: var(--hhb-text-sm);
  pointer-events: auto;
}

.toast--success {
  border-left: 3px solid var(--hhb-color-success);
}

.toast--error {
  border-left: 3px solid var(--hhb-color-error);
}

.toast--info {
  border-left: 3px solid var(--hhb-color-info);
}

.toast__icon {
  font-size: var(--hhb-text-base);
  flex-shrink: 0;
}

.toast--success .toast__icon {
  color: var(--hhb-color-success);
}

.toast--error .toast__icon {
  color: var(--hhb-color-error);
}

.toast--info .toast__icon {
  color: var(--hhb-color-info);
}

.toast__message {
  flex: 1;
  color: var(--hhb-color-text);
}

.toast__close {
  background: none;
  border: none;
  color: var(--hhb-color-text-muted);
  cursor: pointer;
  font-size: var(--hhb-text-sm);
  padding: 0;
  min-height: 28px;
  min-width: 28px;
  flex-shrink: 0;
  border-radius: var(--hhb-radius-sm);
  transition: color var(--hhb-transition);
}

.toast__close:hover {
  color: var(--hhb-color-text);
}

.toast-enter-active,
.toast-leave-active {
  transition: all var(--hhb-transition-slow);
}

.toast-enter-from {
  opacity: 0;
  transform: translateX(100%);
}

.toast-leave-to {
  opacity: 0;
  transform: translateX(100%);
}
</style>
