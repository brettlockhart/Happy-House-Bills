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

export interface DashboardWidgetResizeAdjustment {
  widgetId: DashboardWidgetId;
  span: DashboardWidgetSpan;
}

export interface DashboardDropPreview {
  widgets: DashboardWidgetLayout[];
  resized: DashboardWidgetResizeAdjustment[];
  placement: DashboardWidgetPlacement;
}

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

export interface DashboardWidgetGridPlacement {
  widgetId: DashboardWidgetId;
  row: number;
  col: number;
  span: DashboardWidgetSpan;
}

export function computeDashboardWidgetPlacements(
  widgets: readonly DashboardWidgetLayout[],
  columns = 3,
): Map<DashboardWidgetId, DashboardWidgetGridPlacement> {
  const placements = new Map<DashboardWidgetId, DashboardWidgetGridPlacement>();
  let row = 0;
  let col = 0;
  for (const widget of widgets) {
    const span = Math.max(1, Math.min(columns, widget.span)) as DashboardWidgetSpan;
    if (col + span > columns) {
      row += 1;
      col = 0;
    }
    placements.set(widget.widgetId, {
      widgetId: widget.widgetId,
      row,
      col,
      span,
    });
    col += span;
    if (col >= columns) {
      row += 1;
      col = 0;
    }
  }
  return placements;
}

export function computeDashboardWidgetRows(
  widgets: readonly DashboardWidgetLayout[],
  columns = 3,
): Map<DashboardWidgetId, number> {
  const placements = computeDashboardWidgetPlacements(widgets, columns);
  const rows = new Map<DashboardWidgetId, number>();
  for (const [widgetId, placement] of placements) {
    rows.set(widgetId, placement.row);
  }
  return rows;
}

export function buildDashboardDropPreview(
  layout: readonly DashboardWidgetLayout[],
  sourceId: DashboardWidgetId,
  targetId: DashboardWidgetId,
  placement: DashboardWidgetPlacement,
  options: { allowTargetResize?: boolean } = {},
): DashboardDropPreview {
  const allowTargetResize = options.allowTargetResize ?? true;
  const source = layout.find((widget) => widget.widgetId === sourceId);
  const target = layout.find((widget) => widget.widgetId === targetId);
  if (!source || !target || sourceId === targetId) {
    return {
      widgets: cloneDashboardLayout(layout),
      resized: [],
      placement,
    };
  }

  const buildForPlacement = (nextPlacement: DashboardWidgetPlacement) => {
    const reordered = reorderDashboardWidget(layout, sourceId, targetId, nextPlacement);
    let targetSpan = target.span;
    const resized: DashboardWidgetResizeAdjustment[] = [];
    if (allowTargetResize && source.span < 3) {
      const maxTargetSpan = (3 - source.span) as DashboardWidgetSpan;
      if (target.span > maxTargetSpan) {
        targetSpan = maxTargetSpan;
        resized.push({ widgetId: targetId, span: targetSpan });
      }
    }
    const widgets = reordered.map((widget) =>
      widget.widgetId === targetId ? { ...widget, span: targetSpan } : widget,
    );
    const rows = computeDashboardWidgetRows(widgets);
    const sharesRow = rows.get(sourceId) === rows.get(targetId);
    return { widgets, resized, sharesRow };
  };

  const preferred = buildForPlacement(placement);
  if (allowTargetResize && !preferred.sharesRow) {
    const alternativePlacement: DashboardWidgetPlacement =
      placement === "before" ? "after" : "before";
    const alternative = buildForPlacement(alternativePlacement);
    if (alternative.sharesRow) {
      return {
        widgets: alternative.widgets,
        resized: alternative.resized,
        placement: alternativePlacement,
      };
    }
  }

  return {
    widgets: preferred.widgets,
    resized: preferred.resized,
    placement,
  };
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
