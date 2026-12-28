import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  expenses: defineTable({
    orgId: v.string(),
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
    // Tax/GST/VAT extraction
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
    status: v.union(
      v.literal("pending"),
      v.literal("approved"),
      v.literal("rejected")
    ),
    enteredBy: v.string(),
    approvedBy: v.optional(v.string()),
    approvedAt: v.optional(v.number()),
    rejectReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
    // --- Provenance fields (LOGGING_AUDIT_STRATEGY.md "What to implement now") ---
    entryMethod: v.optional(v.union(
      v.literal("ocr"),
      v.literal("manual"),
      v.literal("import"),
    )),
    userVerified: v.optional(v.boolean()),
    userEdited: v.optional(v.boolean()),
    autoApproved: v.optional(v.boolean()),
    importSource: v.optional(v.string()),
    importedAt: v.optional(v.number()),
    updatedBy: v.optional(v.string()),
  })
  .index("by_org", ["orgId"])
  .index("by_org_date", ["orgId", "date"])
  .index("by_org_status_date", ["orgId", "status", "date"])
  .index("by_org_deletedAt_status", ["orgId", "deletedAt", "status"])
  .index("by_receiptImageId", ["receiptImageId"])
  .index("by_org_ocrSource", ["orgId", "ocrSource"])
  .index("by_org_clientRequest", ["orgId", "clientRequestId"])
  .index("by_org_categoryId", ["orgId", "categoryId"])
  .index("by_org_category", ["orgId", "category"])
  .index("by_org_enteredBy", ["orgId", "enteredBy"])
  .index("by_org_entryMethod", ["orgId", "entryMethod"]),

  settlements: defineTable({
    orgId: v.string(),
    amount: v.number(),
    fromUser: v.string(),
    toUser: v.string(),
    date: v.string(),
    status: v.optional(v.union(v.literal("pending"), v.literal("settled"), v.literal("canceled"))),
    notes: v.optional(v.string()),
    confirmedBy: v.optional(v.string()),
    confirmedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
  .index("by_org", ["orgId"])
  .index("by_org_status", ["orgId", "status"])
  .index("by_org_date", ["orgId", "date"])
  .index("by_org_fromUser", ["orgId", "fromUser"])
  .index("by_org_toUser", ["orgId", "toUser"]),

  orgs: defineTable({
    name: v.string(),
    slug: v.string(),
    createdBy: v.string(),
    baseCurrency: v.optional(v.string()),
    accentColor: v.optional(v.string()),
    accentName: v.optional(v.string()),
    customAccentColor: v.optional(v.string()),
    customAccentName: v.optional(v.string()),
    householdType: v.optional(v.string()),  // "couples", "coparenting", "flatmates", "family", "business", "custom"
    householdDescription: v.optional(v.string()),  // e.g. "Expenses for our son Liam"
    defaultSplit: v.optional(v.number()),
    categorySplits: v.optional(v.string()),
    approvalThreshold: v.optional(v.number()),  // auto-approve if amount < threshold
    approvalTimeoutDays: v.optional(v.number()),  // auto-approve after N days
    requireApproval: v.optional(v.boolean()),  // admin toggle: when false, all expenses auto-approve (high-trust households)
    privacyLevel: v.optional(v.string()),  // "transparent", "split-only", "admin-only"
    budgetPeriodType: v.optional(v.union(
      v.literal("calendar_month"),
      v.literal("rolling_30"),
      v.literal("infinite"),
    )),  // "calendar_month", "rolling_30", "infinite"
    budgetPeriodStartDay: v.optional(v.number()),  // 1-28, day of month for calendar_month period start
    storageQuotaBytes: v.optional(v.number()),  // D31: per-household storage limit, set by subscription tier
    emailSettings: v.optional(
      v.object({
        expenseNotifications: v.boolean(),
        settlementNotifications: v.boolean(),
        weeklySummary: v.boolean(),
        securityAlerts: v.boolean(),
      }),
    ),
    legacyMigrationFromOrgId: v.optional(v.string()),
    legacyMigrationPending: v.optional(v.boolean()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_slug", ["slug"]),

  householdTags: defineTable({
    orgId: v.string(),
    name: v.string(),
    tagType: v.string(),  // "child", "project", "other"
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_org", ["orgId"]),

  memberships: defineTable({
    orgId: v.string(),
    userId: v.string(),
    role: v.union(v.literal("admin"), v.literal("member"), v.literal("viewer")),
    status: v.union(v.literal("active"), v.literal("pending"), v.literal("suspended")),
    // D26: subscription role for feature gating (free | paying | admin)
    subscriptionRole: v.union(
      v.literal("free"),
      v.literal("paying"),
      v.literal("admin"),
    ),
    invitedBy: v.optional(v.string()),
    joinedAt: v.optional(v.number()),
    // D30: per-membership preferences (account-scoped, no cross-account leakage)
    preferences: v.optional(
      v.object({
        dateFormat: v.optional(v.string()),
        autoCategorise: v.optional(v.boolean()),
        accentColor: v.optional(v.string()),
        accentName: v.optional(v.string()),
        customAccentColor: v.optional(v.string()),
        customAccentName: v.optional(v.string()),
      }),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
    .index("by_org", ["orgId"])
    .index("by_user", ["userId"])
    .index("by_org_user", ["orgId", "userId"])
    .index("by_org_status", ["orgId", "status"])
    .index("by_org_subscriptionRole", ["orgId", "subscriptionRole"]),

  auditLogs: defineTable({
    orgId: v.string(),
    userId: v.string(),
    action: v.string(),
    resource: v.string(),
    resourceId: v.optional(v.string()),
    metadata: v.optional(v.any()),
    ipAddress: v.optional(v.string()),
    userAgent: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_org", ["orgId"])
    .index("by_user", ["userId"])
    .index("by_org_created", ["orgId", "createdAt"])
    .index("by_resource", ["orgId", "resource", "resourceId"]),

  invites: defineTable({
    token: v.string(),
    email: v.string(),
    orgId: v.string(),
    orgName: v.string(),
    role: v.union(v.literal("admin"), v.literal("member"), v.literal("viewer")),
    inviteeUserId: v.optional(v.string()),
    createdBy: v.string(),
    acceptedAt: v.optional(v.number()),
    expiresAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_email", ["email"])
    .index("by_org", ["orgId"])
    .index("by_org_email", ["orgId", "email"]),

  subscriptions: defineTable({
    orgId: v.string(),
    plan: v.union(v.literal("free"), v.literal("pro")),
    status: v.union(
      v.literal("inactive"),
      v.literal("active"),
      v.literal("trialing"),
      v.literal("past_due"),
      v.literal("canceled"),
      v.literal("pending"),
      v.literal("local_test"),
    ),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.optional(v.string()),
    stripePriceId: v.optional(v.string()),
    currentPeriodEnd: v.optional(v.number()),
    trialStart: v.optional(v.number()),
    trialEnd: v.optional(v.number()),
    dunningAttempts: v.optional(v.number()),
    portalUrl: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_org", ["orgId"])
    .index("by_status", ["status"])
    .index("by_stripe_customer", ["stripeCustomerId"])
    .index("by_stripe_subscription", ["stripeSubscriptionId"]),

  emailRateLimits: defineTable({
    orgId: v.string(),
    userId: v.optional(v.string()),
    date: v.string(),
    count: v.number(),
    lastSentAt: v.optional(v.number()),
  })
    .index("by_org_date", ["orgId", "date"])
    .index("by_org_date_user", ["orgId", "date", "userId"])
    .index("by_user", ["userId"]),

  // SEC-017: Rate limit sensitive operations (transferOwnership, deleteAccount, updateExpenseShare) — 5 per hour per user/org
  sensitiveRateLimits: defineTable({
    orgId: v.string(),
    userId: v.string(),
    hour: v.string(), // ISO date hour, e.g. "2026-11-24T05"
    count: v.number(),
    lastActionAt: v.optional(v.number()),
  })
    .index("by_org_user_hour", ["orgId", "userId", "hour"])
    .index("by_user", ["userId"]),

  // D26: Free-member usage limits (monthly expense/OCR caps)
  usageLimits: defineTable({
    orgId: v.string(),
    month: v.string(), // YYYY-MM
    expenseCount: v.number(),
    ocrCount: v.number(),
    expenseCap: v.number(),
    ocrCap: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_org_month", ["orgId", "month"]),

  // Per-user date disambiguation learning — tracks corrections AND confirmations
  // to ambiguous dates so the AI can learn the user's preferred day/month ordering
  // by store, region, and timezone. Data is structured for analytics value.
  dateLearning: defineTable({
    userId: v.string(),
    orgId: v.string(),
    store: v.optional(v.string()),        // store name (normalised, Title Case)
    region: v.optional(v.string()),       // country/region from store or user locale
    timezone: v.optional(v.string()),      // IANA timezone (e.g. "Australia/Sydney")
    convention: v.string(),                // "dd/mm" or "mm/dd"
    corrections: v.number(),               // number of times user SWAPPED (negative signal)
    confirmations: v.number(),             // number of times user SAVED without swapping (positive signal)
    lastCorrectedAt: v.optional(v.number()),
    lastConfirmedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_user_store", ["userId", "store"])
    .index("by_user_region", ["userId", "region"])
    .index("by_user_timezone", ["userId", "timezone"]),

  // Settle-up reminders — recurring notifications to settle balances
  settleUpReminders: defineTable({
    orgId: v.string(),
    frequency: v.string(),         // "weekly", "fortnightly", "monthly", "1st", "15th"
    nextDate: v.string(),           // ISO date "2026-12-01"
    active: v.boolean(),
    createdBy: v.string(),
    lastSentAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_org", ["orgId"])
    .index("by_org_active", ["orgId", "active"])
    .index("by_nextDate", ["nextDate", "active"]),

  recurringExpenses: defineTable({
    orgId: v.string(),
    name: v.string(),
    amount: v.number(),
    category: v.string(),
    categoryId: v.optional(v.id("categories")),
    store: v.optional(v.string()),
    notes: v.optional(v.string()),
    share: v.optional(v.number()),
    isPersonal: v.optional(v.boolean()),
    frequency: v.union(
      v.literal("weekly"),
      v.literal("fortnightly"),
      v.literal("monthly"),
      v.literal("yearly"),
    ),
    nextDue: v.string(),
    active: v.boolean(),
    createdBy: v.string(),
    lastPaidAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
    .index("by_org", ["orgId"])
    .index("by_org_active", ["orgId", "active"]),

  receiptUploads: defineTable({
    storageId: v.id("_storage"),
    orgId: v.string(),
    uploadedBy: v.string(),
    expenseId: v.optional(v.id("expenses")),
    sizeBytes: v.optional(v.number()),  // D31: compressed byte size for quota computation
    // Set before storage deletion so a concurrent expense cannot claim the blob.
    deletingAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_storageId", ["storageId"])
    .index("by_org", ["orgId"])
    .index("by_expenseId", ["expenseId"])
    .index("by_createdAt", ["createdAt"]),

  categories: defineTable({
    orgId: v.string(),
    name: v.string(),
    icon: v.optional(v.string()),
    color: v.string(),
    parentId: v.optional(v.id("categories")),
    budgetMonthly: v.optional(v.number()),
    isDefault: v.boolean(),
    sortOrder: v.number(),
    subCategories: v.optional(v.array(v.string())),
    createdBy: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
  })
    .index("by_org", ["orgId"])
    .index("by_org_parent", ["orgId", "parentId"]),

  notifications: defineTable({
    orgId: v.string(),
    userId: v.string(),
    type: v.union(
      v.literal("expense_pending"),
      v.literal("expense_approved"),
      v.literal("expense_rejected"),
      v.literal("settlement_created"),
      v.literal("invite_sent"),
      v.literal("goal_alert"),
    ),
    title: v.string(),
    body: v.string(),
    data: v.optional(v.any()),
    read: v.boolean(),
    createdAt: v.number(),
  })
    .index("by_org_user_read", ["orgId", "userId", "read"])
    .index("by_org_user_created", ["orgId", "userId", "createdAt"])
    .index("by_createdAt", ["createdAt"]),

  notificationPreferences: defineTable({
    orgId: v.string(),
    userId: v.string(),
    expensePending: v.boolean(),
    expenseApproved: v.boolean(),
    expenseRejected: v.boolean(),
    settlementCreated: v.boolean(),
    inviteSent: v.boolean(),
    quietHoursStart: v.optional(v.string()),
    quietHoursEnd: v.optional(v.string()),
    batchWindowMs: v.number(),
    emailFallback: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_org_user", ["orgId", "userId"]),

  // Goal tracking and budget variance
  // Supports savings goals, monthly budgets, category budgets, and debt payoff
  goals: defineTable({
    orgId: v.string(),
    userId: v.string(),
    name: v.string(),
    type: v.union(
      v.literal("savings_target"),
      v.literal("monthly_spending_limit"),
      v.literal("debt_payoff"),
    ),
    targetAmount: v.number(),
    categoryId: v.optional(v.id("categories")),
    currentAmount: v.number(),
    progressPercent: v.number(),
    varianceAmount: v.number(),
    variancePercent: v.number(),
    projectedCompletion: v.optional(v.number()),
    status: v.union(
      v.literal("active"),
      v.literal("achieved"),
      v.literal("at_risk"),
      v.literal("paused"),
    ),
    alertAtPercent: v.number(),
    alertSent: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_org", ["orgId"])
    .index("by_org_status", ["orgId", "status"])
    .index("by_org_user", ["orgId", "userId"]),

  reports: defineTable({
    orgId: v.string(),
    userId: v.string(),
    name: v.string(),
    type: v.union(
      v.literal("monthly_summary"),
      v.literal("category_breakdown"),
      v.literal("settlement_history"),
      v.literal("custom"),
    ),
    config: v.any(),
    format: v.union(v.literal("csv"), v.literal("json")),
    status: v.union(v.literal("generating"), v.literal("ready"), v.literal("failed")),
    storageId: v.optional(v.id("_storage")),
    downloadUrl: v.optional(v.string()),
    expiresAt: v.number(),
    scheduled: v.optional(v.boolean()),
    scheduleCron: v.optional(v.string()),
    lastGeneratedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_org_user", ["orgId", "userId"])
    .index("by_org_scheduled", ["orgId", "scheduled"])
    .index("by_expires", ["expiresAt"]),

  dashboardLayouts: defineTable({
    userId: v.string(),
    orgId: v.string(),
    widgets: v.array(
      v.object({
        widgetId: v.string(),
        visible: v.boolean(),
        section: v.optional(v.union(v.literal("grid"), v.literal("list"))),
        span: v.optional(v.number()),
        x: v.optional(v.number()),
        y: v.optional(v.number()),
        h: v.optional(v.number()),
      }),
    ),
    view: v.optional(v.union(v.literal("grid"), v.literal("list"), v.literal("hybrid"))),
    hybridSections: v.optional(
      v.array(v.union(v.literal("grid"), v.literal("list"))),
    ),
    widgetSettings: v.optional(
      v.record(
        v.string(),
        v.union(
          v.object({
            goalId: v.union(v.string(), v.null()),
          }),
          v.object({
            category: v.union(v.string(), v.null()),
          }),
        ),
      ),
    ),
    layoutVersion: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user_org", ["userId", "orgId"]),

  // --- Better Auth tables ---

  // Better Auth user profile metadata (role/status/subscription/preferences).
  // Authoritative identity and credentials live in the Better Auth component;
  // this table is keyed by the Better Auth user id.
  userProfiles: defineTable({
    userId: v.string(),
    email: v.string(),
    role: v.optional(v.union(v.literal("user"), v.literal("admin"))),
    status: v.optional(v.union(v.literal("active"), v.literal("disabled"), v.literal("archived"))),
    mustChangePassword: v.optional(v.boolean()),
    disabledAt: v.optional(v.number()),
    disabledBy: v.optional(v.string()),
    disabledReason: v.optional(v.string()),
    archivedAt: v.optional(v.number()),
    archivedBy: v.optional(v.string()),
    subscriptionStatus: v.optional(v.string()),
    subscriptionEndsAt: v.optional(v.number()),
    preferenceDefaults: v.optional(
      v.object({
        dateFormat: v.optional(v.string()),
        autoCategorise: v.optional(v.boolean()),
      }),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_email", ["email"]),

  // Immutable audit trail for app-admin actions.
  adminAuditArchives: defineTable({
    storageId: v.id("_storage"),
    rowCount: v.number(),
    format: v.string(),
    fromCreatedAt: v.number(),
    toCreatedAt: v.number(),
    createdAt: v.number(),
  }).index("by_createdAt", ["createdAt"]),

  adminAuditLog: defineTable({
    adminUserId: v.string(),
    adminEmail: v.string(),
    action: v.string(),
    targetUserId: v.optional(v.string()),
    targetEmail: v.optional(v.string()),
    summary: v.string(),
    beforeState: v.optional(v.string()),
    afterState: v.optional(v.string()),
    outcome: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_createdAt", ["createdAt"])
    .index("by_admin", ["adminUserId"])
    .index("by_target", ["targetUserId"]),

  authUsers: defineTable({
    email: v.string(),
    passwordHash: v.optional(v.string()),
    firstName: v.optional(v.string()),
    lastName: v.optional(v.string()),
    fullName: v.optional(v.string()),
    emailVerified: v.boolean(),
    image: v.optional(v.string()),
    totpSecret: v.optional(v.string()),
    isAdmin: v.optional(v.boolean()),
    userStatus: v.optional(v.string()),          // "active", "disabled", "archived"
    subscriptionStatus: v.optional(v.string()),  // "none", "active", "past_due", "cancelled", "expired"
    subscriptionEndsAt: v.optional(v.number()),
    disabledAt: v.optional(v.number()),
    disabledBy: v.optional(v.string()),
    disabledReason: v.optional(v.string()),
    archivedAt: v.optional(v.number()),
    archivedBy: v.optional(v.string()),
    // D30: user-level preference defaults used only as a seeding hint (never surfaced in org context)
    preferenceDefaults: v.optional(
      v.object({
        dateFormat: v.optional(v.string()),
        autoCategorise: v.optional(v.boolean()),
      }),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_email", ["email"]),

  authSessions: defineTable({
    userId: v.id("authUsers"),
    token: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"])
    .index("by_expiresAt", ["expiresAt"]),

  authBackupCodes: defineTable({
    userId: v.id("authUsers"),
    codeHash: v.string(),
    used: v.boolean(),
    usedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"]),

  authPasswordResets: defineTable({
    userId: v.id("authUsers"),
    token: v.string(),
    used: v.boolean(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"]),

  authVerificationCodes: defineTable({
    userId: v.id("authUsers"),
    code: v.string(),
    used: v.boolean(),
    attempts: v.number(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"])
    .index("by_code", ["code"]),

  authEmailTokens: defineTable({
    userId: v.id("authUsers"),
    token: v.string(),
    used: v.boolean(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_userId", ["userId"]),

  authFailedAttempts: defineTable({
    email: v.string(),
    attempts: v.number(),
    lockedUntil: v.optional(v.number()),
    lastAttemptAt: v.number(),
  })
    .index("by_email", ["email"]),

  authSettings: defineTable({
    key: v.string(),
    value: v.any(),
    updatedAt: v.number(),
  })
    .index("by_key", ["key"]),

  authSecurityEvents: defineTable({
    type: v.string(),          // "password_reset_request", "password_changed", "reset_blocked_locked", "reset_blocked_too_soon"
    email: v.string(),
    ip: v.optional(v.string()),
    userId: v.optional(v.string()),
    metadata: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_type", ["type"])
    .index("by_createdAt", ["createdAt"]),

  authResetRateLimits: defineTable({
    email: v.string(),
    count: v.number(),
    hour: v.string(),
  })
    .index("by_email_hour", ["email", "hour"]),

  ocrQuotaOverrides: defineTable({
    orgId: v.string(),
    userId: v.string(),
    additionalScans: v.number(),      // how many extra scans granted beyond the default
    grantedBy: v.string(),            // admin userId who approved the increase
    reason: v.optional(v.string()),    // why the increase was granted
    createdAt: v.number(),
    expiresAt: v.optional(v.number()),  // optional expiry (null = permanent)
  })
    .index("by_org_user", ["orgId", "userId"])
    .index("by_user", ["userId"]),

  storageQuotaOverrides: defineTable({
    orgId: v.string(),
    additionalBytes: v.number(),         // D31: extra storage granted beyond the tier default
    grantedBy: v.string(),              // admin userId who approved the increase
    reason: v.optional(v.string()),
    createdAt: v.number(),
    expiresAt: v.optional(v.number()),   // optional expiry (null = permanent)
  })
    .index("by_org", ["orgId"]),

  inviteManagement: defineTable({
    orgId: v.string(),
    invitedBy: v.string(),
    invitedEmail: v.string(),
    token: v.string(),
    status: v.string(),                // "sent", "accepted", "expired", "cancelled"
    attemptedEmail: v.optional(v.string()),  // if someone tried to sign up with a different email
    attemptedAt: v.optional(v.number()),
    expiresAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_org", ["orgId"])
    .index("by_token", ["token"])
    .index("by_status", ["status"]),

  // SEC-009: Export verification — email code required before data export
  // Prevents compromised accounts from exfiltrating financial data
  authExportCodes: defineTable({
    userId: v.string(),
    codeHash: v.string(),
    used: v.boolean(),
    attempts: v.number(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"]),

  // SEC-009: Server-side export unlock state — set by verifyExportCode, checked by exportData
  authExportUnlocks: defineTable({
    userId: v.string(),
    expiresAt: v.number(),
    createdAt: v.number(),
  })
    .index("by_userId", ["userId"]),
});
