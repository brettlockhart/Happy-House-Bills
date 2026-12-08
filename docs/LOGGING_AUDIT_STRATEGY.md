# Logging, Audit & Data Security Strategy

## Overview

TallyDuo handles sensitive financial data shared between people in high-trust relationships. This document defines what we log, who can access it, what is encrypted, and how the data serves app performance auditing, legal compliance, and acquisition value.

## Data Classification

### Tier 1: Financial Data (highest sensitivity)
| Data | Examples | Access | Encryption |
|------|----------|--------|------------|
| Expense amounts | $45.99, $1,200.00 | User + household members only | Encrypted at rest (Convex DB encryption) |
| Store names | "Woolworths", "Amazon" | User + household members only | Encrypted at rest |
| Receipt images | Uploaded photos | User + household members only | Stored in Convex _storage (encrypted) |
| Receipt raw text (OCR) | Full receipt text | User + household members only | Encrypted at rest |
| Line items | Product descriptions | User + household members only | Encrypted at rest |
| Settlement amounts | "Paid $50 via bank transfer" | User + household members only | Encrypted at rest |
| Running balance | "You owe $47.32" | User + household members only | Encrypted at rest |

**Rule:** Tier 1 data is NEVER visible to the app owner (us) in plaintext. We see aggregate metrics only (counts, accuracy rates). We cannot read individual expense amounts, store names, or receipt contents.

### Tier 2: Identity & Auth Data (high sensitivity)
| Data | Examples | Access | Encryption |
|------|----------|--------|------------|
| Email addresses | user@example.com | App owner (admin panel) | Encrypted at rest |
| Password hashes | scrypt hash | No one (not even admin) | Hashed (scrypt, non-reversible) |
| Session tokens | 32-byte hex | No one (lookup only) | Hashed at rest (recommended) |
| User names | "Jane Smith" | App owner (admin panel) | Encrypted at rest |
| Household names | "Our Home" | App owner (admin panel) | Encrypted at rest |

**Rule:** Tier 2 data is visible to the app owner for account management (admin panel), but passwords and tokens are never accessible to anyone.

### Tier 3: Operational & Audit Data (medium sensitivity)
| Data | Examples | Access | Encryption |
|------|----------|--------|------------|
| Entry method | "ocr", "manual", "import" | App owner (aggregate only) | Not encrypted (metadata) |
| OCR confidence | 0-100 | App owner (aggregate only) | Not encrypted (metadata) |
| User verified | true/false | App owner (aggregate only) | Not encrypted (metadata) |
| User edited | true/false | App owner (aggregate only) | Not encrypted (metadata) |
| Import source | "splitwise" | App owner (aggregate only) | Not encrypted (metadata) |
| Security events | "password_reset_request" | App owner (admin panel) | Not encrypted (metadata) |
| Auth settings | Password policy, rate limits | App owner (admin panel) | Not encrypted (config) |

**Rule:** Tier 3 data is metadata about how data was entered, not the data itself. Safe to aggregate and use for app performance analytics and acquisition value.

### Tier 4: Public/Config Data (low sensitivity)
| Data | Examples | Access | Encryption |
|------|----------|--------|------------|
| Categories | "Groceries", "Dining" | All household members | Not encrypted |
| Currency settings | "AUD", "USD" | All household members | Not encrypted |
| Date format | "dd mmm yyyy" | All household members | Not encrypted |
| App settings | Approval thresholds | Household admin | Not encrypted |

## What the App Owner Can See

### Can see (admin panel)
- User count, active sessions, verified users
- User email + name (for support)
- User status (active, disabled, archived)
- Subscription status
- OCR scan count per user (aggregate number, not individual receipts)
- Security events (type, email, timestamp — not receipt content)
- Import history (source, row count, timestamp — not imported data)
- Invite status (sent, accepted, cancelled)

### Cannot see
- Individual expense amounts
- Store names
- Receipt images or raw text
- Line item descriptions
- Settlement amounts or notes
- Running balances
- What users bought or where

## What the App Owner Can Aggregate

### For app performance
- OCR accuracy rate: (userVerified / total_ocr_entries) × 100
- OCR correction rate: (userEdited / total_ocr_entries) × 100
- Average OCR confidence: mean(ocrConfidence) across all OCR entries
- Confidence vs accuracy correlation: does high confidence = low correction?
- Category accuracy: which categories have highest correction rates?
- Import success rate: (successful_imports / total_imports) × 100
- User retention: DAU/MAU ratio
- Feature usage: % of users who use OCR, analytics, settle-up, etc.

### For legal/compliance (co-parenting)
- Audit trail: who entered what, when, and how
- Entry method provenance: "This expense was entered via OCR on 2026-01-15 at 14:32, confidence 92%, verified by user without edits"
- Approval trail: "This expense was approved by [partner] on [date] after [N] days"
- Import provenance: "This expense was imported from Splitwise on [date]"
- Settlement trail: "Settlement of $50 was recorded on [date] and confirmed by [partner] on [date]"

### For acquisition value
- Total users, paying users, churn rate
- OCR accuracy metrics (proves the AI works)
- Feature adoption rates (OCR %, analytics %, multi-household %)
- Average expenses per user per month (engagement metric)
- Revenue per user, LTV, CAC
- Data volume metrics (number of expenses, settlements, receipts)

## Audit Trail Design

### What to log

Every expense entry has an immutable audit trail:

```
expense.entryMethod: "ocr" | "manual" | "import"
expense.ocrConfidence: number | null
expense.userVerified: boolean (confirmed OCR data without changes)
expense.userEdited: boolean (made corrections to OCR data)
expense.importSource: string | null
expense.importedAt: number | null
expense.enteredBy: userId
expense.enteredAt: timestamp
expense.approvedBy: userId | null
expense.approvedAt: timestamp | null
expense.autoApproved: boolean (auto-approved via threshold or timeout)
expense.updatedAt: timestamp (last edit)
expense.updatedBy: userId | null (who made the last edit)
```

### What NOT to log

- The actual content of edits (we don't store "changed store from X to Y")
- Receipt images in audit logs (stored separately in _storage)
- Personal financial details in security events
- Individual expense amounts in admin-visible logs

### Immutability

- The audit fields (`entryMethod`, `ocrConfidence`, `userVerified`, `userEdited`, `importSource`, `importedAt`, `enteredBy`, `enteredAt`, `autoApproved`) are **write-once** — set when the expense is created and never modified
- `updatedAt` and `updatedBy` track edits to the expense content (amount, date, store, etc.) but the provenance fields stay fixed
- This means: if an OCR-scanned expense is later edited, we know it was originally OCR-scanned AND was subsequently edited — both facts are preserved

### Per-expense provenance (legal access)

The admin panel shows **aggregate metrics only** (counts, rates, totals). However, the database stores **full per-expense provenance** for every single expense. This data is accessible via database queries in the following scenarios:

| Scenario | Access | What's revealed |
|----------|--------|-----------------|
| User requests support for a specific expense | Database query (by expense ID) | `entryMethod`, `ocrConfidence`, `userVerified`, `userEdited`, `enteredBy`, `enteredAt`, `updatedAt`, `updatedBy` — but NOT the financial content (amount, store) |
| Court order / subpoena | Database query | Full provenance + financial content as required by law |
| User data request (GDPR/PIPEDA) | Database export | All of the user's data including provenance |
| Admin panel (normal operation) | UI only | Aggregate metrics (counts, rates) — no individual expense data |

**Scenario: user claims OCR made a mistake on a manual entry**

Query the specific expense:
- `entryMethod: "manual"` → proves it was manually entered, not OCR
- `ocrConfidence: null` → no AI involved
- `ocrSource: null` → no OCR scan happened
- `enteredBy: userId` → who entered it
- `enteredAt: timestamp` → when

This definitively proves the entry was manual, not OCR. The user cannot claim the AI made an error when `entryMethod` is `"manual"`.

**Scenario: user claims OCR was wrong and they didn't verify it**

Query the specific expense:
- `entryMethod: "ocr"` → AI scanned it
- `ocrConfidence: 92` → AI was 92% confident
- `userVerified: true` → user confirmed without changes (user DID verify)
- `userEdited: false` → no corrections were made
- `enteredAt: timestamp` → when the scan happened
- `updatedAt: null` → never edited after initial save

This proves the user reviewed and confirmed the OCR data without making corrections.

## Encryption Strategy

### At rest
| Data | Encryption | Implementation |
|------|------------|-----------------|
| Financial data (amounts, stores, notes, line items) | Encrypted | Convex DB encryption (automatic) |
| Receipt images | Encrypted | Convex _storage (automatic) |
| Receipt raw text | Encrypted | Convex DB encryption (automatic) |
| Password hashes | Hashed (non-reversible) | scrypt |
| Session tokens | Hashed at rest (recommended) | sha256(token) for lookup |
| Email addresses | Encrypted | Convex DB encryption (automatic) |
| Audit metadata | Not encrypted | Operational data (Tier 3) |
| Security events | Not encrypted | Operational data (Tier 3) |

### In transit
- All client ↔ Convex traffic: HTTPS (TLS 1.2+)
- All Convex ↔ OpenRouter: HTTPS
- All Convex ↔ Resend: HTTPS
- No plaintext traffic anywhere

### Keys and secrets
- OpenRouter API key: Convex env var (server-side only)
- Clerk secret key: Convex env var (server-side only, being phased out)
- Better Auth secret: Convex env var (server-side only)
- Resend API key: Convex env var (server-side only)
- No secrets in frontend code, localStorage, or client bundles

## Legal Considerations

### Co-parenting evidence
- The audit trail serves as evidence of who entered what and when
- `entryMethod` + `ocrConfidence` + `userVerified` + `userEdited` proves whether the data was AI-generated and whether a human confirmed it
- `approvedBy` + `approvedAt` + `autoApproved` proves whether the other parent reviewed the expense
- `importSource` proves the data came from another system (not fabricated in TallyDuo)
- Settlement records with `confirmedBy` prove both parties agreed to the settlement

### Privacy law (PIPEDA/GDPR)
- Users can export all their data (CSV/JSON — already built)
- Users can delete their account (already built — purgeUser)
- Financial data is encrypted at rest
- No third-party data sharing (no analytics SDKs, no ad SDKs)
- No data sold to any third party

### Retention
- Active data: kept indefinitely while subscription is active
- Deleted expenses: soft-deleted (deletedAt timestamp), purged after 90 days (configurable)
- Purged users: all data permanently deleted (sessions, expenses, receipts, backup codes, email tokens)
- Security events: retained 12-24 months for audit purposes
- Receipt images: 500 image cap, oldest auto-deleted after 90 days (configurable in Settings)

## Legal Precedents & Protections

### Issues that hit similar apps

| App | Issue | Outcome | Our protection |
|-----|-------|---------|----------------|
| Splitwise | Expense records disputed in court; court questioned tamper-proofing since unlimited edits allowed with no audit trail | Data reliability questioned | Immutable provenance fields (entryMethod, enteredBy, enteredAt are write-once). Edit tracking (updatedAt, updatedBy) separate from provenance. Stronger than Splitwise. |
| OurFamilyWizard | Parents sued OFW after court-mandated usage + bugs/lost data. Court mandate made OFW responsible for record accuracy. | OFW liable for data accuracy under mandate | TallyDuo is voluntary, NOT court-mandated. TOS must state: "TallyDuo is a voluntary expense-tracking tool, not a court-mandated platform. Users are responsible for verifying their own data." |
| Honeydue | Class action for sharing financial data with third-party analytics providers without consent. | Settled ~$2M | NO third-party analytics, NO ad SDKs, NO data sharing. Privacy policy must state explicitly: "We do not share your financial data with any third party. No analytics SDKs. No advertising SDKs." |
| Mint/budgeting apps | Sued after data breaches exposed financial data. Liability around encryption adequacy. | Various settlements | Convex encrypts at rest. Receipt images in Convex _storage (encrypted). No plaintext financial data in logs. TOS must include breach notification language. |
| YNAB | Class action after switching from one-time purchase to subscription. Users alleged "bait and switch" on free tier. | Settled | We never had a free tier. TOS must state: "Pricing may change with 30-day notice for existing subscribers." |
| Generic fintech | User disputes AI-generated data accuracy (OCR errors) blamed on the app. | App liable if no audit trail | Full per-expense provenance: entryMethod, ocrConfidence, userVerified, userEdited. Proves whether user confirmed AI data or made corrections. |

### TOS / Privacy Policy Requirements

Based on the above, our Terms of Service and Privacy Policy must include:

1. **Voluntary tool disclaimer:** "TallyDuo is a voluntary expense-tracking tool. We are not a court-mandated platform, a financial institution, or a payment processor. Users are responsible for verifying the accuracy of their own data."

2. **No third-party data sharing:** "We do not share, sell, or transmit your financial data to any third party. No analytics SDKs, no advertising SDKs, no data brokers."

3. **AI disclosure:** "TallyDuo uses AI to scan receipts and extract data. AI-extracted data may contain errors. Users must review and confirm AI-extracted data before saving. Confirmed data is marked as 'user verified' in our audit trail."

4. **Breach notification:** "In the event of a data breach affecting your financial information, we will notify affected users within 72 hours of discovery via email."

5. **Data retention:** "Your data is retained while your subscription is active. Deleted expenses are purged after 90 days. Cancelled subscriptions retain data for 30 days before permanent deletion."

6. **Pricing changes:** "Subscription pricing may change with 30 days' notice to existing subscribers. Existing subscribers are locked in at their current rate until renewal."

7. **Limitation of liability:** "TallyDuo is not liable for financial decisions made based on the app's data. The app is a tracking tool, not financial advice."

8. **Data export:** "Users may export all their data at any time in CSV or JSON format from Settings."

9. **Data deletion:** "Users may permanently delete their account and all associated data at any time from Settings. Deletion is irreversible."

### What to implement now (schema-level)

| Field | Purpose | Priority |
|------|---------|----------|
| `expense.entryMethod` | Proves how data was entered (ocr/manual/import) | High |
| `expense.ocrConfidence` | AI confidence score | High |
| `expense.userVerified` | User confirmed AI data without changes | High |
| `expense.userEdited` | User made corrections to AI data | High |
| `expense.autoApproved` | Auto-approved via threshold/timeout | High |
| `expense.importSource` | Data came from another app | High |
| `expense.importedAt` | When the import happened | High |
| `expense.updatedBy` | Who last edited the expense | Medium |
| `expense.enteredAt` | When the expense was first created | High (already exists) |

### What to implement later (TOS/Privacy)

- Terms of Service document (with the 9 clauses above)
- Privacy Policy document (with PIPEDA/GDPR compliance)
- Breach notification system (email all affected users within 72 hours)
- Data retention cron job (auto-purge after 90 days)
- Cookie consent banner (if needed for Canadian law)

| Phase | What | Priority |
|-------|------|----------|
| Now (schema) | `entryMethod`, `ocrConfidence`, `userVerified`, `userEdited` on expenses | High |
| Now (schema) | `importSource`, `importedAt` on expenses | High |
| Now (schema) | `autoApproved` on expenses | High |
| Near-term | Aggregate metrics query (OCR accuracy, correction rate) | Medium |
| Near-term | Admin panel: aggregate metrics display (not individual expenses) | Medium |
| Near-term | EntryList UI: subtle "Imported" / "OCR verified" badges | Medium |
| Phase 2 | Session token hashing at rest | Medium |
| Phase 2 | Detailed audit trail export (for legal purposes) | Low |
| Phase 2 | Data retention cron job (auto-purge old soft-deleted data) | Low |

## FAQ — Design Decisions

### 1. Data Export & Legal Anonymisation

**How other apps handle it:**
- Splitwise: exports with full names + emails attached
- YNAB: exports with account names (user-defined)
- OurFamilyWizard: exports with full legal names + case numbers
- Monarch: exports with category/account labels (no PII)

**What we should do:**

Export has two modes:
- **Personal export** (user downloads their own data): includes household name, their name, partner's name, all expenses, stores, amounts — full data (the user owns this data)
- **Legal/audit export** (court-ordered, or for acquisition diligence): anonymised — replaces names with "User A", "User B", "Household 1", strips emails, strips receipt images. Only amounts, dates, categories, and provenance metadata remain. This proves the app works without exposing who the users are.

**Why this mitigates legal risk:**
- If we produce an anonymised audit trail for a court, it proves the *system* worked correctly (OCR scanned, user verified, approval happened) without us being a "witness" to the personal financial details
- If a user subpoenas their *own* data, they get the full export (they own it)
- If a third party subpoenas another user's data, we provide only what the court orders — and it's anonymised unless the court specifically orders unmasked data

### 2. Internal Analytics & Anonymisation

**Can we run analytics internally?**

Yes — this is critical for app improvement and acquisition value. The key is **aggregate-only analytics** — we derive insights without accessing individual records.

**How it works:**
- A scheduled Convex query runs nightly and computes aggregate metrics:
  - Total expenses per household (count only, not amounts)
  - OCR accuracy rate: (userVerified / total_ocr) × 100
  - OCR correction rate: (userEdited / total_ocr) × 100
  - Feature adoption: % of households that used OCR, analytics, settle-up
  - Average expenses per user per month (count, not amounts)
  - Category distribution (top 5 categories by frequency, not by spend)
  - Retention: DAU/MAU ratio
- These aggregates are stored in a `appMetrics` table (no user IDs, no emails, no financial content)
- The app owner dashboard shows these aggregates
- **The app owner never queries individual expenses for analytics** — only the pre-computed aggregates

**What the aggregate data looks like:**
```
{ date: "2026-12-01", totalUsers: 250, activeUsers: 180,
  ocrScansToday: 340, ocrAccuracyRate: 0.94,
  ocrCorrectionRate: 0.06, newSignups: 12, churnedUsers: 2,
  avgExpensesPerUser: 8.3, topCategories: ["Groceries","Dining","Utilities"] }
```

This is safe to share with investors, acquirers, or use for product decisions. It contains zero PII and zero financial amounts.

### 3. Data Retention — Clarification

**No — we do NOT purge data for active subscribers.** The 90-day purge applies only to:

| Data type | Retention | Rationale |
|-----------|-----------|-----------|
| **Soft-deleted expenses** | 90 days, then permanent purge | User deleted it; keep for recovery, then remove |
| **Receipt images** (orphaned, no expense linked) | 90 days, then auto-delete | Storage cleanup; if the expense was deleted, the image is orphaned |
| **Cancelled subscription data** | 30 days after cancellation, then permanent deletion | Grace period for reactivation; then GDPR/PIPEDA right to erasure |
| **Purged user accounts** | Immediate (all data deleted) | Irreversible by design |
| **Active subscriber data** | **Retained indefinitely** | User is paying; data is theirs |
| **Security events** | 12-24 months | Audit trail for fraud/legal |
| **App metrics (aggregates)** | Indefinitely | No PII, safe to keep |

**The principle:** Active subscribers keep all their data forever. We only purge data that the user has explicitly deleted or that is orphaned (no longer linked to an active expense).

### 4. Encryption in Transit

**We already encrypt in transit.** All traffic between:
- Client ↔ Convex: HTTPS (TLS 1.2+)
- Convex ↔ OpenRouter: HTTPS
- Convex ↔ Resend: HTTPS

**Additional protections we could add:**
- **End-to-end encryption for receipt images:** Encrypt the image client-side before uploading, decrypt client-side when viewing. This means even Convex can't read the receipt content. However, this would prevent us from using server-side OCR (the AI needs to see the image). So this is NOT practical for our architecture.
- **Field-level encryption for sensitive fields:** Encrypt store names and line item descriptions at the application level (not just DB-level). This would mean even if the DB is compromised, the financial content is unreadable without the decryption key. **This is Phase 2** — adds complexity but significantly improves security.

**What's already secure:**
- All data in transit is encrypted (TLS)
- All data at rest is encrypted (Convex DB + _storage)
- No plaintext traffic anywhere
- No secrets in frontend code

### 5. Anonymising User Data in the DB

**Can we anonymise PII in the database so even a hacker can't identify users?**

**The challenge:** The app needs to display the user's name and email in the UI, send them emails (verification, invites, reset links), and show household members to each other. If we anonymise the data in the DB, we can't do any of these things.

**What we CAN do (practical anonymisation):**
- **Hash emails for lookup, store encrypted for display:** Store `emailHash = sha256(email)` for lookups (auth, invites) and `emailEncrypted = encrypt(email, key)` for display. A hacker who steals the DB gets hashes (can't reverse to emails without rainbow tables) and encrypted blobs (can't decrypt without the key).
- **Pseudonymise names:** Store `nameHash` for any analytics lookups, `nameEncrypted` for display. Same pattern.
- **Receipt images:** Already in Convex _storage (not in the main DB). Access requires a storage URL that expires.

**What this means in practice:**
- **Normal operation:** The app decrypts email/name on the fly for display and email sending
- **DB breach:** Hacker gets hashes + encrypted blobs. Without the decryption key (stored in Convex env vars), they cannot identify users or read financial data.
- **Key management:** The decryption key lives in Convex environment variables (server-side only). If Convex itself is breached, all bets are off — but that's Convex's security, not ours.

**Phase 2 implementation:** Field-level encryption for email, name, store names, and notes. Amounts and dates stay in plaintext (they're numbers, not PII). This gives strong protection against DB-level breaches.

### 6. Privacy Between Household Members

**Can one user see another user's data without consent?**

**Current state:** All household members can see all expenses in the household. This is by design (transparency for couples).

**What we should add:**

**Privacy levels (admin-controlled, already documented):**
- **Full transparency:** All members see all expenses, amounts, stores, receipt images
- **Balance only:** Members see only the running balance ("you owe $47.32"), not individual expenses
- **Your share only:** Each member sees only their own entries, not the partner's

**Member consent:**
- When a user is invited to a household, the invite email should state: "You will be able to see shared expenses with [household name]. The household admin controls what members can see."
- The invite acceptance screen should show the current privacy level: "This household is set to: Full transparency — all members can see all expenses, amounts, and receipts."
- User must click "I understand and accept" before joining

**What's visible by default vs. what requires opt-in:**
| Data | Default | Requires opt-in |
|------|---------|-----------------|
| Your own expenses | Always visible | N/A |
| Running balance | Always visible | N/A |
| Partner's expenses | Visible (full transparency default) | Hidden if admin sets "balance only" or "your share only" |
| Receipt images | Visible to subscribed members | Hidden from non-subscribed guests |
| Partner's email/name | Visible to household members | Hidden from non-household users |
| Your email | Visible to household admin only | Hidden from non-admin members (recommended) |

**Personal expenses (isPersonal flag):**
- Marked as personal — visible to the person who entered it and the admin
- NOT visible to other members (unless privacy level is "full transparency")
- This lets a user track a personal item within the shared household without exposing it

### Summary of Design Decisions

| Question | Answer |
|----------|--------|
| Can legal export be anonymised? | Yes — two modes: personal (full data) and legal/audit (anonymised) |
| Can we run internal analytics? | Yes — aggregate-only, stored in `appMetrics` table, no PII |
| Do we purge active subscriber data? | No — active data retained indefinitely; only deleted/orphaned data is purged |
| Do we encrypt in transit? | Yes — TLS 1.2+ everywhere; field-level encryption is Phase 2 |
| Can we anonymise PII in the DB? | Yes — hash for lookup + encrypt for display (Phase 2) |
| Is member privacy protected? | Yes — privacy levels + consent on invite + personal expense flag |