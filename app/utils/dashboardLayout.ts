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

interface DashboardWidgetRow {
  items: DashboardWidgetLayout[];
}

interface AdaptedWidgetRow {
  items: DashboardWidgetLayout[];
  overflow: DashboardWidgetLayout[];
}

const DASHBOARD_GRID_COLUMNS = 3;

function packDashboardWidgetRows(widgets: readonly DashboardWidgetLayout[]): DashboardWidgetRow[] {
  const rows: DashboardWidgetRow[] = [];
  let currentItems: DashboardWidgetLayout[] = [];
  let usedColumns = 0;
  for (const widget of widgets) {
    const span = Math.max(
      1,
      Math.min(DASHBOARD_GRID_COLUMNS, widget.span),
    ) as DashboardWidgetSpan;
    if (usedColumns + span > DASHBOARD_GRID_COLUMNS) {
      if (currentItems.length > 0) rows.push({ items: currentItems });
      currentItems = [];
      usedColumns = 0;
    }
    currentItems.push({ ...widget, span });
    usedColumns += span;
    if (usedColumns >= DASHBOARD_GRID_COLUMNS) {
      rows.push({ items: currentItems });
      currentItems = [];
      usedColumns = 0;
    }
  }
  if (currentItems.length > 0) rows.push({ items: currentItems });
  return rows;
}

function adaptDashboardWidgetRow(
  items: readonly DashboardWidgetLayout[],
  protectedId: DashboardWidgetId | null,
  shrinkPriority: readonly DashboardWidgetId[],
): AdaptedWidgetRow {
  const rowItems = items.map((widget) => ({ ...widget }));
  let excess =
    rowItems.reduce((total, widget) => total + widget.span, 0) -
    DASHBOARD_GRID_COLUMNS;
  if (excess <= 0) {
    return { items: rowItems, overflow: [] };
  }

  const protectedSpan = protectedId
    ? rowItems.find((widget) => widget.widgetId === protectedId)?.span ?? 0
    : 0;
  const minimumPossibleTotal =
    protectedSpan +
    rowItems.filter((widget) => widget.widgetId !== protectedId).length;

  if (minimumPossibleTotal <= DASHBOARD_GRID_COLUMNS) {
    const priority: DashboardWidgetId[] = [];
    const addPriority = (widgetId: DashboardWidgetId) => {
      if (widgetId === protectedId || priority.includes(widgetId)) return;
      priority.push(widgetId);
    };
    for (const widgetId of shrinkPriority) addPriority(widgetId);
    for (const widget of rowItems) addPriority(widget.widgetId);
    for (const widgetId of priority) {
      if (excess <= 0) break;
      const item = rowItems.find((widget) => widget.widgetId === widgetId);
      if (!item) continue;
      const reducible = item.span - 1;
      if (reducible <= 0) continue;
      const reduction = Math.min(reducible, excess);
      item.span = (item.span - reduction) as DashboardWidgetSpan;
      excess -= reduction;
    }
  }

  if (excess <= 0) {
    return { items: rowItems, overflow: [] };
  }

  const overflow: DashboardWidgetLayout[] = [];
  for (let index = rowItems.length - 1; index >= 0 && excess > 0; index -= 1) {
    const item = rowItems[index];
    if (!item) continue;
    if (item.widgetId === protectedId) continue;
    overflow.unshift(item);
    rowItems.splice(index, 1);
    excess -= item.span;
  }
  return { items: rowItems, overflow };
}

function rowsMatchPlacements(
  rows: readonly DashboardWidgetRow[],
  placements: Map<DashboardWidgetId, DashboardWidgetGridPlacement>,
): boolean {
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    let column = 0;
    const items = rows[rowIndex]?.items ?? [];
    for (const widget of items) {
      const placement = placements.get(widget.widgetId);
      if (
        !placement ||
        placement.row !== rowIndex ||
        placement.col !== column ||
        placement.span !== widget.span
      ) {
        return false;
      }
      column += widget.span;
    }
    if (column > DASHBOARD_GRID_COLUMNS) return false;
  }
  return true;
}

function buildAdaptiveDashboardDropPreview(
  layout: readonly DashboardWidgetLayout[],
  source: DashboardWidgetLayout,
  targetId: DashboardWidgetId,
  placement: DashboardWidgetPlacement,
): DashboardDropPreview {
  const sourceId = source.widgetId;
  const originalPlacements = computeDashboardWidgetPlacements(layout);
  const remaining = layout
    .filter((widget) => widget.widgetId !== sourceId)
    .map((widget) => ({ ...widget }));
  const remainingRows = packDashboardWidgetRows(remaining);

  let targetRowIndex = -1;
  let targetIndexInRow = -1;
  for (let rowIndex = 0; rowIndex < remainingRows.length; rowIndex += 1) {
    const items = remainingRows[rowIndex]?.items ?? [];
    const index = items.findIndex((widget) => widget.widgetId === targetId);
    if (index >= 0) {
      targetRowIndex = rowIndex;
      targetIndexInRow = index;
      break;
    }
  }
  if (targetRowIndex < 0 || targetIndexInRow < 0) {
    return {
      widgets: reorderDashboardWidget(layout, sourceId, targetId, placement),
      resized: [],
      placement,
    };
  }

  const targetRowItems = remainingRows[targetRowIndex]?.items ?? [];
  const desiredIndex =
    placement === "before" ? targetIndexInRow : targetIndexInRow + 1;
  const candidateIndices: number[] = [];
  for (let index = 0; index <= targetRowItems.length; index += 1) {
    candidateIndices.push(index);
  }
  candidateIndices.sort((left, right) => {
    const distance = Math.abs(left - desiredIndex) - Math.abs(right - desiredIndex);
    return distance !== 0 ? distance : left - right;
  });

  let best: { score: number; preview: DashboardDropPreview } | null = null;

  for (const insertIndex of candidateIndices) {
    const insertedRow: DashboardWidgetLayout[] = [
      ...targetRowItems.slice(0, insertIndex).map((widget) => ({ ...widget })),
      { ...source },
      ...targetRowItems.slice(insertIndex).map((widget) => ({ ...widget })),
    ];
    const sourcePosition = insertIndex;
    const afterIds = insertedRow.slice(sourcePosition + 1).map((widget) => widget.widgetId);
    const beforeIds = insertedRow
      .slice(0, sourcePosition)
      .reverse()
      .map((widget) => widget.widgetId);
    const shrinkPriority = [...new Set([targetId, ...afterIds, ...beforeIds])];

    const adaptedTarget = adaptDashboardWidgetRow(
      insertedRow,
      sourceId,
      shrinkPriority,
    );
    const rowsAfterTarget: DashboardWidgetRow[] = remainingRows
      .slice(0, targetRowIndex)
      .map((row) => ({ items: row.items.map((widget) => ({ ...widget })) }));
    rowsAfterTarget.push({ items: adaptedTarget.items });

    let overflow = adaptedTarget.overflow;
    let rowCursor = targetRowIndex + 1;
    while (overflow.length > 0 || rowCursor < remainingRows.length) {
      if (rowCursor < remainingRows.length) {
        const existing = remainingRows[rowCursor]?.items ?? [];
        if (overflow.length === 0) {
          rowsAfterTarget.push({
            items: existing.map((widget) => ({ ...widget })),
          });
          rowCursor += 1;
          continue;
        }
        const overflowIds = overflow.map((widget) => widget.widgetId);
        const combined = [
          ...overflow.map((widget) => ({ ...widget })),
          ...existing.map((widget) => ({ ...widget })),
        ];
        const adapted = adaptDashboardWidgetRow(combined, null, overflowIds);
        rowsAfterTarget.push({ items: adapted.items });
        overflow = adapted.overflow;
        rowCursor += 1;
      } else {
        const overflowIds = overflow.map((widget) => widget.widgetId);
        const adapted = adaptDashboardWidgetRow(overflow, null, overflowIds);
        rowsAfterTarget.push({ items: adapted.items });
        overflow = adapted.overflow;
      }
    }

    const flat = rowsAfterTarget.flatMap((row) =>
      row.items.map((widget) => ({ ...widget })),
    );
    if (flat.length !== layout.length) continue;
    const placements = computeDashboardWidgetPlacements(flat);
    if (!rowsMatchPlacements(rowsAfterTarget, placements)) continue;
    const sourcePlacement = placements.get(sourceId);
    if (!sourcePlacement || sourcePlacement.row !== targetRowIndex) continue;

    const originalById = new Map(
      layout.map((widget) => [widget.widgetId, widget] as const),
    );
    const resized: DashboardWidgetResizeAdjustment[] = [];
    let resizeScore = 0;
    let disruptionScore = 0;
    for (const widget of flat) {
      if (widget.widgetId === sourceId) continue;
      const original = originalById.get(widget.widgetId);
      if (original && original.span !== widget.span) {
        resized.push({ widgetId: widget.widgetId, span: widget.span });
        resizeScore += Math.abs(original.span - widget.span);
      }
      const originalPlacement = originalPlacements.get(widget.widgetId);
      const nextPlacement = placements.get(widget.widgetId);
      if (
        originalPlacement &&
        nextPlacement &&
        originalPlacement.row !== nextPlacement.row
      ) {
        disruptionScore +=
          2 + Math.abs(originalPlacement.row - nextPlacement.row);
      }
    }

    const score =
      Math.abs(insertIndex - desiredIndex) * 100 +
      resizeScore * 10 +
      disruptionScore * 20;
    if (!best || score < best.score) {
      best = {
        score,
        preview: {
          widgets: flat,
          resized,
          placement: insertIndex <= targetIndexInRow ? "before" : "after",
        },
      };
    }
  }

  if (best) return best.preview;
  return {
    widgets: reorderDashboardWidget(layout, sourceId, targetId, placement),
    resized: [],
    placement,
  };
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
  if (!allowTargetResize) {
    return {
      widgets: reorderDashboardWidget(layout, sourceId, targetId, placement),
      resized: [],
      placement,
    };
  }
  return buildAdaptiveDashboardDropPreview(layout, source, targetId, placement);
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
