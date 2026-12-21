import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  cloneDashboardLayout,
  createDefaultLayout,
  mergeDashboardLayout,
  moveHybridSectionOrder,
  reorderSectionWidgets,
  reorderWidgets,
  setDashboardWidgetSection,
  toggleDashboardWidgetVisibility,
  DASHBOARD_WIDGET_DEFAULTS,
  DEFAULT_HYBRID_SECTION_ORDER,
} from "../../app/utils/dashboardLayout";
import {
  normalizeHybridSectionOrder,
  validateDashboardView,
  validateDashboardWidgets,
  validateHybridSectionOrder,
} from "~~/convex/functions/dashboardWidgets";

describe("dashboard layout defaults", () => {
  it("provides default visible widgets, sections and hidden library widgets", () => {
    const layout = createDefaultLayout();
    expect(layout).toHaveLength(15);
    expect(layout.slice(0, 5)).toEqual([
      { widgetId: "balance", visible: true, section: "grid" },
      { widgetId: "monthly-spend", visible: true, section: "grid" },
      { widgetId: "needs-attention", visible: true, section: "grid" },
      { widgetId: "recent-activity", visible: true, section: "list" },
      { widgetId: "upcoming-bills", visible: true, section: "list" },
    ]);
    expect(layout.slice(5).every((widget) => !widget.visible)).toBe(true);
    expect(layout.map((widget) => widget.widgetId)).toEqual(
      DASHBOARD_WIDGET_DEFAULTS.map((item) => item.widgetId),
    );
  });

  it("has the expected default hybrid section order", () => {
    expect(DEFAULT_HYBRID_SECTION_ORDER).toEqual(["grid", "list"]);
  });
});

describe("mergeDashboardLayout", () => {
  it("returns defaults when there is no stored layout or stored data is invalid", () => {
    expect(mergeDashboardLayout(undefined)).toEqual(createDefaultLayout());
    expect(mergeDashboardLayout([])).toEqual(createDefaultLayout());
    expect(mergeDashboardLayout({})).toEqual(createDefaultLayout());
    expect(mergeDashboardLayout("broken")).toEqual(createDefaultLayout());
  });

  it("preserves stored order, visibility and section while ignoring unknown and duplicate entries", () => {
    const merged = mergeDashboardLayout([
      { widgetId: "upcoming-bills", visible: false, section: "list" },
      { widgetId: "upcoming-bills", visible: true, section: "grid" },
      { widgetId: "removed-widget", visible: true },
      { widgetId: "balance", visible: true, section: "grid" },
    ]);

    expect(merged.slice(0, 2)).toEqual([
      { widgetId: "upcoming-bills", visible: false, section: "list" },
      { widgetId: "balance", visible: true, section: "grid" },
    ]);
    expect(merged).toHaveLength(15);
    expect(merged[2]).toEqual({
      widgetId: "monthly-spend",
      visible: true,
      section: "grid",
    });
    expect(merged.slice(5).every((widget) => !widget.visible)).toBe(true);
  });

  it("strips legacy geometry and falls back missing sections to defaults", () => {
    const merged = mergeDashboardLayout([
      {
        widgetId: "balance",
        visible: true,
        span: 2,
        x: 1,
        y: 4,
        h: 6,
      },
      { widgetId: "recent-activity", visible: true },
    ]);

    expect(merged[0]).toEqual({ widgetId: "balance", visible: true, section: "grid" });
    expect(merged[1]).toEqual({ widgetId: "recent-activity", visible: true, section: "list" });
  });
});

describe("layout editing helpers", () => {
  it("reorders widgets including hidden ones", () => {
    const layout = createDefaultLayout();
    const ordered = reorderWidgets(layout, [
      "needs-attention",
      "balance",
      "monthly-spend",
      "budget-goal",
      "recent-activity",
      "upcoming-bills",
      ...layout.slice(5).map((widget) => widget.widgetId).filter((id) => id !== "budget-goal"),
    ]);
    expect(ordered.slice(0, 6).map((widget) => widget.widgetId)).toEqual([
      "needs-attention",
      "balance",
      "monthly-spend",
      "budget-goal",
      "recent-activity",
      "upcoming-bills",
    ]);
    expect(ordered).toHaveLength(15);
  });

  it("reorders widgets within a hybrid section without changing the other section", () => {
    const layout = [
      { widgetId: "balance", visible: true, section: "grid" },
      { widgetId: "monthly-spend", visible: true, section: "grid" },
      { widgetId: "recent-activity", visible: true, section: "list" },
      { widgetId: "needs-attention", visible: true, section: "grid" },
    ] as const;

    const reordered = reorderSectionWidgets(layout, "grid", [
      "needs-attention",
      "balance",
      "monthly-spend",
    ]);
    expect(reordered.map((widget) => widget.widgetId)).toEqual([
      "needs-attention",
      "balance",
      "recent-activity",
      "monthly-spend",
    ]);
    expect(reordered[2]).toEqual({
      widgetId: "recent-activity",
      visible: true,
      section: "list",
    });
  });

  it("moves a widget between sections and toggles visibility", () => {
    const layout = createDefaultLayout();
    const moved = setDashboardWidgetSection(layout, "balance", "list");
    expect(moved[0]).toEqual({ widgetId: "balance", visible: true, section: "list" });
    const hidden = toggleDashboardWidgetVisibility(moved, "balance");
    expect(hidden[0]).toEqual({ widgetId: "balance", visible: false, section: "list" });
  });

  it("reorders hybrid sections and clamps boundaries", () => {
    expect(moveHybridSectionOrder(["grid", "list"], "grid", 1)).toEqual(["list", "grid"]);
    expect(moveHybridSectionOrder(["grid", "list"], "grid", -1)).toEqual(["grid", "list"]);
    expect(moveHybridSectionOrder(["grid", "list"], "list", 1)).toEqual(["grid", "list"]);
  });

  it("clones layouts", () => {
    const layout = createDefaultLayout();
    const clone = cloneDashboardLayout(layout);
    expect(clone).toEqual(layout);
    expect(clone).not.toBe(layout);
  });
});

describe("dashboard layout styles", () => {
  it("defines uniform standard cards, edit actions, library and responsive behaviour", () => {
    const css = readFileSync(resolve(process.cwd(), "app/assets/css/base.css"), "utf8");

    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,/s);
    expect(css).toMatch(/\.dashboard-grid\s*\{[^}]*--hhb-dashboard-card-height:/s);
    expect(css).toMatch(/\.dashboard-grid-placeholder\s*\{/);
    expect(css).toMatch(/\.dashboard-widget__action-button\s*\{/);
    expect(css).toMatch(/\.dashboard-widget__hidden-badge\s*\{/);
    expect(css).toMatch(/\.dashboard-card__list\s*\{/);
    expect(css).toMatch(/\.dashboard-card__row\s*\{[^}]*padding:\s*var\(--hhb-space-2\)/s);
    expect(css).toMatch(/\.dashboard-card__progress\s*\{/);
    expect(css).not.toMatch(/dashboard-widget__resize-handle/);
  });
});

describe("dashboard view and hybrid section validation", () => {
  it("accepts grid, list and hybrid views and rejects unknown values", () => {
    expect(validateDashboardView("grid")).toBe("grid");
    expect(validateDashboardView("list")).toBe("list");
    expect(validateDashboardView("hybrid")).toBe("hybrid");
    expect(() => validateDashboardView("cards")).toThrow("Invalid dashboard view");
  });

  it("validates and normalises hybrid section order", () => {
    expect(validateHybridSectionOrder(["grid", "list"])).toEqual(["grid", "list"]);
    expect(validateHybridSectionOrder(["list", "grid"])).toEqual(["list", "grid"]);
    expect(() => validateHybridSectionOrder(["grid", "grid"])).toThrow(
      "Invalid hybrid section order",
    );
    expect(() => validateHybridSectionOrder(["grid"])).toThrow("Invalid hybrid section order");
    expect(normalizeHybridSectionOrder(undefined)).toEqual(["grid", "list"]);
    expect(normalizeHybridSectionOrder(["list", "grid"])).toEqual(["list", "grid"]);
    expect(normalizeHybridSectionOrder(["bad"])).toEqual(["grid", "list"]);
  });
});

describe("validateDashboardWidgets", () => {
  it("accepts a valid complete layout", () => {
    expect(validateDashboardWidgets(createDefaultLayout())).toEqual(createDefaultLayout());
  });

  it("rejects empty, excessive, duplicate, unknown, malformed and invalid-section layouts", () => {
    const valid = createDefaultLayout();
    expect(() => validateDashboardWidgets([])).toThrow(/at least one widget/i);
    expect(() =>
      validateDashboardWidgets([
        ...valid,
        { widgetId: "balance", visible: true, section: "grid" },
      ]),
    ).toThrow(/more than/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "balance", visible: true, section: "grid" },
        { widgetId: "balance", visible: false, section: "list" },
      ]),
    ).toThrow(/Duplicate/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "other", visible: true, section: "grid" },
      ]),
    ).toThrow(/Unknown/i);
    expect(() =>
      validateDashboardWidgets([
        { widgetId: "balance", visible: true, section: "cards" },
      ]),
    ).toThrow(/section/i);
    expect(() =>
      validateDashboardWidgets([{ widgetId: "balance", visible: "true", section: "grid" }]),
    ).toThrow(/visibility/i);
    expect(() => validateDashboardWidgets([null])).toThrow(/Invalid/i);
  });
});
