import type {
  DashboardWidgetId,
  DashboardWidgetPlacement,
  DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

export interface DashboardDragPoint {
  x: number;
  y: number;
}

export interface DashboardDragRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface DashboardDragCandidate {
  widgetId: DashboardWidgetId;
  rect: DashboardDragRect;
}

export interface DashboardDropTarget {
  widgetId: DashboardWidgetId;
  placement: DashboardWidgetPlacement;
}


export interface DashboardGridRowGeometry {
  row: number;
  top: number;
  bottom: number;
}

export function getDashboardDropPlacement(
  point: DashboardDragPoint,
  rect: DashboardDragRect,
): DashboardWidgetPlacement {
  if (point.y < rect.top) return "before";
  if (point.y > rect.top + rect.height) return "after";
  return point.x < rect.left + rect.width / 2 ? "before" : "after";
}

export function findDashboardDropTarget(
  point: DashboardDragPoint,
  candidates: readonly DashboardDragCandidate[],
  sourceId: DashboardWidgetId,
): DashboardDropTarget | null {
  let nearest: DashboardDragCandidate | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    if (candidate.widgetId === sourceId) continue;
    const { rect } = candidate;
    const inside =
      point.x >= rect.left &&
      point.x <= rect.left + rect.width &&
      point.y >= rect.top &&
      point.y <= rect.top + rect.height;
    if (inside) {
      return {
        widgetId: candidate.widgetId,
        placement: getDashboardDropPlacement(point, rect),
      };
    }
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const distance = (point.x - centerX) ** 2 + (point.y - centerY) ** 2;
    if (distance < nearestDistance) {
      nearest = candidate;
      nearestDistance = distance;
    }
  }

  if (!nearest) return null;
  return {
    widgetId: nearest.widgetId,
    placement: getDashboardDropPlacement(point, nearest.rect),
  };
}

export function snapDashboardWidgetSpan(
  startSpan: DashboardWidgetSpan,
  deltaX: number,
  columnWidth: number,
  gap: number,
): DashboardWidgetSpan {
  const unit = columnWidth + gap;
  if (
    !Number.isFinite(deltaX) ||
    !Number.isFinite(columnWidth) ||
    columnWidth <= 0 ||
    !Number.isFinite(unit) ||
    unit <= 0
  ) {
    return startSpan;
  }
  const startWidth = startSpan * unit - gap;
  const rawSpan = Math.round((startWidth + deltaX + gap) / unit);
  const clamped = Math.min(3, Math.max(1, rawSpan));
  return clamped as DashboardWidgetSpan;
}
