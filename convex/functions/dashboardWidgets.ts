export const DASHBOARD_WIDGET_IDS = [
  "balance",
  "monthly-spend",
  "needs-attention",
  "recent-activity",
  "upcoming-bills",
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export type DashboardWidgetSpan = 1 | 2 | 3;

export const DASHBOARD_VIEWS = ["grid", "list"] as const;

export type DashboardView = (typeof DASHBOARD_VIEWS)[number];

export const DEFAULT_DASHBOARD_VIEW: DashboardView = "grid";

export const DASHBOARD_GRID_COLUMNS = 3;

export const DASHBOARD_GRID_MIN_ROW_SPAN = 2;

export const DASHBOARD_GRID_MAX_ROW_SPAN = 6;

export const DASHBOARD_GRID_MAX_ROW = 100;

export const DASHBOARD_GRID_DEFAULT_ROW_SPAN = 2;

export interface DashboardWidgetState {
  widgetId: DashboardWidgetId;
  visible: boolean;
  span: DashboardWidgetSpan;
  x: number;
  y: number;
  h: number;
}

export interface DashboardWidgetDefault {
  widgetId: DashboardWidgetId;
  defaultSpan: DashboardWidgetSpan;
  defaultVisible: boolean;
  defaultX: number;
  defaultY: number;
  defaultH: number;
}

export const DASHBOARD_WIDGET_DEFAULTS: readonly DashboardWidgetDefault[] = [
  { widgetId: "balance", defaultSpan: 1, defaultVisible: true, defaultX: 0, defaultY: 0, defaultH: 2 },
  { widgetId: "monthly-spend", defaultSpan: 1, defaultVisible: true, defaultX: 1, defaultY: 0, defaultH: 2 },
  { widgetId: "needs-attention", defaultSpan: 1, defaultVisible: true, defaultX: 2, defaultY: 0, defaultH: 2 },
  { widgetId: "recent-activity", defaultSpan: 3, defaultVisible: true, defaultX: 0, defaultY: 2, defaultH: 3 },
  { widgetId: "upcoming-bills", defaultSpan: 3, defaultVisible: true, defaultX: 0, defaultY: 5, defaultH: 3 },
];

export const DASHBOARD_LAYOUT_VERSION = 2;

export const MAX_DASHBOARD_WIDGETS = DASHBOARD_WIDGET_IDS.length;

export function isDashboardWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === "string" && (DASHBOARD_WIDGET_IDS as readonly string[]).includes(value);
}

export function isDashboardWidgetSpan(value: unknown): value is DashboardWidgetSpan {
  return value === 1 || value === 2 || value === 3;
}

export function isDashboardWidgetColumn(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < DASHBOARD_GRID_COLUMNS
  );
}

export function isDashboardWidgetRow(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= DASHBOARD_GRID_MAX_ROW
  );
}

export function isDashboardWidgetRowSpan(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= DASHBOARD_GRID_MIN_ROW_SPAN &&
    value <= DASHBOARD_GRID_MAX_ROW_SPAN
  );
}

export function isDashboardView(value: unknown): value is DashboardView {
  return typeof value === "string" && (DASHBOARD_VIEWS as readonly string[]).includes(value);
}

export function validateDashboardView(input: unknown): DashboardView {
  if (!isDashboardView(input)) {
    throw new Error("Invalid dashboard view");
  }
  return input;
}

export function getDashboardWidgetDefault(widgetId: DashboardWidgetId): DashboardWidgetDefault {
  const found = DASHBOARD_WIDGET_DEFAULTS.find((item) => item.widgetId === widgetId);
  if (!found) {
    throw new Error(`Unknown dashboard widget: ${widgetId}`);
  }
  return found;
}

export function createDefaultDashboardWidgets(): DashboardWidgetState[] {
  return DASHBOARD_WIDGET_DEFAULTS.map((item) => ({
    widgetId: item.widgetId,
    visible: item.defaultVisible,
    span: item.defaultSpan,
    x: item.defaultX,
    y: item.defaultY,
    h: item.defaultH,
  }));
}

function gridRectsOverlap(
  first: { x: number; y: number; span: number; h: number },
  second: { x: number; y: number; span: number; h: number },
): boolean {
  return (
    first.x < second.x + second.span &&
    first.x + first.span > second.x &&
    first.y < second.y + second.h &&
    first.y + first.h > second.y
  );
}

function findFirstFreeGridCell(
  span: DashboardWidgetSpan,
  h: number,
  occupied: readonly DashboardWidgetState[],
): { x: number; y: number } {
  for (let y = 0; y <= DASHBOARD_GRID_MAX_ROW; y += 1) {
    for (let x = 0; x <= DASHBOARD_GRID_COLUMNS - span; x += 1) {
      const candidate = { x, y, span, h };
      if (!occupied.some((item) => gridRectsOverlap(item, candidate))) {
        return { x, y };
      }
    }
  }
  const fallbackY = occupied.reduce((max, item) => Math.max(max, item.y + item.h), 0);
  return { x: 0, y: fallbackY };
}

export function mergeDashboardWidgets(stored: unknown): DashboardWidgetState[] {
  const storedList = Array.isArray(stored) ? stored : [];
  const merged: DashboardWidgetState[] = [];
  const visibleOccupied: DashboardWidgetState[] = [];
  const allOccupied: DashboardWidgetState[] = [];
  const seen = new Set<DashboardWidgetId>();

  const place = (widget: DashboardWidgetState, positionValid: boolean) => {
    if (widget.visible) {
      const collides = visibleOccupied.some((item) => gridRectsOverlap(item, widget));
      if (
        !positionValid ||
        collides ||
        widget.x + widget.span > DASHBOARD_GRID_COLUMNS
      ) {
        const free = findFirstFreeGridCell(widget.span, widget.h, visibleOccupied);
        widget.x = free.x;
        widget.y = free.y;
      }
      visibleOccupied.push(widget);
    } else if (!positionValid) {
      const free = findFirstFreeGridCell(widget.span, widget.h, allOccupied);
      widget.x = free.x;
      widget.y = free.y;
    }
    allOccupied.push(widget);
    merged.push(widget);
  };

  for (const raw of storedList) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    const widgetId = entry.widgetId;
    if (!isDashboardWidgetId(widgetId) || seen.has(widgetId)) continue;
    const fallback = getDashboardWidgetDefault(widgetId);
    seen.add(widgetId);
    const span = isDashboardWidgetSpan(entry.span) ? entry.span : fallback.defaultSpan;
    const h = isDashboardWidgetRowSpan(entry.h) ? entry.h : fallback.defaultH;
    const rawX = entry.x;
    const rawY = entry.y;
    const validX =
      isDashboardWidgetColumn(rawX) && rawX + span <= DASHBOARD_GRID_COLUMNS;
    const validY = isDashboardWidgetRow(rawY);
    const state: DashboardWidgetState = {
      widgetId,
      visible: typeof entry.visible === "boolean" ? entry.visible : fallback.defaultVisible,
      span,
      x: validX ? rawX : 0,
      y: validY ? rawY : 0,
      h,
    };
    place(state, validX && validY);
  }

  for (const fallback of DASHBOARD_WIDGET_DEFAULTS) {
    if (seen.has(fallback.widgetId)) continue;
    const state: DashboardWidgetState = {
      widgetId: fallback.widgetId,
      visible: fallback.defaultVisible,
      span: fallback.defaultSpan,
      x: fallback.defaultX,
      y: fallback.defaultY,
      h: fallback.defaultH,
    };
    place(state, true);
  }

  return merged;
}

export function validateDashboardWidgets(input: unknown): DashboardWidgetState[] {
  if (!Array.isArray(input)) {
    throw new Error("Dashboard layout must be a list of widgets");
  }
  if (input.length === 0) {
    throw new Error("Dashboard layout must include at least one widget");
  }
  if (input.length > MAX_DASHBOARD_WIDGETS) {
    throw new Error(`Dashboard layout cannot contain more than ${MAX_DASHBOARD_WIDGETS} widgets`);
  }

  const seen = new Set<DashboardWidgetId>();
  const validated: DashboardWidgetState[] = [];

  for (const raw of input) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Invalid dashboard widget");
    }
    const entry = raw as Record<string, unknown>;
    if (!isDashboardWidgetId(entry.widgetId)) {
      throw new Error("Unknown dashboard widget");
    }
    if (seen.has(entry.widgetId)) {
      throw new Error("Duplicate dashboard widget");
    }
    if (typeof entry.visible !== "boolean") {
      throw new Error("Invalid dashboard widget visibility");
    }
    if (!isDashboardWidgetSpan(entry.span)) {
      throw new Error("Invalid dashboard widget width");
    }
    if (!isDashboardWidgetRowSpan(entry.h)) {
      throw new Error("Invalid dashboard widget height");
    }
    if (!isDashboardWidgetColumn(entry.x) || entry.x + entry.span > DASHBOARD_GRID_COLUMNS) {
      throw new Error("Invalid dashboard widget column");
    }
    if (!isDashboardWidgetRow(entry.y)) {
      throw new Error("Invalid dashboard widget row");
    }
    seen.add(entry.widgetId);
    validated.push({
      widgetId: entry.widgetId,
      visible: entry.visible,
      span: entry.span,
      x: entry.x,
      y: entry.y,
      h: entry.h,
    });
  }

  const visibleWidgets = validated.filter((widget) => widget.visible);
  for (let index = 0; index < visibleWidgets.length; index += 1) {
    for (let otherIndex = index + 1; otherIndex < visibleWidgets.length; otherIndex += 1) {
      const first = visibleWidgets[index];
      const second = visibleWidgets[otherIndex];
      if (first && second && gridRectsOverlap(first, second)) {
        throw new Error("Dashboard widgets cannot overlap");
      }
    }
  }

  return validated;
}
