import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  cloneDashboardLayout,
  createDefaultLayout,
  mergeDashboardLayout,
  moveDashboardWidget,
  reorderVisibleWidgets,
  toggleDashboardWidgetVisibility,
  DASHBOARD_WIDGET_DEFAULTS,
} from "../../app/utils/dashboardLayout";
import {
  validateDashboardView,
  validateDashboardWidgets,
} from "~~/convex/functions/dashboardWidgets";

describe("dashboard layout defaults", () => {
  it("provides the default order and visibility", () => {
    expect(createDefaultLayout()).toEqual([
      { widgetId: "balance", visible: true },
      { widgetId: "monthly-spend", visible: true },
      { widgetId: "needs-attention", visible: true },
      { widgetId: "recent-activity", visible: true },
      { widgetId: "upcoming-bills", visible: true },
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

  it("preserves stored order and visibility while ignoring unknown and duplicate entries", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "upcoming-bills", visible: false },
      { widgetId: "upcoming-bills", visible: true },
      { widgetId: "removed-widget", visible: true },
      { widgetId: "balance", visible: true },
    ]);

    expect(merged).toEqual([
      { widgetId: "upcoming-bills", visible: false },
      { widgetId: "balance", visible: true },
      { widgetId: "monthly-spend", visible: true },
      { widgetId: "needs-attention", visible: true },
      { widgetId: "recent-activity", visible: true },
    ]);
  });

  it("strips legacy adaptive grid geometry fields from stored widgets", () => {
    const merged = mergeDashboardLayout([
      {
        widgetId: "balance",
        visible: true,
        span: 2,
        x: 1,
        y: 4,
        h: 6,
      },
    ]);

    expect(merged[0]).toEqual({ widgetId: "balance", visible: true });
  });

  it("defaults missing visibility to visible", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "balance" },
      { widgetId: "monthly-spend", visible: false },
    ]);
    expect(merged[0]).toEqual({ widgetId: "balance", visible: true });
    expect(merged[1]).toEqual({ widgetId: "monthly-spend", visible: false });
  });
});

describe("layout editing helpers", () => {
  it("moves widgets within the same visibility group", () => {
    const layout = [
      { widgetId: "balance", visible: true },
      { widgetId: "monthly-spend", visible: false },
      { widgetId: "needs-attention", visible: true },
      { widgetId: "recent-activity", visible: true },
      { widgetId: "upcoming-bills", visible: true },
    ] as const;

    const moved = moveDashboardWidget(layout, "recent-activity", -1);
    expect(moved.map((widget) => widget.widgetId)).toEqual([
      "balance",
      "monthly-spend",
      "recent-activity",
      "needs-attention",
      "upcoming-bills",
    ]);
    expect(moveDashboardWidget(layout, "balance", -1).map((w) => w.widgetId)).toEqual(
      layout.map((w) => w.widgetId),
    );
  });

  it("toggles visibility without changing order", () => {
    const layout = createDefaultLayout();
    const hidden = toggleDashboardWidgetVisibility(layout, "balance");
    expect(hidden[0]).toEqual({ widgetId: "balance", visible: false });
    expect(hidden.map((widget) => widget.widgetId)).toEqual(
      layout.map((widget) => widget.widgetId),
    );
  });

  it("reorders visible widgets while preserving hidden slots", () => {
    const layout = [
      { widgetId: "balance", visible: true },
      { widgetId: "monthly-spend", visible: false },
      { widgetId: "needs-attention", visible: true },
      { widgetId: "recent-activity", visible: true },
      { widgetId: "upcoming-bills", visible: true },
    ] as const;

    const reordered = reorderVisibleWidgets(layout, [
      "needs-attention",
      "balance",
      "upcoming-bills",
      "recent-activity",
    ]);

    expect(reordered.map((widget) => widget.widgetId)).toEqual([
      "needs-attention",
      "monthly-spend",
      "balance",
      "upcoming-bills",
      "recent-activity",
    ]);
    expect(reordered[1]).toEqual({ widgetId: "monthly-spend", visible: false });
  });

  it("clones layouts", () => {
    const layout = createDefaultLayout();
    const clone = cloneDashboardLayout(layout);
    expect(clone).toEqual(layout);
    expect(clone).not.toBe(layout);
  });
});

describe("dashboard layout styles", () => {
  it("defines uniform standard cards, placeholder and responsive behaviour", () => {
    const css = readFileSync(resolve(process.cwd(), "app/assets/css/base.css"), "utf8");

    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/s);
    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*--hhb-dashboard-card-height:/s);
    expect(css).toMatch(/\.dashboard-grid-placeholder\s*\{/);
    expect(css).toMatch(
      /@media\s*\(max-width:\s*800px\)\s*\{[\s\S]*?\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*1fr/s,
    );
    expect(css).not.toMatch(/dashboard-widget__resize-handle/);
    expect(css).not.toMatch(/dashboard-hidden-tray/);
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?transition:\s*none/s,
    );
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
      validateDashboardWidgets([...valid, { widgetId: "balance", visible: true }]),
    ).toThrow(/more than/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "balance", visible: true },
        { widgetId: "balance", visible: false },
      ]),
    ).toThrow(/Duplicate/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "other", visible: true }]),
    ).toThrow(/Unknown/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: "true" }]),
    ).toThrow(/visibility/i);
    expect(() => validateDashboardWidgets([null])).toThrow(/Invalid/i);
    expect(() => validateDashboardWidgets("nope")).toThrow(/list/i);
  });
});
