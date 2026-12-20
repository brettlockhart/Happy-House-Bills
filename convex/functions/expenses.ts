import { internalMutation, internalAction, internalQuery, mutation, query } from "../_generated/server";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { v } from "convex/values";
import { internal } from "../_generated/api";
import { requireAuthenticatedOrg, requireAuthenticatedOrgFor } from "../auth";
import { assertOrgWriteAccess } from "./permissions";
import { runDuplicateCheck } from "./duplicateDetection";
import { assertReceiptUploadsOwned } from "./receiptUpgrades";
import { sendEmail, renderExpenseNotificationEmail, renderExpenseApprovedEmail, renderExpenseRejectedEmail, checkSensitiveOpRateLimit } from "./email";
import { clerkRequest } from "./clerk";
import type { Doc, Id } from "../_generated/dataModel";

type ExpenseDoc = Doc<"expenses"> & { _id: Id<"expenses"> };

export async function assertShareMembers(
  ctx: MutationCtx | QueryCtx,
  orgId: string,
  shares: Array<{ userId: string; percent: number }>,
): Promise<void> {
  const seen = new Set<string>();
  for (const entry of shares) {
    if (seen.has(entry.userId)) {
      throw new Error(`Shares must not contain duplicate userIds: ${entry.userId}`);
    }
    seen.add(entry.userId);
    const membership = await ctx.db.query("memberships")
      .withIndex("by_org_user", (q) => q.eq("orgId", orgId).eq("userId", entry.userId))
      .first();
    if (!membership || membership.status !== "active" || membership.deletedAt !== undefined) {
      throw new Error(`Share user '${entry.userId}' is not an active member of organisation '${orgId}'`);
    }
  }
}

export const create = mutation({
  args: {
    amount: v.number(),
    date: v.string(),
    category: v.string(),
    categoryId: v.optional(v.id("categories")),
    paidBy: v.string(),
    notes: v.optional(v.string()),
    share: v.optional(v.number()),
    shares: v.optional(v.array(v.object({
      userId: v.string(),
      percent: v.number(),
    }))),
    receiptImageId: v.optional(v.id("_storage")),
    receiptImageIds: v.optional(v.array(v.id("_storage"))),
    receiptPHash: v.optional(v.string()),
    receiptFingerprint: v.optional(v.string()),
    store: v.optional(v.string()),
    ocrSource: v.optional(v.string()),
    ocrConfidence: v.optional(v.number()),
    ocrRawText: v.optional(v.string()),
    ocrNeedsReview: v.optional(v.boolean()),
    clientRequestId: v.optional(v.string()),
    taxTotal: v.optional(v.number()),
    taxInclusive: v.optional(v.boolean()),
    taxRate: v.optional(v.number()),
    subtotal: v.optional(v.number()),
    currency: v.optional(v.string()),
    lineItems: v.optional(v.array(v.object({
      description: v.string(),
      quantity: v.optional(v.number()),
      unitPrice: v.optional(v.number()),
      totalPrice: v.optional(v.number()),
      categoryHint: v.optional(v.string()),
      isPersonal: v.optional(v.boolean()),
    }))),
    isPersonal: v.optional(v.boolean()),
    tagId: v.optional(v.id("householdTags")),
    // --- Provenance fields ---
    entryMethod: v.optional(v.union(
      v.literal("ocr"),
      v.literal("manual"),
      v.literal("import"),
    )),
    userVerified: v.optional(v.boolean()),
    userEdited: v.optional(v.boolean()),
    importSource: v.optional(v.string()),
    importedAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);

    const now = Date.now();

    if (userId !== args.paidBy) {
      throw new Error("Expense paidBy must match authenticated user");
    }

    if (!Number.isFinite(args.amount) || args.amount <= 0 || args.amount > 1_000_000) {
      throw new Error("Amount must be a positive number up to 1,000,000");
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || Number.isNaN(Date.parse(args.date))) {
      throw new Error("Date must be a valid YYYY-MM-DD value");
    }
    if ((args.notes?.length ?? 0) > 2000 || (args.store?.length ?? 0) > 200) {
      throw new Error("Notes or store name is too long");
    }
    if (args.shares) {
      if (args.shares.length === 0) {
        throw new Error("Shares array must contain at least one entry");
      }
      let sum = 0;
      const seen = new Set<string>();
      for (const entry of args.shares) {
        if (!entry.userId || entry.userId.length === 0 || entry.userId.length > 64) {
          throw new Error("Each share entry must have a non-empty userId");
        }
        if (seen.has(entry.userId)) {
          throw new Error("Shares must not contain duplicate userIds");
        }
        seen.add(entry.userId);
        if (!Number.isFinite(entry.percent) || entry.percent < 0 || entry.percent > 100) {
          throw new Error("Each share percent must be a finite number between 0 and 100");
        }
        sum += entry.percent;
      }
      if (Math.abs(sum - 100) > 0.01) {
        throw new Error("Shares must sum to 100%; current sum: " + Math.round(sum));
      }
      await assertShareMembers(ctx, orgId, args.shares);
    }
    if (args.share !== undefined) {
      if (!Number.isInteger(args.share) || args.share < 0 || args.share > 100) {
        throw new Error("Share must be an integer between 0 and 100");
      }
    }
    if (args.ocrRawText && args.ocrRawText.length > 20000) {
      throw new Error("OCR text exceeds the 20,000 character limit");
    }
    if (args.ocrConfidence !== undefined && (args.ocrConfidence < 0 || args.ocrConfidence > 100)) {
      throw new Error("OCR confidence must be between 0 and 100");
    }
    if (args.ocrSource && !["openrouter", "document-ai", "manual"].includes(args.ocrSource)) {
      throw new Error("Invalid OCR source");
    }
    if (args.lineItems) {
      if (args.lineItems.length > 200) throw new Error("Too many line items (maximum 200)");
      for (const item of args.lineItems) {
        if (!item.description.trim() || item.description.length > 200) {
          throw new Error("Line item descriptions must be 1-200 characters");
        }
        for (const value of [item.quantity, item.unitPrice, item.totalPrice]) {
          if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1_000_000)) {
            throw new Error("Line item values must be finite numbers between 0 and 1,000,000");
          }
        }
      }
    }

    if (args.clientRequestId) {
      const existing = await ctx.db
        .query("expenses")
        .withIndex("by_org_clientRequest", (q) =>
          q.eq("orgId", orgId).eq("clientRequestId", args.clientRequestId!),
        )
        .first();
      if (existing) {
        return { id: existing._id, isDuplicate: false, duplicateMatches: [] };
      }
    }

    if (args.categoryId) {
      const cat = await ctx.db.get(args.categoryId);
      if (!cat || cat.orgId !== orgId) {
        throw new Error("Category not found in this organization");
      }
    }

    const storageIds = args.receiptImageIds ?? (args.receiptImageId ? [args.receiptImageId] : []);
    await assertReceiptUploadsOwned(ctx, storageIds, orgId);

    // Check approval threshold — auto-approve if amount is below the threshold
    // or if the admin has disabled approval entirely (high-trust households)
    let autoStatus: "pending" | "approved" = "pending";
    let autoApprovedBy: string | undefined = undefined;
    let autoApprovedAt: number | undefined = undefined;
    if (ctx.db) {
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
      if (org?.requireApproval === false) {
        autoStatus = "approved";
        autoApprovedBy = userId;
        autoApprovedAt = now;
      } else if (org?.approvalThreshold && args.amount < org.approvalThreshold) {
        autoStatus = "approved";
        autoApprovedBy = userId;
        autoApprovedAt = now;
      }
    }

    const duplicateResult = await runDuplicateCheck(ctx, {
      orgId,
      receiptPHash: args.receiptPHash,
      receiptFingerprint: args.receiptFingerprint,
      amount: args.amount,
      date: args.date,
    });

    // Infer entry method if not explicitly provided
    const inferredEntryMethod: "ocr" | "manual" | "import" =
      args.importSource ? "import" : args.ocrSource ? "ocr" : "manual";

    const id = await ctx.db.insert("expenses", {
      orgId,
      amount: args.amount,
      date: args.date,
      category: args.category,
      categoryId: args.categoryId,
      paidBy: args.paidBy,
      notes: args.notes,
      share: args.share,
      shares: args.shares,
      status: autoStatus,
      enteredBy: userId,
      approvedBy: autoApprovedBy,
      approvedAt: autoApprovedAt,
      rejectReason: undefined,
      receiptImageId: args.receiptImageId ?? args.receiptImageIds?.[0],
      receiptImageIds: args.receiptImageIds ?? (args.receiptImageId ? [args.receiptImageId] : undefined),
      receiptPHash: args.receiptPHash,
      receiptFingerprint: args.receiptFingerprint,
      store: args.store,
      ocrSource: args.ocrSource,
      ocrConfidence: args.ocrConfidence,
      ocrRawText: args.ocrRawText,
      ocrNeedsReview: args.ocrNeedsReview,
      clientRequestId: args.clientRequestId,
      taxTotal: args.taxTotal,
      taxInclusive: args.taxInclusive,
      taxRate: args.taxRate,
      subtotal: args.subtotal,
      currency: args.currency,
      lineItems: args.lineItems,
      isPersonal: args.isPersonal,
      tagId: args.tagId,
      // Provenance fields
      entryMethod: args.entryMethod ?? inferredEntryMethod,
      userVerified: args.userVerified,
      userEdited: args.userEdited,
      autoApproved: autoStatus === "approved",
      importSource: args.importSource,
      importedAt: args.importedAt,
      updatedBy: undefined,
      createdAt: now,
      updatedAt: now,
      deletedAt: undefined,
    });

    if (autoStatus === "pending") {
      ctx.scheduler.runAfter(0, internal.functions.expenses.notifyExpensePending, {
        expenseId: id,
      });
    }

    return {
      id,
      isDuplicate: duplicateResult.isDuplicate,
      duplicateMatches: duplicateResult.matches,
    };
  },
});

// Soft-delete an expense (sets deletedAt). Only the creator can delete.
export const remove = mutation({
  args: {
    expenseId: v.id("expenses"),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await checkSensitiveOpRateLimit(ctx, orgId, userId);

    const expense = (await ctx.db.get(args.expenseId)) as ExpenseDoc | null;
    if (!expense) throw new Error("Expense not found");
    if (expense.orgId !== orgId) throw new Error("Access denied");
    if (expense.deletedAt !== undefined) throw new Error("Expense is already deleted");
    if (expense.enteredBy !== userId) {
      throw new Error("Only the expense creator can delete it");
    }

    await ctx.db.patch(args.expenseId, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
    });

    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "deleteExpense",
      resource: "expense",
      resourceId: args.expenseId,
      metadata: {},
      createdAt: Date.now(),
    });

    return { id: args.expenseId };
  },
});

// Edit an existing expense's details (amount, date, store, category, notes, line items, etc.)
export const update = mutation({
  args: {
    expenseId: v.id("expenses"),
    amount: v.optional(v.number()),
    date: v.optional(v.string()),
    category: v.optional(v.string()),
    categoryId: v.optional(v.id("categories")),
    notes: v.optional(v.string()),
    store: v.optional(v.string()),
    share: v.optional(v.number()),
    lineItems: v.optional(v.array(v.object({
      description: v.string(),
      quantity: v.optional(v.number()),
      unitPrice: v.optional(v.number()),
      totalPrice: v.optional(v.number()),
      categoryHint: v.optional(v.string()),
      isPersonal: v.optional(v.boolean()),
    }))),
    isPersonal: v.optional(v.boolean()),
    taxTotal: v.optional(v.number()),
    taxInclusive: v.optional(v.boolean()),
    taxRate: v.optional(v.number()),
    subtotal: v.optional(v.number()),
    currency: v.optional(v.string()),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    await checkSensitiveOpRateLimit(ctx, orgId, userId);

    const expense = (await ctx.db.get(args.expenseId)) as ExpenseDoc | null;
    if (!expense) throw new Error("Expense not found");
    if (expense.orgId !== orgId) throw new Error("Access denied");
    if (expense.deletedAt !== undefined) throw new Error("Expense is deleted");

    // Only the creator can edit; rejected expenses can't be edited
    if (expense.enteredBy !== userId) {
      throw new Error("Only the expense creator can edit it");
    }
    if (expense.status === "rejected") {
      throw new Error("Rejected expenses cannot be edited");
    }

    if (args.amount !== undefined) {
      if (!Number.isFinite(args.amount) || args.amount <= 0 || args.amount > 1_000_000) {
        throw new Error("Amount must be a positive number up to 1,000,000");
      }
    }
    if (args.date !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(args.date) || Number.isNaN(Date.parse(args.date)))) {
      throw new Error("Date must be a valid YYYY-MM-DD value");
    }
    if ((args.notes?.length ?? 0) > 2000 || (args.store?.length ?? 0) > 200) {
      throw new Error("Notes or store name is too long");
    }
    if (args.category !== undefined && args.category.length > 100) {
      throw new Error("Category name is too long (max 100 characters)");
    }
    if (args.currency !== undefined && (args.currency.trim().length !== 3 || !/^[A-Z]{3}$/i.test(args.currency))) {
      throw new Error("Currency must be a 3-letter ISO 4217 code (e.g. USD, AUD)");
    }
    if (args.taxRate !== undefined && (!Number.isFinite(args.taxRate) || args.taxRate < 0 || args.taxRate > 100)) {
      throw new Error("Tax rate must be a finite number between 0 and 100");
    }
    for (const field of [args.taxTotal, args.subtotal]) {
      if (field !== undefined && (!Number.isFinite(field) || field < 0 || field > 1_000_000)) {
        throw new Error("Tax total and subtotal must be finite numbers between 0 and 1,000,000");
      }
    }
    if (args.share !== undefined && (!Number.isInteger(args.share) || args.share < 0 || args.share > 100)) {
      throw new Error("Share must be an integer between 0 and 100");
    }
    if (args.categoryId !== undefined) {
      const cat = await ctx.db.get(args.categoryId);
      if (!cat || cat.orgId !== orgId) {
        throw new Error("Category not found in this organization");
      }
    }
    if (args.lineItems) {
      if (args.lineItems.length > 200) throw new Error("Too many line items (maximum 200)");
      for (const item of args.lineItems) {
        if (!item.description.trim() || item.description.length > 200) {
          throw new Error("Line item descriptions must be 1-200 characters");
        }
        for (const value of [item.quantity, item.unitPrice, item.totalPrice]) {
          if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1_000_000)) {
            throw new Error("Line item values must be finite numbers between 0 and 1,000,000");
          }
        }
      }
    }

    const patch: Record<string, unknown> = {
      updatedAt: Date.now(),
      updatedBy: userId,
    };
    // Mark userEdited when the original entry was OCR and the user makes content changes
    if (expense.entryMethod === "ocr" && expense.userEdited !== true) {
      patch.userEdited = true;
    }
    if (args.amount !== undefined) patch.amount = args.amount;
    if (args.date !== undefined) patch.date = args.date;
    if (args.category !== undefined) patch.category = args.category;
    if (args.categoryId !== undefined) patch.categoryId = args.categoryId;
    if (args.notes !== undefined) patch.notes = args.notes;
    if (args.store !== undefined) patch.store = args.store;
    if (args.share !== undefined) patch.share = args.share;
    if (args.lineItems !== undefined) patch.lineItems = args.lineItems;
    if (args.isPersonal !== undefined) patch.isPersonal = args.isPersonal;
    if (args.taxTotal !== undefined) patch.taxTotal = args.taxTotal;
    if (args.taxInclusive !== undefined) patch.taxInclusive = args.taxInclusive;
    if (args.taxRate !== undefined) patch.taxRate = args.taxRate;
    if (args.subtotal !== undefined) patch.subtotal = args.subtotal;
    if (args.currency !== undefined) patch.currency = args.currency;

    await ctx.db.patch(args.expenseId, patch);

    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "updateExpense",
      resource: "expense",
      resourceId: args.expenseId,
      metadata: { fields: Object.keys(patch).filter((k) => k !== "updatedAt") },
      createdAt: Date.now(),
    });

    return { id: args.expenseId };
  },
});

// D29: Update expense shares (paying admin only). Shares must sum to 100%.
export const updateExpenseShare = mutation({
  args: {
    expenseId: v.id("expenses"),
    shares: v.array(v.object({
      userId: v.string(),
      percent: v.number(),
    })),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    // SEC-017: rate limit sensitive operations (5/hour per user/org)
    await checkSensitiveOpRateLimit(ctx, orgId, userId);

    // Paying admin required for share editing
    const gate = await ctx.runQuery(internal.functions.orgs.assertFeatureGate, {
      orgId,
      userId,
      requiredRole: "admin",
    });
    if (!gate.allowed) {
      throw new Error("Feature requires 'admin' role; access denied");
    }

    // Validate shares sum to 100%
    if (args.shares.length === 0) {
      throw new Error("Shares array must contain at least one entry");
    }
    let sum = 0;
    const seen = new Set<string>();
    for (const entry of args.shares) {
      if (!entry.userId || entry.userId.length === 0 || entry.userId.length > 64) {
        throw new Error("Each share entry must have a non-empty userId");
      }
      if (seen.has(entry.userId)) {
        throw new Error("Shares must not contain duplicate userIds");
      }
      seen.add(entry.userId);
      if (!Number.isFinite(entry.percent) || entry.percent < 0 || entry.percent > 100) {
        throw new Error("Each share percent must be a finite number between 0 and 100");
      }
      sum += entry.percent;
    }
    if (Math.abs(sum - 100) > 0.01) {
      throw new Error("Shares must sum to 100%; current sum: " + Math.round(sum));
    }
    await assertShareMembers(ctx, orgId, args.shares);

    const expense = (await ctx.db.get(args.expenseId)) as ExpenseDoc | null;
    if (!expense) throw new Error("Expense not found");
    if (expense.orgId !== orgId) throw new Error("Access denied");
    if (expense.deletedAt !== undefined) {
      throw new Error("Expense is deleted");
    }

    await ctx.db.patch(args.expenseId, {
      shares: args.shares,
      updatedAt: Date.now(),
    });

    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "updateExpenseShare",
      resource: "expense",
      resourceId: args.expenseId,
      metadata: { shares: args.shares },
      createdAt: Date.now(),
    });

    return { id: args.expenseId };
  },
});

export const approve = mutation({
  args: { expenseId: v.id("expenses") },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);

    const expense = (await ctx.db.get(args.expenseId)) as ExpenseDoc | null;
    if (!expense) throw new Error("Expense not found");
    if (expense.orgId !== orgId) throw new Error("Access denied");
    if (expense.status !== "pending") throw new Error("Expense is not pending");
    if (expense.enteredBy === userId) {
      throw new Error("Expense creator cannot approve their own expense");
    }

    await ctx.db.patch(args.expenseId, {
      status: "approved",
      approvedBy: userId,
      updatedAt: Date.now(),
    });

    // Schedule email notification to the expense creator
    const creatorEmailRes = (await clerkRequest(`/users/${expense.enteredBy}`)) as { data: { email_addresses: Array<{ email_address: string }> } } | null;
    const creatorEmail = creatorEmailRes?.data?.email_addresses?.[0]?.email_address;
    if (creatorEmail) {
      const approverRes = (await clerkRequest(`/users/${userId}`)) as { data: { first_name: string; last_name: string } } | null;
      const approverName = `${approverRes?.data?.first_name ?? ""} ${approverRes?.data?.last_name ?? ""}`.trim() || "Another member";
      const emailHtml = renderExpenseApprovedEmail(
        approverName,
        args.expenseId,
        expense.amount,
        expense.category ?? "expense",
      );
      await ctx.scheduler.runAfter(0, internal.functions.email.send, {
        to: [creatorEmail],
        subject: "Expense approved",
        html: emailHtml,
        orgId,
      });
    }

    return { id: args.expenseId };
  },
});

export const reject = mutation({
  args: {
    expenseId: v.id("expenses"),
    rejectReason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);

    const expense = (await ctx.db.get(args.expenseId)) as ExpenseDoc | null;
    if (!expense) throw new Error("Expense not found");
    if (expense.orgId !== orgId) throw new Error("Access denied");
    if (expense.status !== "pending") throw new Error("Expense is not pending");
    if (expense.enteredBy === userId) {
      throw new Error("Expense creator cannot reject their own expense");
    }

    await ctx.db.patch(args.expenseId, {
      status: "rejected",
      approvedBy: userId,
      rejectReason: args.rejectReason,
      updatedAt: Date.now(),
    });

    // Schedule email notification to the expense creator
    const creatorEmailRes = (await clerkRequest(`/users/${expense.enteredBy}`)) as { data: { email_addresses: Array<{ email_address: string }> } } | null;
    const creatorEmail = creatorEmailRes?.data?.email_addresses?.[0]?.email_address;
    if (creatorEmail) {
      const rejectorRes = (await clerkRequest(`/users/${userId}`)) as { data: { first_name: string; last_name: string } } | null;
      const rejectorName = `${rejectorRes?.data?.first_name ?? ""} ${rejectorRes?.data?.last_name ?? ""}`.trim() || "Another member";
      const emailHtml = renderExpenseRejectedEmail(
        rejectorName,
        args.expenseId,
        expense.amount,
        expense.category ?? "expense",
        args.rejectReason,
      );
      await ctx.scheduler.runAfter(0, internal.functions.email.send, {
        to: [creatorEmail],
        subject: "Expense rejected",
        html: emailHtml,
        orgId,
      });
    }

    return { id: args.expenseId };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const { orgId } = await requireAuthenticatedOrg(ctx);

    const expenses = await ctx.db
      .query("expenses")
      .withIndex("by_org_date", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .order("desc")
      .collect();

    const categories = await ctx.db
      .query("categories")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    const categoryMap = new Map<string, { name: string; color: string; icon?: string }>();
    for (const cat of categories) {
      categoryMap.set(cat._id as unknown as string, {
        name: cat.name,
        color: cat.color,
        icon: cat.icon,
      });
    }

    return expenses.map((exp) => {
      const catInfo = exp.categoryId ? categoryMap.get(exp.categoryId as unknown as string) : undefined;
      return {
        ...exp,
        categoryColor: catInfo?.color,
        categoryIcon: catInfo?.icon,
        category: catInfo?.name ?? exp.category,
      };
    });
  },
});

export const pending = query({
  args: {},
  handler: async (ctx) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    return ctx.db
      .query("expenses")
      .withIndex("by_org_date", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("status"), "pending"))
      .filter((q) => q.neq(q.field("enteredBy"), userId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .order("desc")
      .collect();
  },
});

export const getReceiptUrls = query({
  args: {
    expenseId: v.id("expenses"),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    const expense = await ctx.db.get(args.expenseId);
    if (!expense || expense.orgId !== orgId) {
      throw new Error("Expense not found");
    }
    const storageIds = expense.receiptImageIds?.length
      ? expense.receiptImageIds
      : expense.receiptImageId
        ? [expense.receiptImageId]
        : [];
    const urls = await Promise.all(
      storageIds.map((id) => ctx.storage.getUrl(id)),
    );
    return urls.filter((u): u is string => u !== null);
  },
});

export const balance = query({
  args: {},
  handler: async (ctx) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);

    const expenses = await ctx.db
      .query("expenses")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("status"), "approved"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    // Subtract settled settlements from the balance
    const settlements = await ctx.db
      .query("settlements")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("status"), "settled"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();

    let balance = 0;
    for (const exp of expenses) {
      // Determine current user's share percent for this expense
      let ownPercent: number;
      if (exp.shares && exp.shares.length > 0) {
        const entry = exp.shares.find((s) => s.userId === userId);
        ownPercent = entry?.percent ?? 0;
      } else if (exp.share !== undefined) {
        if (exp.paidBy === userId) {
          ownPercent = exp.share;
        } else {
          ownPercent = 100 - exp.share;
        }
      } else {
        ownPercent = exp.paidBy === userId ? 0 : 100;
      }

      if (exp.isPersonal) {
        // Personal expenses don't affect the shared balance
        continue;
      }

      if (exp.paidBy === userId) {
        balance -= exp.amount * ((100 - ownPercent) / 100);
      } else {
        balance += exp.amount * (ownPercent / 100);
      }
    }

    // Subtract settled payments: if I paid the other person, my balance decreases
    for (const sett of settlements) {
      if (sett.fromUser === userId) {
        // I paid them — reduces what I'm owed
        balance -= sett.amount;
      } else if (sett.toUser === userId) {
        // They paid me — increases what I owe
        balance += sett.amount;
      }
    }

    const otherUserExpense = expenses.find(
      (e: ExpenseDoc) => e.paidBy !== userId
    );

    return {
      balance: Math.round(balance * 100) / 100,
      owesWhom:
        balance > 0
          ? otherUserExpense?.paidBy || "partner"
          : balance < 0
          ? otherUserExpense?.paidBy || "partner"
          : "",
    };
  },
});

interface ClerkOrgMembership {
  user: {
    id: string;
    first_name: string;
    last_name: string;
    email_addresses: Array<{ email_address: string }>;
  };
}

export async function getUserDisplayName(userId: string): Promise<string> {
  try {
    const userRes = (await clerkRequest(`/users/${userId}`)) as { data: ClerkUser };
    const user = userRes.data;
    const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
    if (fullName) return fullName;
    return (
      user.email_addresses[0]?.email_address?.split("@")[0]?.replace("user_", "") ??
        "Partner"
    );
  } catch {
    return "Partner";
  }
}

interface ClerkUser {
  id: string;
  first_name: string;
  last_name: string;
  email_addresses: Array<{ email_address: string }>;
}

export const notifyExpensePending = internalMutation({
  args: {
    expenseId: v.id("expenses"),
  },
  handler: async (ctx, args) => {
    const expense = await ctx.db.get(args.expenseId);
    if (!expense || !expense.orgId) {
      throw new Error("Expense not found");
    }

    const org = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", expense.orgId))
      .first();

    if (org && org.emailSettings && org.emailSettings.expenseNotifications === false) {
      return { sent: false, reason: "User has opted out of expense notifications" };
    }

    const membershipsRes = (await clerkRequest(
      `/organizations/${expense.orgId}/memberships`,
    )) as { data: ClerkOrgMembership[] };
    void membershipsRes;

    void sendEmail;
    void renderExpenseNotificationEmail;
    void getUserDisplayName;

    return { sent: false, reason: "Notification delivery not wired to Convex action" };
  },
});

// --- Internal helpers for auto-approve ---

export const listPendingForAutoApprove = internalQuery({
  args: {
    orgId: v.string(),
    olderThanMs: v.number(),
    now: v.number(),
  },
  handler: async (ctx, args) => {
    const pending = await ctx.db
      .query("expenses")
      .withIndex("by_org_date", (q) => q.eq("orgId", args.orgId))
      .filter((q) => q.eq(q.field("status"), "pending"))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    const cutoff = args.now - args.olderThanMs;
    return pending.filter((e) => e.createdAt < cutoff);
  },
});

export const autoApproveExpense = internalMutation({
  args: {
    expenseId: v.id("expenses"),
    approvedBy: v.string(),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.expenseId, {
      status: "approved",
      approvedBy: args.approvedBy,
      approvedAt: Date.now(),
      autoApproved: true,
      updatedAt: Date.now(),
    });
  },
});

/**
 * Internal action: auto-approve pending expenses that have exceeded the
 * household's approval timeout. Called daily by the cron job.
 */
export const autoApprovePending = internalAction({
  args: {},
  handler: async (ctx): Promise<{ approved: number }> => {
    // Get all orgs that have approvalTimeoutDays set
    const orgs = await ctx.runQuery(internal.functions.orgs.listOrgsWithTimeout, {});
    let count = 0;
    const now = Date.now();

    for (const org of orgs) {
      if (!org.approvalTimeoutDays) continue;
      const cutoffMs = org.approvalTimeoutDays * 24 * 60 * 60 * 1000;

      // Find pending expenses for this org that are older than the timeout
      const pending = await ctx.runQuery(internal.functions.expenses.listPendingForAutoApprove, {
        orgId: org._id,
        olderThanMs: cutoffMs,
        now,
      });

      for (const expense of pending) {
        await ctx.runMutation(internal.functions.expenses.autoApproveExpense, {
          expenseId: expense._id,
          approvedBy: "system",
        });
        count++;
      }
    }

    return { approved: count };
  },
});

// --- Splitwise / generic CSV batch import (MIGRATION_IMPORT.md) ---
// Inserts expenses with provenance fields set (entryMethod "import", importSource, importedAt).

const MAX_IMPORT_ROWS = 1000;

export const batchImport = mutation({
  args: {
    expenses: v.array(v.object({
      amount: v.number(),
      date: v.string(),
      category: v.string(),
      notes: v.optional(v.string()),
      paidBy: v.string(),
      currency: v.optional(v.string()),
      splitPercent: v.optional(v.number()),
      importSource: v.optional(v.string()),
    })),
    importSource: v.string(),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx);
    await assertOrgWriteAccess(ctx, orgId, userId);

    if (args.expenses.length === 0) {
      throw new Error("No expenses to import");
    }
    if (args.expenses.length > MAX_IMPORT_ROWS) {
      throw new Error(`Too many expenses to import (maximum ${MAX_IMPORT_ROWS} per import)`);
    }

    const now = Date.now();
    let org: { approvalThreshold?: number } | null = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", orgId))
      .first();
    if (!org) {
      org = await ctx.db
        .query("orgs")
        .filter((q) => q.eq(q.field("createdBy"), userId))
        .first();
    }
    const approvalThreshold = org?.approvalThreshold;

    const insertedIds: Id<"expenses">[] = [];

    for (const item of args.expenses) {
      if (!Number.isFinite(item.amount) || item.amount <= 0 || item.amount > 1_000_000) {
        throw new Error(`Invalid amount in import row: ${item.amount}`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || Number.isNaN(Date.parse(item.date))) {
        throw new Error(`Invalid date in import row: ${item.date}`);
      }
      if ((item.notes?.length ?? 0) > 2000) {
        throw new Error("Notes exceeds 2000 character limit");
      }
      if (item.paidBy !== userId) {
        throw new Error("Imported expense paidBy must match authenticated user");
      }
      if (item.splitPercent !== undefined) {
        if (!Number.isFinite(item.splitPercent) || item.splitPercent < 0 || item.splitPercent > 100) {
          throw new Error(`Invalid splitPercent in import row: ${item.splitPercent}`);
        }
      }

      let autoStatus: "pending" | "approved" = "pending";
      if (approvalThreshold && item.amount < approvalThreshold) {
        autoStatus = "approved";
      }

      const id = await ctx.db.insert("expenses", {
        orgId,
        amount: item.amount,
        date: item.date,
        category: item.category,
        paidBy: item.paidBy,
        notes: item.notes,
        share: item.splitPercent,
        status: autoStatus,
        enteredBy: userId,
        approvedBy: autoStatus === "approved" ? userId : undefined,
        approvedAt: autoStatus === "approved" ? now : undefined,
        rejectReason: undefined,
        currency: item.currency,
        // Provenance fields
        entryMethod: "import",
        userVerified: false,
        userEdited: false,
        autoApproved: autoStatus === "approved",
        importSource: args.importSource,
        importedAt: now,
        updatedBy: undefined,
        createdAt: now,
        updatedAt: now,
        deletedAt: undefined,
      });
      insertedIds.push(id);
    }

    await ctx.db.insert("auditLogs", {
      orgId,
      userId,
      action: "batchImport",
      resource: "expenses",
      resourceId: undefined,
      metadata: { count: insertedIds.length, importSource: args.importSource },
      createdAt: now,
    });

    return {
      imported: insertedIds.length,
      ids: insertedIds,
    };
  },
});

export const downloadAllReceiptUrls = query({
  args: { orgId: v.string(), bypass: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const { orgId } = await requireAuthenticatedOrgFor(ctx, args.orgId, args.bypass);
    const uploads = await ctx.db
      .query("receiptUploads")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("deletingAt"), undefined))
      .collect();
    const storageIds = uploads.map((u) => u.storageId);
    const urls = await Promise.all(
      storageIds.map((id) => ctx.storage.getUrl(id)),
    );
    return urls.filter((u): u is string => u !== null);
  },
});

export const listReceipts = query({
  args: {},
  handler: async (ctx) => {
    const { orgId } = await requireAuthenticatedOrg(ctx);
    const expenses = await ctx.db
      .query("expenses")
      .withIndex("by_org_date", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .order("desc")
      .collect();
    const categories = await ctx.db
      .query("categories")
      .withIndex("by_org", (q) => q.eq("orgId", orgId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .collect();
    const categoryMap = new Map<string, { name: string; color: string; icon?: string }>();
    for (const cat of categories) {
      categoryMap.set(cat._id as unknown as string, {
        name: cat.name,
        color: cat.color,
        icon: cat.icon,
      });
    }

    const results = [];
    for (const exp of expenses) {
      const storageIds = exp.receiptImageIds?.length
        ? exp.receiptImageIds
        : exp.receiptImageId
          ? [exp.receiptImageId]
          : [];
      if (!storageIds.length) continue;
      const urls = await Promise.all(storageIds.map((id) => ctx.storage.getUrl(id)));
      const receipts = storageIds
        .map((id, index) => ({ storageId: id, url: urls[index] }))
        .filter((r): r is { storageId: Id<"_storage">; url: string } => r.url !== null);
      if (!receipts.length) continue;
      const catInfo = exp.categoryId ? categoryMap.get(exp.categoryId as unknown as string) : undefined;
      results.push({
        expenseId: exp._id,
        date: exp.date,
        amount: exp.amount,
        store: exp.store ?? null,
        notes: exp.notes ?? null,
        category: catInfo?.name ?? exp.category,
        categoryColor: catInfo?.color ?? null,
        categoryIcon: catInfo?.icon ?? null,
        status: exp.status,
        ocrNeedsReview: exp.ocrNeedsReview ?? false,
        ocrSource: exp.ocrSource ?? null,
        enteredBy: exp.enteredBy,
        createdAt: exp.createdAt,
        receipts,
      });
    }
    return results;
  },
});
