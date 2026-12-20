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
  buildDashboardDropPreview,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
  type DashboardWidgetPlacement,
  type DashboardWidgetResizeAdjustment,
  type DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

interface DragState {
  widgetId: DashboardWidgetId;
  targetId: DashboardWidgetId | null;
  requestedPlacement: DashboardWidgetPlacement | null;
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
  toggle: [widgetId: DashboardWidgetId];
}>();

const gridRef = ref<HTMLElement | null>(null);
const dragState = ref<DragState | null>(null);
const dragPreviewWidgets = ref<DashboardWidgetLayout[] | null>(null);
const dragPreviewResized = ref<DashboardWidgetResizeAdjustment[]>([]);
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

function isPreviewResized(widgetId: DashboardWidgetId): boolean {
  return dragPreviewResized.value.some((adjustment) => adjustment.widgetId === widgetId);
}

const displayWidgets = computed<DashboardWidgetLayout[]>(() =>
  dragPreviewWidgets.value ?? props.widgets,
);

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

function allowsGridSharing(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return !window.matchMedia("(max-width: 800px)").matches;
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
  expectedWidgets: DashboardWidgetLayout[],
) {
  nextTick(() => {
    if (token !== previewAnimationToken) return;
    if (!dragState.value || dragState.value.widgetId !== sourceId) return;
    const current = dragPreviewWidgets.value;
    if (
      !current ||
      current.length !== expectedWidgets.length ||
      current.some(
        (widget, index) =>
          widget.widgetId !== expectedWidgets[index]?.widgetId ||
          widget.span !== expectedWidgets[index]?.span,
      )
    ) {
      return;
    }
    if (prefersReducedMotion()) return;
    const grid = gridRef.value;
    if (!grid) return;
    const elements = Array.from(grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"));
    for (const element of elements) {
      const widgetId = element.dataset.widgetId as DashboardWidgetId | undefined;
      if (!widgetId) continue;
      const previous = previousRects.get(widgetId);
      if (!previous) continue;
      const currentRect = element.getBoundingClientRect();
      const deltaX = previous.left - currentRect.left;
      const deltaY = previous.top - currentRect.top;
      if (Math.abs(deltaX) < 1 && Math.abs(deltaY) < 1) continue;
      if (typeof element.animate !== "function") continue;
      const existing = runningAnimations.get(element);
      if (existing) existing.cancel();
      const animation = element.animate(
        [{ transform: `translate(${deltaX}px, ${deltaY}px)` }, { transform: "translate(0, 0)" }],
        { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" },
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

function layoutsEqual(
  left: readonly DashboardWidgetLayout[],
  right: readonly DashboardWidgetLayout[],
) {
  return (
    left.length === right.length &&
    left.every(
      (widget, index) =>
        widget.widgetId === right[index]?.widgetId &&
        widget.span === right[index]?.span,
    )
  );
}

function updatePreviewLayout(
  nextWidgets: DashboardWidgetLayout[],
  sourceId: DashboardWidgetId,
) {
  const current = dragPreviewWidgets.value ?? props.widgets;
  if (layoutsEqual(current, nextWidgets)) return;
  const previousRects = captureCurrentRects();
  cancelPreviewAnimations();
  const cloned = nextWidgets.map((widget) => ({ ...widget }));
  dragPreviewWidgets.value = cloned;
  const token = ++previewAnimationToken;
  animatePreviewReorder(previousRects, sourceId, token, cloned);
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
  dragPreviewWidgets.value = null;
  dragPreviewResized.value = [];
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
  dragState.value = {
    widgetId,
    targetId: null,
    requestedPlacement: null,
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
  const nextRequestedPlacement = target?.placement ?? null;
  if (
    state.targetId === nextTargetId &&
    state.requestedPlacement === nextRequestedPlacement
  ) {
    return;
  }
  state.targetId = nextTargetId;
  state.requestedPlacement = nextRequestedPlacement;
  if (nextTargetId && nextRequestedPlacement) {
    const preview = buildDashboardDropPreview(
      props.widgets,
      state.widgetId,
      nextTargetId,
      nextRequestedPlacement,
      { allowTargetResize: allowsGridSharing() },
    );
    state.placement = preview.placement;
    dragPreviewResized.value = preview.resized;
    updatePreviewLayout(preview.widgets, state.widgetId);
  } else {
    state.placement = null;
    dragPreviewResized.value = [];
    updatePreviewLayout(props.widgets, state.widgetId);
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
  const resized = [...dragPreviewResized.value];
  finishInteraction();
  if (targetId && placement && targetId !== sourceId) {
    for (const adjustment of resized) {
      if (widgetSpan(adjustment.widgetId) !== adjustment.span) {
        emit("resize", adjustment.widgetId, adjustment.span);
      }
    }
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

function onWidthChange(widgetId: DashboardWidgetId, event: Event) {
  const value = Number((event.target as HTMLSelectElement).value);
  if (value === 1 || value === 2 || value === 3) {
    emit("resize", widgetId, value);
  }
}

function moveVisibleWidget(widgetId: DashboardWidgetId, direction: -1 | 1) {
  if (!props.editMode) return;
  const index = props.widgets.findIndex((widget) => widget.widgetId === widgetId);
  if (index < 0) return;
  const neighbor = props.widgets[index + direction];
  if (!neighbor) return;
  emit("reorder", widgetId, neighbor.widgetId, direction < 0 ? "before" : "after");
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
      v-for="(widget, index) in displayWidgets"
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
          'dashboard-widget--auto-resized': isPreviewResized(widget.widgetId),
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
          v-if="dragState?.widgetId === widget.widgetId"
          class="dashboard-widget__drop-slot-label"
          aria-hidden="true"
        >
          Drop here
        </span>
        <span
          v-if="resizeState?.widgetId === widget.widgetId"
          class="dashboard-widget__resize-badge"
          aria-hidden="true"
        >
          {{ widgetWidthLabel(resizeState.span) }}
        </span>
        <span
          v-else-if="isPreviewResized(widget.widgetId)"
          class="dashboard-widget__auto-resize-badge"
          aria-hidden="true"
        >
          Resized to {{ widgetWidthLabel(widget.span) }}
        </span>
      </template>

      <div v-if="props.editMode" class="dashboard-widget__edit-controls">
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          :aria-label="`Hide ${widgetTitle(widget.widgetId)}`"
          @click="emit('toggle', widget.widgetId)"
        >
          <Icon name="eye-off" :size="14" />
          Hide
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          :disabled="index === 0"
          :aria-label="`Move ${widgetTitle(widget.widgetId)} up`"
          @click="moveVisibleWidget(widget.widgetId, -1)"
        >
          <Icon name="arrow-up" :size="14" />
        </button>
        <button
          type="button"
          class="hhb-btn hhb-btn--secondary hhb-btn--sm"
          :disabled="index === displayWidgets.length - 1"
          :aria-label="`Move ${widgetTitle(widget.widgetId)} down`"
          @click="moveVisibleWidget(widget.widgetId, 1)"
        >
          <Icon name="arrow-down" :size="14" />
        </button>
        <label
          :for="`dashboard-span-${widget.widgetId}`"
          class="dashboard-widget__width-label"
        >
          Width
        </label>
        <select
          :id="`dashboard-span-${widget.widgetId}`"
          class="dashboard-widget__width-select"
          :value="widget.span"
          :aria-label="`Width for ${widgetTitle(widget.widgetId)}`"
          @change="onWidthChange(widget.widgetId, $event)"
        >
          <option :value="1">1 column</option>
          <option :value="2">2 columns</option>
          <option :value="3">3 columns</option>
        </select>
      </div>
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
