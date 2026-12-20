import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  createDefaultLayout,
  mergeDashboardLayout,
  moveDashboardWidget,
  reorderDashboardWidget,
  setDashboardWidgetSpan,
  toggleDashboardWidgetVisibility,
  DASHBOARD_WIDGET_DEFAULTS,
} from "../../app/utils/dashboardLayout";
import { validateDashboardView, validateDashboardWidgets } from "~~/convex/functions/dashboardWidgets";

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

  it("reorders a widget before or after a target widget", () => {
    const layout = createDefaultLayout();

    expect(
      reorderDashboardWidget(layout, "balance", "needs-attention", "after").map(
        (widget) => widget.widgetId,
      ),
    ).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);

    expect(
      reorderDashboardWidget(layout, "upcoming-bills", "monthly-spend", "before").map(
        (widget) => widget.widgetId,
      ),
    ).toEqual([
      "balance",
      "upcoming-bills",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
    ]);
  });

  it("keeps hidden widgets in place when reordering visible widgets", () => {
    const layout = [
      { widgetId: "balance", visible: false, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ] as const;

    expect(
      reorderDashboardWidget(layout, "upcoming-bills", "recent-activity", "before").map(
        (widget) => widget.widgetId,
      ),
    ).toEqual([
      "balance",
      "monthly-spend",
      "needs-attention",
      "upcoming-bills",
      "recent-activity",
    ]);
  });

  it("ignores invalid reorder requests", () => {
    const layout = createDefaultLayout();
    expect(reorderDashboardWidget(layout, "balance", "balance", "after")).toEqual(layout);
    expect(
      reorderDashboardWidget(layout, "balance", "missing" as never, "after"),
    ).toEqual(layout);
    expect(
      reorderDashboardWidget(layout, "missing" as never, "balance", "after"),
    ).toEqual(layout);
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
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-widget__resize-handle\s*\{[^}]*display:\s*none/s,
    );
    expect(css).toMatch(
      /\.dashboard-grid--editing \.dashboard-widget--drop-before,\s*\.dashboard-grid--editing \.dashboard-widget--drop-after/,
    );
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?transition:\s*none/s,
    );
    expect(css).toMatch(
      /\.dashboard-widget__drag-handle\s*\{[^}]*top:\s*50%[^}]*left:\s*-0\.5rem/s,
    );
    expect(css).toMatch(/\.dashboard-drag-ghost\s*\{/);
    expect(css).toMatch(/\.dashboard-list\s*\{/);
    expect(css).toMatch(/\.dashboard-card__hint \+ \.dashboard-card__link\s*\{/);
  });
});

describe("validateDashboardView", () => {
  it("accepts grid and list views and rejects unknown values", () => {
    expect(validateDashboardView("grid")).toBe("grid");
    expect(validateDashboardView("list")).toBe("list");
    expect(() => validateDashboardView("cards")).toThrow("Invalid dashboard view");
    expect(() => validateDashboardView(null)).toThrow("Invalid dashboard view");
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
