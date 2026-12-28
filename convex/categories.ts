import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "./auth";
import { assertOrgWriteAccess, assertOrgAdminAccess } from "./functions/permissions";

const DEFAULT_CATEGORIES = [
  { name: "Groceries", icon: "shopping-cart", color: "#22c55e", sortOrder: 0, subCategories: [] },
  { name: "Utilities", icon: "zap", color: "#f59e0b", sortOrder: 1, subCategories: ["Electricity", "Water", "Gas", "Internet", "Phone", "Streaming Services"] },
  { name: "Housing", icon: "home", color: "#8b5cf6", sortOrder: 2, subCategories: ["Rent", "Mortgage", "Body Corp", "Rates", "Insurance"] },
  { name: "Transport", icon: "car", color: "#3b82f6", sortOrder: 3, subCategories: ["Fuel", "Public Transport", "Rideshare", "Parking", "Tolls", "Vehicle Rego"] },
  { name: "Dining", icon: "utensils", color: "#ef4444", sortOrder: 4, subCategories: ["Restaurant", "Takeaway", "Coffee", "Fast Food", "Delivery"] },
  { name: "Health", icon: "heart-pulse", color: "#ec4899", sortOrder: 5, subCategories: ["Pharmacy", "Doctor", "Dental", "Optical", "Gym", "Insurance"] },
  { name: "Household", icon: "package", color: "#14b8a6", sortOrder: 7, subCategories: ["Cleaning", "Maintenance", "Garden", "Furniture", "Hardware"] },
  { name: "Childcare", icon: "baby", color: "#f97316", sortOrder: 8, subCategories: ["Childcare Fees", "School", "Diapers", "Activities", "Toys"] },
  { name: "Pet", icon: "paw-print", color: "#a3e635", sortOrder: 9, subCategories: ["Pet Food", "Vet", "Grooming", "Pet Insurance"] },
  { name: "Entertainment", icon: "film", color: "#a855f7", sortOrder: 10, subCategories: ["Streaming", "Games", "Events", "Subscriptions", "Books"] },
  { name: "Travel", icon: "plane", color: "#0ea5e9", sortOrder: 11, subCategories: ["Flights", "Accommodation", "Holiday Activities", "Travel Insurance"] },
  { name: "Personal Care", icon: "sparkles", color: "#d946ef", sortOrder: 12, subCategories: ["Hair", "Beauty", "Skincare", "Cosmetics"] },
  { name: "Education", icon: "graduation-cap", color: "#6366f1", sortOrder: 13, subCategories: ["Tuition", "Courses", "Books", "Supplies"] },
  { name: "Business", icon: "briefcase", color: "#475569", sortOrder: 14, subCategories: ["Office Supplies", "Software", "Equipment", "Professional Fees", "Marketing"] },
  { name: "Insurance", icon: "shield", color: "#dc2626", sortOrder: 15, subCategories: ["Home & Contents", "Car", "Health", "Life", "Travel"] },
  { name: "Savings", icon: "piggy-bank", color: "#10b981", sortOrder: 16, subCategories: ["Emergency Fund", "Investments", "Goals"] },
  { name: "Other", icon: "more-horizontal", color: "#6b7280", sortOrder: 17, subCategories: [] },
] as const;

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  groceries: "Groceries",
  supermarket: "Groceries",
  greengrocer: "Groceries",
  "online grocery": "Groceries",
  "online groceries": "Groceries",
  utilities: "Utilities",
  housing: "Housing",
  transport: "Transport",
  dining: "Dining",
  health: "Health",
  shopping: "Other",
  household: "Household",
  childcare: "Childcare",
  nappies: "Diapers",
  pet: "Pet",
  entertainment: "Entertainment",
  travel: "Travel",
  "personal care": "Personal Care",
  education: "Education",
  business: "Business",
  insurance: "Insurance",
  savings: "Savings",
  other: "Other",
};

function resolveDefaultName(rawCategory: string, existingNames?: Set<string>): string {
  const normalized = rawCategory.trim().toLowerCase();
  if (existingNames?.has(normalized)) return rawCategory.trim();
  return LEGACY_CATEGORY_MAP[normalized] ?? rawCategory;
}

// Categories

export const create = mutation({
  args: {
    name: v.string(),
    color: v.string(),
    icon: v.optional(v.string()),
    parentId: v.optional(v.id("categories")),
    budgetMonthly: v.optional(v.number()),
    isDefault: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    // Input validation
    if (!args.name || args.name.trim().length === 0) {
      throw new Error("Category name cannot be empty");
    }
    if (args.name.length > 100) {
      throw new Error("Category name cannot exceed 100 characters");
    }
    if (!args.color || args.color.trim().length === 0) {
      throw new Error("Category color cannot be empty");
    }
    if (!/^#[0-9A-F]{6}$/i.test(args.color)) {
      throw new Error("Category color must be a valid hex color (e.g. #FF0000)");
    }

    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);
    const now = Date.now();

    if (args.parentId) {
      const parent = await ctx.db.get(args.parentId);
      if (!parent || parent.orgId !== orgId) {
        throw new Error("Parent category not found in this organization");
      }
    }

    // Check for duplicates
    const existing = await ctx.db.query("categories")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("name"), args.name))
      .collect();

    if (existing.length > 0) {
      throw new Error("Category name already exists in this organization");
    }

    const id = await ctx.db.insert("categories", {
      orgId,
      name: args.name,
      color: args.color,
      icon: args.icon,
      parentId: args.parentId,
      budgetMonthly: args.budgetMonthly,
      isDefault: args.isDefault ?? false,
      sortOrder: args.sortOrder ?? 0,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    return id;
  },
});

export const list = query({
  args: {},
  handler: async (ctx, _args) => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    const categories = await ctx.db.query("categories")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .collect();
    return categories.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  },
});

export const update = mutation({
  args: {
    id: v.id("categories"),
    name: v.optional(v.string()),
    color: v.optional(v.string()),
    icon: v.optional(v.string()),
    parentId: v.optional(v.id("categories")),
    budgetMonthly: v.optional(v.number()),
    isDefault: v.optional(v.boolean()),
    sortOrder: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);

    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error("Category not found");
    }

    if (existing.orgId !== orgId) {
      throw new Error("Access denied");
    }

    if (args.parentId && args.parentId !== args.id) {
      const parent = await ctx.db.get(args.parentId);
      if (!parent || parent.orgId !== orgId) {
        throw new Error("Parent category not found in this organization");
      }
    }

    const updates: Record<string, unknown> = {};
    if (args.name !== undefined) {
      // Check for duplicates
      const duplicate = await ctx.db.query("categories")
        .withIndex("by_org", (q) => q.eq("orgId", existing.orgId))
        .filter((q) => q.eq(q.field("name"), args.name))
        .collect();

      if (duplicate.length > 0 && duplicate[0]?._id !== args.id) {
        throw new Error("Category name already exists in this organization");
      }

      updates.name = args.name;
    }

    if (args.color !== undefined) {
      updates.color = args.color;
    }
    if (args.icon !== undefined) {
      updates.icon = args.icon;
    }
    if (args.parentId !== undefined) {
      updates.parentId = args.parentId;
    }
    if (args.budgetMonthly !== undefined) {
      updates.budgetMonthly = args.budgetMonthly;
    }
    if (args.isDefault !== undefined) {
      const membership = await ctx.db.query("memberships")
        .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
        .first();
      if (!membership || membership.role !== "admin") {
        throw new Error("Only admins can change the default status of a category");
      }
      updates.isDefault = args.isDefault;
    }
    if (args.sortOrder !== undefined) {
      updates.sortOrder = args.sortOrder;
    }

    updates.updatedAt = Date.now();

    await ctx.db.patch(args.id, updates);

    // Cascade rename to expenses referencing this category by id or legacy name
    if (args.name !== undefined && args.name !== existing.name) {
      const affected = await ctx.db.query("expenses")
        .withIndex("by_org", (q) => q.eq("orgId", existing.orgId))
        .filter((q) => q.or(
          q.eq(q.field("categoryId"), args.id),
          q.eq(q.field("category"), existing.name)
        ))
        .collect();

      for (const expense of affected) {
        await ctx.db.patch(expense._id, {
          category: args.name,
          categoryId: args.id,
          updatedAt: Date.now(),
        });
      }
    }

    return args.id;
  },
});

export const deleteCategory = mutation({
  args: { id: v.id("categories") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgAdminAccess(ctx, orgId, userId);

    const existing = await ctx.db.get(args.id);
    if (!existing) {
      throw new Error("Category not found");
    }

    if (existing.orgId !== orgId) {
      throw new Error("Access denied");
    }

    // Expenses linked by categoryId (efficient index path) plus legacy name matches.
    const byId = await ctx.db.query("expenses")
      .withIndex("by_org_categoryId", (q) => q.eq("orgId", existing.orgId).eq("categoryId", args.id))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const byLegacyName = await ctx.db.query("expenses")
      .withIndex("by_org", (q) => q.eq("orgId", existing.orgId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .filter((q) => q.eq(q.field("category"), existing.name) || q.eq(q.field("category"), existing.name.toLowerCase()))
      .collect();

    const seen = new Set<string>();
    const expensesWithCategory = [...byId, ...byLegacyName].filter((exp) => {
      if (seen.has(exp._id)) return false;
      seen.add(exp._id);
      return true;
    });

    if (expensesWithCategory.length > 0) {
      const otherCat = await ctx.db.query("categories")
        .withIndex("by_org", (q) => q.eq("orgId", existing.orgId))
        .filter((q) => q.eq(q.field("name"), "Other"))
        .first();

      const otherName = otherCat?.name ?? "Other";
      const otherId = otherCat?._id;

      for (const expense of expensesWithCategory) {
        await ctx.db.patch(expense._id, { category: otherName, categoryId: otherId, updatedAt: Date.now() });
      }
    }

    await ctx.db.delete(args.id);

    return args.id;
  },
});

export async function seedDefaultCategories(ctx: MutationCtx, orgId: string, userId?: string): Promise<void> {
  const now = Date.now();
  for (const c of DEFAULT_CATEGORIES) {
    const existing = await ctx.db.query("categories")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("name"), c.name))
      .collect();
    if (existing.length > 0) continue;

    const rootId = await ctx.db.insert("categories", {
      orgId,
      name: c.name,
      color: c.color,
      icon: c.icon,
      isDefault: true,
      sortOrder: c.sortOrder,
      subCategories: [...c.subCategories],
      createdBy: userId ?? orgId,
      createdAt: now,
      updatedAt: now,
    });

    for (let i = 0; i < c.subCategories.length; i++) {
      const subName = c.subCategories[i]!;
      const subExisting = await ctx.db.query("categories")
        .withIndex("by_org_parent", (q) => q.eq("orgId", orgId).eq("parentId", rootId))
        .filter((q) => q.eq(q.field("name"), subName))
        .collect();
      if (subExisting.length > 0) continue;

      await ctx.db.insert("categories", {
        orgId,
        name: subName,
        color: c.color,
        icon: c.icon,
        parentId: rootId,
        isDefault: true,
        sortOrder: c.sortOrder * 100 + i + 1,
        createdBy: userId ?? orgId,
        createdAt: now,
        updatedAt: now,
      });
    }
  }
}

export const seedDefaults = internalMutation({
  args: { orgId: v.string(), userId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await seedDefaultCategories(ctx, args.orgId, args.userId);
    return true;
  },
});

export const backfillLegacyCategories = internalMutation({
  args: { orgId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const orgs = args.orgId
      ? [{ _id: args.orgId as unknown as string } as const]
      : await ctx.db.query("orgs").collect();

    for (const org of orgs) {
      const orgId = org._id as unknown as string;

      const categories = await ctx.db.query("categories")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .collect();

      const byName = new Map<string, { _id: Id<"categories">; name: string }>();
      for (const cat of categories) {
        byName.set(cat.name.toLowerCase(), { _id: cat._id, name: cat.name });
      }
      const existingNames = new Set(byName.keys());

      const expenses = await ctx.db.query("expenses")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();

      for (const expense of expenses) {
        const resolved = resolveDefaultName(expense.category, existingNames);
        const match = byName.get(resolved.toLowerCase());

        if (match && (expense.category !== match.name || !expense.categoryId)) {
          await ctx.db.patch(expense._id, {
            category: match.name,
            categoryId: match._id,
            updatedAt: Date.now(),
          });
        } else if (!match && expense.category !== resolved) {
          await ctx.db.patch(expense._id, {
            category: resolved,
            updatedAt: Date.now(),
          });
        }
      }
    }

    return true;
  },
});
export const migrateStreamlinedDefaults = internalMutation({
  args: { orgId: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const orgs: Array<{ _id: unknown }> = args.orgId
      ? [{ _id: args.orgId }]
      : await ctx.db.query("orgs").collect();
    const summary = {
      orgs: 0,
      nappiesRenamed: 0,
      groceriesChildrenRemoved: 0,
      shoppingRemoved: 0,
    };

    for (const org of orgs) {
      const orgId = org._id as unknown as string;
      const categories = await ctx.db
        .query("categories")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .collect();
      if (categories.length === 0) continue;
      summary.orgs += 1;

      const byName = new Map(categories.map((category) => [category.name.toLowerCase(), category]));
      const other = byName.get("other");
      const now = Date.now();
      const orgExpenses = await ctx.db
        .query("expenses")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .collect();

      for (const category of categories) {
        if (category.name.toLowerCase() === "nappies" && category.isDefault) {
          const parent = category.parentId
            ? categories.find((item) => item._id === category.parentId)
            : null;
          await ctx.db.patch(category._id, { name: "Diapers", updatedAt: now });
          if (parent) {
            const subCategories = (parent.subCategories ?? []).map((name) =>
              name.toLowerCase() === "nappies" ? "Diapers" : name,
            );
            await ctx.db.patch(parent._id, { subCategories, updatedAt: now });
          }
          const expenses = orgExpenses.filter((expense) => expense.category === category.name);
          for (const expense of expenses) {
            await ctx.db.patch(expense._id, {
              category: "Diapers",
              categoryId: category._id,
              updatedAt: now,
            });
          }
          summary.nappiesRenamed += 1;
        }
      }

      const groceries = byName.get("groceries");
      if (groceries && groceries.isDefault) {
        const children = categories.filter(
          (category) => category.parentId === groceries._id && category.isDefault,
        );
        for (const child of children) {
          const expenses = orgExpenses.filter(
            (expense) => expense.categoryId === child._id || expense.category === child.name,
          );
          for (const expense of expenses) {
            await ctx.db.patch(expense._id, {
              category: "Groceries",
              categoryId: groceries._id,
              updatedAt: now,
            });
          }
          await ctx.db.delete(child._id);
          summary.groceriesChildrenRemoved += 1;
        }
        const removedNames = new Set(children.map((child) => child.name.toLowerCase()));
        const customChildren = categories.filter(
          (category) => category.parentId === groceries._id && !category.isDefault,
        );
        const remainingSubs = Array.from(
          new Set([
            ...customChildren.map((child) => child.name),
            ...(groceries.subCategories ?? []).filter(
              (name) => !removedNames.has(name.toLowerCase()),
            ),
          ]),
        );
        if (
          (groceries.subCategories ?? []).join("|") !== remainingSubs.join("|")
        ) {
          await ctx.db.patch(groceries._id, {
            subCategories: remainingSubs,
            updatedAt: now,
          });
        }
      }

      const shopping = byName.get("shopping");
      if (shopping && shopping.isDefault) {
        const children = categories.filter(
          (category) => category.parentId === shopping._id && category.isDefault,
        );
        const target = other ?? groceries;
        for (const category of [shopping, ...children]) {
          const expenses = orgExpenses.filter(
            (expense) => expense.categoryId === category._id || expense.category === category.name,
          );
          for (const expense of expenses) {
            await ctx.db.patch(expense._id, {
              category: target?.name ?? "Other",
              categoryId: target?._id,
              updatedAt: now,
            });
          }
          if (category._id !== shopping._id) {
            await ctx.db.delete(category._id);
          }
        }
        const customChildren = categories.filter(
          (category) => category.parentId === shopping._id && !category.isDefault,
        );
        for (const child of customChildren) {
          await ctx.db.patch(child._id, { parentId: undefined, updatedAt: now });
        }
        await ctx.db.delete(shopping._id);
        summary.shoppingRemoved += 1;
      }
    }

    return summary;
  },
});
