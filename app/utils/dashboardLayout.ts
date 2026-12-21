import {
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_VIEWS,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_VIEW,
  MAX_DASHBOARD_WIDGETS,
  createDefaultDashboardWidgets,
  getDashboardWidgetDefault,
  isDashboardView,
  isDashboardWidgetId,
  mergeDashboardWidgets,
  validateDashboardView,
  validateDashboardWidgets,
  type DashboardView,
  type DashboardWidgetDefault,
  type DashboardWidgetId,
  type DashboardWidgetState,
} from "~~/convex/functions/dashboardWidgets";

export {
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_VIEWS,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_VIEW,
  MAX_DASHBOARD_WIDGETS,
  createDefaultDashboardWidgets,
  getDashboardWidgetDefault,
  isDashboardView,
  isDashboardWidgetId,
  mergeDashboardWidgets,
  validateDashboardView,
  validateDashboardWidgets,
};

export type DashboardWidgetLayout = DashboardWidgetState;
export type { DashboardView, DashboardWidgetDefault, DashboardWidgetId };

export function createDefaultLayout(): DashboardWidgetLayout[] {
  return createDefaultDashboardWidgets();
}

export function cloneDashboardLayout(
  layout: readonly DashboardWidgetLayout[],
): DashboardWidgetLayout[] {
  return layout.map((widget) => ({ ...widget }));
}

export function mergeDashboardLayout(stored: unknown): DashboardWidgetLayout[] {
  return mergeDashboardWidgets(stored);
}

export function moveDashboardWidget(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
  direction: -1 | 1,
): DashboardWidgetLayout[] {
  const next = cloneDashboardLayout(layout);
  const index = next.findIndex((widget) => widget.widgetId === widgetId);
  if (index < 0) return next;
  const item = next[index];
  if (!item) return next;
  let neighborIndex = -1;
  for (
    let cursor = index + direction;
    cursor >= 0 && cursor < next.length;
    cursor += direction
  ) {
    if (next[cursor]?.visible === item.visible) {
      neighborIndex = cursor;
      break;
    }
  }
  if (neighborIndex < 0) return next;
  const neighbor = next[neighborIndex];
  if (!neighbor) return next;
  next[index] = neighbor;
  next[neighborIndex] = item;
  return next;
}

export function toggleDashboardWidgetVisibility(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
): DashboardWidgetLayout[] {
  return layout.map((widget) =>
    widget.widgetId === widgetId ? { ...widget, visible: !widget.visible } : { ...widget },
  );
}

export function reorderVisibleWidgets(
  layout: readonly DashboardWidgetLayout[],
  orderedVisibleIds: readonly DashboardWidgetId[],
): DashboardWidgetLayout[] {
  const visibleById = new Map(
    layout
      .filter((widget) => widget.visible)
      .map((widget) => [widget.widgetId, widget] as const),
  );
  const nextVisible = orderedVisibleIds
    .map((widgetId) => visibleById.get(widgetId))
    .filter((widget): widget is DashboardWidgetLayout => Boolean(widget));
  for (const widget of layout) {
    if (widget.visible && !orderedVisibleIds.includes(widget.widgetId)) {
      nextVisible.push({ ...widget });
    }
  }
  let visibleIndex = 0;
  return layout.map((widget) => {
    if (!widget.visible) return { ...widget };
    const replacement = nextVisible[visibleIndex];
    visibleIndex += 1;
    return replacement ? { ...replacement } : { ...widget };
  });
}
