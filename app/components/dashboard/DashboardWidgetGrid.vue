<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from "vue";
import Icon from "~/components/Icon.vue";
import {
  getDashboardWidgetDefinition,
  type DashboardListSize,
} from "~/components/dashboard/registry";
import {
  hearthGridListIndexAtPoint,
  hearthGridMoveToIndex,
  hearthGridPointToIndex,
} from "~/utils/hearthgrid";
import { createDragAutoScroller } from "~/utils/dragAutoScroll";
import type {
  DashboardWidgetDragStart,
  DashboardWidgetId,
  DashboardWidgetLayout,
  DashboardWidgetSettings,
} from "~/utils/dashboardLayout";

interface PendingDrag {
  widgetId: DashboardWidgetId;
  startX: number;
  startY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
}

interface ActiveDrag {
  widgetId: DashboardWidgetId;
  pointerX: number;
  pointerY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
}

type RenderEntry =
  | { kind: "placeholder"; key: string }
  | {
      kind: "widget";
      key: string;
      widget: DashboardWidgetLayout;
      floating: boolean;
    };

const DRAG_ACTIVATION_DISTANCE = 5;
const FALLBACK_GAP = 16;

const props = withDefaults(defineProps<{
  widgets: DashboardWidgetLayout[];
  layout?: "grid" | "list";
  editMode?: boolean;
  showSectionToggle?: boolean;
  coordinateDrag?: boolean;
  placeholderIndex?: number | null;
  floatingWidget?: DashboardWidgetLayout | null;
  floatingStyle?: Record<string, string | number> | null;
  placeholderListSize?: DashboardListSize | null;
  widgetSettings?: DashboardWidgetSettings;
}>(), {
  layout: "grid",
  editMode: false,
  showSectionToggle: false,
  coordinateDrag: false,
  placeholderIndex: null,
  floatingWidget: null,
  floatingStyle: null,
  placeholderListSize: null,
  widgetSettings: () => ({}),
});

const emit = defineEmits<{
  reorder: [orderedIds: DashboardWidgetId[]];
  toggle: [widgetId: DashboardWidgetId];
  sectionToggle: [widgetId: DashboardWidgetId];
  settings: [widgetId: DashboardWidgetId];
  dragStart: [payload: DashboardWidgetDragStart];
}>();

const gridRef = ref<HTMLElement | null>(null);
const previewOrder = ref<DashboardWidgetId[] | null>(null);
const dragState = ref<ActiveDrag | null>(null);
const autoScroller = createDragAutoScroller({
  onScroll: () => {
    const state = dragState.value;
    if (state) updateDragPreview(state.pointerX, state.pointerY);
  },
});
let pendingDrag: PendingDrag | null = null;
let activeHandle: HTMLElement | null = null;
let activePointerId: number | null = null;
let lastPointerEvent: Event | null = null;
let previewAnimationToken = 0;
const runningAnimations = new Map<HTMLElement, Animation>();

const widgetsById = computed(
  () => new Map(props.widgets.map((widget) => [widget.widgetId, widget] as const)),
);

const displayWidgets = computed<DashboardWidgetLayout[]>(() => {
  const order = previewOrder.value;
  if (!order) return props.widgets;
  const ordered: DashboardWidgetLayout[] = [];
  for (const widgetId of order) {
    const widget = widgetsById.value.get(widgetId);
    if (widget) ordered.push(widget);
  }
  for (const widget of props.widgets) {
    if (!order.includes(widget.widgetId)) ordered.push(widget);
  }
  return ordered;
});

const renderEntries = computed<RenderEntry[]>(() => {
  if (props.coordinateDrag) {
    const entries: RenderEntry[] = [];
    const placeholderIndex = props.placeholderIndex;
    const widgets = props.widgets;
    for (let index = 0; index < widgets.length; index += 1) {
      if (placeholderIndex === index) {
        entries.push({ kind: "placeholder", key: `placeholder-${index}` });
      }
      const widget = widgets[index];
      if (widget) {
        entries.push({
          kind: "widget",
          key: `widget-${widget.widgetId}`,
          widget,
          floating: false,
        });
      }
    }
    if (placeholderIndex !== null && placeholderIndex >= widgets.length) {
      entries.push({ kind: "placeholder", key: "placeholder-end" });
    }
    if (props.floatingWidget) {
      entries.push({
        kind: "widget",
        key: `floating-${props.floatingWidget.widgetId}`,
        widget: props.floatingWidget,
        floating: true,
      });
    }
    return entries;
  }
  const entries: RenderEntry[] = [];
  for (const widget of displayWidgets.value) {
    if (dragState.value?.widgetId === widget.widgetId) {
      entries.push({ kind: "placeholder", key: `placeholder-${widget.widgetId}` });
      entries.push({
        kind: "widget",
        key: `widget-${widget.widgetId}`,
        widget,
        floating: true,
      });
    } else {
      entries.push({
        kind: "widget",
        key: `widget-${widget.widgetId}`,
        widget,
        floating: false,
      });
    }
  }
  return entries;
});

function widgetTitle(widgetId: DashboardWidgetId): string {
  return getDashboardWidgetDefinition(widgetId).title;
}

function widgetComponent(widgetId: DashboardWidgetId) {
  const definition = getDashboardWidgetDefinition(widgetId);
  return props.layout === "list" ? definition.listComponent : definition.component;
}

function widgetComponentProps(widgetId: DashboardWidgetId): Record<string, unknown> {
  const componentProps: Record<string, unknown> = {};
  if (props.layout === "list") {
    componentProps.editMode = props.editMode;
  }
  if (widgetId === "budget-goal") {
    componentProps.settings = props.widgetSettings?.["budget-goal"] ?? null;
  }
  if (widgetId === "top-categories") {
    componentProps.settings = props.widgetSettings?.["top-categories"] ?? null;
  }
  return componentProps;
}

function widgetClasses(widget: DashboardWidgetLayout, floating: boolean) {
  const definition = getDashboardWidgetDefinition(widget.widgetId);
  return {
    "dashboard-widget--editing": props.editMode,
    "dashboard-widget--dragging": floating || isFloatingSource(widget.widgetId),
    "dashboard-widget--hidden": props.editMode && !widget.visible,
    "dashboard-widget--list": props.layout === "list",
    [`dashboard-widget--list-size-${definition.listSize}`]: props.layout === "list",
  };
}

const placeholderListSize = computed<DashboardListSize | null>(() => {
  if (props.layout !== "list") return null;
  if (props.coordinateDrag) return props.placeholderListSize ?? null;
  const state = dragState.value;
  return state ? getDashboardWidgetDefinition(state.widgetId).listSize : null;
});

const placeholderClass = computed(() =>
  placeholderListSize.value
    ? `dashboard-grid-placeholder--list-${placeholderListSize.value}`
    : undefined,
);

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

function gridColumns(): number {
  if (props.layout === "list") return 1;
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 800px)").matches
  ) {
    return 1;
  }
  return 3;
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

function animatePreview(
  previousRects: Map<string, DOMRect>,
  token: number,
  expectedOrder: DashboardWidgetId[],
  sourceId: DashboardWidgetId,
) {
  nextTick(() => {
    if (token !== previewAnimationToken) return;
    const currentOrder = previewOrder.value;
    if (!currentOrder || currentOrder.length !== expectedOrder.length) return;
    if (currentOrder.some((widgetId, index) => widgetId !== expectedOrder[index])) return;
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
      if (!widgetId || widgetId === sourceId) continue;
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
        { duration: 200, easing: "cubic-bezier(0.2, 0, 0, 1)" },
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
  const current = previewOrder.value ?? [];
  if (
    current.length === nextOrder.length &&
    current.every((widgetId, index) => widgetId === nextOrder[index])
  ) {
    return;
  }
  const previousRects = captureCurrentRects();
  cancelPreviewAnimations();
  previewOrder.value = nextOrder;
  const token = ++previewAnimationToken;
  animatePreview(previousRects, token, nextOrder, sourceId);
}

function isFloatingSource(widgetId: DashboardWidgetId): boolean {
  const state = dragState.value;
  return Boolean(state && state.widgetId === widgetId);
}

function internalFloatingStyle(state: ActiveDrag) {
  return {
    position: "fixed" as const,
    left: `${state.pointerX - state.grabOffsetX}px`,
    top: `${state.pointerY - state.grabOffsetY}px`,
    width: `${state.cardWidth}px`,
    height: `${state.cardHeight}px`,
    zIndex: 80,
  };
}

function entryStyle(entry: { widget: DashboardWidgetLayout; floating: boolean }) {
  if (!entry.floating) return undefined;
  const state = dragState.value;
  if (state) return internalFloatingStyle(state);
  return props.floatingStyle ?? undefined;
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

function handleWindowBlur() {
  cancelActiveInteraction();
}

function handleVisibilityChange() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    cancelActiveInteraction();
  }
}

function finishInteraction() {
  previewAnimationToken += 1;
  lastPointerEvent = null;
  pendingDrag = null;
  dragState.value = null;
  previewOrder.value = null;
  cancelPreviewAnimations();
  autoScroller.stop();
  unbindHandle();
  setBodyClass("dashboard-dragging", false);
}

function cancelActiveInteraction() {
  finishInteraction();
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
  if (!props.editMode) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  event.preventDefault();
  event.stopPropagation();
  cancelActiveInteraction();
  const sourceElement = gridRef.value?.querySelector<HTMLElement>(
    `.dashboard-widget[data-widget-id="${widgetId}"]`,
  );
  const rect = sourceElement?.getBoundingClientRect();
  if (!rect) return;
  if (props.coordinateDrag) {
    emit("dragStart", {
      widgetId,
      startX: event.clientX,
      startY: event.clientY,
      grabOffsetX: event.clientX - rect.left,
      grabOffsetY: event.clientY - rect.top,
      cardWidth: rect.width,
      cardHeight: rect.height,
      section: props.layout,
    });
    return;
  }
  pendingDrag = {
    widgetId,
    startX: event.clientX,
    startY: event.clientY,
    grabOffsetX: event.clientX - rect.left,
    grabOffsetY: event.clientY - rect.top,
    cardWidth: rect.width,
    cardHeight: rect.height,
  };
  const handle = event.currentTarget as HTMLElement | null;
  if (handle) bindHandle(handle, event.pointerId);
}

function activatePendingDrag(event: PointerEvent) {
  const pending = pendingDrag;
  if (!pending) return;
  pendingDrag = null;
  previewOrder.value = props.widgets.map((widget) => widget.widgetId);
  dragState.value = {
    widgetId: pending.widgetId,
    pointerX: event.clientX,
    pointerY: event.clientY,
    grabOffsetX: pending.grabOffsetX,
    grabOffsetY: pending.grabOffsetY,
    cardWidth: pending.cardWidth,
    cardHeight: pending.cardHeight,
  };
  setBodyClass("dashboard-dragging", true);
}

function updateDragPreview(clientX: number, clientY: number) {
  const state = dragState.value;
  const grid = gridRef.value;
  if (!state || !grid) return;
  state.pointerX = clientX;
  state.pointerY = clientY;
  const rect = grid.getBoundingClientRect();
  if (rect.width <= 0 || props.widgets.length === 0) return;
  const centerX = clientX - state.grabOffsetX + state.cardWidth / 2;
  const centerY = clientY - state.grabOffsetY + state.cardHeight / 2;
  let targetIndex: number;
  if (props.layout === "list") {
    const localCenterY = centerY - rect.top;
    const rows = Array.from(
      grid.querySelectorAll<HTMLElement>(
        ".dashboard-widget[data-widget-id]:not([data-floating])",
      ),
    )
      .map((element) => ({
        top: element.offsetTop,
        height: element.offsetHeight,
      }))
      .filter((row) => row.height > 0);
    targetIndex = hearthGridListIndexAtPoint(localCenterY, rows);
  } else {
    targetIndex = hearthGridPointToIndex(
      { x: centerX, y: centerY },
      { left: rect.left, top: rect.top, width: rect.width },
      {
        columns: gridColumns(),
        gap: readGap(),
        cardWidth: state.cardWidth,
        cardHeight: state.cardHeight,
      },
      props.widgets.length,
    );
  }
  const currentOrder =
    previewOrder.value ?? props.widgets.map((widget) => widget.widgetId);
  const nextOrder = hearthGridMoveToIndex(
    currentOrder.map((id) => ({ id })),
    state.widgetId,
    targetIndex,
  ).map((item) => item.id as DashboardWidgetId);
  updatePreviewOrder(nextOrder, state.widgetId);
}

function handlePointerMove(event: PointerEvent) {
  if (isDuplicatePointerEvent(event)) return;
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
  if (isDuplicatePointerEvent(event)) return;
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
  const order = previewOrder.value
    ? [...previewOrder.value]
    : props.widgets.map((widget) => widget.widgetId);
  finishInteraction();
  emit("reorder", order);
}

function handlePointerCancel(event?: Event) {
  if (event && isDuplicatePointerEvent(event)) return;
  cancelActiveInteraction();
}

function moveCardBy(widgetId: DashboardWidgetId, delta: number) {
  const order = props.widgets.map((widget) => ({ id: widget.widgetId }));
  const index = order.findIndex((item) => item.id === widgetId);
  if (index < 0) return;
  const targetIndex = Math.max(0, Math.min(order.length - 1, index + delta));
  if (targetIndex === index) return;
  const next = hearthGridMoveToIndex(order, widgetId, targetIndex).map(
    (item) => item.id as DashboardWidgetId,
  );
  emit("reorder", next);
}

function onCardKeydown(widgetId: DashboardWidgetId, event: KeyboardEvent) {
  if (!props.editMode) return;
  if (event.target !== event.currentTarget) return;
  const columns = gridColumns();
  let delta = 0;
  if (props.layout === "list") {
    if (event.key === "ArrowUp") delta = -1;
    else if (event.key === "ArrowDown") delta = 1;
  } else if (event.key === "ArrowLeft") delta = -1;
  else if (event.key === "ArrowRight") delta = 1;
  else if (event.key === "ArrowUp") delta = -columns;
  else if (event.key === "ArrowDown") delta = columns;
  else if (event.key === "Home") delta = -props.widgets.length;
  else if (event.key === "End") delta = props.widgets.length;
  if (delta === 0) return;
  event.preventDefault();
  moveCardBy(widgetId, delta);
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
      'dashboard-grid--list': props.layout === 'list',
      'dashboard-grid--editing': props.editMode,
      'dashboard-grid--dragging': Boolean(dragState || props.floatingWidget),
    }"
    aria-label="Household summary"
    role="list"
  >
    <template v-for="entry in renderEntries" :key="entry.key">
      <div
        v-if="entry.kind === 'placeholder'"
        class="dashboard-grid-placeholder"
        :class="placeholderClass"
        aria-hidden="true"
      >
        <span>Drop here</span>
      </div>
      <div
        v-else
        class="dashboard-widget"
        :class="widgetClasses(entry.widget, entry.floating)"
        :style="entryStyle(entry)"
        :data-widget-id="entry.widget.widgetId"
        :data-floating="entry.floating ? 'true' : undefined"
        :data-visible="entry.widget.visible ? 'true' : 'false'"
        role="listitem"
        :tabindex="props.editMode && !entry.floating ? 0 : undefined"
        :aria-label="
          props.editMode && !entry.floating
            ? `${widgetTitle(entry.widget.widgetId)}${entry.widget.visible ? '' : ' (hidden)'}. Use arrow keys to reorder.`
            : undefined
        "
        @pointerdown="entry.floating ? undefined : onCardPointerDown(entry.widget.widgetId, $event)"
        @keydown="entry.floating ? undefined : onCardKeydown(entry.widget.widgetId, $event)"
      >
        <div
          class="dashboard-widget__content"
          :inert="props.editMode ? true : undefined"
        >
          <component
            :is="widgetComponent(entry.widget.widgetId)"
            v-bind="widgetComponentProps(entry.widget.widgetId)"
          />
        </div>

        <template v-if="props.editMode && !entry.floating">
          <span
            v-if="!entry.widget.visible"
            class="dashboard-widget__hidden-badge"
            aria-hidden="true"
          >
            Hidden
          </span>
          <div class="dashboard-widget__edit-actions">
            <button
              v-if="getDashboardWidgetDefinition(entry.widget.widgetId).settingsKind"
              type="button"
              class="dashboard-widget__action-button dashboard-widget__settings-toggle"
              :aria-label="`Widget settings for ${widgetTitle(entry.widget.widgetId)}`"
              :title="`Widget settings for ${widgetTitle(entry.widget.widgetId)}`"
              @pointerdown.stop
              @click.stop="emit('settings', entry.widget.widgetId)"
            >
              <Icon name="settings" :size="16" />
            </button>
            <button
              v-if="props.showSectionToggle"
              type="button"
              class="dashboard-widget__action-button dashboard-widget__section-toggle"
              :aria-label="`Move ${widgetTitle(entry.widget.widgetId)} to ${props.layout === 'grid' ? 'list' : 'grid'} section`"
              :title="`Move to ${props.layout === 'grid' ? 'list' : 'grid'} section`"
              @pointerdown.stop
              @click.stop="emit('sectionToggle', entry.widget.widgetId)"
            >
              <Icon :name="props.layout === 'grid' ? 'list' : 'layout-grid'" :size="16" />
            </button>
            <button
              type="button"
              class="dashboard-widget__action-button dashboard-widget__visibility-toggle"
              :aria-label="`${entry.widget.visible ? 'Hide' : 'Show'} ${widgetTitle(entry.widget.widgetId)}`"
              :title="`${entry.widget.visible ? 'Hide' : 'Show'} ${widgetTitle(entry.widget.widgetId)}`"
              @pointerdown.stop
              @click.stop="emit('toggle', entry.widget.widgetId)"
            >
              <Icon :name="entry.widget.visible ? 'eye-off' : 'eye'" :size="16" />
            </button>
          </div>
        </template>
      </div>
    </template>
  </section>
</template>
