import { describe, it, expect } from "vitest";
import {
  HEARTHGRID_AUTOSCROLL_EDGE,
  HEARTHGRID_AUTOSCROLL_MAX_SPEED,
  HEARTHGRID_COLUMNS,
  hearthGridAutoScrollDelta,
  hearthGridListIndexAtPoint,
  hearthGridMoveBy,
  hearthGridMoveToIndex,
  hearthGridPointToIndex,
} from "../../app/utils/hearthgrid";

const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];

describe("HearthGrid uniform reordering", () => {
  it("moves an item to a target index", () => {
    expect(hearthGridMoveToIndex(items, "a", 2).map((item) => item.id)).toEqual([
      "b",
      "c",
      "a",
      "d",
    ]);
    expect(hearthGridMoveToIndex(items, "d", 0).map((item) => item.id)).toEqual([
      "d",
      "a",
      "b",
      "c",
    ]);
    expect(hearthGridMoveToIndex(items, "b", 1).map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("clamps target indexes and ignores missing ids", () => {
    expect(hearthGridMoveToIndex(items, "a", 99).map((item) => item.id)).toEqual([
      "b",
      "c",
      "d",
      "a",
    ]);
    expect(hearthGridMoveToIndex(items, "a", -5).map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(hearthGridMoveToIndex(items, "missing", 0).map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });

  it("moves by one position and stops at the boundaries", () => {
    expect(hearthGridMoveBy(items, "c", -1).map((item) => item.id)).toEqual([
      "a",
      "c",
      "b",
      "d",
    ]);
    expect(hearthGridMoveBy(items, "a", -1).map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(hearthGridMoveBy(items, "d", 1).map((item) => item.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
  });
});

describe("HearthGrid slot targeting", () => {
  it("maps card centres to grid slots on desktop", () => {
    const gridRect = { left: 0, top: 0, width: 900 };
    const metrics = {
      columns: HEARTHGRID_COLUMNS,
      gap: 16,
      cardWidth: 289.33,
      cardHeight: 256,
    };

    expect(hearthGridPointToIndex({ x: 10, y: 10 }, gridRect, metrics, 5)).toBe(0);
    expect(hearthGridPointToIndex({ x: 450, y: 10 }, gridRect, metrics, 5)).toBe(1);
    expect(hearthGridPointToIndex({ x: 850, y: 10 }, gridRect, metrics, 5)).toBe(2);
    expect(hearthGridPointToIndex({ x: 10, y: 300 }, gridRect, metrics, 5)).toBe(3);
    expect(hearthGridPointToIndex({ x: 850, y: 900 }, gridRect, metrics, 5)).toBe(4);
  });

  it("maps slots in a single-column mobile layout", () => {
    const gridRect = { left: 0, top: 0, width: 360 };
    const metrics = {
      columns: 1,
      gap: 16,
      cardWidth: 360,
      cardHeight: 256,
    };

    expect(hearthGridPointToIndex({ x: 100, y: 10 }, gridRect, metrics, 3)).toBe(0);
    expect(hearthGridPointToIndex({ x: 100, y: 300 }, gridRect, metrics, 3)).toBe(1);
    expect(hearthGridPointToIndex({ x: 100, y: 900 }, gridRect, metrics, 3)).toBe(2);
  });

  it("returns zero for an empty grid", () => {
    expect(
      hearthGridPointToIndex(
        { x: 100, y: 100 },
        { left: 0, top: 0, width: 900 },
        { columns: 3, gap: 16, cardWidth: 280, cardHeight: 256 },
        0,
      ),
    ).toBe(0);
  });
});

describe("HearthGrid drag auto-scroll", () => {
  const viewportHeight = 800;

  it("returns zero in the centre of the viewport", () => {
    expect(hearthGridAutoScrollDelta(200, viewportHeight)).toBe(0);
    expect(hearthGridAutoScrollDelta(400, viewportHeight)).toBe(0);
    expect(hearthGridAutoScrollDelta(viewportHeight - HEARTHGRID_AUTOSCROLL_EDGE, viewportHeight)).toBe(0);
    expect(hearthGridAutoScrollDelta(HEARTHGRID_AUTOSCROLL_EDGE, viewportHeight)).toBe(0);
  });

  it("scrolls up near the top edge with speed proportional to distance", () => {
    const nearEdge = hearthGridAutoScrollDelta(HEARTHGRID_AUTOSCROLL_EDGE - 1, viewportHeight);
    const midZone = hearthGridAutoScrollDelta(HEARTHGRID_AUTOSCROLL_EDGE / 2, viewportHeight);
    const atEdge = hearthGridAutoScrollDelta(0, viewportHeight);
    expect(nearEdge).toBeLessThan(0);
    expect(midZone).toBeLessThan(nearEdge);
    expect(atEdge).toBe(-HEARTHGRID_AUTOSCROLL_MAX_SPEED);
  });

  it("scrolls down near the bottom edge with speed proportional to distance", () => {
    const nearEdge = hearthGridAutoScrollDelta(
      viewportHeight - HEARTHGRID_AUTOSCROLL_EDGE + 1,
      viewportHeight,
    );
    const midZone = hearthGridAutoScrollDelta(
      viewportHeight - HEARTHGRID_AUTOSCROLL_EDGE / 2,
      viewportHeight,
    );
    const atEdge = hearthGridAutoScrollDelta(viewportHeight, viewportHeight);
    expect(nearEdge).toBeGreaterThan(0);
    expect(midZone).toBeGreaterThan(nearEdge);
    expect(atEdge).toBe(HEARTHGRID_AUTOSCROLL_MAX_SPEED);
  });

  it("clamps out-of-viewport pointer positions and handles invalid viewports", () => {
    expect(hearthGridAutoScrollDelta(-100, viewportHeight)).toBe(-HEARTHGRID_AUTOSCROLL_MAX_SPEED);
    expect(hearthGridAutoScrollDelta(viewportHeight + 200, viewportHeight)).toBe(
      HEARTHGRID_AUTOSCROLL_MAX_SPEED,
    );
    expect(hearthGridAutoScrollDelta(10, 0)).toBe(0);
    expect(hearthGridAutoScrollDelta(Number.NaN, viewportHeight)).toBe(0);
    expect(hearthGridAutoScrollDelta(10, viewportHeight, 20, 10)).toBe(-5);
    expect(hearthGridAutoScrollDelta(100, 100, 200, 10)).toBe(10);
  });
});

describe("HearthGrid list row indexing", () => {
  const mixedRows = [
    { top: 0, height: 56 },
    { top: 68, height: 96 },
    { top: 176, height: 144 },
  ];

  it("maps pointer positions against mixed-height row midpoints", () => {
    expect(hearthGridListIndexAtPoint(-10, mixedRows)).toBe(0);
    expect(hearthGridListIndexAtPoint(27, mixedRows)).toBe(0);
    expect(hearthGridListIndexAtPoint(28, mixedRows)).toBe(0);
    expect(hearthGridListIndexAtPoint(29, mixedRows)).toBe(1);
    expect(hearthGridListIndexAtPoint(100, mixedRows)).toBe(1);
    expect(hearthGridListIndexAtPoint(116, mixedRows)).toBe(1);
    expect(hearthGridListIndexAtPoint(117, mixedRows)).toBe(2);
    expect(hearthGridListIndexAtPoint(248, mixedRows)).toBe(2);
    expect(hearthGridListIndexAtPoint(249, mixedRows)).toBe(3);
    expect(hearthGridListIndexAtPoint(999, mixedRows)).toBe(3);
  });

  it("handles empty rows, invalid coordinates and zero-height rows", () => {
    expect(hearthGridListIndexAtPoint(100, [])).toBe(0);
    expect(hearthGridListIndexAtPoint(Number.NaN, mixedRows)).toBe(0);
    expect(
      hearthGridListIndexAtPoint(10, [
        { top: 0, height: 0 },
        { top: 0, height: 40 },
      ]),
    ).toBe(1);
  });
});
