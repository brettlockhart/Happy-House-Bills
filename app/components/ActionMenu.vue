<script setup lang="ts">
import { ref } from "vue";
import FlyoutMenu from "~/components/FlyoutMenu.vue";
import Icon from "~/components/Icon.vue";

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

function handleItem(item: ActionMenuItem) {
  if (item.disabled) return;
  item.action();
}
</script>

<template>
  <FlyoutMenu
    v-model:open="open"
    class="action-menu"
    placement="bottom-end"
    :offset="8"
    role="menu"
    :aria-label="props.label || 'Actions'"
    teleport
    panel-class="action-menu__list hhb-flyout--menu"
  >
    <template #trigger="{ open: isOpen, panelId }">
      <button
        class="hhb-btn hhb-btn--ghost hhb-btn--icon action-menu__trigger"
        :aria-label="props.label || 'More actions'"
        :aria-expanded="isOpen"
        :aria-controls="isOpen ? panelId : undefined"
        aria-haspopup="menu"
      >
        <Icon name="more-horizontal" :size="20" />
      </button>
    </template>

    <button
      v-for="item in props.items"
      :key="item.label"
      type="button"
      role="menuitem"
      class="action-menu__item"
      :class="[
        `action-menu__item--${item.variant || 'default'}`,
        { 'action-menu__item--disabled': item.disabled },
      ]"
      :aria-label="item.ariaLabel || item.label"
      :aria-disabled="item.disabled"
      :disabled="item.disabled"
      @click="handleItem(item)"
    >
      {{ item.label }}
    </button>
  </FlyoutMenu>
</template>

<style scoped>
.action-menu__trigger {
  min-width: 44px;
  min-height: 44px;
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

.action-menu__item:hover,
.action-menu__item:focus-visible {
  background: var(--hhb-color-bg-sunken);
}

.action-menu__item--danger {
  color: var(--hhb-color-error);
}

.action-menu__item--danger:hover,
.action-menu__item--danger:focus-visible {
  background: var(--hhb-color-error-subtle);
}

.action-menu__item--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
</style>
