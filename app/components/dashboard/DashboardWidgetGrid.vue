<script setup lang="ts">
import { onBeforeUnmount, ref } from "vue";
import Icon from "~/components/Icon.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import {
  findDashboardDropTarget,
  snapDashboardWidgetSpan,
  type DashboardDragCandidate,
} from "~/utils/dashboardDrag";
import type {
  DashboardWidgetId,
  DashboardWidgetLayout,
  DashboardWidgetPlacement,
  DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

interface DragState {
  widgetId: DashboardWidgetId;
  targetId: DashboardWidgetId | null;
  placement: DashboardWidgetPlacement | null;
}

interface ResizeState {
  widgetId: DashboardWidgetId;
  startSpan: DashboardWidgetSpan;
  startX: number;
  columnWidth: number;
  gap: number;
  span: DashboardWidgetSpan;
}

const props = withDefaults(defineProps<{
  widgets: DashboardWidgetLayout[];
  editMode?: boolean;
}>(), {
  editMode: false,
});

const emit = defineEmits<{
  reorder: [sourceId: DashboardWidgetId, targetId: DashboardWidgetId, placement: DashboardWidgetPlacement];
  resize: [widgetId: DashboardWidgetId, span: DashboardWidgetSpan];
}>();

const gridRef = ref<HTMLElement | null>(null);
const dragState = ref<DragState | null>(null);
const resizeState = ref<ResizeState | null>(null);
let activeHandle: HTMLElement | null = null;
let activePointerId: number | null = null;

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetWidthLabel(span: DashboardWidgetSpan): string {
  return `${span} ${span === 1 ? "column" : "columns"}`;
}

function setBodyClass(className: string, active: boolean) {
  if (typeof document === "undefined") return;
  const classList = document.body?.classList as DOMTokenList | undefined;
  if (!classList) return;
  if (active) {
    classList.add(className);
  } else {
    classList.remove(className);
  }
}

function readGap(): number {
  const grid = gridRef.value;
  if (!grid) return 16;
  try {
    const view = grid.ownerDocument?.defaultView;
    if (!view || typeof view.getComputedStyle !== "function") return 16;
    const styles = view.getComputedStyle(grid);
    const parsed = Number.parseFloat(styles.columnGap || styles.gap || "");
    return Number.isFinite(parsed) ? parsed : 16;
  } catch {
    return 16;
  }
}

function readMetrics(): { columnWidth: number; gap: number } | null {
  const grid = gridRef.value;
  if (!grid) return null;
  const rect = grid.getBoundingClientRect();
  const gap = readGap();
  const columnWidth = (rect.width - gap * 2) / 3;
  if (!Number.isFinite(columnWidth) || columnWidth <= 0) return null;
  return { columnWidth, gap };
}

function readCandidates(): DashboardDragCandidate[] {
  const grid = gridRef.value;
  if (!grid) return [];
  const candidates: DashboardDragCandidate[] = [];
  const elements = Array.from(grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"));
  for (const element of elements) {
    const widgetId = element.dataset.widgetId;
    if (!widgetId) continue;
    const rect = element.getBoundingClientRect();
    candidates.push({
      widgetId: widgetId as DashboardWidgetId,
      rect: {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
      },
    });
  }
  return candidates;
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  event.preventDefault();
  cancelActiveInteraction();
}

function bindHandle(handle: HTMLElement, pointerId?: number) {
  activeHandle = handle;
  activePointerId = typeof pointerId === "number" ? pointerId : null;
  handle.addEventListener("pointermove", handlePointerMove);
  handle.addEventListener("pointerup", handlePointerUp);
  handle.addEventListener("pointercancel", handlePointerCancel);
  handle.addEventListener("lostpointercapture", handlePointerCancel);
  if (activePointerId !== null) {
    try {
      handle.setPointerCapture?.(activePointerId);
    } catch {
      activePointerId = null;
    }
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("keydown", handleGlobalKeydown);
  }
}

function unbindHandle() {
  if (activeHandle) {
    activeHandle.removeEventListener("pointermove", handlePointerMove);
    activeHandle.removeEventListener("pointerup", handlePointerUp);
    activeHandle.removeEventListener("pointercancel", handlePointerCancel);
    activeHandle.removeEventListener("lostpointercapture", handlePointerCancel);
    if (activePointerId !== null) {
      try {
        activeHandle.releasePointerCapture?.(activePointerId);
      } catch {
        activePointerId = null;
      }
    }
  }
  activeHandle = null;
  activePointerId = null;
  if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
  setBodyClass("dashboard-dragging", false);
  setBodyClass("dashboard-resizing", false);
}

function finishInteraction() {
  dragState.value = null;
  resizeState.value = null;
  unbindHandle();
}

function cancelActiveInteraction() {
  const resize = resizeState.value;
  if (resize) {
    emit("resize", resize.widgetId, resize.startSpan);
  }
  finishInteraction();
}

function startDrag(widgetId: DashboardWidgetId, event: PointerEvent) {
  if (!props.editMode) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  cancelActiveInteraction();
  const handle = event.currentTarget as HTMLElement | null;
  dragState.value = { widgetId, targetId: null, placement: null };
  if (handle) bindHandle(handle, event.pointerId);
  setBodyClass("dashboard-dragging", true);
}

function updateDragTarget(clientX: number, clientY: number) {
  const state = dragState.value;
  if (!state) return;
  const target = findDashboardDropTarget(
    { x: clientX, y: clientY },
    readCandidates(),
    state.widgetId,
  );
  state.targetId = target?.widgetId ?? null;
  state.placement = target?.placement ?? null;
}

function startResize(widgetId: DashboardWidgetId, event: PointerEvent) {
  if (!props.editMode) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  cancelActiveInteraction();
  const widget = props.widgets.find((item) => item.widgetId === widgetId);
  if (!widget) return;
  const metrics = readMetrics();
  if (!metrics) return;
  const handle = event.currentTarget as HTMLElement | null;
  resizeState.value = {
    widgetId,
    startSpan: widget.span,
    startX: event.clientX,
    columnWidth: metrics.columnWidth,
    gap: metrics.gap,
    span: widget.span,
  };
  if (handle) bindHandle(handle, event.pointerId);
  setBodyClass("dashboard-resizing", true);
}

function updateResizeFromPointer(event: PointerEvent) {
  const resize = resizeState.value;
  if (!resize) return;
  const nextSpan = snapDashboardWidgetSpan(
    resize.startSpan,
    event.clientX - resize.startX,
    resize.columnWidth,
    resize.gap,
  );
  if (nextSpan !== resize.span) {
    resize.span = nextSpan;
    emit("resize", resize.widgetId, nextSpan);
  }
}

function handlePointerMove(event: PointerEvent) {
  if (resizeState.value) {
    updateResizeFromPointer(event);
    return;
  }
  if (dragState.value) {
    updateDragTarget(event.clientX, event.clientY);
  }
}

function handlePointerUp(event: PointerEvent) {
  if (resizeState.value) {
    updateResizeFromPointer(event);
    finishInteraction();
    return;
  }
  const state = dragState.value;
  if (!state) {
    finishInteraction();
    return;
  }
  updateDragTarget(event.clientX, event.clientY);
  const targetId = state.targetId;
  const placement = state.placement;
  const sourceId = state.widgetId;
  finishInteraction();
  if (targetId && placement && targetId !== sourceId) {
    emit("reorder", sourceId, targetId, placement);
  }
}

function handlePointerCancel() {
  cancelActiveInteraction();
}

function onResizeKeydown(widgetId: DashboardWidgetId, event: KeyboardEvent) {
  if (!props.editMode) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const widget = props.widgets.find((item) => item.widgetId === widgetId);
  if (!widget) return;
  const delta = event.key === "ArrowLeft" ? -1 : 1;
  const nextSpan = Math.min(3, Math.max(1, widget.span + delta)) as DashboardWidgetSpan;
  if (nextSpan !== widget.span) {
    emit("resize", widgetId, nextSpan);
  }
}

onBeforeUnmount(() => {
  dragState.value = null;
  resizeState.value = null;
  unbindHandle();
});
</script>

<template>
  <section
    ref="gridRef"
    class="dashboard-grid"
    :class="{
      'dashboard-grid--editing': props.editMode,
      'dashboard-grid--dragging': Boolean(dragState),
      'dashboard-grid--resizing': Boolean(resizeState),
    }"
    aria-label="Household summary"
  >
    <div
      v-for="widget in props.widgets"
      :key="widget.widgetId"
      class="dashboard-widget"
      :class="[
        `dashboard-widget--span-${widget.span}`,
        {
          'dashboard-widget--editing': props.editMode,
          'dashboard-widget--dragging': dragState?.widgetId === widget.widgetId,
          'dashboard-widget--drop-before':
            dragState?.targetId === widget.widgetId && dragState.placement === 'before',
          'dashboard-widget--drop-after':
            dragState?.targetId === widget.widgetId && dragState.placement === 'after',
          'dashboard-widget--resizing': resizeState?.widgetId === widget.widgetId,
        },
      ]"
      :style="{ '--widget-span': widget.span }"
      :data-widget-id="widget.widgetId"
      :data-span="widget.span"
    >
      <div class="dashboard-widget__content">
        <component :is="getDashboardWidgetDefinition(widget.widgetId).component" />
      </div>

      <template v-if="props.editMode">
        <div
          class="dashboard-widget__drag-handle"
          aria-hidden="true"
          :title="`Drag to reorder ${widgetTitle(widget.widgetId)}`"
          @pointerdown="startDrag(widget.widgetId, $event)"
        >
          <Icon name="grip" :size="16" />
        </div>
        <button
          type="button"
          class="dashboard-widget__resize-handle"
          :aria-label="`Resize ${widgetTitle(widget.widgetId)} width (currently ${widgetWidthLabel(widget.span)})`"
          :title="`${widgetWidthLabel(widget.span)} — drag or use arrow keys`"
          @pointerdown.stop="startResize(widget.widgetId, $event)"
          @keydown="onResizeKeydown(widget.widgetId, $event)"
        >
          <Icon name="resize" :size="14" />
        </button>
        <span
          v-if="dragState?.widgetId === widget.widgetId"
          class="dashboard-widget__drag-badge"
          aria-hidden="true"
        >
          Moving {{ widgetTitle(widget.widgetId) }}
        </span>
        <span
          v-if="resizeState?.widgetId === widget.widgetId"
          class="dashboard-widget__resize-badge"
          aria-hidden="true"
        >
          {{ widgetWidthLabel(resizeState.span) }}
        </span>
      </template>
    </div>
  </section>
</template>
