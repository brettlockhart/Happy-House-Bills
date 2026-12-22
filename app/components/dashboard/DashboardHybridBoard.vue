<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import DashboardWidgetGrid from "~/components/dashboard/DashboardWidgetGrid.vue";
import {
  getDashboardWidgetDefinition,
  type DashboardListSize,
} from "~/components/dashboard/registry";
import {
  hearthGridListIndexAtPoint,
  hearthGridPointToIndex,
} from "~/utils/hearthgrid";
import { createDragAutoScroller } from "~/utils/dragAutoScroll";
import {
  DASHBOARD_HYBRID_SECTIONS,
  isDashboardHybridSection,
  type DashboardHybridSection,
  type DashboardWidgetDragStart,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
  type DashboardWidgetSettings,
} from "~/utils/dashboardLayout";

interface PendingHybridDrag {
  widgetId: DashboardWidgetId;
  sourceSection: DashboardHybridSection;
  startX: number;
  startY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
}

interface HybridDragState {
  widgetId: DashboardWidgetId;
  pointerX: number;
  pointerY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
  targetSection: DashboardHybridSection;
  targetIndex: number;
}

const DRAG_ACTIVATION_DISTANCE = 5;
const FALLBACK_GAP = 16;

const props = withDefaults(defineProps<{
  sections: DashboardHybridSection[];
  widgets: DashboardWidgetLayout[];
  editMode?: boolean;
  widgetSettings?: DashboardWidgetSettings;
}>(), {
  editMode: false,
  widgetSettings: () => ({}),
});

const emit = defineEmits<{
  reorderSection: [section: DashboardHybridSection, orderedIds: DashboardWidgetId[]];
  toggle: [widgetId: DashboardWidgetId];
  sectionToggle: [widgetId: DashboardWidgetId, targetSection: DashboardHybridSection];
  moveSection: [section: DashboardHybridSection, direction: -1 | 1];
  settings: [widgetId: DashboardWidgetId];
  moveWidget: [widgetId: DashboardWidgetId, section: DashboardHybridSection, index: number];
}>();

const rootRef = ref<HTMLElement | null>(null);
const dragState = ref<HybridDragState | null>(null);
const autoScroller = createDragAutoScroller({
  onScroll: () => {
    const state = dragState.value;
    if (state) updateDragPreview(state.pointerX, state.pointerY);
  },
});
let pendingDrag: PendingHybridDrag | null = null;
let listenersBound = false;

function sectionLabel(sectionId: DashboardHybridSection): string {
  return sectionId === "grid" ? "Grid cards" : "List cards";
}

function sectionDescription(sectionId: DashboardHybridSection): string {
  return sectionId === "grid"
    ? "Compact overview cards arranged in a grid."
    : "Cards stacked as a single-column list.";
}

function sectionWidgets(sectionId: DashboardHybridSection): DashboardWidgetLayout[] {
  return props.widgets.filter((widget) => widget.section === sectionId);
}

const previewBySection = computed(() => {
  const state = dragState.value;
  const map = new Map<DashboardHybridSection, DashboardWidgetLayout[]>();
  for (const sectionId of DASHBOARD_HYBRID_SECTIONS) {
    const widgets = sectionWidgets(sectionId);
    map.set(
      sectionId,
      state ? widgets.filter((widget) => widget.widgetId !== state.widgetId) : widgets,
    );
  }
  return map;
});

function previewWidgetsFor(sectionId: DashboardHybridSection): DashboardWidgetLayout[] {
  return previewBySection.value.get(sectionId) ?? [];
}

function placeholderIndexFor(sectionId: DashboardHybridSection): number | null {
  const state = dragState.value;
  if (!state || state.targetSection !== sectionId) return null;
  const widgets = previewWidgetsFor(sectionId);
  return Math.max(0, Math.min(widgets.length, state.targetIndex));
}

const floatingWidget = computed(() => {
  const state = dragState.value;
  if (!state) return null;
  return props.widgets.find((widget) => widget.widgetId === state.widgetId) ?? null;
});

const floatingStyle = computed<Record<string, string | number> | null>(() => {
  const state = dragState.value;
  if (!state) return null;
  return {
    position: "fixed",
    left: `${state.pointerX - state.grabOffsetX}px`,
    top: `${state.pointerY - state.grabOffsetY}px`,
    width: `${state.cardWidth}px`,
    height: `${state.cardHeight}px`,
    zIndex: 80,
  };
});

function floatingFor(sectionId: DashboardHybridSection): DashboardWidgetLayout | null {
  const widget = floatingWidget.value;
  if (!widget || widget.section !== sectionId) return null;
  return widget;
}

function placeholderListSizeFor(sectionId: DashboardHybridSection): DashboardListSize | null {
  const state = dragState.value;
  const widget = floatingWidget.value;
  if (!state || !widget || state.targetSection !== sectionId) return null;
  return getDashboardWidgetDefinition(widget.widgetId).listSize;
}

function showGridFor(sectionId: DashboardHybridSection): boolean {
  if (previewWidgetsFor(sectionId).length > 0) return true;
  if (placeholderIndexFor(sectionId) !== null) return true;
  return Boolean(floatingFor(sectionId));
}

function showEmptyHint(sectionId: DashboardHybridSection): boolean {
  if (!props.editMode) return false;
  if (sectionWidgets(sectionId).length > 0) return false;
  const state = dragState.value;
  return !(state && state.targetSection === sectionId);
}

function setBodyClass(className: string, active: boolean) {
  if (typeof document === "undefined") return;
  const classList = document.body?.classList as DOMTokenList | undefined;
  if (!classList) return;
  if (active) classList.add(className);
  else classList.remove(className);
}

function columnsForSection(sectionId: DashboardHybridSection): number {
  if (sectionId === "list") return 1;
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 800px)").matches
  ) {
    return 1;
  }
  return 3;
}

function readGap(element: HTMLElement): number {
  try {
    const measured =
      element.querySelector<HTMLElement>(".dashboard-grid") ??
      rootRef.value?.querySelector<HTMLElement>(".dashboard-grid") ??
      element;
    const view =
      measured.ownerDocument?.defaultView ??
      (typeof window !== "undefined" ? window : null);
    if (!view || typeof view.getComputedStyle !== "function") return FALLBACK_GAP;
    const styles = view.getComputedStyle(measured);
    const parsed = Number.parseFloat(styles.columnGap || styles.gap || "");
    return Number.isFinite(parsed) ? parsed : FALLBACK_GAP;
  } catch {
    return FALLBACK_GAP;
  }
}

function listRowBounds(frame: HTMLElement): Array<{ top: number; height: number }> {
  const frameRect = frame.getBoundingClientRect();
  return Array.from(
    frame.querySelectorAll<HTMLElement>(
      ".dashboard-widget[data-widget-id]:not([data-floating])",
    ),
  )
    .map((element) => ({
      top: frameRect.top + element.offsetTop,
      height: element.offsetHeight,
    }))
    .filter((row) => row.height > 0);
}

function findDropFrame(x: number, y: number): HTMLElement | null {
  const root = rootRef.value;
  if (!root) return null;
  const frames = Array.from(
    root.querySelectorAll<HTMLElement>("[data-hybrid-drop-frame]"),
  );
  for (const frame of frames) {
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
      return frame;
    }
  }
  return null;
}

function updateDragPreview(clientX: number, clientY: number) {
  const state = dragState.value;
  if (!state) return;
  state.pointerX = clientX;
  state.pointerY = clientY;
  const centerX = clientX - state.grabOffsetX + state.cardWidth / 2;
  const centerY = clientY - state.grabOffsetY + state.cardHeight / 2;
  const frame = findDropFrame(centerX, centerY);
  if (!frame) return;
  const section = frame.dataset.hybridDropFrame;
  if (!isDashboardHybridSection(section)) return;
  const remaining = sectionWidgets(section).filter(
    (widget) => widget.widgetId !== state.widgetId,
  );
  let targetIndex: number;
  if (section === "list") {
    targetIndex = hearthGridListIndexAtPoint(centerY, listRowBounds(frame));
  } else {
    const rect = frame.getBoundingClientRect();
    targetIndex = hearthGridPointToIndex(
      { x: centerX, y: centerY },
      { left: rect.left, top: rect.top, width: rect.width },
      {
        columns: columnsForSection(section),
        gap: readGap(frame),
        cardWidth: state.cardWidth,
        cardHeight: state.cardHeight,
      },
      remaining.length + 1,
    );
  }
  state.targetSection = section;
  state.targetIndex = Math.max(0, Math.min(remaining.length, targetIndex));
}

function finishInteraction() {
  pendingDrag = null;
  dragState.value = null;
  autoScroller.stop();
  unbindWindowListeners();
  setBodyClass("dashboard-dragging", false);
}

function cancelActiveInteraction() {
  finishInteraction();
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  cancelActiveInteraction();
}

function handleWindowBlur() {
  cancelActiveInteraction();
}

function handleVisibilityChange() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    cancelActiveInteraction();
  }
}

function activatePendingDrag(event: PointerEvent) {
  const pending = pendingDrag;
  if (!pending) return;
  pendingDrag = null;
  const sourceWidgets = sectionWidgets(pending.sourceSection);
  const sourceIndex = Math.max(
    0,
    sourceWidgets.findIndex((widget) => widget.widgetId === pending.widgetId),
  );
  dragState.value = {
    widgetId: pending.widgetId,
    pointerX: event.clientX,
    pointerY: event.clientY,
    grabOffsetX: pending.grabOffsetX,
    grabOffsetY: pending.grabOffsetY,
    cardWidth: pending.cardWidth,
    cardHeight: pending.cardHeight,
    targetSection: pending.sourceSection,
    targetIndex: sourceIndex,
  };
  setBodyClass("dashboard-dragging", true);
}

function handlePointerMove(event: PointerEvent) {
  if (pendingDrag) {
    const deltaX = event.clientX - pendingDrag.startX;
    const deltaY = event.clientY - pendingDrag.startY;
    if (Math.hypot(deltaX, deltaY) < DRAG_ACTIVATION_DISTANCE) return;
    activatePendingDrag(event);
    updateDragPreview(event.clientX, event.clientY);
    autoScroller.update(event.clientY);
    return;
  }
  if (dragState.value) {
    updateDragPreview(event.clientX, event.clientY);
    autoScroller.update(event.clientY);
  }
}

function handlePointerUp(event: PointerEvent) {
  if (pendingDrag) {
    finishInteraction();
    return;
  }
  const state = dragState.value;
  if (!state) {
    finishInteraction();
    return;
  }
  updateDragPreview(event.clientX, event.clientY);
  const widgetId = state.widgetId;
  const targetSection = state.targetSection;
  const targetIndex = state.targetIndex;
  finishInteraction();
  emit("moveWidget", widgetId, targetSection, targetIndex);
}

function handlePointerCancel() {
  cancelActiveInteraction();
}

function bindWindowListeners() {
  if (listenersBound) return;
  listenersBound = true;
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("keydown", handleGlobalKeydown);
    window.addEventListener("blur", handleWindowBlur);
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
}

function unbindWindowListeners() {
  if (!listenersBound) return;
  listenersBound = false;
  if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerCancel);
    window.removeEventListener("keydown", handleGlobalKeydown);
    window.removeEventListener("blur", handleWindowBlur);
  }
  if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }
}

function onDragStart(payload: DashboardWidgetDragStart) {
  if (!props.editMode) return;
  finishInteraction();
  pendingDrag = {
    widgetId: payload.widgetId,
    sourceSection: payload.section,
    startX: payload.startX,
    startY: payload.startY,
    grabOffsetX: payload.grabOffsetX,
    grabOffsetY: payload.grabOffsetY,
    cardWidth: payload.cardWidth,
    cardHeight: payload.cardHeight,
  };
  bindWindowListeners();
}

function targetSectionForCard(sectionId: DashboardHybridSection): DashboardHybridSection {
  return sectionId === "grid" ? "list" : "grid";
}

onBeforeUnmount(() => {
  finishInteraction();
});
</script>

<template>
  <div ref="rootRef" class="dashboard-hybrid">
    <section
      v-for="(sectionId, index) in props.sections"
      :key="sectionId"
      class="dashboard-hybrid__section"
      :data-hybrid-section="sectionId"
      :aria-labelledby="`dashboard-hybrid-${sectionId}-title`"
    >
      <header class="dashboard-hybrid__header">
        <div class="dashboard-hybrid__heading">
          <h2 :id="`dashboard-hybrid-${sectionId}-title`" class="dashboard-hybrid__title">
            {{ sectionLabel(sectionId) }}
          </h2>
          <p class="dashboard-hybrid__desc">{{ sectionDescription(sectionId) }}</p>
        </div>
        <div v-if="props.editMode" class="dashboard-hybrid__section-controls">
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :disabled="index === 0"
            :aria-label="`Move ${sectionLabel(sectionId)} section up`"
            @click="emit('moveSection', sectionId, -1)"
          >
            Move section up
          </button>
          <button
            type="button"
            class="hhb-btn hhb-btn--secondary hhb-btn--sm"
            :disabled="index === props.sections.length - 1"
            :aria-label="`Move ${sectionLabel(sectionId)} section down`"
            @click="emit('moveSection', sectionId, 1)"
          >
            Move section down
          </button>
        </div>
      </header>

      <template v-if="props.editMode">
        <div
          class="dashboard-hybrid__drop-frame"
          :class="{
            'is-drag-over': dragState?.targetSection === sectionId,
            'dashboard-hybrid__drop-frame--empty': showEmptyHint(sectionId),
          }"
          :data-hybrid-drop-frame="sectionId"
        >
          <DashboardWidgetGrid
            v-if="showGridFor(sectionId)"
            :widgets="previewWidgetsFor(sectionId)"
            :layout="sectionId"
            :edit-mode="true"
            :show-section-toggle="true"
            :coordinate-drag="true"
            :placeholder-index="placeholderIndexFor(sectionId)"
            :placeholder-list-size="placeholderListSizeFor(sectionId)"
            :floating-widget="floatingFor(sectionId)"
            :floating-style="floatingStyle"
            :widget-settings="props.widgetSettings"
            @drag-start="onDragStart"
            @reorder="emit('reorderSection', sectionId, $event)"
            @toggle="emit('toggle', $event)"
            @section-toggle="emit('sectionToggle', $event, targetSectionForCard(sectionId))"
            @settings="emit('settings', $event)"
          />
          <div
            v-if="showEmptyHint(sectionId)"
            class="hhb-empty dashboard-hybrid__empty"
          >
            <p class="hhb-empty__title">No cards in this section</p>
            <p class="hhb-empty__hint">
              Drag a card here or use its section button to move it into this section.
            </p>
          </div>
        </div>
      </template>

      <DashboardWidgetGrid
        v-else-if="sectionWidgets(sectionId).length > 0"
        :widgets="sectionWidgets(sectionId)"
        :layout="sectionId"
        :edit-mode="false"
        :widget-settings="props.widgetSettings"
        @toggle="emit('toggle', $event)"
        @settings="emit('settings', $event)"
      />
    </section>
  </div>
</template>

<style scoped>
.dashboard-hybrid {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-5);
}

.dashboard-hybrid__section {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-3);
}

.dashboard-hybrid__header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--hhb-space-3);
}

.dashboard-hybrid__heading {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dashboard-hybrid__title {
  font-size: var(--hhb-text-base);
  font-weight: var(--hhb-font-semibold);
  color: var(--hhb-color-text);
}

.dashboard-hybrid__desc {
  font-size: var(--hhb-text-sm);
  color: var(--hhb-color-text-secondary);
}

.dashboard-hybrid__section-controls {
  display: flex;
  flex-wrap: wrap;
  gap: var(--hhb-space-2);
}

.dashboard-hybrid__drop-frame {
  min-height: var(--hhb-dashboard-card-height, 16rem);
  border-radius: var(--hhb-radius);
  transition: outline-color var(--hhb-transition, 150ms ease),
    background var(--hhb-transition, 150ms ease);
}

.dashboard-hybrid__section[data-hybrid-section="list"] .dashboard-hybrid__drop-frame {
  min-height: var(--hhb-dashboard-list-row-height-medium, 6rem);
}

.dashboard-hybrid__drop-frame.is-drag-over {
  outline: 2px dashed var(--hhb-color-primary);
  outline-offset: 4px;
}

.dashboard-hybrid__drop-frame--empty {
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px dashed var(--hhb-color-border-strong);
  background: var(--hhb-color-bg-alt);
}

.dashboard-hybrid__drop-frame--empty.is-drag-over {
  border-color: var(--hhb-color-primary);
  background: var(--hhb-color-primary-subtle);
}

.dashboard-hybrid__empty {
  width: 100%;
}
</style>

