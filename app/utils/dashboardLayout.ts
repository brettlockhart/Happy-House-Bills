import {
  DASHBOARD_HYBRID_SECTIONS,
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_SETTINGS_WIDGET_IDS,
  DASHBOARD_VIEWS,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_VIEW,
  DEFAULT_HYBRID_SECTION_ORDER,
  MAX_DASHBOARD_WIDGETS,
  MAX_DASHBOARD_WIDGET_SETTING_LENGTH,
  cloneDashboardWidgetSettings,
  createDefaultDashboardWidgets,
  createDefaultDashboardWidgetSettings,
  getDashboardWidgetDefault,
  isDashboardHybridSection,
  isDashboardSettingsWidgetId,
  isDashboardView,
  isDashboardWidgetId,
  mergeDashboardWidgets,
  normalizeDashboardWidgetSettings,
  normalizeHybridSectionOrder,
  serializeDashboardWidgetSettings,
  setDashboardWidgetSetting,
  validateDashboardView,
  validateDashboardWidgetSettings,
  validateDashboardWidgets,
  validateHybridSectionOrder,
  type DashboardBudgetGoalSettings,
  type DashboardHybridSection,
  type DashboardSettingsWidgetId,
  type DashboardTopCategoriesSettings,
  type DashboardView,
  type DashboardWidgetDefault,
  type DashboardWidgetId,
  type DashboardWidgetSettings,
  type DashboardWidgetSettingsValue,
  type DashboardWidgetState,
} from "~~/convex/functions/dashboardWidgets";

export {
  DASHBOARD_HYBRID_SECTIONS,
  DASHBOARD_LAYOUT_VERSION,
  DASHBOARD_SETTINGS_WIDGET_IDS,
  DASHBOARD_VIEWS,
  DASHBOARD_WIDGET_DEFAULTS,
  DASHBOARD_WIDGET_IDS,
  DEFAULT_DASHBOARD_VIEW,
  DEFAULT_HYBRID_SECTION_ORDER,
  MAX_DASHBOARD_WIDGETS,
  MAX_DASHBOARD_WIDGET_SETTING_LENGTH,
  cloneDashboardWidgetSettings,
  createDefaultDashboardWidgets,
  createDefaultDashboardWidgetSettings,
  getDashboardWidgetDefault,
  isDashboardHybridSection,
  isDashboardSettingsWidgetId,
  isDashboardView,
  isDashboardWidgetId,
  mergeDashboardWidgets,
  normalizeDashboardWidgetSettings,
  normalizeHybridSectionOrder,
  serializeDashboardWidgetSettings,
  setDashboardWidgetSetting,
  validateDashboardView,
  validateDashboardWidgetSettings,
  validateDashboardWidgets,
  validateHybridSectionOrder,
};

export type DashboardWidgetLayout = DashboardWidgetState;
export type {
  DashboardBudgetGoalSettings,
  DashboardHybridSection,
  DashboardSettingsWidgetId,
  DashboardTopCategoriesSettings,
  DashboardView,
  DashboardWidgetDefault,
  DashboardWidgetId,
  DashboardWidgetSettings,
  DashboardWidgetSettingsValue,
};

export interface DashboardWidgetDragStart {
  widgetId: DashboardWidgetId;
  startX: number;
  startY: number;
  grabOffsetX: number;
  grabOffsetY: number;
  cardWidth: number;
  cardHeight: number;
  section: DashboardHybridSection;
}

export function createDefaultLayout(): DashboardWidgetLayout[] {
  return createDefaultDashboardWidgets();
}

export function cloneDashboardLayout(
  layout: readonly DashboardWidgetLayout[],
): DashboardWidgetLayout[] {
  return layout.map((widget) => ({ ...widget }));
}

export function mergeDashboardLayout(stored: unknown): DashboardWidgetLayout[] {
  return mergeDashboardWidgets(stored);
}

export function reorderWidgets(
  layout: readonly DashboardWidgetLayout[],
  orderedIds: readonly DashboardWidgetId[],
): DashboardWidgetLayout[] {
  const byId = new Map(layout.map((widget) => [widget.widgetId, widget] as const));
  const reordered: DashboardWidgetLayout[] = [];
  for (const widgetId of orderedIds) {
    const widget = byId.get(widgetId);
    if (widget) reordered.push({ ...widget });
  }
  for (const widget of layout) {
    if (!orderedIds.includes(widget.widgetId)) {
      reordered.push({ ...widget });
    }
  }
  return reordered;
}

export function reorderSectionWidgets(
  layout: readonly DashboardWidgetLayout[],
  section: DashboardHybridSection,
  orderedIds: readonly DashboardWidgetId[],
): DashboardWidgetLayout[] {
  const sectionWidgets = new Map(
    layout
      .filter((widget) => widget.section === section)
      .map((widget) => [widget.widgetId, widget] as const),
  );
  const nextSectionWidgets = orderedIds
    .map((widgetId) => sectionWidgets.get(widgetId))
    .filter((widget): widget is DashboardWidgetLayout => Boolean(widget));
  for (const widget of layout) {
    if (widget.section === section && !orderedIds.includes(widget.widgetId)) {
      nextSectionWidgets.push({ ...widget });
    }
  }
  let sectionIndex = 0;
  return layout.map((widget) => {
    if (widget.section !== section) return { ...widget };
    const replacement = nextSectionWidgets[sectionIndex];
    sectionIndex += 1;
    return replacement ? { ...replacement } : { ...widget };
  });
}

export function setDashboardWidgetSection(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
  section: DashboardHybridSection,
): DashboardWidgetLayout[] {
  return layout.map((widget) =>
    widget.widgetId === widgetId ? { ...widget, section } : { ...widget },
  );
}

export function moveDashboardWidgetToSection(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
  section: DashboardHybridSection,
  targetIndex: number,
): DashboardWidgetLayout[] {
  const source = layout.find((widget) => widget.widgetId === widgetId);
  if (!source) return layout.map((widget) => ({ ...widget }));
  const remaining = layout
    .filter((widget) => widget.widgetId !== widgetId)
    .map((widget) => ({ ...widget }));
  const targetWidgets = remaining.filter((widget) => widget.section === section);
  const insertAt = Math.max(
    0,
    Math.min(targetWidgets.length, Number.isFinite(targetIndex) ? Math.round(targetIndex) : 0),
  );
  const orderedTarget = [...targetWidgets];
  orderedTarget.splice(insertAt, 0, { ...source, section });
  const result: DashboardWidgetLayout[] = [];
  let targetCursor = 0;
  for (const widget of remaining) {
    if (widget.section === section) {
      const replacement = orderedTarget[targetCursor];
      if (replacement) result.push(replacement);
      targetCursor += 1;
    } else {
      result.push(widget);
    }
  }
  while (targetCursor < orderedTarget.length) {
    const replacement = orderedTarget[targetCursor];
    if (replacement) result.push(replacement);
    targetCursor += 1;
  }
  return result;
}

export function setDashboardWidgetsVisibility(
  layout: readonly DashboardWidgetLayout[],
  widgetIds: readonly DashboardWidgetId[],
  visible: boolean,
): DashboardWidgetLayout[] {
  const ids = new Set(widgetIds);
  return layout.map((widget) =>
    ids.has(widget.widgetId) ? { ...widget, visible } : { ...widget },
  );
}

export function moveHybridSectionOrder(
  sections: readonly DashboardHybridSection[],
  sectionId: DashboardHybridSection,
  direction: -1 | 1,
): DashboardHybridSection[] {
  const next = [...sections];
  const index = next.indexOf(sectionId);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= next.length) return next;
  const [item] = next.splice(index, 1);
  if (!item) return next;
  next.splice(target, 0, item);
  return next;
}

export function toggleDashboardWidgetVisibility(
  layout: readonly DashboardWidgetLayout[],
  widgetId: DashboardWidgetId,
): DashboardWidgetLayout[] {
  return layout.map((widget) =>
    widget.widgetId === widgetId ? { ...widget, visible: !widget.visible } : { ...widget },
  );
}
