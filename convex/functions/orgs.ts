import { action, internalMutation, internalQuery, mutation, query } from "../_generated/server";
import type { Id, Doc } from "../_generated/dataModel";
import { v } from "convex/values";
import { requireAuthenticatedUser, requireAuthenticatedOrg, requireAuthenticatedOrgFor } from "../auth";
import { renderInviteEmail, checkSensitiveOpRateLimit } from "./email";
import { getBypassIdentity, isDevBypassEnabled } from "../devBypass";
import {
  assertActiveAndVerifiedUser,
  assertNotAppAdminAccount,
  findBetterAuthUserByEmail,
  findLegacyAuthUserByEmail,
  getBetterAuthUserById,
  getUserProfile,
  upsertUserProfile,
} from "../authIdentity";
import { ROLES, INVITE_TOKEN_TTL_MS, RETENTION_DAYS, STORAGE_QUOTA_PAYING_BYTES, checkPermission } from "./shared_constants";
import { assertOrgAdminAccess } from "./permissions";
import { internal } from "../_generated/api";
import { seedDefaultCategories } from "../categories";
import { displayNameForUserId } from "./directory";

const VALID_HOUSEHOLD_TYPES = new Set([
  "couples",
  "coparenting",
  "flatmates",
  "family",
  "business",
  "custom",
]);

const ORG_SCOPED_TABLES = [
  "expenses",
  "settlements",
  "householdTags",
  "memberships",
  "auditLogs",
  "invites",
  "subscriptions",
  "emailRateLimits",
  "sensitiveRateLimits",
  "usageLimits",
  "dateLearning",
  "settleUpReminders",
  "recurringExpenses",
  "receiptUploads",
  "categories",
  "notifications",
  "notificationPreferences",
  "goals",
  "reports",
  "dashboardLayouts",
  "ocrQuotaOverrides",
  "storageQuotaOverrides",
  "inviteManagement",
] as const;

const MIGRATION_BATCH_SIZE = 25;

interface MigrationQuery {
  filter: (predicate: (q: {
    eq: (left: unknown, right: unknown) => unknown;
    field: (name: string) => unknown;
  }) => unknown) => {
    take: (count: number) => Promise<Array<{ _id: unknown }>>;
  };
}

async function migrateOrgScopedRecordsBatch(
  ctx: { db: unknown },
  oldOrgId: string,
  newOrgId: string,
): Promise<{ done: boolean }> {
  if (oldOrgId === newOrgId) return { done: true };
  const db = ctx.db as {
    query: (table: string) => MigrationQuery;
    patch: (id: unknown, value: Record<string, unknown>) => Promise<void>;
  };
  let done = true;
  for (const table of ORG_SCOPED_TABLES) {
    const rows = await db
      .query(table)
      .filter((q) => q.eq(q.field("orgId"), oldOrgId))
      .take(MIGRATION_BATCH_SIZE);
    for (const row of rows) {
      await db.patch(row._id, { orgId: newOrgId });
    }
    if (rows.length === MIGRATION_BATCH_SIZE) {
      done = false;
    }
  }
  return { done };
}

async function scheduleOrgMigrationCompletion(
  ctx: { db: unknown; scheduler?: unknown },
  orgDocId: unknown,
  orgId: string,
  fromOrgId: string,
  done: boolean,
): Promise<void> {
  const db = ctx.db as {
    patch: (id: unknown, value: Record<string, unknown>) => Promise<void>;
  };
  if (done) {
    await db.patch(orgDocId, {
      legacyMigrationPending: false,
      legacyMigrationFromOrgId: undefined,
    });
    return;
  }
  await db.patch(orgDocId, {
    legacyMigrationPending: true,
    legacyMigrationFromOrgId: fromOrgId,
  });
  const scheduler = ctx.scheduler as
    | {
        runAfter?: (
          delayMs: number,
          ref: unknown,
          args: { orgId: string; fromOrgId: string },
        ) => Promise<unknown>;
      }
    | undefined;
  if (typeof scheduler?.runAfter === "function") {
    await scheduler.runAfter(0, internal.functions.orgs.continueOrgMigration, {
      orgId,
      fromOrgId,
    });
  }
}

export const continueOrgMigration = internalMutation({
  args: { orgId: v.string(), fromOrgId: v.string() },
  handler: async (ctx, args) => {
    const org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", args.orgId))
      .first();
    if (!org || args.fromOrgId === args.orgId) return { done: true };
    const result = await migrateOrgScopedRecordsBatch(ctx, args.fromOrgId, args.orgId);
    await scheduleOrgMigrationCompletion(
      ctx,
      org._id,
      args.orgId,
      args.fromOrgId,
      result.done,
    );
    return result;
  },
});

async function getAuthUserById(
  ctx: {
    db: {
      get: (id: Id<"authUsers">) => Promise<Doc<"authUsers"> | null>;
      normalizeId?: (table: "authUsers", id: string) => Id<"authUsers"> | null;
    };
  },
  userId: string,
): Promise<Doc<"authUsers"> | null> {
  try {
    const normalized =
      typeof ctx.db.normalizeId === "function"
        ? ctx.db.normalizeId("authUsers", userId)
        : (userId as Id<"authUsers">);
    if (!normalized) return null;
    return await ctx.db.get(normalized);
  } catch {
    return null;
  }
}

export const insertOrg = internalMutation({
  args: {
    name: v.string(),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const { userId } = args;
    const now = Date.now();
    const orgDocId = await ctx.db.insert("orgs", {
      name: args.name,
      slug: args.userId,
      createdBy: userId,
      emailSettings: {
        expenseNotifications: true,
        settlementNotifications: true,
        weeklySummary: true,
        securityAlerts: true,
      },
      createdAt: now,
      updatedAt: now,
    });
await ctx.db.insert("memberships", {
      orgId: orgDocId as unknown as string,
      userId,
      role: ROLES.ADMIN,
      status: "active",
      subscriptionRole: "admin",
      invitedBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    await seedDefaultCategories(ctx, orgDocId as unknown as string, userId);

    return { orgId: orgDocId as unknown as string };
  },
});

export const create = insertOrg;

export const createOrg = mutation({
  args: {
    name: v.string(),
    baseCurrency: v.optional(v.string()),
    householdType: v.optional(v.string()),
    householdDescription: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<{ orgId: string }> => {
    const identity = await ctx.auth.getUserIdentity();
    const bypassIdentity = getBypassIdentity();
    const userId =
      identity?.subject ?? bypassIdentity?.userId ?? (await requireAuthenticatedUser(ctx)).userId;
    const orgId = identity?.subject ?? bypassIdentity?.orgId ?? userId;
    if (!bypassIdentity) {
      await assertActiveAndVerifiedUser(ctx, userId);
      await assertNotAppAdminAccount(ctx, userId);
    }

    const name = args.name?.trim() ?? "";
    if (!name || name.length > 100) {
      throw new Error("Group name must be 1-100 characters");
    }
    const householdType = args.householdType?.trim() || "custom";
    if (!VALID_HOUSEHOLD_TYPES.has(householdType)) {
      throw new Error("Invalid group type");
    }
    const householdDescription = args.householdDescription?.trim() || undefined;
    if (householdDescription && householdDescription.length > 200) {
      throw new Error("Group description must be 200 characters or fewer");
    }
    const baseCurrency = (args.baseCurrency?.trim() || "USD").toUpperCase();
    if (!/^[A-Z]{3}$/.test(baseCurrency)) {
      throw new Error("Currency must be a 3-letter ISO 4217 code (e.g. USD, AUD)");
    }

    const now = Date.now();
    let existingOrg = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!existingOrg) {
      existingOrg = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }

    if (existingOrg) {
      const existingDocId = existingOrg._id as unknown as string;
      const callerMembership = await ctx.db
        .query("memberships")
        .withIndex("by_org_user", (q) =>
          q.eq("orgId", existingOrg.slug || orgId).eq("userId", userId),
        )
        .first();
      const callerCanManage =
        existingOrg.createdBy === userId ||
        callerMembership?.role === ROLES.ADMIN;
      if (!callerCanManage) {
        throw new Error("You do not have permission to manage this group");
      }

      if (existingDocId !== orgId) {
        const migration = await migrateOrgScopedRecordsBatch(ctx, existingDocId, orgId);
        await scheduleOrgMigrationCompletion(
          ctx,
          existingOrg._id,
          orgId,
          existingDocId,
          migration.done,
        );
      }

      const canonicalMembership = await ctx.db
        .query("memberships")
        .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
        .first();
      if (!canonicalMembership) {
        await ctx.db.insert("memberships", {
          orgId,
          userId,
          role: ROLES.ADMIN,
          status: "active",
          subscriptionRole: "admin",
          invitedBy: userId,
          createdAt: now,
          updatedAt: now,
        });
      } else if (
        canonicalMembership.status !== "active" ||
        canonicalMembership.deletedAt !== undefined
      ) {
        await ctx.db.patch(canonicalMembership._id, {
          role: ROLES.ADMIN,
          status: "active",
          deletedAt: undefined,
          updatedAt: now,
        });
      }
      if (existingOrg.slug !== orgId) {
        await ctx.db.patch(existingOrg._id, { slug: orgId, updatedAt: now });
      }
      await seedDefaultCategories(ctx, orgId, userId);
      return { orgId };
    }

    await ctx.db.insert("orgs", {
      name,
      slug: orgId,
      createdBy: userId,
      baseCurrency,
      householdType,
      householdDescription,
      emailSettings: {
        expenseNotifications: true,
        settlementNotifications: true,
        weeklySummary: true,
        securityAlerts: true,
      },
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.insert("memberships", {
      orgId,
      userId,
      role: ROLES.ADMIN,
      status: "active",
      subscriptionRole: "admin",
      invitedBy: userId,
      createdAt: now,
      updatedAt: now,
    });

    await seedDefaultCategories(ctx, orgId, userId);

    return { orgId };
  },
});

export const updateBaseCurrency = mutation({
  args: { baseCurrency: v.string(), bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    if (!args.baseCurrency || !/^[A-Z]{3}$/i.test(args.baseCurrency.trim())) {
      throw new Error("Currency must be a 3-letter ISO 4217 code (e.g. USD, AUD)");
    }
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    await ctx.db.patch(org._id, {
      baseCurrency: args.baseCurrency.toUpperCase(),
      updatedAt: Date.now(),
    });
    return { baseCurrency: args.baseCurrency.toUpperCase() };
  },
});

export const renameOrg = mutation({
  args: {
    name: v.string(),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    if (!args.name || !args.name.trim() || args.name.trim().length > 100) {
      throw new Error("Group name must be 1-100 characters");
    }
    // Try by_slug first, then fall back to scanning all orgs for this orgId
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      // The slug might not match orgId if the org was created before
      // the orgId fallback logic. Try finding by createdBy.
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    await ctx.db.patch(org._id, {
      name: args.name.trim(),
      updatedAt: Date.now(),
    });
    return { name: args.name.trim() };
  },
});

function safeStoredAccent(value: string | null | undefined): string | null {
  try {
    return normalizeAccentColour(value);
  } catch {
    return null;
  }
}

export const updateOrgAccent = mutation({
  args: {
    accentColor: v.union(v.string(), v.null()),
    accentName: v.optional(v.union(v.string(), v.null())),
    customAccentColor: v.optional(v.union(v.string(), v.null())),
    customAccentName: v.optional(v.union(v.string(), v.null())),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    const normalized = normalizeAccentColour(args.accentColor);
    const normalizedName = normalized ? normalizeAccentName(args.accentName) : null;
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    const customColor =
      args.customAccentColor === undefined
        ? safeStoredAccent(org.customAccentColor)
        : normalizeAccentColour(args.customAccentColor);
    const customName = customColor
      ? args.customAccentName === undefined
        ? (org.customAccentName ?? null)
        : normalizeAccentName(args.customAccentName)
      : null;
    await ctx.db.patch(org._id, {
      accentColor: normalized ?? undefined,
      accentName: normalizedName ?? undefined,
      customAccentColor: customColor ?? undefined,
      customAccentName: customName ?? undefined,
      updatedAt: Date.now(),
    });
    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "updateOrgAccent",
      resource: "org",
      resourceId: org._id as string,
      metadata: {
        accentColor: normalized,
        accentName: normalizedName,
        customAccentColor: customColor,
        customAccentName: customName,
      },
      createdAt: Date.now(),
    });
    return {
      accentColor: normalized,
      accentName: normalizedName,
      customAccentColor: customColor,
      customAccentName: customName,
    };
  },
});

export const getActiveAccentTheme = query({
  args: { orgId: v.optional(v.string()), bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    let userId: string;
    let orgId: string;
    if (args.orgId) {
      try {
        const resolved = await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
        userId = resolved.userId;
        orgId = resolved.orgId;
      } catch {
        const resolved = await requireAuthenticatedOrg(ctx, args.bypass);
        userId = resolved.userId;
        orgId = resolved.orgId;
      }
    } else {
      const resolved = await requireAuthenticatedOrg(ctx, args.bypass);
      userId = resolved.userId;
      orgId = resolved.orgId;
    }
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
      .first();
    const orgAccentColor = safeStoredAccent(org?.accentColor);
    const personalAccentColor = safeStoredAccent(membership?.preferences?.accentColor);
    return {
      orgId,
      orgAccentColor,
      orgAccentName: org?.accentName ?? null,
      personalAccentColor,
      personalAccentName: membership?.preferences?.accentName ?? null,
      orgCustomAccentColor: safeStoredAccent(org?.customAccentColor),
      orgCustomAccentName: org?.customAccentName ?? null,
      personalCustomAccentColor: safeStoredAccent(membership?.preferences?.customAccentColor),
      personalCustomAccentName: membership?.preferences?.customAccentName ?? null,
      effectiveAccentColor: personalAccentColor ?? orgAccentColor ?? null,
    };
  },
});

export const getOrgDetails = query({
  args: { bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) return null;
    let isAdmin = false;
    if (isDevBypassEnabled()) {
      isAdmin = true;
    } else if (ctx.db) {
      const membership = await ctx.db
        .query("memberships")
        .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", userId))
        .first();
      isAdmin = !!membership
        && !membership.deletedAt
        && membership.status === "active"
        && membership.role === "admin";
    }
    return {
      name: org.name,
      baseCurrency: org.baseCurrency ?? "USD",
      householdType: org.householdType ?? "custom",
      householdDescription: org.householdDescription ?? null,
      approvalThreshold: org.approvalThreshold ?? null,
      approvalTimeoutDays: org.approvalTimeoutDays ?? null,
      requireApproval: org.requireApproval ?? true,
      privacyLevel: org.privacyLevel ?? "transparent",
      budgetPeriodType: org.budgetPeriodType ?? "calendar_month",
      budgetPeriodStartDay: org.budgetPeriodStartDay ?? 1,
      orgId,
      isAdmin,
      accentColor: org.accentColor ?? null,
      accentName: org.accentName ?? null,
      customAccentColor: org.customAccentColor ?? null,
      customAccentName: org.customAccentName ?? null,
    };
  },
});

export const getOrgCurrency = query({
  args: { bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    return org?.baseCurrency ?? "USD";
  },
});

export const updateSplit = mutation({
  args: {
    split: v.number(),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    if (args.split < 0 || args.split > 100 || !Number.isInteger(args.split)) {
      throw new Error("Split must be an integer between 0 and 100");
    }
    await ctx.db.patch(org._id, {
      defaultSplit: args.split,
      updatedAt: Date.now(),
    });
    return { split: args.split };
  },
});

export const updateCategorySplits = mutation({
  args: {
    splits: v.string(),  // JSON string
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    // Validate JSON
    try {
      JSON.parse(args.splits);
    } catch {
      throw new Error("Invalid splits data");
    }
    await ctx.db.patch(org._id, {
      categorySplits: args.splits,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const getSplitSettings = query({
  args: { bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) return null;
    return {
      defaultSplit: org.defaultSplit ?? 50,
      categorySplits: org.categorySplits ? JSON.parse(org.categorySplits) : null,
    };
  },
});

const VALID_DATE_FORMATS = ["dd/mm/yyyy", "mm/dd/yyyy", "yyyy-mm-dd", "dd-mm-yyyy", "dd.mm.yyyy", "dd mmm yyyy", "mmm dd, yyyy"];

const ACCENT_HEX_PATTERN = /^#[0-9a-f]{6}$/i;

function normalizeAccentColour(value: string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const trimmed = value.trim();
  if (!ACCENT_HEX_PATTERN.test(trimmed)) {
    throw new Error("Accent color must be a valid hex color (for example #C82F4B)");
  }
  return trimmed.toUpperCase();
}

function normalizeAccentName(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > 40) throw new Error("Accent name must be 40 characters or fewer");
  for (let index = 0; index < trimmed.length; index++) {
    const code = trimmed.charCodeAt(index);
    if (code < 32 || code === 127) throw new Error("Accent name contains invalid characters");
  }
  return trimmed;
}

function buildPrefsPatch(
  current: {
    dateFormat?: string;
    autoCategorise?: boolean;
    accentColor?: string;
    accentName?: string;
    customAccentColor?: string;
    customAccentName?: string;
  } | null | undefined,
  args: {
    dateFormat?: string | null;
    autoCategorise?: boolean | null;
    accentColor?: string | null;
    accentName?: string | null;
    customAccentColor?: string | null;
    customAccentName?: string | null;
  },
): {
  dateFormat?: string;
  autoCategorise?: boolean;
  accentColor?: string;
  accentName?: string;
  customAccentColor?: string;
  customAccentName?: string;
} {
  const next: {
    dateFormat?: string;
    autoCategorise?: boolean;
    accentColor?: string;
    accentName?: string;
    customAccentColor?: string;
    customAccentName?: string;
  } = {};
  if (current?.dateFormat !== undefined) next.dateFormat = current.dateFormat;
  if (current?.autoCategorise !== undefined) next.autoCategorise = current.autoCategorise;
  if (current?.accentColor !== undefined) next.accentColor = current.accentColor;
  if (current?.accentName !== undefined) next.accentName = current.accentName;
  if (current?.customAccentColor !== undefined) next.customAccentColor = current.customAccentColor;
  if (current?.customAccentName !== undefined) next.customAccentName = current.customAccentName;
  if (args.dateFormat !== undefined) {
    if (args.dateFormat === null) delete next.dateFormat;
    else {
      if (!VALID_DATE_FORMATS.includes(args.dateFormat)) throw new Error("Invalid date format");
      next.dateFormat = args.dateFormat;
    }
  }
  if (args.autoCategorise !== undefined) {
    if (args.autoCategorise === null) delete next.autoCategorise;
    else next.autoCategorise = args.autoCategorise;
  }
  if (args.accentColor !== undefined) {
    const normalized = normalizeAccentColour(args.accentColor);
    if (normalized === null) {
      delete next.accentColor;
      delete next.accentName;
    } else {
      next.accentColor = normalized;
    }
  }
  if (args.accentName !== undefined) {
    const normalizedName = normalizeAccentName(args.accentName);
    if (normalizedName === null) delete next.accentName;
    else next.accentName = normalizedName;
  }
  if (args.customAccentColor !== undefined) {
    const normalizedCustom = normalizeAccentColour(args.customAccentColor);
    if (normalizedCustom === null) {
      delete next.customAccentColor;
      delete next.customAccentName;
    } else {
      next.customAccentColor = normalizedCustom;
    }
  }
  if (args.customAccentName !== undefined) {
    const normalizedCustomName = normalizeAccentName(args.customAccentName);
    if (normalizedCustomName === null) delete next.customAccentName;
    else next.customAccentName = normalizedCustomName;
  }
  return next;
}

export const getMyMembershipPreferences = query({
  args: {
    orgId: v.string(),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!args.orgId) return null;
    const { userId } = await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", userId))
      .first();
    if (!membership) return null;
    return membership.preferences ?? null;
  },
});

export const updateMyMembershipPreferences = mutation({
  args: {
    orgId: v.string(),
    dateFormat: v.optional(v.union(v.string(), v.null())),
    autoCategorise: v.optional(v.union(v.boolean(), v.null())),
    accentColor: v.optional(v.union(v.string(), v.null())),
    accentName: v.optional(v.union(v.string(), v.null())),
    customAccentColor: v.optional(v.union(v.string(), v.null())),
    customAccentName: v.optional(v.union(v.string(), v.null())),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    if (!args.orgId) throw new Error("Group ID required");
    const { userId } = await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", userId))
      .first();
    if (!membership) throw new Error("Membership not found");
    const next = buildPrefsPatch(membership.preferences, args);
    await ctx.db.patch(membership._id, {
      preferences: next,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const getMyPreferenceDefaults = query({
  args: {},
  handler: async (ctx, _args) => {
    const { userId } = await requireAuthenticatedUser(ctx);
    const betterAuthUser = await getBetterAuthUserById(ctx, userId);
    if (betterAuthUser) {
      const profile = await getUserProfile(ctx, userId);
      return profile?.preferenceDefaults ?? null;
    }
    const user = await getAuthUserById(ctx, userId);
    if (!user) return null;
    return user.preferenceDefaults ?? null;
  },
});

export const updateMyPreferenceDefaults = mutation({
  args: {
    dateFormat: v.optional(v.union(v.string(), v.null())),
    autoCategorise: v.optional(v.union(v.boolean(), v.null())),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireAuthenticatedUser(ctx);
    const betterAuthUser = await getBetterAuthUserById(ctx, userId);
    if (betterAuthUser) {
      const profile = await getUserProfile(ctx, userId);
      const next = buildPrefsPatch(profile?.preferenceDefaults, args);
      await upsertUserProfile(ctx, betterAuthUser._id, betterAuthUser.email, {
        preferenceDefaults: next,
      });
      return { success: true };
    }
    const user = await getAuthUserById(ctx, userId);
    if (!user) throw new Error("User not found");
    const next = buildPrefsPatch(user.preferenceDefaults, args);
    await ctx.db.patch(user._id, {
      preferenceDefaults: next,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const seedMembershipPreferences = mutation({
  args: {
    orgId: v.string(),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId } = await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
    let defaults: { dateFormat?: string; autoCategorise?: boolean } | null | undefined;
    const betterAuthUser = await getBetterAuthUserById(ctx, userId);
    if (betterAuthUser) {
      const profile = await getUserProfile(ctx, userId);
      defaults = profile?.preferenceDefaults;
    } else {
      const user = await getAuthUserById(ctx, userId);
      defaults = user?.preferenceDefaults;
    }
    if (!defaults) return { seeded: false };
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", userId))
      .first();
    if (!membership) throw new Error("Membership not found");
    if (membership.preferences) return { seeded: false };
    await ctx.db.patch(membership._id, {
      preferences: {
        dateFormat: defaults.dateFormat,
        autoCategorise: defaults.autoCategorise,
      },
      updatedAt: Date.now(),
    });
    return { seeded: true };
  },
});

export const getStorageUsage = query({
  args: { orgId: v.string(), bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    if (!args.orgId) return { usedBytes: 0, quotaBytes: 0, percent: 0 };
    await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
    const uploads = await ctx.db
      .query("receiptUploads")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.eq(q.field("deletingAt"), undefined))
      .collect();
    const usedBytes = uploads.reduce((sum, u) => sum + (u.sizeBytes ?? 0), 0);
    const org = await ctx.db
      .query("orgs")
      .filter((q) => q.eq(q.field("slug"), args.orgId))
      .first();
    const quotaBytes = org?.storageQuotaBytes ?? STORAGE_QUOTA_PAYING_BYTES;
    const percent = quotaBytes > 0 ? Math.round((usedBytes / quotaBytes) * 100) : 0;
    return { usedBytes, quotaBytes, percent };
  },
});

export const deleteReceiptFromStorage = mutation({
  args: { orgId: v.string(), expenseId: v.id("expenses"), bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    const expense = await ctx.db.get(args.expenseId);
    if (!expense || expense.orgId !== orgId) {
      throw new Error("Expense not found in this group");
    }
    const storageIds = expense.receiptImageIds?.length
      ? expense.receiptImageIds
      : expense.receiptImageId
        ? [expense.receiptImageId]
        : [];
    for (const storageId of storageIds) {
      const upload = await ctx.db
        .query("receiptUploads")
        .withIndex("by_storageId", (q) => q.eq("storageId", storageId))
        .first();
      if (upload && upload.deletingAt === undefined) {
        await ctx.db.patch(upload._id, { deletingAt: Date.now() });
      }
      try {
        await ctx.storage.delete(storageId);
      } catch {
        // Storage deletion is best-effort; deletingAt marker prevents re-claim.
      }
    }
    await ctx.db.patch(args.expenseId, {
      receiptImageId: undefined,
      receiptImageIds: undefined,
      updatedAt: Date.now(),
    });
    return { success: true };
  },
});

export const getOrgs = query({
  args: { bypass: v.optional(v.boolean()) },
  handler: async (ctx, _args) => {
    const { userId } = await requireAuthenticatedUser(ctx);
    if (!userId) return [];

    const memberships = await ctx.db
      .query("memberships")
      .filter((q) => q.eq(q.field("userId"), userId))
      .filter((q) => q.eq(q.field("status"), "active"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const orgIds = memberships.map((m) => m.orgId);
    const orgs = await Promise.all(
      orgIds.map(async (orgId) => {
        let org = await ctx.db
          .query("orgs")
          .withIndex("by_slug", (q) => q.eq("slug", orgId))
          .first();
        if (!org) {
          org = await ctx.db
            .query("orgs")
            .filter((q) => q.eq(q.field("_id"), orgId as never))
            .first();
        }
        if (!org) return null;
        const membership = memberships.find((m) => m.orgId === orgId);
        return {
          _id: org.slug || orgId,
          name: org.name,
          householdType: org.householdType ?? "custom",
          householdDescription: org.householdDescription ?? null,
          role: membership?.role ?? "member",
          accentColor: org.accentColor ?? null,
          accentName: org.accentName ?? null,
          customAccentColor: org.customAccentColor ?? null,
          customAccentName: org.customAccentName ?? null,
        };
      })
    );
    return orgs.filter(Boolean);
  },
});

export const updateApprovalSettings = mutation({
  args: {
    approvalThreshold: v.optional(v.number()),
    approvalTimeoutDays: v.optional(v.number()),
    requireApproval: v.optional(v.boolean()),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    const now = Date.now();
    const patch: Partial<Doc<"orgs">> = { updatedAt: now };
    if (args.approvalThreshold !== undefined) patch.approvalThreshold = args.approvalThreshold;
    if (args.approvalTimeoutDays !== undefined) patch.approvalTimeoutDays = args.approvalTimeoutDays;
    if (args.requireApproval !== undefined) patch.requireApproval = args.requireApproval;
    await ctx.db.patch(org._id, patch);
    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "updateApprovalSettings",
      resource: "org",
      metadata: {
        ...(args.requireApproval !== undefined ? { requireApproval: args.requireApproval } : {}),
        ...(args.approvalThreshold !== undefined ? { approvalThreshold: args.approvalThreshold } : {}),
        ...(args.approvalTimeoutDays !== undefined ? { approvalTimeoutDays: args.approvalTimeoutDays } : {}),
      },
      createdAt: now,
    });
    if (args.requireApproval === false) {
      const pendingExpenses = await ctx.db
        .query("expenses")
        .withIndex("by_org_status_date", (q) => q.eq("orgId", orgId).eq("status", "pending"))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .collect();
      for (const exp of pendingExpenses) {
        await ctx.db.patch(exp._id, {
          status: "approved" as const,
          approvedBy: userId,
          approvedAt: now,
          autoApproved: true,
        });
      }
    }
    return { success: true };
  },
});

export const updateBudgetPeriod = mutation({
  args: {
    budgetPeriodType: v.optional(v.union(
      v.literal("calendar_month"),
      v.literal("rolling_30"),
      v.literal("infinite"),
    )),
    budgetPeriodStartDay: v.optional(v.number()),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await assertOrgAdminAccess(ctx, orgId, userId);
    let org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    if (!org) throw new Error("Group not found");
    if (args.budgetPeriodStartDay !== undefined) {
      if (!Number.isInteger(args.budgetPeriodStartDay) || args.budgetPeriodStartDay < 1 || args.budgetPeriodStartDay > 28) {
        throw new Error("Budget period start day must be an integer between 1 and 28");
      }
    }
    const now = Date.now();
    const patch: Partial<Doc<"orgs">> = { updatedAt: now };
    if (args.budgetPeriodType !== undefined) patch.budgetPeriodType = args.budgetPeriodType;
    if (args.budgetPeriodStartDay !== undefined) patch.budgetPeriodStartDay = args.budgetPeriodStartDay;
    await ctx.db.patch(org._id, patch);
    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "updateBudgetPeriod",
      resource: "org",
      metadata: {
        ...(args.budgetPeriodType !== undefined ? { budgetPeriodType: args.budgetPeriodType } : {}),
        ...(args.budgetPeriodStartDay !== undefined ? { budgetPeriodStartDay: args.budgetPeriodStartDay } : {}),
      },
      createdAt: now,
    });
    return { success: true };
  },
});

export const listOrgsWithTimeout = internalQuery({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("orgs")
      .filter((q) => q.neq(q.field("approvalTimeoutDays"), undefined))
      .collect();
  },
});

export const getMembership = internalQuery({
  args: { orgId: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) =>
        q.eq("orgId", args.orgId).eq("userId", args.userId),
      )
      .first();
  },
});

export const insertInvite = internalMutation({
  args: {
    token: v.string(),
    email: v.string(),
    orgId: v.string(),
    orgName: v.string(),
    role: v.union(v.literal("admin"), v.literal("member"), v.literal("viewer")),
    createdBy: v.string(),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.insert("invites", {
      token: args.token,
      email: args.email,
      orgId: args.orgId,
      orgName: args.orgName,
      role: args.role,
      createdBy: args.createdBy,
      expiresAt: args.expiresAt,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.insert("inviteManagement", {
      orgId: args.orgId,
      invitedBy: args.createdBy,
      invitedEmail: args.email,
      token: args.token,
      status: "sent",
      expiresAt: args.expiresAt,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const getInviteByToken = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("invites")
      .withIndex("by_token", (q) => q.eq("token", args.token))
      .first();
  },
});

function hasControlCharacters(value: string): boolean {
  for (let index = 0; index < value.length; index++) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function normalizeInviteOrgName(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 100) {
    throw new Error("Group name must be 1-100 characters");
  }
  if (hasControlCharacters(trimmed)) {
    throw new Error("Group name contains invalid characters");
  }
  return trimmed;
}

export const getOrgBySlugInternal = internalQuery({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    return ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", args.orgId))
      .first();
  },
});

export const consumeInviteRateLimit = internalMutation({
  args: { orgId: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    await checkSensitiveOpRateLimit(ctx, args.orgId, args.userId);
  },
});

export const findMemberByEmail = internalQuery({
  args: { email: v.string(), orgId: v.string() },
  handler: async (ctx, args) => {
    const normalized = args.email.trim().toLowerCase();
    if (!normalized || !args.orgId) return null;

    const betterAuthUser = await findBetterAuthUserByEmail(ctx, normalized);
    if (betterAuthUser) {
      const membership = await ctx.db
        .query("memberships")
        .withIndex("by_org_user", (q) =>
          q.eq("orgId", args.orgId).eq("userId", betterAuthUser._id),
        )
        .first();
      if (membership && membership.deletedAt === undefined && membership.status === "active") {
        return betterAuthUser._id;
      }
      return null;
    }

    const legacyUser = await findLegacyAuthUserByEmail(ctx, normalized);
    if (!legacyUser) return null;
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) =>
        q.eq("orgId", args.orgId).eq("userId", legacyUser._id),
      )
      .first();
    if (!membership || membership.deletedAt !== undefined || membership.status !== "active") {
      return null;
    }
    return legacyUser._id as string;
  },
});

export const acceptInviteDb = internalMutation({
  args: {
    inviteId: v.id("invites"),
    userId: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const invite = await ctx.db.get(args.inviteId);
    if (!invite) {
      throw new Error("Invalid invite token");
    }
    if (invite.inviteeUserId) {
      throw new Error("Invite already consumed");
    }
    if (invite.expiresAt < now) {
      throw new Error("Invite has expired");
    }

    const managedInvite = await ctx.db
      .query("inviteManagement")
      .withIndex("by_token", (q) => q.eq("token", invite.token))
      .first();
    if (managedInvite?.status === "cancelled") {
      throw new Error("Invite has been cancelled");
    }

    const betterAuthUser = await getBetterAuthUserById(ctx, args.userId);
    const legacyUser = betterAuthUser ? null : await getAuthUserById(ctx, args.userId);
    const email = betterAuthUser?.email ?? legacyUser?.email ?? null;
    const emailVerified =
      betterAuthUser?.emailVerified === true || legacyUser?.emailVerified === true;
    if (!email) {
      throw new Error("Unable to verify the invited account");
    }
    if (!emailVerified) {
      throw new Error("Please verify your email address before accepting this invite");
    }
    await assertNotAppAdminAccount(ctx, args.userId);
    if (email.trim().toLowerCase() !== invite.email.trim().toLowerCase()) {
      if (managedInvite) {
        await ctx.db.patch(managedInvite._id, {
          attemptedEmail: email,
          attemptedAt: now,
          updatedAt: now,
        });
      }
      if (ctx.scheduler && managedInvite) {
        await ctx.scheduler.runAfter(0, internal.functions.adminNotifications.sendAdminAlert, {
          type: "inviteMismatch",
          subject: "Suspicious invite acceptance attempt",
          summary: `${email} tried to accept an invite sent to ${invite.email}`,
        });
      }
      throw new Error("Invite was sent to a different email address");
    }

    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) =>
        q.eq("orgId", invite.orgId).eq("userId", args.userId),
      )
      .first();

    let membershipId: string;
    if (existing) {
      if (existing.status === "active" && existing.deletedAt === undefined) {
        await ctx.db.patch(invite._id, {
          inviteeUserId: args.userId,
          acceptedAt: now,
          updatedAt: now,
        });
        return { membershipId: existing._id as string };
      }
      await ctx.db.patch(existing._id, {
        role: invite.role,
        status: "active",
        subscriptionRole: "free",
        invitedBy: invite.createdBy,
        deletedAt: undefined,
        joinedAt: now,
        updatedAt: now,
      });
      membershipId = existing._id as string;
    } else {
      membershipId = await ctx.db.insert("memberships", {
        orgId: invite.orgId,
        userId: args.userId,
        role: invite.role,
        status: "active",
        subscriptionRole: "free",
        invitedBy: invite.createdBy,
        joinedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.patch(invite._id, {
      inviteeUserId: args.userId,
      acceptedAt: now,
      updatedAt: now,
    });

    if (managedInvite) {
      await ctx.db.patch(managedInvite._id, {
        status: "accepted",
        updatedAt: now,
      });
    }

    return { membershipId };
  },
});

export const invite = action({
  args: {
    email: v.string(),
    orgId: v.string(),
    orgName: v.optional(v.string()),
    role: v.optional(
      v.union(v.literal("admin"), v.literal("member"), v.literal("viewer")),
    ),
  },
  handler: async (ctx, args): Promise<{ token: string }> => {
    const { userId, orgId: callerOrgId } = await requireAuthenticatedOrg(ctx);

    if (args.orgId !== callerOrgId) {
      throw new Error("Org ID mismatch");
    }

    const normalizedEmail = args.email?.trim().toLowerCase() ?? "";
    if (!normalizedEmail || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail)) {
      throw new Error("Invalid email address");
    }

    const callerMembership = (await ctx.runQuery(
      internal.functions.orgs.getMembership,
      { orgId: callerOrgId, userId },
    )) as { role: string; status?: string; deletedAt?: number } | null;

    if (
      !callerMembership ||
      (callerMembership.status !== undefined && callerMembership.status !== "active") ||
      callerMembership.deletedAt !== undefined
    ) {
      throw new Error("You are not an active member of this organization");
    }

    if (!checkPermission(callerMembership.role, "invite:create")) {
      throw new Error("Insufficient permissions to invite users");
    }

    await ctx.runMutation(internal.functions.orgs.consumeInviteRateLimit, {
      orgId: callerOrgId,
      userId,
    });

    const existingMemberId = await ctx.runQuery(
      internal.functions.orgs.findMemberByEmail,
      { email: normalizedEmail, orgId: callerOrgId },
    );
    if (existingMemberId) {
      throw new Error("This email is already associated with this group");
    }

    const storedOrg = (await ctx.runQuery(
      internal.functions.orgs.getOrgBySlugInternal,
      { orgId: callerOrgId },
    )) as { name?: string } | null;
    const providedOrgName = normalizeInviteOrgName(args.orgName);
    const storedOrgName = typeof storedOrg?.name === "string"
      ? normalizeInviteOrgName(storedOrg.name)
      : undefined;
    const fallbackName = (
      normalizedEmail.split("@")[0] || normalizedEmail
    ).slice(0, 100);
    const orgName = storedOrgName || providedOrgName || fallbackName;

    const token = crypto.randomUUID();
    const now = Date.now();
    const role = args.role ?? "member";

    await ctx.runMutation(internal.functions.orgs.insertInvite, {
      token,
      email: normalizedEmail,
      orgId: args.orgId,
      orgName,
      role,
      createdBy: userId,
      expiresAt: now + INVITE_TOKEN_TTL_MS,
    });

    const inviterName = displayNameForUserId(userId);

    const html = renderInviteEmail(normalizedEmail, inviterName, orgName, token);
    await ctx.runAction(internal.functions.email.send, {
      to: [normalizedEmail],
      subject: "You're invited to join TallyDuo",
      html,
      orgId: args.orgId,
    });

    await ctx.runMutation(internal.functions.notifications.createInternal, {
      orgId: args.orgId,
      userId,
      type: "invite_sent",
      title: "Invitation sent",
      body: "You sent an invitation to join your group",
      data: { inviteToken: token },
    });

    return { token };
  },
});

export const acceptInvite = action({
  args: {
    token: v.string(),
  },
  handler: async (ctx, args): Promise<{ orgId: string; orgName: string; role: string; membershipId: string }> => {
    const { userId } = await requireAuthenticatedUser(ctx);

    const invite = (await ctx.runQuery(
      internal.functions.orgs.getInviteByToken,
      { token: args.token },
    )) as { _id: Id<"invites">; orgId: string; orgName: string; role: string; email: string; createdBy: string; expiresAt: number; inviteeUserId?: string | null } | null;

    if (!invite) {
      throw new Error("Invalid invite token");
    }

    if (invite.expiresAt < Date.now()) {
      throw new Error("Invite has expired");
    }

    if (invite.inviteeUserId) {
      throw new Error("Invite already consumed");
    }

    const accepted = (await ctx.runMutation(internal.functions.orgs.acceptInviteDb, {
      inviteId: invite._id,
      userId,
    })) as { membershipId: string } | null | undefined;

    return {
      orgId: invite.orgId,
      orgName: invite.orgName,
      role: invite.role ?? "member",
      membershipId: accepted?.membershipId ?? "",
    };
  },
});

export const listPendingInvites = query({
  args: {},
  handler: async (ctx) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) =>
        q.eq("orgId", orgId).eq("userId", userId),
      )
      .first();
    if (!membership || !checkPermission(membership.role, "invite:create")) {
      throw new Error("Insufficient permissions to view pending invites");
    }
    const invites = await ctx.db
      .query("invites")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) =>
        q.and(
          q.eq(q.field("inviteeUserId"), undefined),
          q.gt(q.field("expiresAt"), Date.now()),
        ),
      )
      .order("desc")
      .collect();
    return invites.map((invite) => ({
      _id: invite._id,
      email: invite.email,
      role: invite.role,
      orgName: invite.orgName,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
    }));
  },
});

// D26: Usage limits per org/month (free-member caps)
export const getUsageLimits = internalQuery({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const month = new Date().toISOString().slice(0, 7); // YYYY-MM
    const limits = await ctx.db
      .query("usageLimits")
      .withIndex("by_org_month", (q) => q.eq("orgId", args.orgId).eq("month", month))
      .first();

    if (!limits) {
      return {
        month,
        expenseCount: 0,
        ocrCount: 0,
        expenseCap: Number(process.env.FREE_EXPENSE_LIMIT_MONTHLY) || 20,
        ocrCap: Number(process.env.FREE_OCR_LIMIT_MONTHLY) || 10,
        isExpenseAtLimit: false,
        isOcrAtLimit: false,
        isExpenseAt80Percent: false,
        isOcrAt80Percent: false,
      };
    }

    return {
      month,
      expenseCount: limits.expenseCount,
      ocrCount: limits.ocrCount,
      expenseCap: limits.expenseCap,
      ocrCap: limits.ocrCap,
      isExpenseAtLimit: limits.expenseCount >= limits.expenseCap,
      isOcrAtLimit: limits.ocrCount >= limits.ocrCap,
      isExpenseAt80Percent: limits.expenseCount >= Math.ceil(limits.expenseCap * 0.8),
      isOcrAt80Percent: limits.ocrCount >= Math.ceil(limits.ocrCap * 0.8),
    };
  },
});

export const incrementExpenseCount = internalMutation({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const month = new Date().toISOString().slice(0, 7);
    const now = Date.now();

    const existing = await ctx.db
      .query("usageLimits")
      .withIndex("by_org_month", (q) => q.eq("orgId", args.orgId).eq("month", month))
      .first();

    const cap = Number(process.env.FREE_EXPENSE_LIMIT_MONTHLY) || 20;
    let count: number;
    if (existing) {
      count = (existing.expenseCount ?? 0) + 1;
      await ctx.db.patch(existing._id, { expenseCount: count, updatedAt: now });
    } else {
      count = 1;
      await ctx.db.insert("usageLimits", {
        orgId: args.orgId,
        month,
        expenseCount: 1,
        ocrCount: 0,
        expenseCap: cap,
        ocrCap: Number(process.env.FREE_OCR_LIMIT_MONTHLY) || 10,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { count, isAtLimit: count >= cap, isOverLimit: count > cap };
  },
});

export const incrementOcrCount = internalMutation({
  args: { orgId: v.string() },
  handler: async (ctx, args) => {
    const month = new Date().toISOString().slice(0, 7);
    const now = Date.now();

    const existing = await ctx.db
      .query("usageLimits")
      .withIndex("by_org_month", (q) => q.eq("orgId", args.orgId).eq("month", month))
      .first();

    const cap = Number(process.env.FREE_OCR_LIMIT_MONTHLY) || 10;
    let count: number;
    if (existing) {
      count = (existing.ocrCount ?? 0) + 1;
      await ctx.db.patch(existing._id, { ocrCount: count, updatedAt: now });
    } else {
      count = 1;
      await ctx.db.insert("usageLimits", {
        orgId: args.orgId,
        month,
        expenseCount: 0,
        ocrCount: 1,
        expenseCap: Number(process.env.FREE_EXPENSE_LIMIT_MONTHLY) || 20,
        ocrCap: cap,
        createdAt: now,
        updatedAt: now,
      });
    }

    return { count, isAtLimit: count >= cap, isOverLimit: count > cap };
  },
});

// D26: Reset limits at month boundary handled by caller/checker; public wrapper
export const resetUsageLimits = internalMutation({
  args: { orgId: v.string(), month: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("usageLimits")
      .withIndex("by_org_month", (q) => q.eq("orgId", args.orgId).eq("month", args.month))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, { expenseCount: 0, ocrCount: 0, updatedAt: Date.now() });
    }
    return { success: true };
  },
});

export const setSubscriptionRole = internalMutation({
  args: { orgId: v.string(), userId: v.string(), role: v.union(v.literal("free"), v.literal("paying"), v.literal("admin")) },
  handler: async (ctx, args) => {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", args.userId))
      .first();

    if (!membership) throw new Error("Membership not found");

    await ctx.db.patch(membership._id, { subscriptionRole: args.role, updatedAt: Date.now() });
    return { success: true };
  },
});

export const getSubscriptionRole = internalQuery({
  args: { orgId: v.string(), userId: v.string() },
  handler: async (ctx, args) => {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", args.userId))
      .first();

    return { subscriptionRole: membership?.subscriptionRole ?? "free" };
  },
});

// D26: Role gate for Convex functions - check caller's subscription role
export const assertFeatureGate = internalQuery({
  args: { orgId: v.string(), userId: v.string(), requiredRole: v.union(v.literal("free"), v.literal("paying"), v.literal("admin")) },
  handler: async (ctx, args) => {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", args.userId))
      .first();

    const role = membership?.subscriptionRole ?? "free";
    const rank = { free: 0, paying: 1, admin: 2 }[args.requiredRole];
    const callerRank = { free: 0, paying: 1, admin: 2 }[role];

    if (callerRank < rank) {
      throw new Error(`Feature requires '${args.requiredRole}' role; current role: '${role}'`);
    }

    return { allowed: true, callerRole: role };
  },
});

// D26: Public wrappers for the client-side feature-gate composable (auth-scoped, org-resolved from caller).
export const getMySubscriptionRole = query({
  args: {},
  handler: async (ctx): Promise<{ subscriptionRole: string }> => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.runQuery(internal.functions.orgs.getSubscriptionRole, { orgId, userId });
  },
});

export const getMyUsageLimits = query({
  args: {},
  handler: async (ctx): Promise<{
    month: string;
    expenseCount: number;
    ocrCount: number;
    expenseCap: number;
    ocrCap: number;
    isExpenseAtLimit: boolean;
    isOcrAtLimit: boolean;
    isExpenseAt80Percent?: boolean;
    isOcrAt80Percent?: boolean;
  }> => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.runQuery(internal.functions.orgs.getUsageLimits, { orgId });
  },
});

export const incrementMyExpenseCount = mutation({
  args: {},
  handler: async (ctx): Promise<{ count: number; isAtLimit: boolean; isOverLimit: boolean }> => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.runMutation(internal.functions.orgs.incrementExpenseCount, { orgId });
  },
});

export const incrementMyOcrCount = mutation({
  args: {},
  handler: async (ctx): Promise<{ count: number; isAtLimit: boolean; isOverLimit: boolean }> => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.runMutation(internal.functions.orgs.incrementOcrCount, { orgId });
  },
});

// D28: Transfer group ownership to another user (paid subscriber driven)
export const transferOwnership = mutation({
  args: {
    orgId: v.string(),
    targetUserId: v.string(),
    transferType: v.union(v.literal("full"), v.literal("member-only")),
  },
  handler: async (ctx, args): Promise<{ success: boolean; transferType: string; targetUserId: string }> => {
    const { userId, orgId: callerOrgId } = await requireAuthenticatedOrg(ctx);
    if (args.orgId !== callerOrgId) {
      throw new Error("Org ID mismatch");
    }
    const targetUserId = args.targetUserId.trim();
    if (!targetUserId) {
      throw new Error("Target user is required");
    }
    if (targetUserId === userId) {
      throw new Error("Cannot transfer ownership to yourself");
    }

    const callerMembership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", userId))
      .first();

    if (!callerMembership || callerMembership.status !== "active" || callerMembership.deletedAt !== undefined) {
      throw new Error("Your membership is not active");
    }

    if (callerMembership.role !== ROLES.ADMIN) {
      throw new Error("Only admins can transfer ownership");
    }

    const ranks: Record<string, number> = { free: 0, paying: 1, admin: 2 };
    const callerRank = ranks[callerMembership.subscriptionRole ?? "free"] ?? 0;
    if (callerRank < (ranks.paying ?? 1)) {
      throw new Error("Only paying subscribers can transfer ownership");
    }

    const targetMembership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", targetUserId))
      .first();

    if (!targetMembership || targetMembership.status !== "active") {
      throw new Error(`Target user '${targetUserId}' is not an active member of group '${args.orgId}'`);
    }

    // SEC-017: rate limit sensitive operations (5/hour per user/org)
    await checkSensitiveOpRateLimit(ctx, args.orgId, userId);

    const now = Date.now();
    if (args.transferType === "full") {
      if (targetMembership) {
        await ctx.db.patch(targetMembership._id, {
          role: ROLES.ADMIN,
          status: "active",
          subscriptionRole: "paying",
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("memberships", {
          orgId: args.orgId,
          userId: targetUserId,
          role: ROLES.ADMIN,
          status: "active",
          subscriptionRole: "paying",
          invitedBy: userId,
          createdAt: now,
          updatedAt: now,
        });
      }
      await ctx.db.patch(callerMembership._id, {
        role: ROLES.MEMBER,
        subscriptionRole: "free",
        updatedAt: now,
      });
    } else {
      // For member-only transfer, downgrade caller from paying → free to avoid entitlement inflation
      await ctx.db.patch(callerMembership._id, {
        subscriptionRole: "free",
        updatedAt: now,
      });

      if (targetMembership) {
        await ctx.db.patch(targetMembership._id, {
          subscriptionRole: "paying",
          updatedAt: now,
        });
      } else {
        await ctx.db.insert("memberships", {
          orgId: args.orgId,
          userId: targetUserId,
          role: ROLES.MEMBER,
          status: "active",
          subscriptionRole: "paying",
          invitedBy: userId,
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await ctx.db.insert("auditLogs", {
      orgId: args.orgId,
      userId,
      action: "transferOwnership",
      resource: "membership",
      resourceId: targetMembership?._id ?? targetUserId,
      metadata: { transferType: args.transferType, targetUserId, previousCallerRole: callerMembership.role },
      createdAt: now,
    });

    return { success: true, transferType: args.transferType, targetUserId };
  },
});

// D28: Account deletion with GDPR export-before-purge (soft delete via deletedAt, 90-day retention)
export const deleteAccount = mutation({
  args: {
    orgId: v.string(),
  },
  handler: async (ctx, args): Promise<{ success: boolean; export: Record<string, unknown> }> => {
    const { userId, orgId: callerOrgId } = await requireAuthenticatedOrg(ctx);
    if (args.orgId !== callerOrgId) {
      throw new Error("Org ID mismatch");
    }

    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", args.orgId).eq("userId", userId))
      .first();

    if (!membership || membership.status !== "active" || membership.deletedAt !== undefined) {
      throw new Error("Your membership is not active");
    }

    // SEC-017: rate limit sensitive operations (5/hour per user/org)
    await checkSensitiveOpRateLimit(ctx, args.orgId, userId);

    const now = Date.now();

    const ownedExpenses = await ctx.db
      .query("expenses")
      .withIndex("by_org_enteredBy", (q) => q.eq("orgId", args.orgId).eq("enteredBy", userId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const ownedSettlementsFrom = await ctx.db
      .query("settlements")
      .withIndex("by_org_fromUser", (q) => q.eq("orgId", args.orgId).eq("fromUser", userId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    const ownedSettlementsTo = await ctx.db
      .query("settlements")
      .withIndex("by_org_toUser", (q) => q.eq("orgId", args.orgId).eq("toUser", userId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    const ownedSettlements = [...ownedSettlementsFrom, ...ownedSettlementsTo];

    const exportPayload = {
      orgId: args.orgId,
      userId,
      generatedAt: now,
      retentionDays: RETENTION_DAYS,
      expenses: ownedExpenses.map((e) => ({
        id: e._id,
        amount: e.amount,
        date: e.date,
        category: e.category,
        paidBy: e.paidBy,
        share: e.share ?? null,
        status: e.status,
        notes: e.notes ?? null,
      })),
      settlements: ownedSettlements.map((s) => ({
        id: s._id,
        amount: s.amount,
        date: s.date,
        fromUser: s.fromUser,
        toUser: s.toUser,
      })),
    };

    for (const e of ownedExpenses) {
      await ctx.db.patch(e._id, { deletedAt: now });
    }
    for (const s of ownedSettlements) {
      await ctx.db.patch(s._id, { deletedAt: now });
    }
    await ctx.db.patch(membership._id, { deletedAt: now, status: "suspended", updatedAt: now });

    await ctx.db.insert("auditLogs", {
      orgId: args.orgId,
      userId,
      action: "deleteAccount",
      resource: "membership",
      resourceId: membership._id,
      metadata: { exportedExpenseCount: ownedExpenses.length, exportedSettlementCount: ownedSettlements.length },
      createdAt: now,
    });

    return { success: true, export: exportPayload };
  },
});
