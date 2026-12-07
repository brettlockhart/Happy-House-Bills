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
| AI OCR scans | 500/month | $2 per 50 additional |
| Receipt image storage | 500 images | $1/month per 500 additional |
| Manual expenses | Unlimited | N/A |

### OCR abuse monitoring

When a subscription approaches the 500 scan/month limit:
1. **Auto-alert to app owner** — notification when any subscriber hits 400+ scans/month
2. **App owner reviews** — check for patterns (rate of scanning, time of day, receipt content)
3. **Manual increase** — app owner can approve a one-time or recurring quota increase for legitimate heavy users
4. **Intervention** — if abuse is suspected (e.g., 500 scans in 2 hours, bot-like patterns), the app owner can:
   - Temporarily suspend OCR access for that subscription
   - Contact the subscriber for verification
   - Cancel the subscription if abuse is confirmed

This prevents bot farms from burning through OCR compute while allowing legitimate heavy users (large families, post-trip receipt backlog) to get more scans with owner approval.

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
1. Admin sends invite to partner@example.com
   ↓
2. Invite token stored in DB, tied to:
   - invitedEmail: "partner@example.com"
   - orgId: the household
   - invitedBy: the admin's userId
   - expiresAt: 7 days
   ↓
3. Partner gets email with link: tallyduo.com/invite?token=xxx
   ↓
4. Invite page shows: "You've been invited to join [Household Name]"
   - Shows the invited email: "This invitation was sent to partner@example.com"
   - Two options: "Create account" or "View as guest"
   ↓
5. If "Create account":
   - Sign-up form pre-fills the email field with "partner@example.com" (read-only)
   - User CANNOT change the email — it's locked to the invited email
   - User sets a password (or uses SSO if the email matches an existing Google/Apple account)
   - On submit: verify new account email === invited email
   - If mismatch → reject with "This invitation was sent to a different email address"
   ↓
6. If "View as guest":
   - Shows running balance only (no individual expenses)
   - "Create account to see more" prompt
   - Guest session tied to the invite token (expires after 24h)
   ↓
7. On successful account creation + email match:
   - Membership created (role: member, status: active)
   - Invite token consumed (marked used)
   - User redirected to dashboard
```

### Email match enforcement

**The invite token stores the invited email.** When someone creates an account via the invite link:
- The email field is **pre-filled and locked** to the invited email
- The backend verifies `signUpEmail === inviteToken.invitedEmail`
- If they don't match: **graceful rejection** (see below)
- This prevents:
  - Someone intercepting the invite link and joining with a different email
  - A bot using the invite link to create an account with a throwaway email
  - An unauthorized person joining the household

### Graceful rejection (honest misunderstandings)

A common scenario: the partner forwards the invite email to their work email, opens it there, and tries to sign up. This is an honest mistake — the rejection should help, not block.

**When email doesn't match:**

1. Show: *"This invitation was sent to **partner@example.com**, but you're signing up with **other@email.com**."*
2. Explain: *"Invitations are tied to the email address they were sent to. This protects both you and the household admin from unauthorized access."*
3. Offer two options:
   - **"Use partner@example.com instead"** — switches the email field back to the invited email (user can then set a password)
   - **"Ask [admin name] to send you a new invitation"** — shows: *"If you'd like to use a different email, ask [admin name] to send a new invitation to that address from the Partner page in TallyDuo."* No link, no form — just a message. This prevents an interceptor from using a resend link to get an invite sent to their own email.

### Admin alert on mismatch attempt

When someone tries to sign up with a non-matching email, the admin receives a notification:

> *"Someone tried to join [Household Name] using the invitation sent to partner@example.com, but they used other@email.com. If this wasn't you or your partner, the invitation link may have been shared or intercepted."*

The admin can then:
- **Ignore it** — if the partner just forwarded to their work email (honest misunderstanding)
- **Cancel the invite** — invalidates the old link so no one else can use it
- **Resend to the correct email** — sends a new invite and cancels the old token

### Admin invite management (Partner page)

The admin sees in the Partner page:
- **Active invitations** — status: sent, accepted, expired
- **Failed signup attempts** — shows the attempted email address (so the admin can identify if it's their partner's work email or an unknown person)
- **"Resend" button** — creates a new invite to a new email, cancels the old token
- **"Cancel invite" button** — invalidates the token so no one can join with that link

This gives the admin full visibility and control without blocking legitimate users.

### What no-account users (guests) can NEVER see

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
| Email snooping via invite link | Email field locked to invited email; can't join with a different address |
| Financial data scraping | No-account users can't see individual expense amounts |
| Bot account creation via invite | Email must match the invited email; throwaway emails rejected |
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