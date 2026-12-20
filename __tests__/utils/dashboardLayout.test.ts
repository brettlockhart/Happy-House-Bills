import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createDefaultLayout,
  mergeDashboardLayout,
  moveDashboardWidget,
  setDashboardWidgetSpan,
  toggleDashboardWidgetVisibility,
  DASHBOARD_WIDGET_DEFAULTS,
} from "../../app/utils/dashboardLayout";
import { validateDashboardWidgets } from "~~/convex/functions/dashboardWidgets";

describe("dashboard layout defaults", () => {
  it("provides the default order, visibility and spans", () => {
    expect(createDefaultLayout()).toEqual([
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ]);
  });

  it("keeps the shared registry defaults aligned with the layout defaults", () => {
    expect(DASHBOARD_WIDGET_DEFAULTS.map((item) => item.widgetId)).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "upcoming-bills",
    ]);
  });
});

describe("mergeDashboardLayout", () => {
  it("returns defaults when there is no stored layout", () => {
    expect(mergeDashboardLayout(undefined)).toEqual(createDefaultLayout());
    expect(mergeDashboardLayout([])).toEqual(createDefaultLayout());
  });

  it("falls back to defaults when stored data is not a list", () => {
    expect(mergeDashboardLayout({})).toEqual(createDefaultLayout());
    expect(mergeDashboardLayout("broken")).toEqual(createDefaultLayout());
    expect(mergeDashboardLayout(null)).toEqual(createDefaultLayout());
  });

  it("preserves stored order and settings", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "upcoming-bills", visible: false, span: 2 },
      { widgetId: "balance", visible: true, span: 3 },
      { widgetId: "recent-activity", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: false, span: 2 },
    ]);

    expect(merged).toEqual([
      { widgetId: "upcoming-bills", visible: false, span: 2 },
      { widgetId: "balance", visible: true, span: 3 },
      { widgetId: "recent-activity", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: false, span: 2 },
    ]);
  });

  it("ignores unknown widgets and appends new registry widgets with defaults", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "removed-widget", visible: true, span: 3 },
      { widgetId: "monthly-spend", visible: false, span: 2 },
    ]);

    expect(merged).toEqual([
      { widgetId: "monthly-spend", visible: false, span: 2 },
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ]);
  });

  it("drops duplicate and malformed entries safely", () => {
    const merged = mergeDashboardLayout([
      null,
      "not-a-widget",
      { widgetId: "balance", visible: true, span: 2 },
      { widgetId: "balance", visible: false, span: 3 },
      { widgetId: "recent-activity", visible: "yes", span: 9 },
    ]);

    expect(merged).toEqual([
      { widgetId: "balance", visible: true, span: 2 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ]);
  });
});

describe("layout editing helpers", () => {
  it("moves a widget up and down without leaving the list bounds", () => {
    const layout = createDefaultLayout();
    const movedUp = moveDashboardWidget(layout, "monthly-spend", -1);
    expect(movedUp.map((widget) => widget.widgetId).slice(0, 2)).toEqual([
      "monthly-spend",
      "balance",
    ]);

    const movedDown = moveDashboardWidget(layout, "balance", 1);
    expect(movedDown.map((widget) => widget.widgetId).slice(0, 2)).toEqual([
      "monthly-spend",
      "balance",
    ]);

    expect(moveDashboardWidget(layout, "balance", -1).map((widget) => widget.widgetId)).toEqual(
      layout.map((widget) => widget.widgetId),
    );
    expect(
      moveDashboardWidget(layout, "upcoming-bills", 1).map((widget) => widget.widgetId),
    ).toEqual(layout.map((widget) => widget.widgetId));
  });

  it("toggles visibility and updates valid spans only", () => {
    const layout = createDefaultLayout();
    const hidden = toggleDashboardWidgetVisibility(layout, "balance");
    expect(hidden.find((widget) => widget.widgetId === "balance")?.visible).toBe(false);

    const resized = setDashboardWidgetSpan(layout, "monthly-spend", 2);
    expect(resized.find((widget) => widget.widgetId === "monthly-spend")?.span).toBe(2);

    const ignored = setDashboardWidgetSpan(layout, "monthly-spend", 4 as never);
    expect(ignored.find((widget) => widget.widgetId === "monthly-spend")?.span).toBe(1);
  });
});

describe("dashboard layout styles", () => {
  it("defines a dense three-column grid and collapses to one column on mobile", () => {
    const css = readFileSync(resolve(process.cwd(), "app/assets/css/base.css"), "utf8");

    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/s);
    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-auto-flow:\s*dense/s);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*1fr/s,
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-widget--span-3\s*\{[^}]*grid-column:\s*1 \/ -1/s,
    );
  });
});

describe("validateDashboardWidgets", () => {
  it("accepts a valid complete layout", () => {
    expect(validateDashboardWidgets(createDefaultLayout())).toEqual(createDefaultLayout());
  });

  it("rejects empty, excessive, duplicate, unknown and malformed layouts", () => {
    expect(() => validateDashboardWidgets([])).toThrow(/at least one widget/i);
    expect(() =>
      validateDashboardWidgets([
        ...createDefaultLayout(),
        { widgetId: "balance", visible: true, span: 1 },
      ]),
    ).toThrow(/more than/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "balance", visible: true, span: 1 },
        { widgetId: "balance", visible: false, span: 2 },
      ]),
    ).toThrow(/Duplicate/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "other", visible: true, span: 1 }]),
    ).toThrow(/Unknown/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: "true", span: 1 }]),
    ).toThrow(/visibility/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: true, span: 0 }]),
    ).toThrow(/width/i);
    expect(() => validateDashboardWidgets([null])).toThrow(/Invalid/i);
    expect(() => validateDashboardWidgets("nope")).toThrow(/list/i);
  });
});
