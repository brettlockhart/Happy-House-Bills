<script setup lang="ts">
import { ref, watch, onUnmounted } from "vue";

interface ActionMenuItem {
  label: string;
  action: () => void;
  variant?: "default" | "danger";
  disabled?: boolean;
  ariaLabel?: string;
}

const props = defineProps<{
  items: ActionMenuItem[];
  label?: string;
}>();

const open = ref(false);
const menuRef = ref<HTMLElement | null>(null);
const activeIndex = ref(-1);

function toggle() {
  open.value = !open.value;
  if (open.value) activeIndex.value = -1;
}

function close() {
  open.value = false;
}

function handleClickOutside(e: MouseEvent) {
  if (menuRef.value && !menuRef.value.contains(e.target as Node)) {
    close();
  }
}

function handleKeydown(e: KeyboardEvent) {
  if (!open.value) return;
  if (e.key === "Escape") {
    e.preventDefault();
    close();
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    activeIndex.value = Math.min(activeIndex.value + 1, props.items.length - 1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    activeIndex.value = Math.max(activeIndex.value - 1, 0);
  } else if (e.key === "Enter" && activeIndex.value >= 0) {
    e.preventDefault();
    const item = props.items[activeIndex.value];
    if (item && !item.disabled) {
      item.action();
      close();
    }
  }
}

watch(open, (isOpen) => {
  if (typeof document === "undefined" || !document.addEventListener) return;
  if (isOpen) {
    document.addEventListener("click", handleClickOutside);
    document.addEventListener("keydown", handleKeydown);
  } else {
    document.removeEventListener("click", handleClickOutside);
    document.removeEventListener("keydown", handleKeydown);
  }
});

onUnmounted(() => {
  if (typeof document === "undefined" || !document.removeEventListener) return;
  document.removeEventListener("click", handleClickOutside);
  document.removeEventListener("keydown", handleKeydown);
});

function handleItem(item: ActionMenuItem) {
  if (item.disabled) return;
  item.action();
  close();
}
</script>

<template>
  <div ref="menuRef" class="action-menu">
    <button
      class="hhb-btn hhb-btn--ghost hhb-btn--icon action-menu__trigger"
      :aria-label="label || 'More actions'"
      :aria-expanded="open"
      aria-haspopup="menu"
      @click="toggle"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <circle cx="12" cy="5" r="2" />
        <circle cx="12" cy="12" r="2" />
        <circle cx="12" cy="19" r="2" />
      </svg>
    </button>
    <Transition name="action-menu-pop">
      <div
        v-if="open"
        class="action-menu__list"
        role="menu"
        :aria-label="label || 'Actions'"
      >
        <button
          v-for="(item, i) in items"
          :key="item.label"
          type="button"
          role="menuitem"
          class="action-menu__item"
          :class="[
            `action-menu__item--${item.variant || 'default'}`,
            { 'action-menu__item--disabled': item.disabled, 'action-menu__item--active': i === activeIndex },
          ]"
          :aria-label="item.ariaLabel || item.label"
          :aria-disabled="item.disabled"
          :disabled="item.disabled"
          @click="handleItem(item)"
          @mouseenter="activeIndex = i"
        >
          {{ item.label }}
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.action-menu {
  position: relative;
  display: inline-flex;
}

.action-menu__trigger {
  min-width: 44px;
  min-height: 44px;
}

.action-menu__list {
  position: absolute;
  top: 100%;
  right: 0;
  z-index: var(--hhb-z-menu);
  min-width: 12rem;
  margin: 0;
  margin-top: var(--hhb-space-1);
  padding: var(--hhb-space-1);
  display: flex;
  flex-direction: column;
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius);
  box-shadow: var(--hhb-shadow-md);
}

.action-menu__item {
  display: block;
  width: 100%;
  text-align: left;
  padding: var(--hhb-space-2) var(--hhb-space-3);
  border: none;
  background: transparent;
  border-radius: var(--hhb-radius-sm);
  font-size: var(--hhb-text-sm);
  font-family: var(--hhb-font-sans);
  color: var(--hhb-color-text);
  cursor: pointer;
  transition: background var(--hhb-transition), color var(--hhb-transition);
  white-space: nowrap;
}

.action-menu__item--active {
  background: var(--hhb-color-bg-sunken);
}

.action-menu__item--danger {
  color: var(--hhb-color-error);
}

.action-menu__item--danger.action-menu__item--active {
  background: var(--hhb-color-error-subtle);
}

.action-menu__item--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.action-menu-pop-enter-active,
.action-menu-pop-leave-active {
  transition: opacity var(--hhb-transition), transform var(--hhb-transition);
}

.action-menu-pop-enter-from,
.action-menu-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
