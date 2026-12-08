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

### 1. Data Export & Personal Information in Exports

**Concern:** If a hacker gains access to a user's account and exports their data, does the export contain personally identifiable information (PII) that could be used for identity theft?

**Answer:** Yes — the current export includes the user's name, email, household name, and partner's name. A hacker who compromises an account can download this data.

**What we should do:**

The export should strip PII by default, with an option for the user to include it:

1. **Default export (safe):** Strips name, email, household name, partner's name. Contains only: dates, amounts, categories, stores, notes, provenance metadata. This is safe even if a hacker exports it.
2. **Full export (opt-in):** User clicks "Include my personal details" checkbox. Shows a warning: "This export will include your name, email, and household details. Only download this if you need it." Contains all data including PII.

**Why this matters:** If a user's account is compromised, the hacker can export their data. By stripping PII by default, we limit the damage of a breach to financial amounts and dates — not identity. The hacker knows "someone spent $45.99 at Woolworths on Jan 15" but not who they are.

**Implementation:** The export Convex action accepts a `includePersonal` boolean. Default `false`. If `true`, requires the user's session token (not just any logged-in user — must be the account owner). The UI shows a warning before enabling the full export.

### 2. Expanding Internal Analytics

**Future analytics we may add (all aggregate-only, anonymised):**

| Metric | What it tells us | PII risk |
|--------|-----------------|---------|
| Store frequency | Which stores appear most often (by count, not amounts) | None |
| Category spend distribution | Which categories are most used (by count, not amounts) | None |
| OCR model accuracy by store | Does OCR work better for some stores? | None |
| Date format preference adoption | Which date formats are most popular | None |
| Multi-household adoption | % of users with 2+ households | None |
| Co-parenting adoption | % of households typed "coparenting" | None |
| Settlement frequency | How often users settle up | None |
| Approval threshold adoption | % of households that set a threshold | None |
| Auto-approve usage | % of expenses auto-approved vs manually approved | None |
| Import migration rate | % of users who imported from another app | None |
| Churn signals | What features are associated with retention vs churn | None |

**TOS clause needed:** "TallyDuo collects aggregate, anonymised usage metrics to improve our product and services. This data does not include your name, email, financial amounts, or personally identifiable information. We may share aggregate statistics with investors or potential acquirers, but never individual user data."

### 4. AI Privacy & Receipt Disclosure

**How much of a privacy risk is sending receipts to a Google LLM?**

**The risk:**
- When a user uploads a receipt and clicks "Scan," the receipt image is sent to OpenRouter, which routes it to Google's Gemini model
- Google's Gemini processes the image and returns extracted text (store name, amounts, items, dates)
- The receipt content (store name, items, prices, dates) is transmitted to a third party (Google via OpenRouter)

**What Google sees:**
- The receipt image (if Gemini is the model)
- The extracted text (returned to us)
- **Google does NOT see:** the user's name, email, account ID, household name, or any TallyDuo account information

**What we send to Google:**
- The receipt image only
- No user identifiers
- No account information
- No household information
- The prompt asks for JSON extraction only

**What Google may do with the data:**
- Google's Gemini API terms (as of 2026) state that data sent to the API may be used to improve Google's products
- This means the receipt image or extracted text **may be retained by Google** for model training purposes
- Google does NOT identify the user — they see an anonymous receipt image

**Legal protection we should add:**

1. **TOS disclosure clause:** "TallyDuo uses AI-powered receipt scanning provided by third-party services (OpenRouter and Google Gemini). When you scan a receipt, the image and its contents are transmitted to these services for text extraction. TallyDuo does not send your name, email, account ID, or any personal identifiers with the receipt image. However, the contents of the receipt (store name, items, amounts) are visible to the AI provider. By using the receipt scanning feature, you acknowledge and consent to this processing."

2. **User opt-in:** The first time a user uses OCR, show a one-time consent dialog: "Receipt scanning uses AI provided by Google Gemini. Your receipt image will be sent to Google's servers for processing. We don't send your name or account details — only the receipt image. Do you want to enable receipt scanning?" with "Enable" and "Skip (enter manually)" options.

3. **Privacy policy clause:** "Receipt images uploaded to TallyDuo for AI-powered OCR are transmitted to OpenRouter (our AI routing service) and Google Gemini (our AI model provider) for text extraction. TallyDuo does not transmit your name, email, account ID, or any personal identifiers with the receipt image. The AI provider may retain the image or extracted text for model improvement purposes in accordance with their own terms of service. TallyDuo is not responsible for how third-party AI providers use or retain your receipt data once it has been transmitted to them."

**Google's terms (for our advantage):**

Google's Gemini API terms (2026) include:
- "Customer data is not used to train models without explicit consent" (if we use the API, not the consumer product)
- Data is processed in the region specified by the API (we can choose US or EU)
- Data is encrypted in transit
- Google provides a DPA (Data Processing Agreement) for enterprise customers

**What we should do:** Use the Gemini API (not the consumer Gemini), which gives us stronger data protection terms than the consumer product. The API terms state that Google will not use the data for advertising and will not retain it beyond the processing period (unless we enable data retention).

**Anonymisation of receipts sent to AI:**

We should ensure that when we send a receipt to OpenRouter/Google:
- The prompt contains NO user identifiers (no email, no name, no account ID)
- The receipt image contains whatever is on the receipt (store name, items, prices — this is unavoidable for OCR)
- The response is stored in our DB with provenance (OCR source, confidence) but the image is not sent back to Google
- We do NOT send the user's TallyDuo account information, household name, or any PII alongside the receipt

**What we CANNOT anonymise:** The receipt itself may contain the user's name (e.g., "Customer: Jane Smith" on a receipt) or their payment method (last 4 digits of a card). This is inherent to receipt OCR — the AI needs to read the full receipt to extract the data. We cannot redact the receipt before sending without breaking the OCR.

### 5. Breach Detection & Monitoring

**How does the app owner know if a breach occurred?**

**Where breaches could happen:**

| Layer | Service | Breach risk | Detection tool |
|-------|---------|-------------|----------------|
| Frontend hosting | Cloudflare Pages | DDoS, unauthorised access | Cloudflare dashboard (access logs, WAF) |
| Backend database | Convex | Unauthorised DB access | Convex dashboard (audit logs) |
| AI API | OpenRouter / Google Gemini | API key leaked, unauthorised calls | OpenRouter dashboard (API usage), Google Cloud console |
| Email | Resend | Email bounces, unauthorised sends | Resend dashboard (email logs) |
| Auth | Better Auth (self-hosted on Convex) | Password hashes stolen | Convex dashboard (query logs) |

**Detection tools we should set up:**

1. **Convex audit logging** — Convex provides function-level audit logs. We should:
   - Monitor for unusual query patterns (e.g., a single user querying all expenses in 1 second = bot/scraping)
   - Set up alerts for failed auth attempts (already tracked in `authFailedAttempts` + `authSecurityEvents`)
   - Monitor for unauthorised admin access attempts (already logged in `authSecurityEvents`)

2. **Cloudflare analytics** — Cloudflare provides:
   - Access logs (who accessed what URL, from what IP)
   - WAF (Web Application Firewall) — blocks SQL injection, XSS, bot traffic
   - Rate limiting — prevent brute force
   - **Setup:** Enable Cloudflare WAF rules + rate limiting in the Cloudflare dashboard
   - **Cost:** Free tier covers basic protection

3. **OpenRouter API monitoring** — OpenRouter provides:
   - API usage dashboard (calls, tokens, cost)
   - Sudden spike in API calls = potential key leak or bot abuse
   - **Setup:** Monitor in OpenRouter dashboard; set a monthly spend limit ($10 default)
   - **Alert:** OpenRouter emails us if the monthly limit is exceeded

4. **Resend email monitoring** — Resend provides:
   - Email send logs (who, when, bounce rate)
   - Sudden spike in emails = potential account takeover sending spam
   - **Setup:** Monitor in Resend dashboard; set a daily send limit

5. **External monitoring (recommended):**
   - **Uptime monitoring:** UptimeRobot (free) — pings the site every 5 minutes, alerts if down
   - **Security monitoring:** HuggingFace Model Scanner or similar (scans for exposed API keys in the repo)
   - **Breach notification:** Haveibeenpwned API (check if our domain appears in breach databases)

**What to do if a breach is detected:**

1. **Rotate all API keys** (OpenRouter, Resend, Clerk if still used)
2. **Force password reset** for all affected users (via `resetPassword` flow)
3. **Notify affected users** within 72 hours (TOS requirement)
4. **Audit the breach scope** — which users' data was accessed (via Convex audit logs)
5. **Document the breach** — what happened, when, what was exposed, what was done
6. **Report to authorities** if required by PIPEDA (Canadian law) or GDPR (if EU users)

**Tools to set up now (free or low-cost):**

| Tool | Purpose | Cost |
|------|---------|------|
| Cloudflare WAF | Block malicious traffic, DDoS, bots | Free (included in Cloudflare) |
| Cloudflare Rate Limiting | Prevent brute force | Free (included) |
| UptimeRobot | Uptime monitoring + alerts | Free |
| OpenRouter spend limit | Alert if AI spend spikes | Free (set in OpenRouter) |
| Resend daily limit | Alert if email volume spikes | Free (set in Resend) |
| Convex audit logs | Monitor DB access patterns | Free (included in Convex) |
| GitHub secret scanning | Detect leaked API keys in commits | Free (included in GitHub) |

**Tools to consider later (paid):**

| Tool | Purpose | Cost |
|------|---------|------|
| Sentry | Error tracking + breach alerts | $26/month (Team plan) |
| Datadog | Infrastructure monitoring | $15/host/month |
| Snyk | Vulnerability scanning | Free tier available |

### Summary of Design Decisions

| Question | Answer |
|----------|--------|
| Can legal export be anonymised? | Yes — two modes: personal (full data) and legal/audit (anonymised) |
| Can we run internal analytics? | Yes — aggregate-only, stored in `appMetrics` table, no PII |
| Do we purge active subscriber data? | No — active data retained indefinitely; only deleted/orphaned data is purged |
| Do we encrypt in transit? | Yes — TLS 1.2+ everywhere; field-level encryption is Phase 2 |
| Can we anonymise PII in the DB? | Yes — hash for lookup + encrypt for display (Phase 2) |
| Is member privacy protected? | Yes — privacy levels + consent on invite + personal expense flag |