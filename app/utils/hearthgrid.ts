export const HEARTHGRID_COLUMNS = 3;

export interface HearthGridItem {
  id: string;
}

export interface HearthGridPoint {
  x: number;
  y: number;
}

export interface HearthGridRect {
  left: number;
  top: number;
  width: number;
}

export interface HearthGridTargetMetrics {
  columns: number;
  gap: number;
  cardWidth: number;
  cardHeight: number;
}

export interface HearthGridRowBounds {
  top: number;
  height: number;
}

export const HEARTHGRID_AUTOSCROLL_EDGE = 72;
export const HEARTHGRID_AUTOSCROLL_MAX_SPEED = 18;

function clampIndex(index: number, length: number): number {
  if (!Number.isFinite(index) || length <= 0) return 0;
  return Math.max(0, Math.min(length - 1, Math.round(index)));
}

export function hearthGridMoveToIndex<T extends HearthGridItem>(
  items: readonly T[],
  activeId: string,
  targetIndex: number,
): T[] {
  const sourceIndex = items.findIndex((item) => item.id === activeId);
  if (sourceIndex < 0) return items.map((item) => ({ ...item }));
  const next = items.filter((item) => item.id !== activeId).map((item) => ({ ...item }));
  const insertIndex = Math.max(0, Math.min(next.length, Math.round(targetIndex)));
  const active = items[sourceIndex];
  if (!active) return next;
  next.splice(insertIndex, 0, { ...active });
  return next;
}

export function hearthGridMoveBy<T extends HearthGridItem>(
  items: readonly T[],
  activeId: string,
  direction: -1 | 1,
): T[] {
  const sourceIndex = items.findIndex((item) => item.id === activeId);
  if (sourceIndex < 0) return items.map((item) => ({ ...item }));
  const targetIndex = clampIndex(sourceIndex + direction, items.length);
  if (targetIndex === sourceIndex) return items.map((item) => ({ ...item }));
  return hearthGridMoveToIndex(items, activeId, targetIndex);
}

export function hearthGridPointToIndex(
  point: HearthGridPoint,
  gridRect: HearthGridRect,
  metrics: HearthGridTargetMetrics,
  itemCount: number,
): number {
  if (itemCount <= 0) return 0;
  const columns = Math.max(1, Math.min(HEARTHGRID_COLUMNS, Math.floor(metrics.columns)));
  const gap = Math.max(0, metrics.gap);
  const cardHeight = Math.max(1, metrics.cardHeight);
  const columnWidth = Math.max(1, (gridRect.width - gap * (columns - 1)) / columns);
  const relativeX = point.x - gridRect.left;
  const relativeY = point.y - gridRect.top;
  const column = Math.max(
    0,
    Math.min(columns - 1, Math.floor(relativeX / (columnWidth + gap))),
  );
  const row = Math.max(0, Math.floor(relativeY / (cardHeight + gap)));
  return Math.min(itemCount - 1, row * columns + column);
}

export function hearthGridListIndexAtPoint(
  pointY: number,
  rows: readonly HearthGridRowBounds[],
): number {
  if (!Number.isFinite(pointY)) return 0;
  let index = 0;
  for (const row of rows) {
    const height = Math.max(0, row.height);
    const midpoint = row.top + height / 2;
    if (pointY > midpoint) {
      index += 1;
    } else {
      break;
    }
  }
  return index;
}

export function hearthGridAutoScrollDelta(
  pointerY: number,
  viewportHeight: number,
  edgeSize: number = HEARTHGRID_AUTOSCROLL_EDGE,
  maxSpeed: number = HEARTHGRID_AUTOSCROLL_MAX_SPEED,
): number {
  if (
    !Number.isFinite(pointerY) ||
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0
  ) {
    return 0;
  }
  const edge = Math.max(1, Math.min(edgeSize, viewportHeight / 2));
  const speed = Math.max(0, maxSpeed);
  if (pointerY < edge) {
    const ratio = Math.min(1, Math.max(0, (edge - pointerY) / edge));
    return -Math.ceil(ratio * speed);
  }
  if (pointerY > viewportHeight - edge) {
    const ratio = Math.min(1, Math.max(0, (pointerY - (viewportHeight - edge)) / edge));
    return Math.ceil(ratio * speed);
  }
  return 0;
}
