export const DASHBOARD_WIDGET_IDS = [
  "balance",
  "monthly-spend",
  "needs-attention",
  "recent-activity",
  "upcoming-bills",
  "budget-goal",
  "top-categories",
  "member-balances",
  "spending-pace",
  "quick-actions",
  "receipt-inbox",
  "recurring-total",
  "member-contributions",
  "uncategorised-expenses",
  "storage-usage",
] as const;

export type DashboardWidgetId = (typeof DASHBOARD_WIDGET_IDS)[number];

export const DASHBOARD_VIEWS = ["grid", "list", "hybrid"] as const;

export type DashboardView = (typeof DASHBOARD_VIEWS)[number];

export const DEFAULT_DASHBOARD_VIEW: DashboardView = "grid";

export const DASHBOARD_HYBRID_SECTIONS = ["grid", "list"] as const;

export type DashboardHybridSection = (typeof DASHBOARD_HYBRID_SECTIONS)[number];

export const DEFAULT_HYBRID_SECTION_ORDER: readonly DashboardHybridSection[] = [
  "grid",
  "list",
];

export interface DashboardWidgetState {
  widgetId: DashboardWidgetId;
  visible: boolean;
  section: DashboardHybridSection;
}

export interface DashboardWidgetDefault {
  widgetId: DashboardWidgetId;
  defaultVisible: boolean;
  defaultSection: DashboardHybridSection;
}

export const DASHBOARD_WIDGET_DEFAULTS: readonly DashboardWidgetDefault[] = [
  { widgetId: "balance", defaultVisible: true, defaultSection: "grid" },
  { widgetId: "monthly-spend", defaultVisible: true, defaultSection: "grid" },
  { widgetId: "needs-attention", defaultVisible: true, defaultSection: "grid" },
  { widgetId: "recent-activity", defaultVisible: true, defaultSection: "list" },
  { widgetId: "upcoming-bills", defaultVisible: true, defaultSection: "list" },
  { widgetId: "budget-goal", defaultVisible: false, defaultSection: "list" },
  { widgetId: "top-categories", defaultVisible: false, defaultSection: "list" },
  { widgetId: "member-balances", defaultVisible: false, defaultSection: "list" },
  { widgetId: "spending-pace", defaultVisible: false, defaultSection: "grid" },
  { widgetId: "quick-actions", defaultVisible: false, defaultSection: "list" },
  { widgetId: "receipt-inbox", defaultVisible: false, defaultSection: "list" },
  { widgetId: "recurring-total", defaultVisible: false, defaultSection: "grid" },
  { widgetId: "member-contributions", defaultVisible: false, defaultSection: "list" },
  { widgetId: "uncategorised-expenses", defaultVisible: false, defaultSection: "grid" },
  { widgetId: "storage-usage", defaultVisible: false, defaultSection: "grid" },
];

export const DASHBOARD_LAYOUT_VERSION = 4;

export const MAX_DASHBOARD_WIDGETS = DASHBOARD_WIDGET_IDS.length;

export function isDashboardWidgetId(value: unknown): value is DashboardWidgetId {
  return typeof value === "string" && (DASHBOARD_WIDGET_IDS as readonly string[]).includes(value);
}

export function isDashboardView(value: unknown): value is DashboardView {
  return typeof value === "string" && (DASHBOARD_VIEWS as readonly string[]).includes(value);
}

export function isDashboardHybridSection(value: unknown): value is DashboardHybridSection {
  return value === "grid" || value === "list";
}

export function validateDashboardView(input: unknown): DashboardView {
  if (!isDashboardView(input)) {
    throw new Error("Invalid dashboard view");
  }
  return input;
}

export function normalizeHybridSectionOrder(input: unknown): DashboardHybridSection[] {
  if (
    Array.isArray(input) &&
    input.length === DASHBOARD_HYBRID_SECTIONS.length &&
    input.every((section) => isDashboardHybridSection(section)) &&
    new Set(input).size === DASHBOARD_HYBRID_SECTIONS.length
  ) {
    return input.map((section) => section as DashboardHybridSection);
  }
  return [...DEFAULT_HYBRID_SECTION_ORDER];
}

export function validateHybridSectionOrder(input: unknown): DashboardHybridSection[] {
  if (
    !Array.isArray(input) ||
    input.length !== DASHBOARD_HYBRID_SECTIONS.length ||
    !input.every((section) => isDashboardHybridSection(section)) ||
    new Set(input).size !== DASHBOARD_HYBRID_SECTIONS.length
  ) {
    throw new Error("Invalid hybrid section order");
  }
  return input.map((section) => section as DashboardHybridSection);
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
    section: item.defaultSection,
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
      section: isDashboardHybridSection(entry.section)
        ? entry.section
        : fallback.defaultSection,
    });
  }

  for (const fallback of DASHBOARD_WIDGET_DEFAULTS) {
    if (seen.has(fallback.widgetId)) continue;
    merged.push({
      widgetId: fallback.widgetId,
      visible: fallback.defaultVisible,
      section: fallback.defaultSection,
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
    if (!isDashboardHybridSection(entry.section)) {
      throw new Error("Invalid dashboard widget section");
    }
    seen.add(entry.widgetId);
    validated.push({
      widgetId: entry.widgetId,
      visible: entry.visible,
      section: entry.section,
    });
  }

  return validated;
}
