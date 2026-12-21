import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  cloneDashboardLayout,
  cloneDashboardWidgetSettings,
  createDefaultLayout,
  mergeDashboardLayout,
  moveDashboardWidgetToSection,
  moveHybridSectionOrder,
  normalizeDashboardWidgetSettings,
  reorderSectionWidgets,
  reorderWidgets,
  setDashboardWidgetSection,
  setDashboardWidgetSetting,
  setDashboardWidgetsVisibility,
  toggleDashboardWidgetVisibility,
  validateDashboardWidgetSettings,
  DASHBOARD_LAYOUT_VERSION,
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

describe("cross-section and bulk layout helpers", () => {
  const layout = [
    { widgetId: "balance", visible: true, section: "grid" },
    { widgetId: "monthly-spend", visible: true, section: "grid" },
    { widgetId: "recent-activity", visible: true, section: "list" },
    { widgetId: "needs-attention", visible: true, section: "grid" },
    { widgetId: "upcoming-bills", visible: true, section: "list" },
  ];

  it("moves a widget to another section at an index while preserving other ordering", () => {
    const moved = moveDashboardWidgetToSection(layout, "balance", "list", 1);
    expect(
      moved.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["recent-activity", "balance", "upcoming-bills"]);
    expect(moved.find((widget) => widget.widgetId === "balance")?.section).toBe("list");
    expect(
      moved.filter((widget) => widget.section === "grid").map((widget) => widget.widgetId),
    ).toEqual(["monthly-spend", "needs-attention"]);
    expect(moved).toHaveLength(5);
  });

  it("reorders within the same section and appends to an empty section", () => {
    const reordered = moveDashboardWidgetToSection(layout, "needs-attention", "grid", 0);
    expect(
      reordered.filter((widget) => widget.section === "grid").map((widget) => widget.widgetId),
    ).toEqual(["needs-attention", "balance", "monthly-spend"]);
    expect(
      reordered.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["recent-activity", "upcoming-bills"]);

    const allGrid = layout.map((widget) => ({ ...widget, section: "grid" as const }));
    const intoEmpty = moveDashboardWidgetToSection(allGrid, "balance", "list", 0);
    expect(
      intoEmpty.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["balance"]);
    expect(intoEmpty).toHaveLength(5);
  });

  it("clamps indexes and returns a clone when the widget is missing", () => {
    const moved = moveDashboardWidgetToSection(layout, "balance", "list", 99);
    expect(
      moved.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["recent-activity", "upcoming-bills", "balance"]);
    const negative = moveDashboardWidgetToSection(layout, "balance", "list", -5);
    expect(
      negative.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["balance", "recent-activity", "upcoming-bills"]);
    const notANumber = moveDashboardWidgetToSection(layout, "balance", "list", Number.NaN);
    expect(
      notANumber.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["balance", "recent-activity", "upcoming-bills"]);
    const fractional = moveDashboardWidgetToSection(layout, "balance", "list", 1.4);
    expect(
      fractional.filter((widget) => widget.section === "list").map((widget) => widget.widgetId),
    ).toEqual(["recent-activity", "balance", "upcoming-bills"]);
    const missing = moveDashboardWidgetToSection(layout, "missing" as never, "list", 0);
    expect(missing).toEqual(layout);
    expect(missing).not.toBe(layout);
  });

  it("bulk updates visibility and keeps other widgets unchanged", () => {
    const updated = setDashboardWidgetsVisibility(layout, ["balance", "upcoming-bills"], false);
    expect(updated.find((widget) => widget.widgetId === "balance")?.visible).toBe(false);
    expect(updated.find((widget) => widget.widgetId === "upcoming-bills")?.visible).toBe(false);
    expect(updated.find((widget) => widget.widgetId === "balance")?.section).toBe("grid");
    expect(updated.find((widget) => widget.widgetId === "monthly-spend")?.visible).toBe(true);
    const unchanged = setDashboardWidgetsVisibility(layout, [], false);
    expect(unchanged).toEqual(layout);
    expect(unchanged).not.toBe(layout);
    expect(
      setDashboardWidgetsVisibility(layout, ["missing" as never], false),
    ).toEqual(layout);
  });
});

describe("dashboard widget settings helpers", () => {
  it("uses layout version 5", () => {
    expect(DASHBOARD_LAYOUT_VERSION).toBe(5);
  });

  it("sets, clones and clears settings", () => {
    const initial = setDashboardWidgetSetting({}, "budget-goal", { goalId: " g1 " });
    expect(initial).toEqual({ "budget-goal": { goalId: "g1" } });
    const withCategory = setDashboardWidgetSetting(initial, "top-categories", {
      category: "Groceries",
    });
    expect(withCategory).toEqual({
      "budget-goal": { goalId: "g1" },
      "top-categories": { category: "Groceries" },
    });
    const clone = cloneDashboardWidgetSettings(withCategory);
    expect(clone).toEqual(withCategory);
    expect(clone).not.toBe(withCategory);
    expect(setDashboardWidgetSetting(withCategory, "budget-goal", { goalId: null })).toEqual({
      "top-categories": { category: "Groceries" },
    });
    expect(setDashboardWidgetSetting(withCategory, "top-categories", { category: null })).toEqual({
      "budget-goal": { goalId: "g1" },
    });
    expect(
      setDashboardWidgetSetting(initial, "budget-goal", { goalId: "   " }),
    ).toEqual({});
    expect(
      setDashboardWidgetSetting(initial, "budget-goal", { goalId: "g".repeat(129) }),
    ).toEqual({});
  });

  it("normalises legacy and malformed settings on read", () => {
    expect(normalizeDashboardWidgetSettings(undefined)).toEqual({});
    expect(normalizeDashboardWidgetSettings("broken")).toEqual({});
    expect(normalizeDashboardWidgetSettings([])).toEqual({});
    expect(
      normalizeDashboardWidgetSettings({
        "budget-goal": { goalId: null },
        "top-categories": { category: "   " },
        extra: { goalId: "g1" },
      }),
    ).toEqual({});
    expect(
      normalizeDashboardWidgetSettings({
        "budget-goal": { goalId: "g".repeat(129) },
        "top-categories": { category: "Groceries" },
      }),
    ).toEqual({ "top-categories": { category: "Groceries" } });
    expect(
      normalizeDashboardWidgetSettings({
        "budget-goal": { goalId: "g1" },
        "top-categories": { category: "Groceries" },
      }),
    ).toEqual({
      "budget-goal": { goalId: "g1" },
      "top-categories": { category: "Groceries" },
    });
    class CustomSettings {
      goalId = "g1";
    }
    expect(normalizeDashboardWidgetSettings(new CustomSettings())).toEqual({});
    expect(
      normalizeDashboardWidgetSettings(
        Object.assign(Object.create(null) as Record<string, unknown>, {
          "budget-goal": { goalId: "g1" },
        }),
      ),
    ).toEqual({ "budget-goal": { goalId: "g1" } });
  });

  it("validates settings strictly on save", () => {
    expect(validateDashboardWidgetSettings(undefined)).toEqual({});
    expect(validateDashboardWidgetSettings(null)).toEqual({});
    expect(
      validateDashboardWidgetSettings({
        "budget-goal": { goalId: "g1" },
        "top-categories": { category: null },
      }),
    ).toEqual({ "budget-goal": { goalId: "g1" } });
    expect(validateDashboardWidgetSettings({ "budget-goal": {} })).toEqual({});
    expect(validateDashboardWidgetSettings({ "budget-goal": { goalId: "g".repeat(128) } })).toEqual({
      "budget-goal": { goalId: "g".repeat(128) },
    });
    expect(() => validateDashboardWidgetSettings([])).toThrow(/Invalid dashboard widget settings/);
    expect(() => validateDashboardWidgetSettings({ balance: { goalId: "g1" } })).toThrow(
      /Unknown dashboard widget settings/,
    );
    expect(() =>
      validateDashboardWidgetSettings(JSON.parse('{"__proto__":{"goalId":"g1"}}')),
    ).toThrow(/Unknown dashboard widget settings/);
    expect(() => validateDashboardWidgetSettings({ "budget-goal": null })).toThrow(
      /Invalid dashboard widget settings/,
    );
    expect(() => validateDashboardWidgetSettings({ "budget-goal": [] })).toThrow(
      /Invalid dashboard widget settings/,
    );
    expect(() => validateDashboardWidgetSettings({ "top-categories": "Groceries" })).toThrow(
      /Invalid dashboard widget settings/,
    );
    expect(() => validateDashboardWidgetSettings({ "budget-goal": { goalId: 1 } })).toThrow(
      /Invalid dashboard widget settings/,
    );
    expect(() =>
      validateDashboardWidgetSettings({ "budget-goal": { goalId: "   " } }),
    ).toThrow(/Invalid dashboard widget settings/);
    expect(() =>
      validateDashboardWidgetSettings({ "budget-goal": { goalId: "g".repeat(129) } }),
    ).toThrow(/Invalid dashboard widget settings/);
    expect(() =>
      validateDashboardWidgetSettings({ "budget-goal": { goalId: "g1", category: "x" } }),
    ).toThrow(/Invalid dashboard widget settings/);
    expect(() =>
      validateDashboardWidgetSettings({ "top-categories": { category: "x".repeat(200) } }),
    ).toThrow(/Invalid dashboard widget settings/);
    class CustomSetting {
      goalId = "g1";
    }
    expect(() =>
      validateDashboardWidgetSettings({ "budget-goal": new CustomSetting() }),
    ).toThrow(/Invalid dashboard widget settings/);
  });
});
