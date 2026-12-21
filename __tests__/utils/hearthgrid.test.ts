import { describe, it, expect } from "vitest";
import {
  HEARTHGRID_COLUMNS,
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
