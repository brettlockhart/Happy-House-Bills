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
