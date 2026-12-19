<script setup lang="ts">
import { ref, computed, watch, nextTick, onUnmounted } from "vue";
import { computeFlyoutPosition, type FlyoutPlacement } from "~/utils/flyoutPosition";

type FlyoutRole = "menu" | "dialog" | "listbox";

let flyoutCounter = 0;

const props = withDefaults(defineProps<{
  open: boolean;
  placement?: FlyoutPlacement;
  offset?: number;
  role?: FlyoutRole;
  ariaLabel?: string;
  teleport?: boolean;
  scrim?: boolean;
  panelClass?: string;
  autoCloseOnItem?: boolean;
}>(), {
  placement: "bottom-end",
  offset: 8,
  role: "menu",
  ariaLabel: undefined,
  teleport: false,
  scrim: false,
  panelClass: "",
  autoCloseOnItem: true,
});

const emit = defineEmits<{
  "update:open": [value: boolean];
}>();

const VIEWPORT_MARGIN = 8;
const panelId = `hhb-flyout-${++flyoutCounter}`;

const rootRef = ref<HTMLElement | null>(null);
const triggerRef = ref<HTMLElement | null>(null);
const panelRef = ref<HTMLElement | null>(null);
const panelStyle = ref<Record<string, string>>({});

function canUseDom() {
  return typeof document !== "undefined" && typeof document.addEventListener === "function"
    && typeof window !== "undefined" && typeof window.addEventListener === "function";
}

function positionPanel() {
  if (!props.teleport || !panelRef.value || !triggerRef.value || !canUseDom()) return;
  const anchor = triggerRef.value.getBoundingClientRect();
  const headerEl = document.querySelector(".hhb-app-header");
  const headerRect = headerEl?.getBoundingClientRect();
  const sidebarEl = triggerRef.value.closest(".hhb-sidebar") ? document.querySelector(".hhb-sidebar") : null;
  const sidebarRect = sidebarEl?.getBoundingClientRect();
  const pos = computeFlyoutPosition({
    anchor: {
      left: anchor.left,
      top: anchor.top,
      right: anchor.right,
      bottom: anchor.bottom,
      width: anchor.width,
      height: anchor.height,
    },
    panelWidth: panelRef.value.offsetWidth || 260,
    panelHeight: panelRef.value.offsetHeight || 0,
    viewportWidth: window.innerWidth,
    viewportHeight: window.innerHeight,
    placement: props.placement,
    offset: props.offset,
    margin: VIEWPORT_MARGIN,
    headerBottom: headerRect?.bottom,
    sidebarRight: sidebarRect?.right,
  });
  panelStyle.value = {
    top: `${pos.top}px`,
    left: `${pos.left}px`,
    maxHeight: `${pos.maxHeight}px`,
  };
}

const resolvedPanelStyle = computed(() => {
  if (props.teleport) return panelStyle.value;
  return { "--hhb-flyout-offset": `${props.offset}px` };
});

function focusTrigger() {
  nextTick(() => {
    const target = triggerRef.value?.querySelector<HTMLElement>(
      "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
    );
    (target ?? triggerRef.value)?.focus();
  });
}

function getMenuItems(): HTMLElement[] {
  if (!panelRef.value) return [];
  return Array.from(
    panelRef.value.querySelectorAll<HTMLElement>(
      '[role="menuitem"]:not([disabled]):not([aria-disabled="true"])',
    ),
  );
}

function focusItem(index: number) {
  const items = getMenuItems();
  if (!items.length) return;
  const target = ((index % items.length) + items.length) % items.length;
  items[target]?.focus();
}

function closePanel(restoreFocus = false) {
  if (props.open) emit("update:open", false);
  if (restoreFocus) focusTrigger();
}

function toggle() {
  if (props.open) {
    closePanel();
  } else {
    emit("update:open", true);
  }
}

function onTriggerKeydown(event: KeyboardEvent) {
  if (event.key === "ArrowDown" && !props.open) {
    event.preventDefault();
    emit("update:open", true);
  }
}

function onDocumentClick(event: MouseEvent) {
  const target = event.target as Node | null;
  if (!target) return;
  if (panelRef.value?.contains(target) || rootRef.value?.contains(target)) return;
  closePanel();
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (!props.open) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closePanel(true);
    return;
  }
  if (props.role !== "menu") return;
  const items = getMenuItems();
  if (!items.length) return;
  const current = items.indexOf(document.activeElement as HTMLElement);
  if (event.key === "ArrowDown") {
    event.preventDefault();
    focusItem(current === -1 ? 0 : current + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    focusItem(current === -1 ? items.length - 1 : current - 1);
  } else if (event.key === "Home") {
    event.preventDefault();
    focusItem(0);
  } else if (event.key === "End") {
    event.preventDefault();
    focusItem(items.length - 1);
  } else if (event.key === "Tab") {
    closePanel();
  }
}

function onPanelClick(event: MouseEvent) {
  if (!props.autoCloseOnItem || props.role !== "menu") return;
  const target = event.target as HTMLElement | null;
  const item = target?.closest<HTMLElement>('[role="menuitem"]');
  if (!item || item.hasAttribute("disabled") || item.getAttribute("aria-disabled") === "true") return;
  emit("update:open", false);
  focusTrigger();
}

function removeListeners() {
  if (typeof document !== "undefined") {
    if (typeof document.removeEventListener === "function") {
      document.removeEventListener("click", onDocumentClick);
      document.removeEventListener("keydown", onDocumentKeydown);
    }
  }
  if (typeof window !== "undefined") {
    if (typeof window.removeEventListener === "function") {
      window.removeEventListener("resize", positionPanel);
      window.removeEventListener("scroll", positionPanel, true);
    }
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (isOpen) {
      if (!canUseDom()) return;
      document.addEventListener("click", onDocumentClick);
      document.addEventListener("keydown", onDocumentKeydown);
      window.addEventListener("resize", positionPanel);
      window.addEventListener("scroll", positionPanel, true);
      await nextTick();
      if (!canUseDom() || !props.open) return;
      if (props.teleport) positionPanel();
      if (props.role === "menu") focusItem(0);
    } else {
      removeListeners();
    }
  },
);

onUnmounted(removeListeners);
</script>

<template>
  <div ref="rootRef" class="hhb-flyout-anchor">
    <div
      ref="triggerRef"
      class="hhb-flyout-trigger"
      @click="toggle"
      @keydown="onTriggerKeydown"
    >
      <slot
        name="trigger"
        :open="props.open"
        :toggle="toggle"
        :close="closePanel"
        :panel-id="panelId"
      />
    </div>

    <Teleport to="body" :disabled="!props.teleport">
      <div
        v-if="props.scrim && props.open"
        class="hhb-flyout-scrim"
        @click="closePanel()"
      />
      <Transition name="hhb-flyout">
        <div
          v-if="props.open"
          :id="panelId"
          ref="panelRef"
          class="hhb-flyout"
          :class="[`hhb-flyout--${props.placement}`, { 'hhb-flyout--teleported': props.teleport }, props.panelClass]"
          :style="resolvedPanelStyle"
          :role="props.role"
          :aria-label="props.ariaLabel"
          @click="onPanelClick"
        >
          <slot :close="closePanel" />
        </div>
      </Transition>
    </Teleport>
  </div>
</template>
