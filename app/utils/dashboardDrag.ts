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

export interface DashboardGridPlacementEntry {
  widgetId: DashboardWidgetId;
  row: number;
  col: number;
  span: DashboardWidgetSpan;
}

export interface DashboardGridRowGeometry {
  row: number;
  top: number;
  bottom: number;
}

export interface DashboardGridGeometry {
  left: number;
  top: number;
  width: number;
  gap: number;
  rows: readonly DashboardGridRowGeometry[];
}

export interface DashboardGridDropTarget extends DashboardDropTarget {
  row: number;
  col: number;
  sameRow: boolean;
}

export function resolveDashboardGridDropTarget(
  pointer: DashboardDragPoint,
  geometry: DashboardGridGeometry,
  entries: readonly DashboardGridPlacementEntry[],
  sourceId: DashboardWidgetId,
): DashboardGridDropTarget | null {
  if (geometry.width <= 0 || geometry.rows.length === 0) return null;
  const columnWidth = (geometry.width - geometry.gap * 2) / 3;
  if (!Number.isFinite(columnWidth) || columnWidth <= 0) return null;

  const relativeX = pointer.x - geometry.left;
  const rawColumn = (relativeX - columnWidth / 2) / (columnWidth + geometry.gap);
  const col = Math.max(0, Math.min(2, Math.round(rawColumn)));

  const rowEntries = new Map<number, DashboardGridPlacementEntry[]>();
  for (const entry of entries) {
    if (entry.widgetId === sourceId) continue;
    const list = rowEntries.get(entry.row) ?? [];
    list.push(entry);
    rowEntries.set(entry.row, list);
  }
  for (const list of rowEntries.values()) {
    list.sort((left, right) => left.col - right.col);
  }

  const rows = [...geometry.rows].sort((left, right) => left.row - right.row);
  const firstRow = rows[0];
  const lastRow = rows[rows.length - 1];
  if (!firstRow || !lastRow) return null;

  const firstOther = rows.flatMap((row) => rowEntries.get(row.row) ?? [])[0];
  const allOthers = rows.flatMap((row) => rowEntries.get(row.row) ?? []);
  const lastOther = allOthers[allOthers.length - 1];
  if (!firstOther || !lastOther) return null;

  if (pointer.y < firstRow.top - geometry.gap / 2) {
    return {
      widgetId: firstOther.widgetId,
      placement: "before",
      row: firstOther.row,
      col: 0,
      sameRow: false,
    };
  }
  if (pointer.y > lastRow.bottom + geometry.gap / 2) {
    return {
      widgetId: lastOther.widgetId,
      placement: "after",
      row: lastOther.row,
      col: Math.min(2, lastOther.col + lastOther.span - 1),
      sameRow: false,
    };
  }

  let targetRow = firstRow.row;
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row) continue;
    const next = rows[index + 1];
    if (!next) {
      targetRow = row.row;
      break;
    }
    const boundary = (row.bottom + next.top) / 2;
    if (pointer.y <= boundary) {
      targetRow = row.row;
      break;
    }
  }

  const entriesInRow = rowEntries.get(targetRow) ?? [];
  if (entriesInRow.length === 0) return null;

  const covering = entriesInRow.find(
    (entry) => col >= entry.col && col < entry.col + entry.span,
  );
  if (covering) {
    const widgetLeft = geometry.left + covering.col * (columnWidth + geometry.gap);
    const widgetWidth =
      covering.span * columnWidth + (covering.span - 1) * geometry.gap;
    return {
      widgetId: covering.widgetId,
      placement: pointer.x < widgetLeft + widgetWidth / 2 ? "before" : "after",
      row: targetRow,
      col,
      sameRow: true,
    };
  }

  const nextWidget = entriesInRow.find((entry) => entry.col > col);
  if (nextWidget) {
    return {
      widgetId: nextWidget.widgetId,
      placement: "before",
      row: targetRow,
      col,
      sameRow: true,
    };
  }
  const lastInRow = entriesInRow[entriesInRow.length - 1];
  if (!lastInRow) return null;
  return {
    widgetId: lastInRow.widgetId,
    placement: "after",
    row: targetRow,
    col,
    sameRow: true,
  };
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
