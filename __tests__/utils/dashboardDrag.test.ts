import { describe, it, expect } from "vitest";
import {
  findDashboardDropTarget,
  getDashboardDropPlacement,
  resolveDashboardGridDropTarget,
  snapDashboardWidgetSpan,
  type DashboardDragCandidate,
  type DashboardGridGeometry,
  type DashboardGridPlacementEntry,
} from "../../app/utils/dashboardDrag";

const candidates: DashboardDragCandidate[] = [
  {
    widgetId: "balance",
    rect: { left: 0, top: 0, width: 280, height: 100 },
  },
  {
    widgetId: "monthly-spend",
    rect: { left: 296, top: 0, width: 280, height: 100 },
  },
  {
    widgetId: "needs-attention",
    rect: { left: 592, top: 0, width: 280, height: 100 },
  },
  {
    widgetId: "recent-activity",
    rect: { left: 0, top: 116, width: 872, height: 180 },
  },
];

describe("dashboard drop placement", () => {
  it("treats the left half as before and the right half as after", () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 };

    expect(getDashboardDropPlacement({ x: 120, y: 80 }, rect)).toBe("before");
    expect(getDashboardDropPlacement({ x: 250, y: 80 }, rect)).toBe("after");
  });

  it("treats positions above and below a target as before and after", () => {
    const rect = { left: 100, top: 50, width: 200, height: 100 };

    expect(getDashboardDropPlacement({ x: 150, y: 20 }, rect)).toBe("before");
    expect(getDashboardDropPlacement({ x: 150, y: 180 }, rect)).toBe("after");
  });
});

describe("findDashboardDropTarget", () => {
  it("finds a target under the pointer and reports its placement", () => {
    expect(findDashboardDropTarget({ x: 800, y: 50 }, candidates, "balance")).toEqual({
      widgetId: "needs-attention",
      placement: "after",
    });

    expect(findDashboardDropTarget({ x: 310, y: 50 }, candidates, "balance")).toEqual({
      widgetId: "monthly-spend",
      placement: "before",
    });
  });

  it("ignores the source widget even when the pointer is over it", () => {
    expect(findDashboardDropTarget({ x: 10, y: 10 }, candidates, "balance")).toEqual({
      widgetId: "monthly-spend",
      placement: "before",
    });
  });

  it("snaps to the nearest target when the pointer is in a gap", () => {
    expect(findDashboardDropTarget({ x: 290, y: 100 }, candidates, "balance")).toEqual({
      widgetId: "monthly-spend",
      placement: "before",
    });

    expect(findDashboardDropTarget({ x: 400, y: 130 }, candidates, "balance")).toEqual({
      widgetId: "recent-activity",
      placement: "before",
    });
  });

  it("returns null when there are no other targets", () => {
    expect(findDashboardDropTarget({ x: 10, y: 10 }, [candidates[0]!], "balance")).toBeNull();
    expect(findDashboardDropTarget({ x: 10, y: 10 }, [], "balance")).toBeNull();
  });
});

const gridGeometry: DashboardGridGeometry = {
  left: 0,
  top: 0,
  width: 900,
  gap: 16,
  rows: [
    { row: 0, top: 0, bottom: 100 },
    { row: 1, top: 116, bottom: 236 },
    { row: 2, top: 252, bottom: 372 },
  ],
};

const gridEntries: DashboardGridPlacementEntry[] = [
  { widgetId: "balance", row: 0, col: 0, span: 1 },
  { widgetId: "monthly-spend", row: 0, col: 1, span: 1 },
  { widgetId: "needs-attention", row: 0, col: 2, span: 1 },
  { widgetId: "recent-activity", row: 1, col: 0, span: 3 },
  { widgetId: "upcoming-bills", row: 2, col: 0, span: 3 },
];

describe("resolveDashboardGridDropTarget", () => {
  it("maps cells to before/after targets on the matching row", () => {
    expect(
      resolveDashboardGridDropTarget({ x: 850, y: 50 }, gridGeometry, gridEntries, "upcoming-bills"),
    ).toEqual({
      widgetId: "needs-attention",
      placement: "after",
      row: 0,
      col: 2,
      sameRow: true,
    });

    expect(
      resolveDashboardGridDropTarget({ x: 750, y: 50 }, gridGeometry, gridEntries, "upcoming-bills"),
    ).toEqual({
      widgetId: "needs-attention",
      placement: "before",
      row: 0,
      col: 2,
      sameRow: true,
    });
  });

  it("treats column and row gutters as drop zones", () => {
    expect(
      resolveDashboardGridDropTarget({ x: 604, y: 50 }, gridGeometry, gridEntries, "upcoming-bills"),
    ).toEqual({
      widgetId: "needs-attention",
      placement: "before",
      row: 0,
      col: 2,
      sameRow: true,
    });

    expect(
      resolveDashboardGridDropTarget({ x: 400, y: 110 }, gridGeometry, gridEntries, "upcoming-bills"),
    ).toEqual({
      widgetId: "recent-activity",
      placement: "before",
      row: 1,
      col: 1,
      sameRow: true,
    });
  });

  it("targets before the first row and after the last row from outer gutters", () => {
    expect(
      resolveDashboardGridDropTarget({ x: 400, y: -40 }, gridGeometry, gridEntries, "upcoming-bills"),
    ).toEqual({
      widgetId: "balance",
      placement: "before",
      row: 0,
      col: 0,
      sameRow: false,
    });

    expect(
      resolveDashboardGridDropTarget({ x: 400, y: 420 }, gridGeometry, gridEntries, "upcoming-bills"),
    ).toEqual({
      widgetId: "recent-activity",
      placement: "after",
      row: 1,
      col: 2,
      sameRow: false,
    });
  });

  it("uses empty cells in a row and ignores the dragged source", () => {
    const entries: DashboardGridPlacementEntry[] = [
      { widgetId: "balance", row: 0, col: 0, span: 1 },
      { widgetId: "monthly-spend", row: 0, col: 1, span: 1 },
      { widgetId: "recent-activity", row: 1, col: 0, span: 3 },
    ];
    expect(
      resolveDashboardGridDropTarget({ x: 850, y: 50 }, gridGeometry, entries, "recent-activity"),
    ).toEqual({
      widgetId: "monthly-spend",
      placement: "after",
      row: 0,
      col: 2,
      sameRow: true,
    });

    const singleRowEntries: DashboardGridPlacementEntry[] = [
      { widgetId: "balance", row: 0, col: 0, span: 1 },
      { widgetId: "recent-activity", row: 1, col: 0, span: 3 },
    ];
    expect(
      resolveDashboardGridDropTarget({ x: 400, y: 50 }, gridGeometry, singleRowEntries, "balance"),
    ).toBeNull();
  });
});

describe("snapDashboardWidgetSpan", () => {
  it("snaps width changes to the nearest 1, 2 or 3 column span", () => {
    expect(snapDashboardWidgetSpan(1, 50, 100, 16)).toBe(1);
    expect(snapDashboardWidgetSpan(1, 70, 100, 16)).toBe(2);
    expect(snapDashboardWidgetSpan(2, -50, 100, 16)).toBe(2);
    expect(snapDashboardWidgetSpan(2, -80, 100, 16)).toBe(1);
    expect(snapDashboardWidgetSpan(2, 90, 100, 16)).toBe(3);
  });

  it("clamps spans to the supported range", () => {
    expect(snapDashboardWidgetSpan(3, 900, 100, 16)).toBe(3);
    expect(snapDashboardWidgetSpan(1, -900, 100, 16)).toBe(1);
  });

  it("keeps the starting span when metrics or pointer deltas are unavailable", () => {
    expect(snapDashboardWidgetSpan(2, 200, 0, 16)).toBe(2);
    expect(snapDashboardWidgetSpan(2, 200, Number.NaN, 16)).toBe(2);
    expect(snapDashboardWidgetSpan(2, Number.NaN, 100, 16)).toBe(2);
    expect(snapDashboardWidgetSpan(2, Number.POSITIVE_INFINITY, 100, 16)).toBe(2);
  });
});
