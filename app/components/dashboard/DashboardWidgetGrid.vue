<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import Icon from "~/components/Icon.vue";
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import {
  HEARTHGRID_COLUMNS,
  HEARTHGRID_MAX_HEIGHT,
  HEARTHGRID_MAX_ROW,
  HEARTHGRID_MIN_HEIGHT,
  hearthGridReflow,
  hearthGridResolveDrop,
  hearthGridResolveResize,
  type HearthGridItem,
  type HearthGridResolution,
} from "~/utils/hearthgrid";
import type {
  DashboardWidgetId,
  DashboardWidgetLayout,
  DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

interface GridWidgetItem extends HearthGridItem {
  widget: DashboardWidgetLayout;
}

interface PendingDrag {
  widgetId: DashboardWidgetId;
  sourceHidden: boolean;
  startX: number;
  startY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
}

interface ActiveDrag {
  widgetId: DashboardWidgetId;
  sourceHidden: boolean;
  pointerX: number;
  pointerY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
  overHiddenTray: boolean;
}

interface ActiveResize {
  widgetId: DashboardWidgetId;
  axis: "width" | "height";
  startSpan: DashboardWidgetSpan;
  startHeight: number;
  previewSpan: DashboardWidgetSpan;
  previewHeight: number;
  startX: number;
  startY: number;
  columnWidth: number;
  rowHeight: number;
  gap: number;
}

interface GridCellOverlay {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
  active: boolean;
}

interface MeasuredGridGeometry {
  width: number;
  gap: number;
  rowHeight: number;
}

const DRAG_ACTIVATION_DISTANCE = 5;
const FALLBACK_ROW_HEIGHT = 84;
const FALLBACK_GAP = 16;

const props = withDefaults(defineProps<{
  widgets: DashboardWidgetLayout[];
  hiddenWidgets?: DashboardWidgetLayout[];
  editMode?: boolean;
}>(), {
  hiddenWidgets: () => [],
  editMode: false,
});

const emit = defineEmits<{
  applyLayout: [updates: DashboardWidgetLayout[]];
}>();

const gridRef = ref<HTMLElement | null>(null);
const hiddenTrayRef = ref<HTMLElement | null>(null);
const previewWidgets = ref<DashboardWidgetLayout[] | null>(null);
const dragState = ref<ActiveDrag | null>(null);
const resizeState = ref<ActiveResize | null>(null);
const gridGeometry = ref<MeasuredGridGeometry | null>(null);
let pendingDrag: PendingDrag | null = null;
let activeHandle: HTMLElement | null = null;
let activePointerId: number | null = null;
let lastPointerEvent: Event | null = null;
let previewAnimationToken = 0;
const runningAnimations = new Map<HTMLElement, Animation>();

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetWidthLabel(span: number): string {
  return `${span} ${span === 1 ? "column" : "columns"}`;
}

function widgetHeightLabel(height: number): string {
  return `${height} ${height === 1 ? "row" : "rows"}`;
}

function findWidget(widgetId: DashboardWidgetId): DashboardWidgetLayout | undefined {
  return (
    props.widgets.find((widget) => widget.widgetId === widgetId) ??
    props.hiddenWidgets.find((widget) => widget.widgetId === widgetId)
  );
}

function toGridWidgetItem(widget: DashboardWidgetLayout): GridWidgetItem {
  return {
    id: widget.widgetId,
    x: widget.x,
    y: widget.y,
    w: widget.span,
    h: widget.h,
    widget,
  };
}

function resolutionToLayout<T extends GridWidgetItem>(
  resolution: HearthGridResolution<T>,
  activatingId?: DashboardWidgetId,
): DashboardWidgetLayout[] {
  return resolution.items.map((item) => ({
    ...item.widget,
    x: item.x,
    y: item.y,
    span: item.w as DashboardWidgetSpan,
    h: item.h,
    visible: item.id === activatingId ? true : item.widget.visible,
  }));
}

function setBodyClass(className: string, active: boolean) {
  if (typeof document === "undefined") return;
  const classList = document.body?.classList as DOMTokenList | undefined;
  if (!classList) return;
  if (active) classList.add(className);
  else classList.remove(className);
}

function readGap(): number {
  const grid = gridRef.value;
  if (!grid) return FALLBACK_GAP;
  try {
    const view = grid.ownerDocument?.defaultView;
    if (!view || typeof view.getComputedStyle !== "function") return FALLBACK_GAP;
    const styles = view.getComputedStyle(grid);
    const parsed = Number.parseFloat(styles.columnGap || styles.gap || "");
    return Number.isFinite(parsed) ? parsed : FALLBACK_GAP;
  } catch {
    return FALLBACK_GAP;
  }
}

function readRowHeight(): number {
  const grid = gridRef.value;
  if (!grid) return FALLBACK_ROW_HEIGHT;
  try {
    const view = grid.ownerDocument?.defaultView;
    if (!view || typeof view.getComputedStyle !== "function") return FALLBACK_ROW_HEIGHT;
    const styles = view.getComputedStyle(grid);
    const parsed = Number.parseFloat(styles.gridAutoRows || "");
    return Number.isFinite(parsed) ? parsed : FALLBACK_ROW_HEIGHT;
  } catch {
    return FALLBACK_ROW_HEIGHT;
  }
}

function readGridMetrics(): {
  left: number;
  top: number;
  width: number;
  gap: number;
  rowHeight: number;
  columnWidth: number;
} | null {
  const grid = gridRef.value;
  if (!grid) return null;
  const rect = grid.getBoundingClientRect();
  if (rect.width <= 0) return null;
  const gap = readGap();
  const rowHeight = readRowHeight();
  const columnWidth = (rect.width - gap * 2) / HEARTHGRID_COLUMNS;
  if (!Number.isFinite(columnWidth) || columnWidth <= 0) return null;
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    gap,
    rowHeight,
    columnWidth,
  };
}

function pointInRect(
  clientX: number,
  clientY: number,
  rect: DOMRect | undefined,
): boolean {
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

function captureCurrentRects(): Map<string, DOMRect> {
  const rects = new Map<string, DOMRect>();
  const grid = gridRef.value;
  if (!grid) return rects;
  const elements = Array.from(
    grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"),
  );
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

function layoutsEqual(
  left: readonly DashboardWidgetLayout[],
  right: readonly DashboardWidgetLayout[],
): boolean {
  return (
    left.length === right.length &&
    left.every((widget, index) => {
      const other = right[index];
      return (
        other &&
        widget.widgetId === other.widgetId &&
        widget.x === other.x &&
        widget.y === other.y &&
        widget.span === other.span &&
        widget.h === other.h
      );
    })
  );
}

function animatePreview(
  previousRects: Map<string, DOMRect>,
  token: number,
  expectedWidgets: DashboardWidgetLayout[],
  skipId: DashboardWidgetId | null,
) {
  nextTick(() => {
    if (token !== previewAnimationToken) return;
    const current = previewWidgets.value;
    if (!current) return;
    if (!layoutsEqual(current, expectedWidgets)) return;
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    }
    const grid = gridRef.value;
    if (!grid) return;
    const elements = Array.from(
      grid.querySelectorAll<HTMLElement>(".dashboard-widget[data-widget-id]"),
    );
    for (const element of elements) {
      const widgetId = element.dataset.widgetId as DashboardWidgetId | undefined;
      if (!widgetId || widgetId === skipId) continue;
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
        [
          { transform: `translate(${deltaX}px, ${deltaY}px)` },
          { transform: "translate(0, 0)" },
        ],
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

function updatePreviewLayout(
  nextWidgets: DashboardWidgetLayout[],
  skipId: DashboardWidgetId | null = null,
) {
  const current = previewWidgets.value ?? props.widgets;
  if (layoutsEqual(current, nextWidgets)) return;
  const previousRects = captureCurrentRects();
  cancelPreviewAnimations();
  const cloned = nextWidgets.map((widget) => ({ ...widget }));
  previewWidgets.value = cloned;
  const token = ++previewAnimationToken;
  animatePreview(previousRects, token, cloned, skipId);
}

function clearPreviewLayout() {
  previewAnimationToken += 1;
  cancelPreviewAnimations();
  previewWidgets.value = null;
  measureGridGeometry();
}

const displayWidgets = computed<DashboardWidgetLayout[]>(
  () => previewWidgets.value ?? props.widgets,
);

const activePreviewWidget = computed<DashboardWidgetLayout | null>(() => {
  const activeId = dragState.value?.widgetId ?? resizeState.value?.widgetId;
  if (!activeId || !previewWidgets.value) return null;
  return previewWidgets.value.find((widget) => widget.widgetId === activeId) ?? null;
});

const gridDisplayWidgets = computed<DashboardWidgetLayout[]>(() => {
  const state = dragState.value;
  const source = state?.sourceHidden
    ? displayWidgets.value.filter((widget) => widget.widgetId !== state.widgetId)
    : displayWidgets.value;
  return source
    .map((widget, index) => ({ widget, index }))
    .sort(
      (first, second) =>
        first.widget.y - second.widget.y ||
        first.widget.x - second.widget.x ||
        first.index - second.index,
    )
    .map((entry) => entry.widget);
});

const floatingHiddenWidget = computed<DashboardWidgetLayout | null>(() => {
  const state = dragState.value;
  if (!state?.sourceHidden) return null;
  return findWidget(state.widgetId) ?? null;
});

function isFloatingSource(widgetId: DashboardWidgetId): boolean {
  const state = dragState.value;
  return Boolean(state && !state.sourceHidden && state.widgetId === widgetId);
}

function floatingStyle(state: ActiveDrag) {
  return {
    position: "fixed" as const,
    left: `${state.pointerX - state.grabOffsetX}px`,
    top: `${state.pointerY - state.grabOffsetY}px`,
    width: `${state.cardWidth}px`,
    height: `${state.cardHeight}px`,
    zIndex: 80,
  };
}

function gridPlacementStyle(widget: DashboardWidgetLayout) {
  return {
    "--grid-col-start": `${widget.x + 1}`,
    "--grid-col-span": `${widget.span}`,
    "--grid-row-start": `${widget.y + 1}`,
    "--grid-row-span": `${widget.h}`,
  };
}

function previewResizeLabel(widget: DashboardWidgetLayout): string | null {
  if (!previewWidgets.value) return null;
  if (dragState.value?.widgetId === widget.widgetId) return null;
  const original = findWidget(widget.widgetId);
  if (!original) return null;
  if (original.span !== widget.span) {
    return `Resized to ${widgetWidthLabel(widget.span)}`;
  }
  if (original.h !== widget.h) {
    return `Resized to ${widgetHeightLabel(widget.h)}`;
  }
  return null;
}

function measureGridGeometry() {
  if (!props.editMode) {
    gridGeometry.value = null;
    return;
  }
  const metrics = readGridMetrics();
  gridGeometry.value = metrics
    ? {
        width: metrics.width,
        gap: metrics.gap,
        rowHeight: metrics.rowHeight,
      }
    : null;
}

const gridCells = computed<GridCellOverlay[]>(() => {
  const geometry = gridGeometry.value;
  if (!props.editMode || !geometry) return [];
  const columnWidth = (geometry.width - geometry.gap * HEARTHGRID_COLUMNS) / HEARTHGRID_COLUMNS;
  if (!Number.isFinite(columnWidth) || columnWidth <= 0) return [];
  const widgets = displayWidgets.value;
  const cellWidgets =
    dragState.value && !dragState.value.sourceHidden && dragState.value.overHiddenTray
      ? widgets.filter((widget) => widget.widgetId !== dragState.value?.widgetId)
      : widgets;
  if (cellWidgets.length === 0) return [];
  const rowCount = cellWidgets.reduce(
    (max, widget) => Math.max(max, widget.y + widget.h),
    0,
  );
  const activeWidget =
    dragState.value && !dragState.value.overHiddenTray
      ? activePreviewWidget.value
      : resizeState.value
        ? activePreviewWidget.value
        : null;
  const cells: GridCellOverlay[] = [];
  for (let row = 0; row < rowCount; row += 1) {
    for (let col = 0; col < HEARTHGRID_COLUMNS; col += 1) {
      cells.push({
        key: `${row}-${col}`,
        left: col * (columnWidth + geometry.gap),
        top: row * (geometry.rowHeight + geometry.gap),
        width: columnWidth,
        height: geometry.rowHeight,
        active: Boolean(
          activeWidget &&
            row >= activeWidget.y &&
            row < activeWidget.y + activeWidget.h &&
            col >= activeWidget.x &&
            col < activeWidget.x + activeWidget.span,
        ),
      });
    }
  }
  return cells;
});

function isDuplicatePointerEvent(event: Event): boolean {
  if (lastPointerEvent === event) return true;
  lastPointerEvent = event;
  return false;
}

function finishInteraction() {
  previewAnimationToken += 1;
  lastPointerEvent = null;
  pendingDrag = null;
  dragState.value = null;
  resizeState.value = null;
  previewWidgets.value = null;
  cancelPreviewAnimations();
  unbindHandle();
  setBodyClass("dashboard-dragging", false);
  setBodyClass("dashboard-resizing", false);
  measureGridGeometry();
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

function bindHandle(handle: HTMLElement, pointerId?: number) {
  activeHandle = handle;
  activePointerId = typeof pointerId === "number" ? pointerId : null;
  handle.addEventListener("pointermove", handlePointerMove);
  handle.addEventListener("pointerup", handlePointerUp);
  handle.addEventListener("pointercancel", handlePointerCancel);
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
    window.addEventListener("blur", handleWindowBlur);
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
}

function unbindHandle() {
  if (activeHandle) {
    activeHandle.removeEventListener("pointermove", handlePointerMove);
    activeHandle.removeEventListener("pointerup", handlePointerUp);
    activeHandle.removeEventListener("pointercancel", handlePointerCancel);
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
    window.removeEventListener("blur", handleWindowBlur);
  }
  if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  }
}

function onCardPointerDown(widgetId: DashboardWidgetId, event: PointerEvent) {
  startDrag(widgetId, event);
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
  let grabOffsetX = 0;
  let grabOffsetY = 0;
  let cardWidth = 0;
  let cardHeight = 0;

  if (sourceHidden) {
    const metrics = readGridMetrics();
    const gap = metrics?.gap ?? FALLBACK_GAP;
    const rowHeight = metrics?.rowHeight ?? FALLBACK_ROW_HEIGHT;
    const columnWidth = metrics?.columnWidth ?? 280;
    cardWidth = widget.span * columnWidth + (widget.span - 1) * gap;
    cardHeight = widget.h * rowHeight + (widget.h - 1) * gap;
    grabOffsetX = cardWidth / 2;
    grabOffsetY = cardHeight / 2;
  } else {
    const sourceElement = gridRef.value?.querySelector<HTMLElement>(
      `.dashboard-widget[data-widget-id="${widgetId}"]`,
    );
    const rect = sourceElement?.getBoundingClientRect();
    if (rect) {
      grabOffsetX = event.clientX - rect.left;
      grabOffsetY = event.clientY - rect.top;
      cardWidth = rect.width;
      cardHeight = rect.height;
    }
  }

  const handle = event.currentTarget as HTMLElement | null;
  pendingDrag = {
    widgetId,
    sourceHidden,
    startX: event.clientX,
    startY: event.clientY,
    grabOffsetX,
    grabOffsetY,
    cardWidth,
    cardHeight,
  };
  if (handle) bindHandle(handle, event.pointerId);
}

function activatePendingDrag(event: PointerEvent) {
  const pending = pendingDrag;
  if (!pending) return;
  const widget = findWidget(pending.widgetId);
  if (!widget) {
    finishInteraction();
    return;
  }
  pendingDrag = null;
  dragState.value = {
    widgetId: pending.widgetId,
    sourceHidden: pending.sourceHidden,
    pointerX: event.clientX,
    pointerY: event.clientY,
    grabOffsetX: pending.grabOffsetX,
    grabOffsetY: pending.grabOffsetY,
    cardWidth: pending.cardWidth,
    cardHeight: pending.cardHeight,
    overHiddenTray: false,
  };
  previewWidgets.value = null;
  setBodyClass("dashboard-dragging", true);
  measureGridGeometry();
}

function computeTargetCell(
  clientX: number,
  clientY: number,
  state: ActiveDrag,
  widget: DashboardWidgetLayout,
): { x: number; y: number } | null {
  const metrics = readGridMetrics();
  if (!metrics) return null;
  const cardLeft = clientX - state.grabOffsetX;
  const cardTop = clientY - state.grabOffsetY;
  const columnStep = metrics.columnWidth + metrics.gap;
  const rowStep = metrics.rowHeight + metrics.gap;
  const rawX = Math.round((cardLeft - metrics.left) / columnStep);
  const rawY = Math.round((cardTop - metrics.top) / rowStep);
  const x = Math.max(0, Math.min(HEARTHGRID_COLUMNS - widget.span, rawX));
  const y = Math.max(0, Math.min(HEARTHGRID_MAX_ROW - widget.h, rawY));
  return { x, y };
}

function updateDragPreview(clientX: number, clientY: number) {
  const state = dragState.value;
  if (!state) return;
  state.pointerX = clientX;
  state.pointerY = clientY;

  const widget = findWidget(state.widgetId);
  if (!widget) return;

  if (pointInHiddenTray(clientX, clientY)) {
    if (state.sourceHidden) {
      state.overHiddenTray = false;
      if (previewWidgets.value) clearPreviewLayout();
      return;
    }
    state.overHiddenTray = true;
    const others = props.widgets
      .filter((item) => item.widgetId !== state.widgetId)
      .map(toGridWidgetItem);
    const resolution = hearthGridReflow(others, { allowShrink: true });
    const othersLayout = resolutionToLayout(resolution);
    const nextLayout = [...othersLayout, { ...widget }];
    updatePreviewLayout(nextLayout, state.widgetId);
    return;
  }

  if (state.overHiddenTray) state.overHiddenTray = false;

  if (state.sourceHidden && !pointInGrid(clientX, clientY)) {
    if (previewWidgets.value) clearPreviewLayout();
    return;
  }

  const target = computeTargetCell(clientX, clientY, state, widget);
  if (!target) return;
  const activeItem: GridWidgetItem = {
    id: widget.widgetId,
    x: target.x,
    y: target.y,
    w: widget.span,
    h: widget.h,
    widget: { ...widget, visible: true },
  };
  const baseItems = props.widgets.map(toGridWidgetItem);
  const resolution = hearthGridResolveDrop(
    baseItems,
    activeItem,
    target,
    { allowShrink: true, compact: true },
  );
  const nextLayout = resolutionToLayout(resolution, state.sourceHidden ? state.widgetId : undefined);
  updatePreviewLayout(nextLayout, state.sourceHidden ? null : state.widgetId);
}

function emitLayoutFromResolution(
  resolution: HearthGridResolution<GridWidgetItem>,
  activatingId?: DashboardWidgetId,
) {
  emit("applyLayout", resolutionToLayout(resolution, activatingId));
}

function startResize(
  widgetId: DashboardWidgetId,
  axis: "width" | "height",
  event: PointerEvent,
) {
  if (!props.editMode) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  cancelActiveInteraction();
  const widget = findWidget(widgetId);
  if (!widget) return;
  const metrics = readGridMetrics();
  if (!metrics) return;
  const handle = event.currentTarget as HTMLElement | null;
  resizeState.value = {
    widgetId,
    axis,
    startSpan: widget.span,
    startHeight: widget.h,
    previewSpan: widget.span,
    previewHeight: widget.h,
    startX: event.clientX,
    startY: event.clientY,
    columnWidth: metrics.columnWidth,
    rowHeight: metrics.rowHeight,
    gap: metrics.gap,
  };
  previewWidgets.value = null;
  if (handle) bindHandle(handle, event.pointerId);
  setBodyClass("dashboard-resizing", true);
  measureGridGeometry();
}

function snapColumnSpan(
  startSpan: number,
  deltaX: number,
  columnWidth: number,
  gap: number,
): number {
  const unit = columnWidth + gap;
  if (!Number.isFinite(unit) || unit <= 0 || !Number.isFinite(deltaX)) return startSpan;
  const raw = Math.round((startSpan * unit + deltaX) / unit);
  return Math.max(1, Math.min(HEARTHGRID_COLUMNS, raw));
}

function snapHeightSpan(
  startHeight: number,
  deltaY: number,
  rowHeight: number,
  gap: number,
): number {
  const unit = rowHeight + gap;
  if (!Number.isFinite(unit) || unit <= 0 || !Number.isFinite(deltaY)) return startHeight;
  const raw = Math.round((startHeight * unit + deltaY) / unit);
  return Math.max(HEARTHGRID_MIN_HEIGHT, Math.min(HEARTHGRID_MAX_HEIGHT, raw));
}

function updateResizeFromPointer(event: PointerEvent) {
  const state = resizeState.value;
  if (!state) return;
  const widget = findWidget(state.widgetId);
  if (!widget) return;
  let nextSpan = state.previewSpan;
  let nextHeight = state.previewHeight;
  if (state.axis === "width") {
    const maxSpan = HEARTHGRID_COLUMNS - widget.x;
    nextSpan = Math.min(
      maxSpan,
      snapColumnSpan(state.startSpan, event.clientX - state.startX, state.columnWidth, state.gap),
    ) as DashboardWidgetSpan;
  } else {
    nextHeight = snapHeightSpan(
      state.startHeight,
      event.clientY - state.startY,
      state.rowHeight,
      state.gap,
    );
  }
  if (nextSpan === state.previewSpan && nextHeight === state.previewHeight) return;
  state.previewSpan = nextSpan;
  state.previewHeight = nextHeight;
  const baseItems = props.widgets.map(toGridWidgetItem);
  const resolution = hearthGridResolveResize(
    baseItems,
    state.widgetId,
    nextSpan,
    nextHeight,
    { allowShrink: true, compact: true },
  );
  updatePreviewLayout(resolutionToLayout(resolution), state.widgetId);
}

function handlePointerMove(event: PointerEvent) {
  if (isDuplicatePointerEvent(event)) return;
  if (pendingDrag) {
    const deltaX = event.clientX - pendingDrag.startX;
    const deltaY = event.clientY - pendingDrag.startY;
    if (Math.hypot(deltaX, deltaY) < DRAG_ACTIVATION_DISTANCE) return;
    activatePendingDrag(event);
    updateDragPreview(event.clientX, event.clientY);
    return;
  }
  if (resizeState.value) {
    updateResizeFromPointer(event);
    return;
  }
  if (dragState.value) {
    updateDragPreview(event.clientX, event.clientY);
  }
}

function finishResizeInteraction(commit: boolean) {
  const preview = previewWidgets.value;
  if (commit && preview) {
    emit("applyLayout", preview.map((widget) => ({ ...widget })));
  }
  finishInteraction();
}

function handlePointerUp(event: PointerEvent) {
  if (isDuplicatePointerEvent(event)) return;
  if (pendingDrag) {
    finishInteraction();
    return;
  }
  if (resizeState.value) {
    updateResizeFromPointer(event);
    finishResizeInteraction(true);
    return;
  }
  const state = dragState.value;
  if (!state) {
    finishInteraction();
    return;
  }
  updateDragPreview(event.clientX, event.clientY);
  const widget = findWidget(state.widgetId);
  if (!widget) {
    finishInteraction();
    return;
  }

  if (state.overHiddenTray && !state.sourceHidden) {
    const others = props.widgets
      .filter((item) => item.widgetId !== state.widgetId)
      .map(toGridWidgetItem);
    const resolution = hearthGridReflow(others, { allowShrink: true });
    const updates: DashboardWidgetLayout[] = [
      ...resolutionToLayout(resolution),
      { ...widget, visible: false },
    ];
    finishInteraction();
    emit("applyLayout", updates);
    return;
  }

  const preview = previewWidgets.value;
  const sourceHidden = state.sourceHidden;
  const widgetId = state.widgetId;
  finishInteraction();
  if (preview) {
    emit(
      "applyLayout",
      preview.map((item) => ({
        ...item,
        visible: sourceHidden && item.widgetId === widgetId ? true : item.visible,
      })),
    );
  }
}

function handlePointerCancel(event?: Event) {
  if (event && isDuplicatePointerEvent(event)) return;
  cancelActiveInteraction();
}

function applyImmediateResize(
  widgetId: DashboardWidgetId,
  width: DashboardWidgetSpan,
  height: number,
) {
  const widget = findWidget(widgetId);
  if (!widget) return;
  const baseItems = props.widgets.map(toGridWidgetItem);
  const resolution = hearthGridResolveResize(
    baseItems,
    widgetId,
    width,
    height,
    { allowShrink: true, compact: true },
  );
  emitLayoutFromResolution(resolution);
}

function onWidthKeydown(widgetId: DashboardWidgetId, event: KeyboardEvent) {
  if (!props.editMode) return;
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  const widget = findWidget(widgetId);
  if (!widget) return;
  const delta = event.key === "ArrowLeft" ? -1 : 1;
  const maxSpan = HEARTHGRID_COLUMNS - widget.x;
  const nextSpan = Math.max(1, Math.min(maxSpan, widget.span + delta)) as DashboardWidgetSpan;
  if (nextSpan !== widget.span) applyImmediateResize(widgetId, nextSpan, widget.h);
}

function onHeightKeydown(widgetId: DashboardWidgetId, event: KeyboardEvent) {
  if (!props.editMode) return;
  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
  event.preventDefault();
  const widget = findWidget(widgetId);
  if (!widget) return;
  const delta = event.key === "ArrowUp" ? -1 : 1;
  const nextHeight = Math.max(
    HEARTHGRID_MIN_HEIGHT,
    Math.min(HEARTHGRID_MAX_HEIGHT, widget.h + delta),
  );
  if (nextHeight !== widget.h) applyImmediateResize(widgetId, widget.span, nextHeight);
}

let resizeObserver: ResizeObserver | null = null;

function handleGridResize() {
  measureGridGeometry();
}

watch(
  [
    () => props.editMode,
    displayWidgets,
    previewWidgets,
    () => dragState.value?.widgetId ?? null,
    () => dragState.value?.overHiddenTray ?? false,
    () => resizeState.value?.widgetId ?? null,
  ],
  () => {
    nextTick(measureGridGeometry);
  },
  { immediate: true },
);

onMounted(() => {
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("resize", handleGridResize);
  }
  if (typeof ResizeObserver !== "undefined" && gridRef.value) {
    resizeObserver = new ResizeObserver(() => measureGridGeometry());
    resizeObserver.observe(gridRef.value);
  }
  measureGridGeometry();
});

onBeforeUnmount(() => {
  if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
    window.removeEventListener("resize", handleGridResize);
  }
  resizeObserver?.disconnect();
  resizeObserver = null;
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
        'dashboard-grid--empty':
          props.editMode && displayWidgets.length === 0,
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
        v-if="activePreviewWidget && dragState && !dragState.overHiddenTray"
        class="dashboard-grid-placeholder"
        :style="gridPlacementStyle(activePreviewWidget)"
        aria-hidden="true"
      >
        <span>Drop here</span>
      </div>

      <div
        v-for="widget in gridDisplayWidgets"
        :key="widget.widgetId"
        class="dashboard-widget"
        :class="[
          `dashboard-widget--span-${widget.span}`,
          {
            'dashboard-widget--editing': props.editMode,
            'dashboard-widget--dragging': isFloatingSource(widget.widgetId),
            'dashboard-widget--resizing': resizeState?.widgetId === widget.widgetId,
          },
        ]"
        :style="
          isFloatingSource(widget.widgetId) && dragState
            ? floatingStyle(dragState)
            : gridPlacementStyle(widget)
        "
        :data-widget-id="widget.widgetId"
        :data-span="widget.span"
        :data-x="widget.x"
        :data-y="widget.y"
        :data-w="widget.span"
        :data-h="widget.h"
        @pointerdown="onCardPointerDown(widget.widgetId, $event)"
      >
        <div class="dashboard-widget__content">
          <component :is="getDashboardWidgetDefinition(widget.widgetId).component" />
        </div>

        <template v-if="props.editMode && !isFloatingSource(widget.widgetId)">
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
            @pointerdown.stop="startResize(widget.widgetId, 'width', $event)"
            @keydown="onWidthKeydown(widget.widgetId, $event)"
          >
            <Icon name="resize" :size="14" />
          </button>
          <button
            type="button"
            class="dashboard-widget__resize-height-handle"
            :aria-label="`Resize ${widgetTitle(widget.widgetId)} height (currently ${widgetHeightLabel(widget.h)})`"
            :title="`${widgetHeightLabel(widget.h)} — drag or use arrow keys`"
            @pointerdown.stop="startResize(widget.widgetId, 'height', $event)"
            @keydown="onHeightKeydown(widget.widgetId, $event)"
          >
            <Icon name="resize" :size="14" />
          </button>
          <span
            v-if="resizeState?.widgetId === widget.widgetId"
            class="dashboard-widget__resize-badge"
            aria-hidden="true"
          >
            {{
              resizeState.axis === "width"
                ? widgetWidthLabel(resizeState.previewSpan)
                : widgetHeightLabel(resizeState.previewHeight)
            }}
          </span>
          <span
            v-else-if="previewResizeLabel(widget)"
            class="dashboard-widget__auto-resize-badge"
            aria-hidden="true"
          >
            {{ previewResizeLabel(widget) }}
          </span>
        </template>
      </div>

      <div
        v-if="floatingHiddenWidget && dragState"
        class="dashboard-widget dashboard-widget--dragging dashboard-widget--floating"
        :style="floatingStyle(dragState)"
        aria-hidden="true"
      >
        <div class="dashboard-widget__content">
          <component :is="getDashboardWidgetDefinition(floatingHiddenWidget.widgetId).component" />
        </div>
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
            <span class="dashboard-hidden-tray__width">
              {{ widgetWidthLabel(hidden.span) }} × {{ widgetHeightLabel(hidden.h) }}
            </span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
