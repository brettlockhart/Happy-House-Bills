/**
 * @vitest-env happy-dom
 */
import { ref, nextTick } from "vue";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import HouseholdSwitcher from "../../app/components/HouseholdSwitcher.vue";

const mockState = vi.hoisted(() => ({
  data: null as unknown,
}));

vi.mock("convex-vue", () => ({
  useConvexClient: () => ({ mutation: vi.fn() }),
  useConvexQuery: () => ({
    data: mockState.data,
    isPending: { value: false },
    error: { value: null },
  }),
}));

vi.mock("~~/convex/_generated/api", () => ({
  api: {
    functions: {
      orgs: {
        getOrgs: { _name: "getOrgs" },
        createOrg: { _name: "createOrg" },
      },
    },
  },
}));

function makeHousehold(name: string) {
  return {
    _id: "h1",
    name,
    householdType: "couples",
    householdDescription: null,
    role: "admin",
  };
}

describe("HouseholdSwitcher.vue", () => {
  beforeEach(() => {
    localStorage.clear();
    mockState.data = ref([makeHousehold("Old Name")]);
  });

  it("updates the displayed household name when the query data changes", async () => {
    const wrapper = mount(HouseholdSwitcher);
    await nextTick();

    expect(wrapper.find(".household-switcher__name").text()).toBe("Old Name");

    (mockState.data as { value: unknown }).value = [makeHousehold("New Name")];
    await nextTick();
    await nextTick();

    expect(wrapper.find(".household-switcher__name").text()).toBe("New Name");
  });
});
