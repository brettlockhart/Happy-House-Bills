import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildDashboardDropPreview,
  computeDashboardWidgetPlacements,
  computeDashboardWidgetRows,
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

  it("computes ordered three-column rows for spans", () => {
    const placements = computeDashboardWidgetPlacements(createDefaultLayout());
    expect(placements.get("balance")).toEqual({
      widgetId: "balance",
      row: 0,
      col: 0,
      span: 1,
    });
    expect(placements.get("monthly-spend")).toEqual({
      widgetId: "monthly-spend",
      row: 0,
      col: 1,
      span: 1,
    });
    expect(placements.get("needs-attention")).toEqual({
      widgetId: "needs-attention",
      row: 0,
      col: 2,
      span: 1,
    });
    expect(placements.get("recent-activity")).toEqual({
      widgetId: "recent-activity",
      row: 1,
      col: 0,
      span: 3,
    });
    expect(placements.get("upcoming-bills")).toEqual({
      widgetId: "upcoming-bills",
      row: 2,
      col: 0,
      span: 3,
    });

    const rows = computeDashboardWidgetRows(createDefaultLayout());
    expect(rows.get("balance")).toBe(0);
    expect(rows.get("monthly-spend")).toBe(0);
    expect(rows.get("needs-attention")).toBe(0);
    expect(rows.get("recent-activity")).toBe(1);
    expect(rows.get("upcoming-bills")).toBe(2);
  });

  it("shrinks a full-width target to create a shared drop row", () => {
    const layout = createDefaultLayout();
    const preview = buildDashboardDropPreview(layout, "balance", "upcoming-bills", "before");

    expect(preview.placement).toBe("before");
    expect(preview.resized).toEqual([{ widgetId: "upcoming-bills", span: 2 }]);
    expect(preview.widgets.map((widget) => widget.widgetId)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);
    expect(preview.widgets.find((widget) => widget.widgetId === "upcoming-bills")?.span).toBe(2);
    const rows = computeDashboardWidgetRows(preview.widgets);
    expect(rows.get("balance")).toBe(rows.get("upcoming-bills"));
  });

  it("switches drop side when needed so a resized target and source share a row", () => {
    const layout = createDefaultLayout();
    const preview = buildDashboardDropPreview(layout, "balance", "recent-activity", "before");

    expect(preview.placement).toBe("after");
    expect(preview.resized).toEqual([{ widgetId: "recent-activity", span: 2 }]);
    expect(preview.widgets.map((widget) => widget.widgetId)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);
    const rows = computeDashboardWidgetRows(preview.widgets);
    expect(rows.get("balance")).toBe(rows.get("recent-activity"));
  });

  it("shrinks a two-column target for a two-column source and leaves three-column sources alone", () => {
    const layout = [
      { widgetId: "balance", visible: true, span: 2 },
      { widgetId: "monthly-spend", visible: true, span: 2 },
      { widgetId: "needs-attention", visible: true, span: 3 },
    ] as const;

    const twoColumnPreview = buildDashboardDropPreview(
      layout,
      "monthly-spend",
      "needs-attention",
      "after",
    );
    expect(twoColumnPreview.resized).toEqual([
      { widgetId: "needs-attention", span: 1 },
    ]);

    const threeColumnLayout = [
      { widgetId: "balance", visible: true, span: 3 },
      { widgetId: "monthly-spend", visible: true, span: 3 },
    ] as const;
    const threeColumnPreview = buildDashboardDropPreview(
      threeColumnLayout,
      "monthly-spend",
      "balance",
      "after",
    );
    expect(threeColumnPreview.resized).toEqual([]);
  });

  it("pushes an occupied row down when a full-width card takes its place", () => {
    const layout = createDefaultLayout();
    const preview = buildDashboardDropPreview(
      layout,
      "upcoming-bills",
      "needs-attention",
      "before",
    );

    expect(preview.widgets.map((widget) => widget.widgetId)).toEqual([
      "upcoming-bills",
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
    ]);
    expect(preview.resized).toEqual([]);
    expect(preview.placement).toBe("before");
  });

  it("minimises disruption by shrinking the target before displacing other cards", () => {
    const layout = createDefaultLayout();
    const preview = buildDashboardDropPreview(
      layout,
      "balance",
      "recent-activity",
      "after",
    );

    expect(preview.resized).toEqual([{ widgetId: "recent-activity", span: 2 }]);
    expect(preview.widgets.map((widget) => widget.widgetId)).toEqual([
      "monthly-spend",
      "needs-attention",
      "recent-activity",
      "balance",
      "upcoming-bills",
    ]);
  });

  it("cascades overflow cards into the next row only as far as needed", () => {
    const layout = [
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 2 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ] as const;
    const preview = buildDashboardDropPreview(
      layout,
      "balance",
      "needs-attention",
      "after",
    );

    expect(preview.widgets.map((widget) => widget.widgetId)).toEqual([
      "monthly-spend",
      "needs-attention",
      "balance",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(preview.resized).toEqual([]);
  });

  it("shrinks multiple cards while cascading overflow into the next row", () => {
    const layout = [
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 3 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ] as const;
    const preview = buildDashboardDropPreview(
      layout,
      "upcoming-bills",
      "needs-attention",
      "before",
    );

    expect(preview.widgets.map((widget) => widget.widgetId)).toEqual([
      "balance",
      "monthly-spend",
      "upcoming-bills",
      "needs-attention",
      "recent-activity",
    ]);
    expect(preview.resized).toEqual([
      { widgetId: "needs-attention", span: 1 },
      { widgetId: "recent-activity", span: 2 },
    ]);
  });

  it("falls back safely when the target widget is missing", () => {
    const layout = createDefaultLayout();
    const preview = buildDashboardDropPreview(
      layout,
      "balance",
      "missing-widget" as never,
      "after",
    );

    expect(preview.widgets).toEqual(layout);
    expect(preview.resized).toEqual([]);
    expect(preview.placement).toBe("after");
  });

  it("can disable target resizing for single-column mobile layouts", () => {
    const layout = createDefaultLayout();
    const upcomingPreview = buildDashboardDropPreview(
      layout,
      "balance",
      "upcoming-bills",
      "before",
      { allowTargetResize: false },
    );

    expect(upcomingPreview.resized).toEqual([]);
    expect(upcomingPreview.widgets.find((widget) => widget.widgetId === "upcoming-bills")?.span).toBe(3);

    const recentPreview = buildDashboardDropPreview(
      layout,
      "balance",
      "recent-activity",
      "before",
      { allowTargetResize: false },
    );
    expect(recentPreview.placement).toBe("before");
    expect(recentPreview.resized).toEqual([]);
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
    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-auto-flow:\s*row/s);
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
    expect(css).toMatch(/\.dashboard-grid--editing\s*\{[^}]*min-height:/s);
    expect(css).toMatch(/\.dashboard-grid--editing\.dashboard-grid--empty\s*\{/);
    expect(css).toMatch(/\.dashboard-hidden-tray--floating\s*\{[^}]*position:\s*fixed/s);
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
