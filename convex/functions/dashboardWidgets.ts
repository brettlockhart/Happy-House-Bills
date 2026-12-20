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

export interface DashboardWidgetState {
  widgetId: DashboardWidgetId;
  visible: boolean;
  span: DashboardWidgetSpan;
}

export interface DashboardWidgetDefault {
  widgetId: DashboardWidgetId;
  defaultSpan: DashboardWidgetSpan;
  defaultVisible: boolean;
}

export const DASHBOARD_WIDGET_DEFAULTS: readonly DashboardWidgetDefault[] = [
  { widgetId: "balance", defaultSpan: 1, defaultVisible: true },
  { widgetId: "monthly-spend", defaultSpan: 1, defaultVisible: true },
  { widgetId: "needs-attention", defaultSpan: 1, defaultVisible: true },
  { widgetId: "recent-activity", defaultSpan: 3, defaultVisible: true },
  { widgetId: "upcoming-bills", defaultSpan: 3, defaultVisible: true },
];

export const DASHBOARD_LAYOUT_VERSION = 1;

export const MAX_DASHBOARD_WIDGETS = DASHBOARD_WIDGET_IDS.length;

export function isDashboardWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === "string" && (DASHBOARD_WIDGET_IDS as readonly string[]).includes(value);
}

export function isDashboardWidgetSpan(value: unknown): value is DashboardWidgetSpan {
  return value === 1 || value === 2 || value === 3;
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
  }));
}

export function mergeDashboardWidgets(stored: unknown): DashboardWidgetState[] {
  const storedList = Array.isArray(stored) ? stored : [];
  const merged: DashboardWidgetState[] = [];
  const seen = new Set<DashboardWidgetId>();

  for (const raw of storedList) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const entry = raw as Record<string, unknown>;
    const widgetId = entry.widgetId;
    if (!isDashboardWidgetId(widgetId) || seen.has(widgetId)) continue;
    const fallback = getDashboardWidgetDefault(widgetId);
    seen.add(widgetId);
    merged.push({
      widgetId,
      visible: typeof entry.visible === "boolean" ? entry.visible : fallback.defaultVisible,
      span: isDashboardWidgetSpan(entry.span) ? entry.span : fallback.defaultSpan,
    });
  }

  for (const fallback of DASHBOARD_WIDGET_DEFAULTS) {
    if (seen.has(fallback.widgetId)) continue;
    merged.push({
      widgetId: fallback.widgetId,
      visible: fallback.defaultVisible,
      span: fallback.defaultSpan,
    });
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
    seen.add(entry.widgetId);
    validated.push({
      widgetId: entry.widgetId,
      visible: entry.visible,
      span: entry.span,
    });
  }

  return validated;
}
