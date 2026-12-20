import {
  DASHBOARD_GRID_COLUMNS,
  DASHBOARD_GRID_DEFAULT_ROW_SPAN,
  DASHBOARD_GRID_MAX_ROW,
  DASHBOARD_GRID_MAX_ROW_SPAN,
  DASHBOARD_GRID_MIN_ROW_SPAN,
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_VIEWS,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_VIEW,
  MAX_DASHBOARD_WIDGETS,
  createDefaultDashboardWidgets,
  getDashboardWidgetDefault,
  isDashboardView,
  isDashboardWidgetColumn,
  isDashboardWidgetId,
  isDashboardWidgetRow,
  isDashboardWidgetRowSpan,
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
import {
  hearthGridReflow,
  hearthGridResolveDrop,
  hearthGridResolveResize,
  type HearthGridItem,
} from "~/utils/hearthgrid";

export {
  DASHBOARD_GRID_COLUMNS,
  DASHBOARD_GRID_DEFAULT_ROW_SPAN,
  DASHBOARD_GRID_MAX_ROW,
  DASHBOARD_GRID_MAX_ROW_SPAN,
  DASHBOARD_GRID_MIN_ROW_SPAN,
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_VIEWS,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_VIEW,
  MAX_DASHBOARD_WIDGETS,
  createDefaultDashboardWidgets,
  getDashboardWidgetDefault,
  isDashboardView,
  isDashboardWidgetColumn,
  isDashboardWidgetId,
  isDashboardWidgetRow,
  isDashboardWidgetRowSpan,
  isDashboardWidgetSpan,
  mergeDashboardWidgets,
  validateDashboardView,
  validateDashboardWidgets,
};

export type DashboardWidgetLayout = DashboardWidgetState;
export type { DashboardView, DashboardWidgetDefault, DashboardWidgetId, DashboardWidgetSpan };

function toGridItem(widget: DashboardWidgetLayout): HearthGridItem {
  return {
    id: widget.widgetId,
    x: widget.x,
    y: widget.y,
    w: widget.span,
    h: widget.h,
  };
}

function applyGridItems(
  layout: readonly DashboardWidgetLayout[],
  items: readonly HearthGridItem[],
): DashboardWidgetLayout[] {
  const byId = new Map(items.map((item) => [item.id, item] as const));
  return layout.map((widget) => {
    const item = byId.get(widget.widgetId);
    if (!item) return { ...widget };
    return {
      ...widget,
      x: item.x,
      y: item.y,
      span: item.w as DashboardWidgetSpan,
      h: item.h,
    };
  });
}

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

export function applyDashboardLayoutUpdates(
  layout: readonly DashboardWidgetLayout[],
  updates: readonly DashboardWidgetLayout[],
): DashboardWidgetLayout[] {
  const byId = new Map(updates.map((widget) => [widget.widgetId, widget] as const));
  return layout.map((widget) => {
    const update = byId.get(widget.widgetId);
    if (!update) return { ...widget };
    return {
      ...widget,
      visible: update.visible,
      span: update.span,
      x: update.x,
      y: update.y,
      h: update.h,
    };
  });
}

export function reflowDashboardLayout(
  layout: readonly DashboardWidgetLayout[],
  options: { activeId?: DashboardWidgetId; allowShrink?: boolean } = {},
): DashboardWidgetLayout[] {
  const visible = layout.filter((widget) => widget.visible);
  const items = visible.map(toGridItem);
  const active = options.activeId
    ? visible.find((widget) => widget.widgetId === options.activeId)
    : undefined;
  const resolution = active
    ? hearthGridResolveResize(
        items,
        active.widgetId,
        active.span,
        active.h,
        { allowShrink: options.allowShrink ?? true },
      )
    : hearthGridReflow(items, { allowShrink: options.allowShrink ?? true });
  return applyGridItems(layout, resolution.items);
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
  const next = cloneDashboardLayout(layout);
  const target = next.find((widget) => widget.widgetId === widgetId);
  if (!target) return next;
  target.visible = !target.visible;

  if (!target.visible) {
    const visible = next.filter((widget) => widget.visible).map(toGridItem);
    const resolution = hearthGridReflow(visible, { allowShrink: true });
    return applyGridItems(next, resolution.items);
  }

  const visible = next.filter((widget) => widget.visible).map(toGridItem);
  const active = toGridItem(target);
  const resolution = hearthGridResolveDrop(
    visible,
    active,
    { x: active.x, y: active.y },
    { allowShrink: true },
  );
  return applyGridItems(next, resolution.items);
}

export function setDashboardWidgetSpan(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
  span: DashboardWidgetSpan,
): DashboardWidgetLayout[] {
  if (!isDashboardWidgetSpan(span)) return cloneDashboardLayout(layout);
  const next = cloneDashboardLayout(layout);
  const target = next.find((widget) => widget.widgetId === widgetId);
  if (!target) return next;
  target.span = span;
  target.x = Math.min(target.x, DASHBOARD_GRID_COLUMNS - span);
  if (!target.visible) return next;
  return reflowDashboardLayout(next, { activeId: widgetId, allowShrink: true });
}

export function setDashboardWidgetRowSpan(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
  h: number,
): DashboardWidgetLayout[] {
  if (!isDashboardWidgetRowSpan(h)) return cloneDashboardLayout(layout);
  const next = cloneDashboardLayout(layout);
  const target = next.find((widget) => widget.widgetId === widgetId);
  if (!target) return next;
  target.h = h;
  target.y = Math.min(target.y, DASHBOARD_GRID_MAX_ROW - h);
  if (!target.visible) return next;
  return reflowDashboardLayout(next, { activeId: widgetId, allowShrink: true });
}
