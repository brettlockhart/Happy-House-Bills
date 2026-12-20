import {
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  MAX_DASHBOARD_WIDGETS,
  createDefaultDashboardWidgets,
  getDashboardWidgetDefault,
  isDashboardWidgetId,
  isDashboardWidgetSpan,
  mergeDashboardWidgets,
  validateDashboardWidgets,
  type DashboardWidgetDefault,
  type DashboardWidgetId,
  type DashboardWidgetSpan,
  type DashboardWidgetState,
} from "~~/convex/functions/dashboardWidgets";

export {
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  MAX_DASHBOARD_WIDGETS,
  createDefaultDashboardWidgets,
  getDashboardWidgetDefault,
  isDashboardWidgetId,
  isDashboardWidgetSpan,
  mergeDashboardWidgets,
  validateDashboardWidgets,
};

export type DashboardWidgetLayout = DashboardWidgetState;
export type { DashboardWidgetDefault, DashboardWidgetId, DashboardWidgetSpan };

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
