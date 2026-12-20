<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import Icon from "~/components/Icon.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import {
  findDashboardDropTarget,
  snapDashboardWidgetSpan,
  type DashboardDragCandidate,
} from "~/utils/dashboardDrag";
import {
  reorderDashboardWidget,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
  type DashboardWidgetPlacement,
  type DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

interface DragState {
  widgetId: DashboardWidgetId;
  targetId: DashboardWidgetId | null;
  placement: DashboardWidgetPlacement | null;
  pointerX: number;
  pointerY: number;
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
const dragPreviewOrder = ref<DashboardWidgetId[] | null>(null);
const resizeState = ref<ResizeState | null>(null);
let activeHandle: HTMLElement | null = null;
let activePointerId: number | null = null;
let dragOriginCandidates: DashboardDragCandidate[] = [];
let lastPointerEvent: Event | null = null;
let previewAnimationToken = 0;
const runningAnimations = new Map<HTMLElement, Animation>();

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetWidthLabel(span: DashboardWidgetSpan): string {
  return `${span} ${span === 1 ? "column" : "columns"}`;
}

function widgetSpan(widgetId: DashboardWidgetId): DashboardWidgetSpan {
  return props.widgets.find((widget) => widget.widgetId === widgetId)?.span ?? 1;
}

const displayWidgets = computed<DashboardWidgetLayout[]>(() => {
  const order = dragPreviewOrder.value;
  if (!order) return props.widgets;
  const byId = new Map(props.widgets.map((widget) => [widget.widgetId, widget] as const));
  const ordered: DashboardWidgetLayout[] = [];
  for (const widgetId of order) {
    const widget = byId.get(widgetId);
    if (widget) ordered.push(widget);
  }
  for (const widget of props.widgets) {
    if (!order.includes(widget.widgetId)) {
      ordered.push(widget);
    }
  }
  return ordered;
});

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

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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

function captureCurrentRects(): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  const grid = gridRef.value;
  if (!grid) return rects;
  const elements = Array.from(grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"));
  for (const element of elements) {
    const widgetId = element.dataset.widgetId;
    if (!widgetId) continue;
    rects.set(widgetId, element.getBoundingClientRect());
  }
  return rects;
}

function cancelPreviewAnimations() {
  for (const [element, animation] of runningAnimations) {
    try {
      animation.cancel();
    } catch {
      runningAnimations.delete(element);
    }
  }
  runningAnimations.clear();
}

function animatePreviewReorder(
  previousRects: Map<string, DOMRect>,
  sourceId: DashboardWidgetId,
  token: number,
  expectedOrder: DashboardWidgetId[],
) {
  nextTick(() => {
    if (token !== previewAnimationToken) return;
    if (!dragState.value || dragState.value.widgetId !== sourceId) return;
    const currentOrder = dragPreviewOrder.value;
    if (
      !currentOrder ||
      currentOrder.length !== expectedOrder.length ||
      currentOrder.some((widgetId, index) => widgetId !== expectedOrder[index])
    ) {
      return;
    }
    if (prefersReducedMotion()) return;
    const grid = gridRef.value;
    if (!grid) return;
    const elements = Array.from(grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"));
    for (const element of elements) {
      const widgetId = element.dataset.widgetId as DashboardWidgetId | undefined;
      if (!widgetId || widgetId === sourceId) continue;
      const previous = previousRects.get(widgetId);
      if (!previous) continue;
      const current = element.getBoundingClientRect();
      const deltaX = previous.left - current.left;
      const deltaY = previous.top - current.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;
      if (typeof element.animate !== "function") continue;
      const existing = runningAnimations.get(element);
      if (existing) existing.cancel();
      const animation = element.animate(
        [{ transform: `translate(${deltaX}px, ${deltaY}px)` }, { transform: "translate(0, 0)" }],
        { duration: 180, easing: "cubic-bezier(0, 0, 0.2, 1)" },
      );
      runningAnimations.set(element, animation);
      animation.addEventListener("finish", () => {
        if (runningAnimations.get(element) === animation) {
          runningAnimations.delete(element);
        }
      });
    }
  });
}

function updatePreviewOrder(nextOrder: DashboardWidgetId[], sourceId: DashboardWidgetId) {
  const currentOrder = dragPreviewOrder.value ?? [];
  const isSameOrder =
    currentOrder.length === nextOrder.length &&
    currentOrder.every((widgetId, index) => widgetId === nextOrder[index]);
  if (isSameOrder) return;
  cancelPreviewAnimations();
  const previousRects = captureCurrentRects();
  dragPreviewOrder.value = nextOrder;
  const token = ++previewAnimationToken;
  animatePreviewReorder(previousRects, sourceId, token, nextOrder);
}

function isDuplicatePointerEvent(event: Event): boolean {
  if (lastPointerEvent === event) return true;
  lastPointerEvent = event;
  return false;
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
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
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
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerCancel);
    window.removeEventListener("keydown", handleGlobalKeydown);
  }
  setBodyClass("dashboard-dragging", false);
  setBodyClass("dashboard-resizing", false);
}

function finishInteraction() {
  previewAnimationToken += 1;
  lastPointerEvent = null;
  dragState.value = null;
  dragPreviewOrder.value = null;
  dragOriginCandidates = [];
  resizeState.value = null;
  cancelPreviewAnimations();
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
  dragOriginCandidates = readCandidates();
  dragPreviewOrder.value = props.widgets.map((widget) => widget.widgetId);
  dragState.value = {
    widgetId,
    targetId: null,
    placement: null,
    pointerX: event.clientX,
    pointerY: event.clientY,
  };
  if (handle) bindHandle(handle, event.pointerId);
  setBodyClass("dashboard-dragging", true);
}

function updateDragTarget(clientX: number, clientY: number) {
  const state = dragState.value;
  if (!state) return;
  state.pointerX = clientX;
  state.pointerY = clientY;
  const target = findDashboardDropTarget(
    { x: clientX, y: clientY },
    dragOriginCandidates,
    state.widgetId,
  );
  const nextTargetId = target?.widgetId ?? null;
  const nextPlacement = target?.placement ?? null;
  if (state.targetId === nextTargetId && state.placement === nextPlacement) return;
  state.targetId = nextTargetId;
  state.placement = nextPlacement;
  if (nextTargetId && nextPlacement) {
    const previewLayout = reorderDashboardWidget(
      props.widgets,
      state.widgetId,
      nextTargetId,
      nextPlacement,
    );
    updatePreviewOrder(
      previewLayout.map((widget) => widget.widgetId),
      state.widgetId,
    );
  } else {
    updatePreviewOrder(
      props.widgets.map((widget) => widget.widgetId),
      state.widgetId,
    );
  }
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
  if (isDuplicatePointerEvent(event)) return;
  if (resizeState.value) {
    updateResizeFromPointer(event);
    return;
  }
  if (dragState.value) {
    updateDragTarget(event.clientX, event.clientY);
  }
}

function handlePointerUp(event: PointerEvent) {
  if (isDuplicatePointerEvent(event)) return;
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

function handlePointerCancel(event?: Event) {
  if (event && isDuplicatePointerEvent(event)) return;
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
  finishInteraction();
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
      v-for="widget in displayWidgets"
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
          title="Drag to reorder"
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
          v-if="resizeState?.widgetId === widget.widgetId"
          class="dashboard-widget__resize-badge"
          aria-hidden="true"
        >
          {{ widgetWidthLabel(resizeState.span) }}
        </span>
      </template>
    </div>

    <div
      v-if="dragState"
      class="dashboard-drag-ghost"
      :style="{
        transform: `translate3d(${dragState.pointerX + 16}px, ${dragState.pointerY + 16}px, 0)`,
      }"
      aria-hidden="true"
    >
      <Icon name="grip" :size="16" />
      <span class="dashboard-drag-ghost__title">{{ widgetTitle(dragState.widgetId) }}</span>
      <span class="dashboard-drag-ghost__width">{{ widgetWidthLabel(widgetSpan(dragState.widgetId)) }}</span>
    </div>
  </section>
</template>
