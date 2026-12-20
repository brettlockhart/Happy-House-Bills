import { describe, it, expect } from "vitest";
import {
  HEARTHGRID_COLUMNS,
  HEARTHGRID_DEFAULT_HEIGHT,
  hearthGridClampItem,
  hearthGridCompact,
  hearthGridRectsOverlap,
  hearthGridReflow,
  hearthGridResolveDrop,
  hearthGridResolveResize,
  hearthGridRowCount,
  type HearthGridItem,
} from "../../app/utils/hearthgrid";

function defaultItems(): HearthGridItem[] {
  return [
    { id: "balance", x: 0, y: 0, w: 1, h: 2 },
    { id: "monthly-spend", x: 1, y: 0, w: 1, h: 2 },
    { id: "needs-attention", x: 2, y: 0, w: 1, h: 2 },
    { id: "recent-activity", x: 0, y: 2, w: 3, h: 3 },
    { id: "upcoming-bills", x: 0, y: 5, w: 3, h: 3 },
  ];
}

function expectNoOverlap(items: readonly HearthGridItem[]) {
  for (let index = 0; index < items.length; index += 1) {
    for (let other = index + 1; other < items.length; other += 1) {
      const first = items[index];
      const second = items[other];
      if (first && second) {
        expect(hearthGridRectsOverlap(first, second)).toBe(false);
      }
    }
  }
}

function expectValidBounds(items: readonly HearthGridItem[]) {
  for (const item of items) {
    expect(item.x).toBeGreaterThanOrEqual(0);
    expect(item.y).toBeGreaterThanOrEqual(0);
    expect(item.w).toBeGreaterThanOrEqual(1);
    expect(item.w).toBeLessThanOrEqual(HEARTHGRID_COLUMNS);
    expect(item.x + item.w).toBeLessThanOrEqual(HEARTHGRID_COLUMNS);
  }
}

describe("HearthGrid geometry helpers", () => {
  it("clamps items into supported column and row spans", () => {
    expect(
      hearthGridClampItem({ id: "a", x: 5, y: -2, w: 9, h: 0 }),
    ).toEqual({ id: "a", x: 0, y: 0, w: 3, h: 2 });
    expect(HEARTHGRID_DEFAULT_HEIGHT).toBe(2);
    expect(hearthGridRowCount(defaultItems())).toBe(8);
    expect(
      hearthGridRectsOverlap(
        { id: "a", x: 0, y: 0, w: 1, h: 1 },
        { id: "b", x: 1, y: 0, w: 1, h: 1 },
      ),
    ).toBe(false);
  });

  it("compacts cards upward while preserving fixed cards", () => {
    const items: HearthGridItem[] = [
      { id: "fixed", x: 1, y: 0, w: 1, h: 2 },
      { id: "lower", x: 0, y: 4, w: 1, h: 2 },
    ];
    const compacted = hearthGridCompact(items, { fixedIds: new Set(["fixed"]) });
    expect(compacted.find((item) => item.id === "fixed")?.y).toBe(0);
    expect(compacted.find((item) => item.id === "lower")?.y).toBe(0);
    expectNoOverlap(compacted);
  });
});

describe("HearthGrid drop resolution", () => {
  it("keeps the active card dominant and adapts the target card", () => {
    const items = defaultItems();
    const active = items.find((item) => item.id === "balance")!;
    const result = hearthGridResolveDrop(items, active, { x: 0, y: 2 });

    expect(result.items.find((item) => item.id === "balance")).toEqual({
      id: "balance",
      x: 0,
      y: 2,
      w: 1,
      h: 2,
    });
    const recent = result.items.find((item) => item.id === "recent-activity");
    expect(recent).toMatchObject({ x: 1, y: 2, w: 2, h: 3 });
    expect(result.resizedIds).toContain("recent-activity");
    expectNoOverlap(result.items);
    expectValidBounds(result.items);
  });

  it("pushes occupied cards down when a full-width card takes the row", () => {
    const active = defaultItems().find((item) => item.id === "upcoming-bills")!;
    const result = hearthGridResolveDrop(defaultItems(), active, { x: 0, y: 0 });
    const upcoming = result.items.find((item) => item.id === "upcoming-bills");
    expect(upcoming).toMatchObject({ x: 0, y: 0, w: 3, h: 3 });
    expect(result.items.every((item) => item.id === "upcoming-bills" || item.y >= 3)).toBe(
      true,
    );
    expectNoOverlap(result.items);
    expectValidBounds(result.items);
  });

  it("cascades collisions through multiple surrounding cards", () => {
    const items: HearthGridItem[] = [
      { id: "a", x: 0, y: 0, w: 1, h: 2 },
      { id: "b", x: 1, y: 0, w: 1, h: 2 },
      { id: "c", x: 2, y: 0, w: 1, h: 2 },
      { id: "active", x: 0, y: 2, w: 2, h: 2 },
    ];
    const active = items.find((item) => item.id === "active")!;
    const result = hearthGridResolveDrop(items, active, { x: 1, y: 0 });
    expect(result.items.find((item) => item.id === "active")).toMatchObject({
      x: 1,
      y: 0,
      w: 2,
      h: 2,
    });
    expectNoOverlap(result.items);
    expectValidBounds(result.items);
    expect(result.items).toHaveLength(items.length);
  });

  it("clamps target coordinates into the grid", () => {
    const items = defaultItems();
    const active = items.find((item) => item.id === "balance")!;
    const result = hearthGridResolveDrop(items, active, { x: 99, y: -5 });
    expect(result.items.find((item) => item.id === "balance")).toMatchObject({
      x: 2,
      y: 0,
    });
    expectNoOverlap(result.items);
  });
});

describe("HearthGrid resize and reflow", () => {
  it("resizes the active card and adapts colliding neighbours", () => {
    const result = hearthGridResolveResize(defaultItems(), "balance", 2, 2);
    expect(result.items.find((item) => item.id === "balance")).toMatchObject({
      x: 0,
      y: 0,
      w: 2,
      h: 2,
    });
    expect(result.resizedIds).toContain("balance");
    expectNoOverlap(result.items);
    expectValidBounds(result.items);
  });

  it("resizes height and compacts surrounding cards", () => {
    const result = hearthGridResolveResize(defaultItems(), "balance", 1, 4);
    expect(result.items.find((item) => item.id === "balance")).toMatchObject({
      w: 1,
      h: 4,
    });
    expectNoOverlap(result.items);
    expectValidBounds(result.items);
  });

  it("reflows overlapping layouts deterministically", () => {
    const overlapping: HearthGridItem[] = [
      { id: "a", x: 0, y: 0, w: 2, h: 2 },
      { id: "b", x: 0, y: 0, w: 2, h: 2 },
    ];
    const first = hearthGridReflow(overlapping);
    const second = hearthGridReflow(overlapping);
    expect(first.items).toEqual(second.items);
    expectNoOverlap(first.items);
    expect(first.items.find((item) => item.id === "b")).toMatchObject({ x: 2, y: 0 });
  });
});
