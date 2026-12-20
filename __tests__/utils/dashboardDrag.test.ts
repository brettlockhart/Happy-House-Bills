import { describe, it, expect } from "vitest";
import {
  findDashboardDropTarget,
  getDashboardDropPlacement,
  snapDashboardWidgetSpan,
  type DashboardDragCandidate,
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
