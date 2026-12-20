<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "~/components/Icon.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import {
  findDashboardDropTarget,
  snapDashboardWidgetSpan,
  type DashboardDragCandidate,
  type DashboardGridRowGeometry,
} from "~/utils/dashboardDrag";
import {
  buildDashboardDropPreview,
  computeDashboardWidgetPlacements,
  type DashboardWidgetGridPlacement,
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
  sameRow: boolean;
  pointerX: number;
  pointerY: number;
  overHiddenTray: boolean;
  sourceHidden: boolean;
  dropOnEmptyGrid: boolean;
}

interface GridCellOverlay {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  active: boolean;
}

interface ResizeState {
  widgetId: DashboardWidgetId;
  startSpan: DashboardWidgetSpan;
  startX: number;
  columnWidth: number;
  gap: number;
  span: DashboardWidgetSpan;
}

interface PendingDrag {
  widgetId: DashboardWidgetId;
  sourceHidden: boolean;
  startX: number;
  startY: number;
}

const DRAG_ACTIVATION_DISTANCE = 5;

const props = withDefaults(defineProps<{
  widgets: DashboardWidgetLayout[];
  hiddenWidgets?: DashboardWidgetLayout[];
  editMode?: boolean;
}>(), {
  hiddenWidgets: () => [],
  editMode: false,
});

const emit = defineEmits<{
  reorder: [sourceId: DashboardWidgetId, targetId: DashboardWidgetId, placement: DashboardWidgetPlacement];
  resize: [widgetId: DashboardWidgetId, span: DashboardWidgetSpan];
  toggle: [widgetId: DashboardWidgetId];
}>();

const gridRef = ref<HTMLElement | null>(null);
const hiddenTrayRef = ref<HTMLElement | null>(null);
const dragState = ref<DragState | null>(null);
const dragPreviewWidgets = ref<DashboardWidgetLayout[] | null>(null);
const dragPreviewResized = ref<DashboardWidgetResizeAdjustment[]>([]);
const resizeState = ref<ResizeState | null>(null);
const gridCells = ref<GridCellOverlay[]>([]);
const measuredLayout = ref<MeasuredGridLayout | null>(null);
let activeHandle: HTMLElement | null = null;
let activePointerId: number | null = null;
let pendingDrag: PendingDrag | null = null;
let dragEdgeMargin = 8;
let dragBaseWidgets: DashboardWidgetLayout[] = [];
let lastPointerEvent: Event | null = null;
let previewAnimationToken = 0;
const runningAnimations = new Map<HTMLElement, Animation>();

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetWidthLabel(span: DashboardWidgetSpan): string {
  return `${span} ${span === 1 ? "column" : "columns"}`;
}

function findWidget(widgetId: DashboardWidgetId): DashboardWidgetLayout | undefined {
  return (
    props.widgets.find((widget) => widget.widgetId === widgetId) ??
    props.hiddenWidgets.find((widget) => widget.widgetId === widgetId)
  );
}

function widgetSpan(widgetId: DashboardWidgetId): DashboardWidgetSpan {
  return findWidget(widgetId)?.span ?? 1;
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

interface MeasuredGridLayout {
  gridRect: DOMRect;
  gap: number;
  placements: Map<DashboardWidgetId, DashboardWidgetGridPlacement>;
  rows: DashboardGridRowGeometry[];
}

function measureGridLayout(widgets: readonly DashboardWidgetLayout[]): MeasuredGridLayout | null {
  const grid = gridRef.value;
  if (!grid || widgets.length === 0) return null;
  const gridRect = grid.getBoundingClientRect();
  if (gridRect.width <= 0) return null;
  const gap = readGap();
  const placements = computeDashboardWidgetPlacements(widgets);
  const rowBounds = new Map<number, { top: number; bottom: number }>();
  const elements = Array.from(grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"));
  for (const element of elements) {
    const widgetId = element.dataset.widgetId as DashboardWidgetId | undefined;
    if (!widgetId) continue;
    const placement = placements.get(widgetId);
    if (!placement) continue;
    const rect = element.getBoundingClientRect();
    if (rect.height <= 0) continue;
    const current = rowBounds.get(placement.row);
    rowBounds.set(placement.row, {
      top: Math.min(current?.top ?? rect.top, rect.top),
      bottom: Math.max(current?.bottom ?? rect.bottom, rect.bottom),
    });
  }
  const rows = [...rowBounds.entries()]
    .map(([row, bounds]) => ({ row, ...bounds }))
    .sort((left, right) => left.row - right.row);
  if (rows.length === 0) return null;
  return { gridRect, gap, placements, rows };
}

function readCandidates(): DashboardDragCandidate[] {
  const grid = gridRef.value;
  if (!grid) return [];
  const candidates: DashboardDragCandidate[] = [];
  const elements = Array.from(
    grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"),
  );
  for (const element of elements) {
    const widgetId = element.dataset.widgetId as DashboardWidgetId | undefined;
    if (!widgetId) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) continue;
    candidates.push({
      widgetId,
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

function pointInRect(clientX: number, clientY: number, rect: DOMRect | undefined): boolean {
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return (
    clientX >= rect.left &&
    clientX <= rect.left + rect.width &&
    clientY >= rect.top &&
    clientY <= rect.top + rect.height
  );
}

function pointInHiddenTray(clientX: number, clientY: number): boolean {
  return pointInRect(clientX, clientY, hiddenTrayRef.value?.getBoundingClientRect());
}

function pointInGrid(clientX: number, clientY: number): boolean {
  return pointInRect(clientX, clientY, gridRef.value?.getBoundingClientRect());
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
  pendingDrag = null;
  dragState.value = null;
  dragPreviewWidgets.value = null;
  dragPreviewResized.value = [];
  dragEdgeMargin = 8;
  dragBaseWidgets = [];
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

function onCardPointerDown(widgetId: DashboardWidgetId, event: PointerEvent) {
  startDrag(widgetId, event);
}

function activatePendingDrag(event: PointerEvent) {
  const pending = pendingDrag;
  if (!pending) return;
  const widget = findWidget(pending.widgetId);
  if (!widget) {
    pendingDrag = null;
    finishInteraction();
    return;
  }
  pendingDrag = null;
  dragEdgeMargin = readGap() / 2;
  dragBaseWidgets = pending.sourceHidden ? [...props.widgets, widget] : props.widgets;
  dragState.value = {
    widgetId: pending.widgetId,
    targetId: null,
    requestedPlacement: null,
    placement: null,
    sameRow: false,
    pointerX: event.clientX,
    pointerY: event.clientY,
    overHiddenTray: false,
    sourceHidden: pending.sourceHidden,
    dropOnEmptyGrid: false,
  };
  setBodyClass("dashboard-dragging", true);
  measureGridCells();
}

function startDrag(widgetId: DashboardWidgetId, event: PointerEvent) {
  if (!props.editMode) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  cancelActiveInteraction();
  const widget = findWidget(widgetId);
  if (!widget) return;
  const sourceHidden = !props.widgets.some((item) => item.widgetId === widgetId);
  const handle = event.currentTarget as HTMLElement | null;
  pendingDrag = {
    widgetId,
    sourceHidden,
    startX: event.clientX,
    startY: event.clientY,
  };
  if (handle) bindHandle(handle, event.pointerId);
}

function buildPreviewCandidates(measured: MeasuredGridLayout | null): DashboardDragCandidate[] {
  if (!measured) return readCandidates();
  const { gridRect, gap, placements, rows } = measured;
  const columnWidth = (gridRect.width - gap * 2) / 3;
  if (!Number.isFinite(columnWidth) || columnWidth <= 0) {
    return readCandidates();
  }
  const rowMap = new Map(rows.map((row) => [row.row, row] as const));
  const candidates: DashboardDragCandidate[] = [];
  for (const [widgetId, placement] of placements) {
    const row = rowMap.get(placement.row);
    if (!row) continue;
    candidates.push({
      widgetId,
      rect: {
        left: gridRect.left + placement.col * (columnWidth + gap),
        top: row.top,
        width:
          placement.span * columnWidth + (placement.span - 1) * gap,
        height: row.bottom - row.top,
      },
    });
  }
  return candidates;
}

function pointInExpandedRect(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  margin: number,
): boolean {
  return (
    clientX >= rect.left - margin &&
    clientX <= rect.left + rect.width + margin &&
    clientY >= rect.top - margin &&
    clientY <= rect.top + rect.height + margin
  );
}

function updateDragTarget(clientX: number, clientY: number) {
  const state = dragState.value;
  if (!state) return;
  state.pointerX = clientX;
  state.pointerY = clientY;

  if (pointInHiddenTray(clientX, clientY)) {
    const highlight = !state.sourceHidden;
    if (
      state.overHiddenTray !== highlight ||
      state.targetId !== null ||
      state.requestedPlacement !== null ||
      state.dropOnEmptyGrid
    ) {
      state.overHiddenTray = highlight;
      state.targetId = null;
      state.requestedPlacement = null;
      state.placement = null;
      state.sameRow = false;
      state.dropOnEmptyGrid = false;
      dragPreviewResized.value = [];
      updatePreviewLayout(props.widgets, state.widgetId);
    }
    return;
  }
  state.overHiddenTray = false;

  const insideGrid = pointInGrid(clientX, clientY);
  const candidates = buildPreviewCandidates(measuredLayout.value);
  let target: { widgetId: DashboardWidgetId; placement: DashboardWidgetPlacement } | null = null;

  if (!state.sourceHidden || insideGrid) {
    if (state.targetId && state.requestedPlacement) {
      const currentTarget = candidates.find(
        (candidate) => candidate.widgetId === state.targetId,
      );
      const sourceCandidate = candidates.find(
        (candidate) => candidate.widgetId === state.widgetId,
      );
      const insideCurrent =
        currentTarget &&
        pointInExpandedRect(clientX, clientY, currentTarget.rect, dragEdgeMargin);
      const insideSource =
        sourceCandidate &&
        pointInExpandedRect(clientX, clientY, sourceCandidate.rect, dragEdgeMargin);
      if (insideCurrent || insideSource) {
        const sameRow = currentTarget
          ? clientY >= currentTarget.rect.top - dragEdgeMargin &&
            clientY <=
              currentTarget.rect.top + currentTarget.rect.height + dragEdgeMargin
          : state.sameRow;
        if (state.sameRow !== sameRow && state.requestedPlacement) {
          state.sameRow = sameRow;
          const preview = buildDashboardDropPreview(
            dragBaseWidgets,
            state.widgetId,
            state.targetId,
            state.requestedPlacement,
            { allowTargetResize: allowsGridSharing() && sameRow },
          );
          state.placement = preview.placement;
          dragPreviewResized.value = preview.resized;
          updatePreviewLayout(preview.widgets, state.widgetId);
        }
        return;
      }
    }
    target = findDashboardDropTarget(
      { x: clientX, y: clientY },
      candidates,
      state.widgetId,
    );
  }

  if (target) {
    const candidate = candidates.find(
      (item) => item.widgetId === target.widgetId,
    );
    const sameRow = candidate
      ? clientY >= candidate.rect.top - dragEdgeMargin &&
        clientY <= candidate.rect.top + candidate.rect.height + dragEdgeMargin
      : true;
    const nextTargetId = target.widgetId;
    const nextRequestedPlacement = target.placement;
    if (
      state.targetId === nextTargetId &&
      state.requestedPlacement === nextRequestedPlacement &&
      state.sameRow === sameRow &&
      !state.dropOnEmptyGrid
    ) {
      return;
    }
    state.targetId = nextTargetId;
    state.requestedPlacement = nextRequestedPlacement;
    state.sameRow = sameRow;
    state.dropOnEmptyGrid = false;
    const preview = buildDashboardDropPreview(
      dragBaseWidgets,
      state.widgetId,
      nextTargetId,
      nextRequestedPlacement,
      { allowTargetResize: allowsGridSharing() && sameRow },
    );
    state.placement = preview.placement;
    dragPreviewResized.value = preview.resized;
    updatePreviewLayout(preview.widgets, state.widgetId);
    return;
  }

  if (state.sourceHidden && insideGrid) {
    if (state.dropOnEmptyGrid && state.targetId === null) return;
    state.targetId = null;
    state.requestedPlacement = null;
    state.placement = null;
    state.sameRow = false;
    state.dropOnEmptyGrid = true;
    dragPreviewResized.value = [];
    const sourceWidget = findWidget(state.widgetId);
    updatePreviewLayout(sourceWidget ? [sourceWidget] : props.widgets, state.widgetId);
    return;
  }

  if (
    state.dropOnEmptyGrid ||
    state.targetId !== null ||
    state.requestedPlacement !== null
  ) {
    state.targetId = null;
    state.requestedPlacement = null;
    state.placement = null;
    state.sameRow = false;
    state.dropOnEmptyGrid = false;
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
  if (pendingDrag) {
    const deltaX = event.clientX - pendingDrag.startX;
    const deltaY = event.clientY - pendingDrag.startY;
    if (Math.hypot(deltaX, deltaY) < DRAG_ACTIVATION_DISTANCE) return;
    activatePendingDrag(event);
    updateDragTarget(event.clientX, event.clientY);
    return;
  }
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
  if (pendingDrag) {
    finishInteraction();
    return;
  }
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
  const sourceId = state.widgetId;
  if (state.overHiddenTray) {
    const sourceVisible = props.widgets.some((widget) => widget.widgetId === sourceId);
    finishInteraction();
    if (sourceVisible) {
      emit("toggle", sourceId);
    }
    return;
  }
  const targetId = state.targetId;
  const placement = state.placement;
  const sourceHidden = state.sourceHidden;
  const dropOnEmptyGrid = state.dropOnEmptyGrid;
  const resized = [...dragPreviewResized.value];
  finishInteraction();
  if (dropOnEmptyGrid && sourceHidden) {
    emit("toggle", sourceId);
    return;
  }
  if (targetId && placement && targetId !== sourceId) {
    for (const adjustment of resized) {
      if (widgetSpan(adjustment.widgetId) !== adjustment.span) {
        emit("resize", adjustment.widgetId, adjustment.span);
      }
    }
    emit("reorder", sourceId, targetId, placement);
    if (sourceHidden) {
      emit("toggle", sourceId);
    }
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

function measureGridCells() {
  if (!props.editMode) {
    measuredLayout.value = null;
    gridCells.value = [];
    return;
  }
  const widgets = displayWidgets.value;
  const measured = measureGridLayout(widgets);
  if (!measured) {
    measuredLayout.value = null;
    gridCells.value = [];
    return;
  }
  measuredLayout.value = measured;
  const { gridRect, gap, placements, rows } = measured;
  const columnWidth = (gridRect.width - gap * 2) / 3;
  if (!Number.isFinite(columnWidth) || columnWidth <= 0) {
    gridCells.value = [];
    return;
  }
  const sourcePlacement =
    dragState.value &&
    dragPreviewWidgets.value &&
    !dragState.value.overHiddenTray
      ? placements.get(dragState.value.widgetId)
      : undefined;
  const cells: GridCellOverlay[] = [];
  for (const rowGeometry of rows) {
    for (let col = 0; col < 3; col += 1) {
      cells.push({
        key: `${rowGeometry.row}-${col}`,
        left: col * (columnWidth + gap),
        top: rowGeometry.top - gridRect.top,
        width: columnWidth,
        height: rowGeometry.bottom - rowGeometry.top,
        active: Boolean(
          sourcePlacement &&
            sourcePlacement.row === rowGeometry.row &&
            col >= sourcePlacement.col &&
            col < sourcePlacement.col + sourcePlacement.span,
        ),
      });
    }
  }
  gridCells.value = cells;
}

watch(
  [
    () => props.editMode,
    displayWidgets,
    dragPreviewWidgets,
    () => dragState.value?.widgetId ?? null,
  ],
  () => {
    measureGridCells();
  },
  { flush: "post", immediate: true },
);

function handleGridResize() {
  measureGridCells();
}

let gridResizeObserver: ResizeObserver | null = null;

onMounted(() => {
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("resize", handleGridResize);
  }
  if (typeof ResizeObserver !== "undefined" && gridRef.value) {
    gridResizeObserver = new ResizeObserver(() => {
      measureGridCells();
    });
    gridResizeObserver.observe(gridRef.value);
  }
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
    window.removeEventListener("resize", handleGridResize);
  }
  gridResizeObserver?.disconnect();
  gridResizeObserver = null;
  finishInteraction();
});
</script>

<template>
  <div class="dashboard-grid-shell">
    <section
      ref="gridRef"
      class="dashboard-grid"
      :class="{
        'dashboard-grid--editing': props.editMode,
        'dashboard-grid--empty': props.editMode && displayWidgets.length === 0,
        'dashboard-grid--dragging': Boolean(dragState),
        'dashboard-grid--resizing': Boolean(resizeState),
      }"
      aria-label="Household summary"
    >
      <div
        v-if="props.editMode && gridCells.length > 0"
        class="dashboard-grid-drop-cells"
        aria-hidden="true"
      >
        <span
          v-for="cell in gridCells"
          :key="cell.key"
          class="dashboard-grid-cell"
          :class="{ 'dashboard-grid-cell--active': cell.active }"
          :style="{
            left: `${cell.left}px`,
            top: `${cell.top}px`,
            width: `${cell.width}px`,
            height: `${cell.height}px`,
          }"
        />
      </div>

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
            'dashboard-widget--auto-resized': isPreviewResized(widget.widgetId),
          },
        ]"
        :style="{ '--widget-span': widget.span }"
        :data-widget-id="widget.widgetId"
        :data-span="widget.span"
        @pointerdown="onCardPointerDown(widget.widgetId, $event)"
      >
        <div class="dashboard-widget__content">
          <component :is="getDashboardWidgetDefinition(widget.widgetId).component" />
        </div>

        <template v-if="props.editMode">
          <div
            class="dashboard-widget__drag-handle"
            aria-hidden="true"
            title="Drag to reorder"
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

    <div
      v-if="props.editMode"
      ref="hiddenTrayRef"
      class="dashboard-hidden-tray"
      :class="{
        'dashboard-hidden-tray--drop-active': dragState?.overHiddenTray,
        'dashboard-hidden-tray--empty': props.hiddenWidgets.length === 0,
        'dashboard-hidden-tray--floating': Boolean(dragState) && !dragState?.sourceHidden,
      }"
      role="group"
      aria-label="Hidden widgets"
    >
      <div class="dashboard-hidden-tray__header">
        <span class="dashboard-hidden-tray__title">Hidden widgets</span>
        <span class="dashboard-hidden-tray__hint">
          {{
            dragState?.overHiddenTray
              ? "Release to hide"
              : props.hiddenWidgets.length > 0
                ? "Drag a hidden widget into the grid to show it, or drag a card here to hide it"
                : "Drag a card here to hide it"
          }}
        </span>
      </div>
      <div
        v-if="props.hiddenWidgets.length > 0"
        class="dashboard-hidden-tray__items"
        role="list"
      >
        <div
          v-for="hidden in props.hiddenWidgets"
          :key="hidden.widgetId"
          class="dashboard-hidden-tray__item"
          role="listitem"
          :data-widget-id="hidden.widgetId"
        >
          <div
            class="dashboard-hidden-tray__chip"
            @pointerdown="startDrag(hidden.widgetId, $event)"
          >
            <Icon name="grip" :size="14" />
            <span class="dashboard-hidden-tray__name">{{ widgetTitle(hidden.widgetId) }}</span>
            <span class="dashboard-hidden-tray__width">{{ widgetWidthLabel(hidden.span) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
