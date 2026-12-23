import { mutation, internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { requireAuthenticatedOrg } from "./auth";
import { isDevBypassEnabled } from "./devBypass";

const RECENCY_HALF_LIFE_MS = 180 * 24 * 60 * 60 * 1000; // 6 months
const RECENCY_MIN_WEIGHT = 0.25; // old corrections never fully expire

/** Weight a correction by age — recent corrections count more than stale ones. */
function recencyWeight(timestamp: number, now: number): number {
  const ageMs = now - timestamp;
  if (ageMs <= 0) return 1;
  const halfLives = ageMs / RECENCY_HALF_LIFE_MS;
  return Math.max(RECENCY_MIN_WEIGHT, Math.pow(0.5, halfLives));
}

/**
 * Record a date correction — called when the user SWAPS day/month on an ambiguous date.
 * This is a negative signal: the AI got it wrong and the user corrected it.
 */
export const recordCorrection = mutation({
  args: {
    store: v.optional(v.string()),
    region: v.optional(v.string()),
    timezone: v.optional(v.string()),
    convention: v.union(v.literal("dd/mm"), v.literal("mm/dd")),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    const now = Date.now();
    const store = args.store?.trim().slice(0, 200) || undefined;
    const region = args.region?.trim().slice(0, 100) || undefined;
    const timezone = args.timezone?.trim().slice(0, 64) || undefined;

    const existing = await findLearningRecord(ctx.db, userId, store);
    if (existing) {
      await ctx.db.patch(existing._id, {
        corrections: existing.corrections + 1,
        convention: args.convention,
        lastCorrectedAt: now,
        updatedAt: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("dateLearning", {
      userId,
      orgId,
      store,
      region,
      timezone,
      convention: args.convention,
      corrections: 1,
      confirmations: 0,
      lastCorrectedAt: now,
      lastConfirmedAt: undefined,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/**
 * Record a date confirmation — called when the user SAVES an ambiguous date WITHOUT swapping.
 * This is a positive signal: the AI got it right and the user agreed.
 */
export const recordConfirmation = mutation({
  args: {
    store: v.optional(v.string()),
    region: v.optional(v.string()),
    timezone: v.optional(v.string()),
    convention: v.union(v.literal("dd/mm"), v.literal("mm/dd")),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const { userId, orgId } = await requireAuthenticatedOrg(ctx, args.bypass);
    const now = Date.now();
    const store = args.store?.trim().slice(0, 200) || undefined;
    const region = args.region?.trim().slice(0, 100) || undefined;
    const timezone = args.timezone?.trim().slice(0, 64) || undefined;

    const existing = await findLearningRecord(ctx.db, userId, store);
    if (existing) {
      await ctx.db.patch(existing._id, {
        confirmations: existing.confirmations + 1,
        lastConfirmedAt: now,
        updatedAt: now,
      });
      return existing._id;
    }

    return await ctx.db.insert("dateLearning", {
      userId,
      orgId,
      store,
      region,
      timezone,
      convention: args.convention,
      corrections: 0,
      confirmations: 1,
      lastCorrectedAt: undefined,
      lastConfirmedAt: now,
      createdAt: now,
      updatedAt: now,
    });
  },
});

/** Find the existing learning record for a user + store (word-boundary match). */
async function findLearningRecord(
  db: import("./_generated/server").DatabaseReader,
  userId: string,
  store?: string,
) {
  if (!store) {
    return await db
      .query("dateLearning")
      .withIndex("by_user_store", (q) => q.eq("userId", userId).eq("store", "" as string))
      .filter((q) => q.eq(q.field("store"), undefined))
      .first();
  }
  const storeLower = store.toLowerCase();
  const all = await db
    .query("dateLearning")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .filter((q) => q.neq(q.field("store"), undefined))
    .collect();
  // Word-boundary match: "Coles Express" matches "Coles" but "coles" doesn't match "nickel"
  return all.find((r) => {
    if (!r.store) return false;
    const rLower = r.store.toLowerCase();
    return rLower === storeLower
      || new RegExp(`\\b${escapeRegex(rLower)}\\b`).test(storeLower)
      || new RegExp(`\\b${escapeRegex(storeLower)}\\b`).test(rLower);
  }) ?? null;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Internal query: get the user's date learning profile as a structured summary.
 * Returns tiered confidence levels and store-specific + global conventions.
 */
export const getProfile = internalQuery({
  args: {
    userId: v.string(),
    orgId: v.string(),
    store: v.optional(v.string()),
    timezone: v.optional(v.string()),
    bypass: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<{
    globalConvention: string | null;
    storeConvention: string | null;
    timezoneConvention: string | null;
    confidence: "none" | "slight" | "strong" | "settled";
    totalWeighted: number;
    summary: string | null;
  }> => {
    if (!args.bypass && !isDevBypassEnabled()) {
      const identity = await ctx.auth.getUserIdentity();
      if (!identity || identity.subject !== args.userId) {
        return { globalConvention: null, storeConvention: null, timezoneConvention: null, confidence: "none", totalWeighted: 0, summary: null };
      }
    }

    const now = Date.now();
    const records = await ctx.db
      .query("dateLearning")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .collect();

    if (records.length === 0) {
      return { globalConvention: null, storeConvention: null, timezoneConvention: null, confidence: "none", totalWeighted: 0, summary: null };
    }

    // Compute weighted scores per convention
    const scores: Record<string, number> = { "dd/mm": 0, "mm/dd": 0 };
    let totalWeighted = 0;

    for (const r of records) {
      // Corrections are negative signals (weight 2), confirmations are positive (weight 1)
      const correctionWeight = (r.lastCorrectedAt ?? r.updatedAt)
        ? recencyWeight(r.lastCorrectedAt ?? r.updatedAt, now) * 2
        : 0;
      const confirmationWeight = (r.lastConfirmedAt ?? r.updatedAt)
        ? recencyWeight(r.lastConfirmedAt ?? r.updatedAt, now) * 1
        : 0;
      const weight = (r.corrections * correctionWeight) + (r.confirmations * confirmationWeight);
      scores[r.convention] = (scores[r.convention] ?? 0) + weight;
      totalWeighted += weight;
    }

    let globalConvention: string | null = null;
    let maxScore = 0;
    for (const [conv, score] of Object.entries(scores)) {
      if (score > maxScore) {
        maxScore = score;
        globalConvention = conv;
      }
    }

    // Store-specific convention (word-boundary match)
    let storeConvention: string | null = null;
    if (args.store) {
      const storeRecord = await findLearningRecord(ctx.db, args.userId, args.store);
      if (storeRecord) {
        const sWeight = (storeRecord.corrections + storeRecord.confirmations) > 0
          ? scores[storeRecord.convention] ?? 0
          : 0;
        if (sWeight > 0) storeConvention = storeRecord.convention;
      }
    }

    // Timezone-based convention
    let timezoneConvention: string | null = null;
    if (args.timezone) {
      const tzRecords = records.filter((r) => r.timezone === args.timezone && r.corrections + r.confirmations > 0);
      if (tzRecords.length > 0) {
        const tzScores: Record<string, number> = { "dd/mm": 0, "mm/dd": 0 };
        for (const r of tzRecords) {
          tzScores[r.convention] = (tzScores[r.convention] ?? 0) + r.corrections + r.confirmations;
        }
        let tzMax = 0;
        for (const [conv, score] of Object.entries(tzScores)) {
          if (score > tzMax) { tzMax = score; timezoneConvention = conv; }
        }
      }
    }

    // Tiered confidence
    let confidence: "none" | "slight" | "strong" | "settled" = "none";
    if (totalWeighted >= 5) confidence = "settled";
    else if (totalWeighted >= 3) confidence = "strong";
    else if (totalWeighted >= 1) confidence = "slight";

    // Build summary for the AI
    let summary: string | null = null;
    if (globalConvention && confidence !== "none") {
      const parts: string[] = [];
      const labels: Record<string, string> = {
        none: "no data",
        slight: "slight preference",
        strong: "strong preference",
        settled: "settled preference (authoritative)",
      };
      parts.push(`This user has a ${labels[confidence]} for ${globalConvention.toUpperCase()} date format based on ${Math.round(totalWeighted)} weighted data points.`);
      if (storeConvention && storeConvention !== globalConvention) {
        parts.push(`For store "${args.store}", they specifically use ${storeConvention.toUpperCase()}.`);
      }
      if (timezoneConvention && timezoneConvention !== globalConvention) {
        parts.push(`For their timezone (${args.timezone}), they use ${timezoneConvention.toUpperCase()}.`);
      }
      summary = parts.join(" ");
    }

    return { globalConvention, storeConvention, timezoneConvention, confidence, totalWeighted, summary };
  },
});