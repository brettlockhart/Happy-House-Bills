import { describe, it, expect } from "vitest";
import { buildRecentActivity } from "../../app/utils/recentActivity";

describe("buildRecentActivity", () => {
  it("merges expenses and settlements, sorts newest first, and limits the result", () => {
    const entries = buildRecentActivity(
      [
        {
          _id: "exp-1",
          date: "2026-12-19",
          amount: 42.5,
          category: "Groceries",
          categoryColor: "#22c55e",
          categoryIcon: "shopping-cart",
          notes: "Weekly shop",
          status: "approved",
        },
        {
          _id: "exp-2",
          date: "2026-12-10",
          amount: 12,
          category: "Transport",
          status: "pending",
        },
        {
          _id: "exp-3",
          date: "2026-12-01",
          amount: 8,
          category: "Coffee",
          status: "approved",
        },
      ],
      [
        {
          _id: "set-1",
          date: "2026-12-18",
          amount: 20,
          fromUser: "user-1",
          status: "settled",
        },
        {
          _id: "set-2",
          date: "2026-12-17",
          amount: 15,
          fromUser: "user-2",
          status: "pending",
        },
      ],
      "user-1",
      4,
    );

    expect(entries).toHaveLength(4);
    expect(entries.map((entry) => entry.id)).toEqual(["exp-1", "set-1", "set-2", "exp-2"]);
    expect(entries[0]).toMatchObject({
      type: "expense",
      description: "Weekly shop",
      category: "Groceries",
      isPending: false,
    });
    expect(entries[1]).toMatchObject({
      type: "settlement",
      description: "You paid",
      isPending: false,
    });
    expect(entries[2]).toMatchObject({
      type: "settlement",
      description: "You received",
      isPending: true,
    });
    expect(entries[3]).toMatchObject({
      type: "expense",
      description: "Transport",
      isPending: true,
    });
  });

  it("falls back to the category when an expense has no notes", () => {
    const entries = buildRecentActivity(
      [
        {
          _id: "exp-1",
          date: "2026-12-19",
          amount: 10,
          category: "Utilities",
          status: "approved",
        },
      ],
      [],
      "user-1",
    );

    expect(entries[0]?.description).toBe("Utilities");
  });
});
