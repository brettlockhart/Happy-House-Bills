/**
 * @vitest-env happy-dom
 */
import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import RecentActivity from "../../app/components/RecentActivity.vue";

describe("RecentActivity.vue", () => {
  it("shows an empty state when there is no activity", () => {
    const wrapper = mount(RecentActivity, { props: { entries: [] } });

    expect(wrapper.text()).toContain("No activity yet");
    expect(wrapper.text()).toContain("Add your first expense to see it here.");
    expect(wrapper.findAll(".recent-activity__row")).toHaveLength(0);
  });

  it("renders expenses and settlements", () => {
    const wrapper = mount(RecentActivity, {
      props: {
        entries: [
          {
            type: "expense",
            id: "exp-1",
            date: "2026-12-19",
            amount: 42.5,
            description: "Weekly shop",
            category: "Groceries",
            categoryColor: "#22c55e",
            categoryIcon: "shopping-cart",
            isPending: false,
          },
          {
            type: "settlement",
            id: "set-1",
            date: "2026-12-18",
            amount: 20,
            description: "You paid",
            isPending: true,
          },
        ],
      },
    });

    const rows = wrapper.findAll(".recent-activity__row");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.text()).toContain("Weekly shop");
    expect(rows[0]?.text()).toContain("Groceries");
    expect(rows[1]?.text()).toContain("You paid");
    expect(rows[1]?.text()).toContain("Pending");
  });
});
