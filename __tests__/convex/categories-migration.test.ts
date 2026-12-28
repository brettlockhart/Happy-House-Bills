
import { describe, it, expect, vi } from "vitest";

vi.mock("../../convex/_generated/server", () => ({
  query: (config: { handler: (...args: never[]) => unknown }) => config,
  mutation: (config: { handler: (...args: never[]) => unknown }) => config,
  internalMutation: (config: { handler: (...args: never[]) => unknown }) => config,
  internalQuery: (config: { handler: (...args: never[]) => unknown }) => config,
  internalAction: (config: { handler: (...args: never[]) => unknown }) => config,
  action: (config: { handler: (...args: never[]) => unknown }) => config,
}));
vi.mock("convex/values", () => ({
  v: {
    string: () => ({}), optional: () => ({}), number: () => ({}), boolean: () => ({}),
    array: () => ({}), union: () => ({}), literal: () => ({}), id: () => ({}),
  },
}));
vi.mock("../../convex/auth", () => ({
  requireAuthenticatedOrg: vi.fn().mockResolvedValue({ userId: "user_1", orgId: "org_1" }),
}));

describe("categories:migrateStreamlinedDefaults", () => {
  it("reassigns expenses, preserves custom subcategories and renames Nappies", async () => {
    const categories = [
      { _id: "groceries", orgId: "org_1", name: "Groceries", isDefault: true, subCategories: ["Supermarket", "Custom Grocer"] },
      { _id: "supermarket", orgId: "org_1", name: "Supermarket", isDefault: true, parentId: "groceries" },
      { _id: "custom_g", orgId: "org_1", name: "Custom Grocer", isDefault: false, parentId: "groceries" },
      { _id: "childcare", orgId: "org_1", name: "Childcare", isDefault: true, subCategories: ["Nappies"] },
      { _id: "nappies", orgId: "org_1", name: "Nappies", isDefault: true, parentId: "childcare" },
      { _id: "shopping", orgId: "org_1", name: "Shopping", isDefault: true, subCategories: ["Clothing"] },
      { _id: "clothing", orgId: "org_1", name: "Clothing", isDefault: true, parentId: "shopping" },
      { _id: "other", orgId: "org_1", name: "Other", isDefault: true, subCategories: [] },
    ];
    const expenses = [
      { _id: "e1", orgId: "org_1", categoryId: "supermarket", category: "Supermarket" },
      { _id: "e2", orgId: "org_1", categoryId: "nappies", category: "Nappies" },
      { _id: "e3", orgId: "org_1", categoryId: "shopping", category: "Shopping" },
      { _id: "e4", orgId: "org_1", categoryId: "clothing", category: "Clothing" },
    ];
    const patches: Array<{ id: unknown; value: Record<string, unknown> }> = [];
    const deletions: unknown[] = [];
    const ctx = {
      db: {
        query: (table: string) => ({
          collect: async () => (table === "orgs" ? [{ _id: "org_1" }] : []),
          filter: () => ({ collect: async () => [] }),
          withIndex: () => ({
            collect: async () =>
              table === "categories" ? categories : table === "expenses" ? expenses : [],
          }),
        }),
        patch: async (id: unknown, value: Record<string, unknown>) => { patches.push({ id, value }); },
        delete: async (id: unknown) => { deletions.push(id); },
      },
    };
    const { migrateStreamlinedDefaults } = await import("../../convex/categories");
    const result = await migrateStreamlinedDefaults.handler(ctx as never, {});
    expect(result).toMatchObject({
      orgs: 1,
      nappiesRenamed: 1,
      groceriesChildrenRemoved: 1,
      shoppingRemoved: 1,
    });
    expect(deletions).toEqual(expect.arrayContaining(["supermarket", "clothing", "shopping"]));
    expect(patches).toContainEqual(expect.objectContaining({
      id: "e1",
      value: expect.objectContaining({ category: "Groceries", categoryId: "groceries" }),
    }));
    expect(patches).toContainEqual(expect.objectContaining({
      id: "e2",
      value: expect.objectContaining({ category: "Diapers" }),
    }));
    expect(patches).toContainEqual(expect.objectContaining({
      id: "e3",
      value: expect.objectContaining({ category: "Other", categoryId: "other" }),
    }));
    expect(patches).toContainEqual(expect.objectContaining({
      id: "groceries",
      value: expect.objectContaining({ subCategories: ["Custom Grocer"] }),
    }));
  });
});
