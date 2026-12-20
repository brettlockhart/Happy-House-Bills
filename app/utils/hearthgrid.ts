export const HEARTHGRID_COLUMNS = 3;

export const HEARTHGRID_COLUMN_SPAN_MIN = 1;
export const HEARTHGRID_COLUMN_SPAN_MAX = 3;
export const HEARTHGRID_DEFAULT_HEIGHT = 2;
export const HEARTHGRID_MIN_HEIGHT = 2;
export const HEARTHGRID_MAX_HEIGHT = 6;
export const HEARTHGRID_MAX_ROW = 100;

export interface HearthGridItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HearthGridPoint {
  x: number;
  y: number;
}

export interface HearthGridOptions {
  columns?: number;
  allowShrink?: boolean;
  compact?: boolean;
}

export interface HearthGridResolution<T extends HearthGridItem> {
  items: T[];
  resizedIds: string[];
  movedIds: string[];
}

function clampInteger(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function cloneItem<T extends HearthGridItem>(item: T): T {
  return { ...item };
}

export function hearthGridRectsOverlap(first: HearthGridItem, second: HearthGridItem): boolean {
  return (
    first.x < second.x + second.w &&
    first.x + first.w > second.x &&
    first.y < second.y + second.h &&
    first.y + first.h > second.y
  );
}

export function hearthGridClampItem<T extends HearthGridItem>(
  item: T,
  columns = HEARTHGRID_COLUMNS,
): T {
  const columnsLimit = Math.max(1, Math.min(HEARTHGRID_COLUMNS, columns));
  const w = clampInteger(
    item.w,
    HEARTHGRID_COLUMN_SPAN_MIN,
    Math.min(HEARTHGRID_COLUMN_SPAN_MAX, columnsLimit),
  );
  const h = clampInteger(
    item.h,
    HEARTHGRID_MIN_HEIGHT,
    HEARTHGRID_MAX_HEIGHT,
  );
  const x = clampInteger(item.x, 0, columnsLimit - w);
  const y = clampInteger(item.y, 0, HEARTHGRID_MAX_ROW - h);
  return { ...item, x, y, w, h };
}

export function hearthGridRowCount(items: readonly HearthGridItem[]): number {
  return items.reduce((max, item) => Math.max(max, item.y + item.h), 0);
}

function hasOverlap<T extends HearthGridItem>(
  placed: readonly T[],
  candidate: T,
): boolean {
  return placed.some((item) => hearthGridRectsOverlap(item, candidate));
}

function placementScore(
  original: HearthGridItem,
  candidate: HearthGridItem,
): number {
  const resizeCost = (original.w - candidate.w) * 18;
  const rowCost = Math.abs(candidate.y - original.y) * 20;
  const columnCost = Math.abs(candidate.x - original.x) * 4;
  const upwardPenalty = candidate.y < original.y ? 4 : 0;
  const resizeMovePenalty =
    candidate.w !== original.w && candidate.y !== original.y ? 8 : 0;
  return resizeCost + rowCost + columnCost + upwardPenalty + resizeMovePenalty;
}

function findBestPlacement<T extends HearthGridItem>(
  original: T,
  placed: readonly T[],
  options: HearthGridOptions,
): T {
  const columns = Math.max(1, Math.min(HEARTHGRID_COLUMNS, options.columns ?? HEARTHGRID_COLUMNS));
  const minWidth = options.allowShrink === false ? original.w : 1;
  const maxPlacedBottom = placed.reduce(
    (max, item) => Math.max(max, item.y + item.h),
    0,
  );
  const maxScanY = Math.min(
    HEARTHGRID_MAX_ROW - original.h,
    Math.max(maxPlacedBottom + original.h + 2, original.y + original.h + 4),
  );

  let best: T | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let w = original.w; w >= minWidth; w -= 1) {
    if (w > columns) continue;
    for (let y = 0; y <= maxScanY; y += 1) {
      for (let x = 0; x <= columns - w; x += 1) {
        const candidate = { ...original, x, y, w };
        if (hasOverlap(placed, candidate)) continue;
        const score = placementScore(original, candidate);
        if (
          !best ||
          score < bestScore ||
          (score === bestScore && (candidate.w > best.w || (
            candidate.w === best.w && (candidate.y < best.y || (
              candidate.y === best.y && candidate.x < best.x
            ))
          )))
        ) {
          best = candidate;
          bestScore = score;
        }
      }
    }
  }

  if (best) return best;

  const fallbackY = Math.min(
    HEARTHGRID_MAX_ROW - original.h,
    maxPlacedBottom,
  );
  return { ...original, x: 0, y: Math.max(0, fallbackY) };
}

function compactVertically<T extends HearthGridItem>(
  items: readonly T[],
  fixedIds: ReadonlySet<string>,
): T[] {
  const indexes = new Map(items.map((item, index) => [item.id, index] as const));
  const compacted = items.map((item) => cloneItem(item));
  const placed = compacted.filter((item) => fixedIds.has(item.id));
  const movable = compacted
    .filter((item) => !fixedIds.has(item.id))
    .sort(
      (first, second) =>
        first.y - second.y ||
        first.x - second.x ||
        (indexes.get(first.id) ?? 0) - (indexes.get(second.id) ?? 0),
    );

  for (const item of movable) {
    let y = item.y;
    while (y > 0) {
      const candidate = { ...item, y: y - 1 };
      if (hasOverlap(placed, candidate)) break;
      y -= 1;
    }
    item.y = y;
    placed.push(item);
  }

  const byId = new Map(compacted.map((item) => [item.id, item] as const));
  return items.map((item) => byId.get(item.id) ?? cloneItem(item));
}

export function hearthGridCompact<T extends HearthGridItem>(
  items: readonly T[],
  options: Pick<HearthGridOptions, "columns"> & { fixedIds?: ReadonlySet<string> } = {},
): T[] {
  const fixed = options.fixedIds ?? new Set<string>();
  return compactVertically(
    items.map((item) => hearthGridClampItem(item, options.columns)),
    fixed,
  );
}

function reflowItems<T extends HearthGridItem>(
  items: readonly T[],
  fixedActive: T,
  options: HearthGridOptions,
): HearthGridResolution<T> {
  const columns = Math.max(1, Math.min(HEARTHGRID_COLUMNS, options.columns ?? HEARTHGRID_COLUMNS));
  const originalById = new Map(items.map((item) => [item.id, item] as const));
  const active = hearthGridClampItem(fixedActive, columns);
  const others = items
    .filter((item) => item.id !== active.id)
    .map((item, index) => ({
      item: hearthGridClampItem(item, columns),
      index,
      original: originalById.get(item.id) ?? item,
    }))
    .sort(
      (first, second) =>
        first.original.y - second.original.y ||
        first.original.x - second.original.x ||
        first.index - second.index,
    );

  const placed: T[] = [active];
  const resolved = new Map<string, T>([[active.id, active]]);

  for (const entry of others) {
    const candidate = entry.item;
    if (!hasOverlap(placed, candidate)) {
      const cloned = cloneItem(candidate);
      resolved.set(cloned.id, cloned);
      placed.push(cloned);
      continue;
    }
    const adapted = findBestPlacement(candidate, placed, options);
    resolved.set(adapted.id, adapted);
    placed.push(adapted);
  }

  const orderedIds = items.map((item) => item.id);
  if (!orderedIds.includes(active.id)) orderedIds.push(active.id);
  let output = orderedIds
    .map((id) => resolved.get(id))
    .filter((item): item is T => Boolean(item));

  if (options.compact !== false) {
    output = compactVertically(output, new Set([active.id]));
  }

  const resizedIds: string[] = [];
  const movedIds: string[] = [];
  const originalLookup = new Map(items.map((item) => [item.id, item] as const));
  for (const item of output) {
    const original = originalLookup.get(item.id);
    if (!original) {
      movedIds.push(item.id);
      continue;
    }
    if (original.w !== item.w || original.h !== item.h) {
      resizedIds.push(item.id);
    }
    if (original.x !== item.x || original.y !== item.y) {
      movedIds.push(item.id);
    }
  }

  return { items: output, resizedIds, movedIds };
}

export function hearthGridResolveDrop<T extends HearthGridItem>(
  items: readonly T[],
  active: T,
  target: HearthGridPoint,
  options: HearthGridOptions = {},
): HearthGridResolution<T> {
  const columns = Math.max(1, Math.min(HEARTHGRID_COLUMNS, options.columns ?? HEARTHGRID_COLUMNS));
  const clampedActive = hearthGridClampItem(
    {
      ...active,
      x: target.x,
      y: target.y,
    },
    columns,
  );
  return reflowItems(items, clampedActive, options);
}

export function hearthGridResolveResize<T extends HearthGridItem>(
  items: readonly T[],
  activeId: string,
  width: number,
  height: number,
  options: HearthGridOptions = {},
): HearthGridResolution<T> {
  const columns = Math.max(1, Math.min(HEARTHGRID_COLUMNS, options.columns ?? HEARTHGRID_COLUMNS));
  const existing = items.find((item) => item.id === activeId);
  if (!existing) {
    return {
      items: items.map((item) => hearthGridClampItem(item, columns)),
      resizedIds: [],
      movedIds: [],
    };
  }
  const clamped = hearthGridClampItem(
    {
      ...existing,
      w: width,
      h: height,
    },
    columns,
  );
  return reflowItems(items, clamped, options);
}

export function hearthGridReflow<T extends HearthGridItem>(
  items: readonly T[],
  options: HearthGridOptions = {},
): HearthGridResolution<T> {
  const columns = Math.max(1, Math.min(HEARTHGRID_COLUMNS, options.columns ?? HEARTHGRID_COLUMNS));
  const placed: T[] = [];
  const resolved = new Map<string, T>();
  const source = items.map((item) => hearthGridClampItem(item, columns));
  for (const item of source) {
    const candidate = hasOverlap(placed, item)
      ? findBestPlacement(item, placed, options)
      : cloneItem(item);
    resolved.set(candidate.id, candidate);
    placed.push(candidate);
  }
  const ordered = source
    .map((item) => resolved.get(item.id))
    .filter((item): item is T => Boolean(item));
  const output = options.compact === false ? ordered : compactVertically(ordered, new Set());
  const originalLookup = new Map(items.map((item) => [item.id, item] as const));
  const resizedIds: string[] = [];
  const movedIds: string[] = [];
  for (const item of output) {
    const original = originalLookup.get(item.id);
    if (!original) {
      movedIds.push(item.id);
      continue;
    }
    if (original.w !== item.w || original.h !== item.h) resizedIds.push(item.id);
    if (original.x !== item.x || original.y !== item.y) movedIds.push(item.id);
  }
  return { items: output, resizedIds, movedIds };
}
