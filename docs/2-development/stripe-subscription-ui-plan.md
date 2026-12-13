---
description: Wire the Stripe subscription management UI — billing page, upgrade flow, plan display, customer portal link
status: Draft
created: 13-December-2026
updated: 13-December-2026
tags: [stripe, subscription, billing, upgrade, ui]
---

# Stripe Subscription Management UI — Implementation Plan

## Goal

Wire the backend Stripe subscription mutations (`subscriptions.ts`: `createCheckout`, `getStatus`, `getPortalUrl`, `cancel`) to frontend UI so users can:
1. See their current plan and subscription status
2. Upgrade from free to pro (creates a Stripe Checkout session)
3. Manage their subscription via the Stripe Customer Portal
4. Cancel their subscription

This unblocks flows 4.53 (Upgrade storage), 5.1–5.4 (§5a), and fixes the dead-end upsell messages in 4.21 (Group spending) and 4.47 (Storage meter).

---

## Backend (already implemented — no changes needed)

| Mutation/Query | Purpose | Status |
|----------------|---------|--------|
| `subscriptions.getStatus` (query) | Returns `{ plan, status, currentPeriodEnd, trialEnd, portalUrl }` | ✅ Working |
| `subscriptions.getPortalUrl` (query) | Returns `{ portalUrl }` for Stripe Customer Portal | ✅ Working |
| `subscriptions.createCheckout` (mutation) | Creates a Stripe Checkout session, returns `{ sessionUrl, subscriptionId, statusNote, trialEnd }` | ✅ Working |
| `subscriptions.cancel` (mutation) | Cancels the subscription, returns `{ success: true }` | ✅ Working |
| `subscriptions.webhook` (internalMutation) | HMAC-verified Stripe webhook handler | ✅ Working |

The backend handles local test mode (`STRIPE_LOCAL_MOCK=1`), live mode, and trial periods. No backend changes needed.

---

## Frontend (to be built)

### 1. `app/composables/useSubscription.ts` (new)

A Vue composable that wraps the Convex subscription API:

```
useSubscription()
  ├─ subscription: ref<{ plan, status, currentPeriodEnd, trialEnd, portalUrl } | null>
  ├─ loading: ref<boolean>
  ├─ error: ref<string | null>
  ├─ isPro: computed<boolean>          — plan === "pro" && status active/trialing
  ├─ isFree: computed<boolean>         — plan === "free" or not pro
  ├─ trialDaysLeft: computed<number>   — days remaining in trial (0 if not trialing)
  ├─ refresh(): Promise<void>          — calls subscriptions.getStatus
  ├─ createCheckout(priceId): Promise<string>  — calls subscriptions.createCheckout, returns sessionUrl
  ├─ cancelSubscription(): Promise<void>        — calls subscriptions.cancel
  └─ getPortalUrl(): Promise<string | null>      — calls subscriptions.getPortalUrl
```

Pattern: follows `useFeatureGate.ts` — uses `useConvexClient()`, `api.functions.subscriptions.*`.

### 2. `app/pages/billing.vue` (new)

A billing/subscription management page:

```
Billing page
  ├─ Current plan card
  │    ├─ Plan name (Free / Pro) with badge
  │    ├─ Status (active, trialing, past_due, canceled, inactive)
  │    ├─ Trial info (if trialing: "X days left in your trial")
  │    ├─ Current period end (if active: "Renews on YYYY-MM-DD")
  │    └─ Storage quota display (from getStorageUsage: used / quota / percent)
  │
  ├─ Upgrade section (if free)
  │    ├─ Pro plan features list
  │    │    — 10GB receipt storage (vs 1GB free)
  │    │    — Unlimited expenses (vs capped)
  │    │    — Unlimited OCR scans (vs 50/day)
  │    │    — Group spending by role analytics
  │    │    — Priority support
  │    ├─ Price display (e.g. "$4.99/month")
  │    └─ "Upgrade to Pro" button → calls createCheckout(priceId) → redirects to sessionUrl
  │
  ├─ Manage subscription section (if pro)
  │    ├─ "Manage in Stripe portal" button → calls getPortalUrl → redirects
  │    └─ "Cancel subscription" button → ConfirmDialog → calls cancelSubscription
  │
  └─ Error states (loading, fetch error, checkout error)
```

Routing: accessible at `/billing`. Added to the main nav and linked from settings.vue.

### 3. `app/pages/settings.vue` (modify)

Wire the storage warning and upsell messages to the billing page:

| Location | Current | After |
|----------|---------|-------|
| Line 747: "Storage full — delete receipts or upgrade your plan." | Static text | "Upgrade your plan" becomes a `<NuxtLink to="/billing">` link |
| Storage meter section | No upgrade button | Add "Upgrade storage" button → navigates to `/billing` |

### 4. `app/components/AnalyticsDashboard.vue` (modify)

Wire the group spending upsell to the billing page:

| Location | Current | After |
|----------|---------|-------|
| Lines 386–391: "Group analytics requires a paid subscription. Upgrade to see..." | Static text | "Upgrade" becomes a `<NuxtLink to="/billing">Upgrade to Pro</NuxtLink>` link |

### 5. Navigation

Add "Billing" to the navigation so users can find the subscription management page. Check how nav is currently structured (likely in `app.vue` or a layout component) and add a billing link.

---

## Price ID

The `createCheckout` mutation takes a `priceId` string arg. This is the Stripe Price ID (e.g. `price_xxx`). It should be configured via environment variable:

- `STRIPE_PRO_PRICE_ID` — the Stripe Price ID for the Pro plan
- The composable reads this from `useRuntimeConfig()` or passes it from a hardcoded constant for v1

For local test mode (`STRIPE_LOCAL_MOCK=1`), the priceId is ignored — the mutation returns a local test URL.

---

## Implementation order

1. **`useSubscription.ts`** composable — wraps the 4 Convex functions
2. **`billing.vue`** page — plan display, upgrade button, portal link, cancel
3. **`settings.vue`** — wire storage upsell to `/billing`
4. **`AnalyticsDashboard.vue`** — wire group spending upsell to `/billing`
5. **Navigation** — add billing link
6. **Tests** — composable + page tests
7. **Update user flow inventory** — flip 4.53, 5.1–5.4 from `[!]` to `[x]`

---

## Files to create/modify

| File | Action | Purpose |
|------|--------|---------|
| `app/composables/useSubscription.ts` | Create | Composable wrapping subscriptions.ts |
| `app/pages/billing.vue` | Create | Billing/subscription management page |
| `app/pages/settings.vue` | Modify | Wire storage upsell to billing page |
| `app/components/AnalyticsDashboard.vue` | Modify | Wire group spending upsell to billing page |
| `app/app.vue` or nav component | Modify | Add billing link to navigation |

---

## Out of scope

- Stripe webhook handler (already works)
- Stripe Customer Portal configuration (Stripe-side, not app code)
- Payment form (Stripe Checkout handles this — we redirect to Stripe-hosted checkout)
- Plan tiers beyond Free/Pro (the backend supports `free` and `pro` only)
- Proration/invoice display (Stripe Customer Portal handles this)

---

## Verification

- `npx vitest run` — 0 failures (existing + new tests)
- `npm run lint` — 0 errors
- `npm run docs:lint` — 0 errors
- Manual: `STRIPE_LOCAL_MOCK=1` mode — click upgrade, verify redirect to `/upgrade?local_test=1`
- Manual: verify plan display shows "Free" when no subscription exists
- Manual: verify storage upsell links to `/billing`
- Manual: verify group spending upsell links to `/billing`

---

## User flow inventory update (after implementation)

| Flow | Before | After |
|------|--------|-------|
| 4.53 Upgrade storage | `[!]` | `[x]` |
| 5.1 Create checkout session | `[!]` (remove from §5a) | `[x]` (surfaced in billing.vue) |
| 5.2 Get subscription status | `[!]` (remove from §5a) | `[x]` (surfaced in billing.vue) |
| 5.3 Get customer portal URL | `[!]` (remove from §5a) | `[x]` (surfaced in billing.vue) |
| 5.4 Cancel subscription | `[!]` (remove from §5a) | `[x]` (surfaced in billing.vue) |