# TallyDuo — Pricing, Trial & Privacy Model

## Overview

TallyDuo is **paid-only** (no free tier). One subscription covers all households and all members for that subscriber. AI compute (OCR) is gated behind payment to prevent abuse. A 14-day trial shows the full product without AI compute.

## Subscription Model

### What the subscriber gets ($48/year or $5/month)

| Feature | Included |
|---------|----------|
| Unlimited households | ✅ |
| Unlimited manual expenses | ✅ |
| All features for all members (no per-seat) | ✅ |
| AI receipt scanning (OCR) | ✅ (100/month included) |
| Receipt image storage | ✅ (500 images) |
| Receipt viewer, analytics, price trends | ✅ |
| Approval thresholds + auto-approve | ✅ |
| CSV/JSON export | ✅ |
| Priority support | ✅ |

### Overages

| Resource | Included | Overage |
|----------|----------|---------|
| AI OCR scans | 100/month | $2 per 50 additional |
| Receipt image storage | 500 images | $1/month per 500 additional |
| Manual expenses | Unlimited | N/A |

### Invited members (always free)

- View shared expenses (subject to privacy level)
- Add manual expenses
- Full feature access while the subscriber's plan is active
- If the subscriber's plan expires, members can still view (read-only) but can't add

## Free Trial (14 days, no credit card)

### What's included in the trial

| Feature | In trial |
|---------|----------|
| Dashboard, split, settle up | ✅ |
| Manual expense entry | ✅ |
| SplitPie (split %) | ✅ |
| Analytics, price trends | ✅ |
| Approval thresholds + auto-approve | ✅ |
| Multi-household | ✅ |
| Partner invitation | ✅ |
| **AI OCR receipt scanning** | ❌ |
| **Receipt image upload/storage** | ❌ |
| **CSV/JSON export** | ❌ |
| **Receipt viewer** | ❌ |

### Why no OCR in trial

AI compute in a free trial is an attack vector:
- Bot farms create thousands of trial accounts with disposable emails
- Each account burns OCR compute (OpenRouter API) for 14 days
- One bot farm = $10,000+ in API costs in a weekend

**Trial shows the full product experience without the expensive compute.** Users see:
- The dashboard with manually entered expenses
- The split pie, settle up flow, analytics
- The "Scan Receipt" button — but it says "Available with subscription"
- This demonstrates the value without the risk

### Trial limits

- 14 days from account creation
- No credit card required
- One trial per email + device
- After 14 days: account becomes read-only (can view data, can't add new expenses)
- Subscribe at any time to unlock OCR + all features

## Privacy & No-Install Link Model

### The problem

If someone's email is accessible by an organization (shared inbox, corporate email, shared device), the invite link could expose financial data to someone who shouldn't see it.

### Invite flow (revised)

```
1. Admin sends invite → partner gets email with link
2. Link opens a CONSENT SCREEN (not the dashboard):
   "You've been invited to join [Household Name] on TallyDuo"
   - Shows: household name, who invited you, what you'll see
   - Two options: "Create my account" or "View as guest"
3. Before showing ANY data:
   "I confirm I am [name] and I want to see shared expenses with [household name]"
4. Guest view: shows ONLY the running balance + your share
   - NOT all expenses
   - NOT receipt images
   - NOT the partner's individual expenses
5. "Create account to see more" prompt
```

### Privacy levels (admin-controlled in Settings)

| Level | What members see |
|-------|-----------------|
| **Full transparency** | All expenses, amounts, stores, dates, receipt images |
| **Balance only** | Running balance ("you owe/are owed $X") — no individual expenses |
| **Your share only** | Each member sees only their own entries, not the partner's |

### What no-account users (guests) can NEVER see

- ❌ Individual expense amounts (other than their own)
- ❌ Receipt images
- ❌ Partner's spending history
- ❌ Categories of expenses they didn't enter
- ❌ Data export
- ❌ Admin settings

### What no-account users CAN see

- ✅ Running balance ("you owe $47.32")
- ✅ Recent expenses THEY entered
- ✅ Settlement options
- ✅ "Create account to unlock all features" prompt

## Abuse Prevention

| Abuse vector | Prevention |
|-------------|-----------|
| Mass OCR scanning (bot farm) | No OCR in trial + 100/month cap + 10/hour rate limit |
| Free trial farming | One trial per email + device fingerprint; not renewable |
| No-account link abuse | Guest view shows balance only, no individual expenses or receipts |
| Email snooping | Consent screen before showing any data; must confirm identity |
| Financial data scraping | No-account users can't see individual expense amounts |
| Receipt image abuse | Receipt images never shown to non-subscribed users |
| API key theft | OpenRouter key only on Convex backend, never exposed to client |
| Rate limit bypass | Rate limits on Convex mutations (server-side), not client-side |

## Positioning

**Against Splitwise:**
- "One subscription covers both of you. No ads, no caps, no per-person fees."
- No daily expense cap
- No ads or upgrade popups
- No 10-second waits
- Receipt scanning included (not paywalled)
- No Splitwise Pay (we don't hold your money — just track the balance)

**Against OurFamilyWizard:**
- "Shared expenses, minus the courtroom."
- 90% cheaper ($48/yr vs $150-430/yr per person)
- Amicable tone (not adversarial)
- No court-formatted exports needed (but CSV export available if you want it)
- No ToneMeter
- Auto-approve for the small stuff (no manual action on every expense)

**Against generic budgeting apps:**
- "For two people, not one."
- Splitwise-style sharing + budgeting app features in one
- Multi-household for co-parenting
- Approval thresholds to reduce friction