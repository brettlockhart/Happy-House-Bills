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
  isDashboardWidgetSpan,
  mergeDashboardWidgets,
  validateDashboardView,
  validateDashboardWidgets,
  type DashboardView,
  type DashboardWidgetDefault,
  type DashboardWidgetId,
  type DashboardWidgetSpan,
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
  isDashboardWidgetSpan,
  mergeDashboardWidgets,
  validateDashboardView,
  validateDashboardWidgets,
};

export type DashboardWidgetLayout = DashboardWidgetState;
export type DashboardWidgetPlacement = "before" | "after";
export type { DashboardView, DashboardWidgetDefault, DashboardWidgetId, DashboardWidgetSpan };

export function createDefaultLayout(): DashboardWidgetLayout[] {
  return createDefaultDashboardWidgets();
}

export function cloneDashboardLayout(layout: readonly DashboardWidgetLayout[]): DashboardWidgetLayout[] {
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
  const target = index + direction;
  if (index < 0 || target < 0 || target >= next.length) return next;
  const [item] = next.splice(index, 1);
  if (!item) return next;
  next.splice(target, 0, item);
  return next;
}

export function reorderDashboardWidget(
  layout: readonly DashboardWidgetLayout[],
  sourceId: DashboardWidgetId,
  targetId: DashboardWidgetId,
  placement: DashboardWidgetPlacement,
): DashboardWidgetLayout[] {
  const next = cloneDashboardLayout(layout);
  if (sourceId === targetId) return next;
  const sourceIndex = next.findIndex((widget) => widget.widgetId === sourceId);
  const targetIndex = next.findIndex((widget) => widget.widgetId === targetId);
  if (sourceIndex < 0 || targetIndex < 0) return next;
  const [source] = next.splice(sourceIndex, 1);
  if (!source) return cloneDashboardLayout(layout);
  const targetIndexAfterRemoval = next.findIndex((widget) => widget.widgetId === targetId);
  const insertIndex = placement === "before" ? targetIndexAfterRemoval : targetIndexAfterRemoval + 1;
  next.splice(insertIndex, 0, source);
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

export function setDashboardWidgetSpan(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
  span: DashboardWidgetSpan,
): DashboardWidgetLayout[] {
  if (!isDashboardWidgetSpan(span)) return cloneDashboardLayout(layout);
  return layout.map((widget) =>
    widget.widgetId === widgetId ? { ...widget, span } : { ...widget },
  );
}
