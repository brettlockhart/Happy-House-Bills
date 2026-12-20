import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  applyDashboardLayoutUpdates,
  cloneDashboardLayout,
  createDefaultLayout,
  mergeDashboardLayout,
  moveDashboardWidget,
  reflowDashboardLayout,
  setDashboardWidgetRowSpan,
  setDashboardWidgetSpan,
  toggleDashboardWidgetVisibility,
  DASHBOARD_WIDGET_DEFAULTS,
} from "../../app/utils/dashboardLayout";
import { hearthGridRectsOverlap } from "../../app/utils/hearthgrid";
import {
  validateDashboardView,
  validateDashboardWidgets,
} from "~~/convex/functions/dashboardWidgets";

function expectNoOverlap(layout: ReturnType<typeof createDefaultLayout>) {
  const visible = layout.filter((widget) => widget.visible);
  for (let index = 0; index < visible.length; index += 1) {
    for (let other = index + 1; other < visible.length; other += 1) {
      const first = visible[index];
      const second = visible[other];
      if (first && second) {
        expect(
          hearthGridRectsOverlap(
            { id: first.widgetId, x: first.x, y: first.y, w: first.span, h: first.h },
            { id: second.widgetId, x: second.x, y: second.y, w: second.span, h: second.h },
          ),
        ).toBe(false);
      }
    }
  }
}

describe("dashboard layout defaults", () => {
  it("provides the default order, spans, heights and grid positions", () => {
    expect(createDefaultLayout()).toEqual([
      { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
      { widgetId: "monthly-spend", visible: true, span: 1, x: 1, y: 0, h: 2 },
      { widgetId: "needs-attention", visible: true, span: 1, x: 2, y: 0, h: 2 },
      { widgetId: "recent-activity", visible: true, span: 3, x: 0, y: 2, h: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3, x: 0, y: 5, h: 3 },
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

  it("preserves stored order and coordinates while ignoring unknown and duplicate entries", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "upcoming-bills", visible: false, span: 2, x: 1, y: 0, h: 2 },
      { widgetId: "upcoming-bills", visible: true, span: 1, x: 0, y: 0, h: 2 },
      { widgetId: "removed-widget", visible: true, span: 3 },
      { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
    ]);

    expect(merged.slice(0, 2)).toEqual([
      { widgetId: "upcoming-bills", visible: false, span: 2, x: 1, y: 0, h: 2 },
      { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
    ]);
    expect(merged.map((widget) => widget.widgetId)).toEqual([
      "upcoming-bills",
      "balance",
      "monthly-spend",
      "needs-attention",
      "recent-activity",
    ]);
    expectNoOverlap(merged);
  });

  it("migrates legacy span-only widgets into non-overlapping grid positions", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "balance", visible: true, span: 1 },
      { widgetId: "monthly-spend", visible: true, span: 1 },
      { widgetId: "needs-attention", visible: true, span: 1 },
      { widgetId: "recent-activity", visible: true, span: 3 },
      { widgetId: "upcoming-bills", visible: true, span: 3 },
    ]);

    expect(merged).toEqual(createDefaultLayout());
    expectNoOverlap(merged);
  });

  it("reassigns malformed or out-of-bounds stored coordinates safely", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "balance", visible: true, span: 2, x: 2, y: -1, h: 99 },
      { widgetId: "monthly-spend", visible: true, span: 1, x: 0, y: 0, h: 2 },
    ]);

    expect(merged.every((widget) => widget.x >= 0 && widget.x + widget.span <= 3)).toBe(true);
    expect(merged.every((widget) => widget.h >= 2 && widget.h <= 6)).toBe(true);
    expectNoOverlap(merged);
  });

  it("preserves hidden widget coordinates that overlap visible cards", () => {
    const hiddenFirst = mergeDashboardLayout([
      { widgetId: "monthly-spend", visible: false, span: 1, x: 0, y: 0, h: 2 },
      { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
    ]);
    expect(hiddenFirst.find((widget) => widget.widgetId === "monthly-spend")).toMatchObject({
      visible: false,
      x: 0,
      y: 0,
    });
    expect(hiddenFirst.find((widget) => widget.widgetId === "balance")).toMatchObject({
      visible: true,
      x: 0,
      y: 0,
    });

    const visibleFirst = mergeDashboardLayout([
      { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
      { widgetId: "monthly-spend", visible: false, span: 1, x: 0, y: 0, h: 2 },
    ]);
    expect(visibleFirst.find((widget) => widget.widgetId === "balance")).toMatchObject({
      x: 0,
      y: 0,
    });
    expect(visibleFirst.find((widget) => widget.widgetId === "monthly-spend")).toMatchObject({
      x: 0,
      y: 0,
    });
  });
});

describe("layout editing helpers", () => {
  it("applies grid updates without changing widget order", () => {
    const layout = createDefaultLayout();
    const updated = layout.map((widget) =>
      widget.widgetId === "balance" ? { ...widget, x: 2, y: 0, span: 1 as const } : widget,
    );
    const result = applyDashboardLayoutUpdates(layout, updated);
    expect(result.map((widget) => widget.widgetId)).toEqual(
      layout.map((widget) => widget.widgetId),
    );
    expect(result.find((widget) => widget.widgetId === "balance")?.x).toBe(2);
  });

  it("moves a widget up and down in list order without leaving bounds", () => {
    const layout = createDefaultLayout();
    expect(moveDashboardWidget(layout, "monthly-spend", -1).map((widget) => widget.widgetId).slice(0, 2)).toEqual([
      "monthly-spend",
      "balance",
    ]);
    expect(moveDashboardWidget(layout, "balance", -1).map((widget) => widget.widgetId)).toEqual(
      layout.map((widget) => widget.widgetId),
    );
  });

  it("hides widgets with compaction and restores them without overlaps", () => {
    const layout = createDefaultLayout();
    const hiddenRecent = toggleDashboardWidgetVisibility(layout, "recent-activity");
    expect(hiddenRecent.find((widget) => widget.widgetId === "recent-activity")?.visible).toBe(false);
    expect(hiddenRecent.find((widget) => widget.widgetId === "upcoming-bills")?.y).toBe(2);
    expectNoOverlap(hiddenRecent);

    const restored = toggleDashboardWidgetVisibility(hiddenRecent, "recent-activity");
    expect(restored.find((widget) => widget.widgetId === "recent-activity")?.visible).toBe(true);
    expectNoOverlap(restored);

    const hiddenBalance = toggleDashboardWidgetVisibility(layout, "balance");
    expectNoOverlap(hiddenBalance);
    const shownBalance = toggleDashboardWidgetVisibility(hiddenBalance, "balance");
    expectNoOverlap(shownBalance);
  });

  it("reflows neighbours when resizing width or height", () => {
    const layout = createDefaultLayout();
    const wider = setDashboardWidgetSpan(layout, "balance", 2);
    expect(wider.find((widget) => widget.widgetId === "balance")).toMatchObject({
      span: 2,
      x: 0,
      y: 0,
    });
    expectNoOverlap(wider);

    const taller = setDashboardWidgetRowSpan(layout, "balance", 4);
    expect(taller.find((widget) => widget.widgetId === "balance")?.h).toBe(4);
    expectNoOverlap(taller);

    const ignored = setDashboardWidgetSpan(layout, "balance", 4 as never);
    expect(ignored.find((widget) => widget.widgetId === "balance")?.span).toBe(1);
  });

  it("reflow keeps clones and valid bounds", () => {
    const layout = cloneDashboardLayout(createDefaultLayout());
    const result = reflowDashboardLayout(layout);
    expect(result).toEqual(layout);
    expect(result).not.toBe(layout);
  });
});

describe("dashboard layout styles", () => {
  it("defines the cell grid, placeholder, handles and responsive behaviour", () => {
    const css = readFileSync(resolve(process.cwd(), "app/assets/css/base.css"), "utf8");

    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/s);
    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-auto-rows:/s);
    expect(css).toMatch(/\.dashboard-grid-placeholder\s*\{[^}]*var\(--grid-col-start/s);
    expect(css).toMatch(/\.dashboard-widget__resize-height-handle\s*\{/);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*1fr/s,
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-grid\s*\{[^}]*grid-auto-rows:\s*auto/s,
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-widget,[\s\S]*?grid-row:\s*auto/s,
    );
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-widget__resize-handle,\s*\.dashboard-widget__resize-height-handle\s*\{[^}]*display:\s*none/s,
    );
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?transition:\s*none/s,
    );
    expect(css).toMatch(/\.dashboard-list\s*\{/);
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
    const valid = createDefaultLayout();
    expect(() => validateDashboardWidgets([])).toThrow(/at least one widget/i);
    expect(() =>
      validateDashboardWidgets([
        ...valid,
        { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
      ]),
    ).toThrow(/more than/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
        { widgetId: "balance", visible: false, span: 2, x: 0, y: 0, h: 2 },
      ]),
    ).toThrow(/Duplicate/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "other", visible: true, span: 1, x: 0, y: 0, h: 2 }]),
    ).toThrow(/Unknown/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: "true", span: 1, x: 0, y: 0, h: 2 }]),
    ).toThrow(/visibility/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: true, span: 0, x: 0, y: 0, h: 2 }]),
    ).toThrow(/width/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 1 }]),
    ).toThrow(/height/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: true, span: 2, x: 2, y: 0, h: 2 }]),
    ).toThrow(/column/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: true, span: 1, x: 0, y: -1, h: 2 }]),
    ).toThrow(/row/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
        { widgetId: "monthly-spend", visible: true, span: 1, x: 0, y: 0, h: 2 },
      ]),
    ).toThrow(/overlap/i);
    expect(() => validateDashboardWidgets([null])).toThrow(/Invalid/i);
    expect(() => validateDashboardWidgets("nope")).toThrow(/list/i);
  });

  it("allows overlapping hidden widget coordinates because hidden widgets do not occupy cells", () => {
    expect(
      validateDashboardWidgets([
        { widgetId: "balance", visible: true, span: 1, x: 0, y: 0, h: 2 },
        { widgetId: "monthly-spend", visible: false, span: 1, x: 0, y: 0, h: 2 },
      ]),
    ).toHaveLength(2);
  });
});
