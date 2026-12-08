# User Communication & Support Strategy

## Overview

TallyDuo needs to communicate with users for transactional purposes (verification, password reset, settle-up reminders), product announcements (new features, pricing changes), and customer support. This document defines the tools, processes, and consent requirements.

## Communication Channels

### 1. Transactional Emails (Resend — already built)
| Type | Trigger | Recipient | Consent |
|------|---------|-----------|---------|
| Email verification link | Sign-up | Individual | Implicit (account creation) |
| Password reset link | User request | Individual | Implicit (account action) |
| Partner invitation | Admin invites | Invited person | Implicit (invite) |
| Settle-up reminder | Cron job | Both partners | Configurable in Settings |
| Password changed notification | Password change | Individual | Implicit (security) |
| Account disabled notification | Admin action | Individual | Implicit (security) |

**Consent:** Transactional emails don't require explicit consent — they're necessary for the service to function. The user implicitly consents by creating an account. However, settle-up reminders should be configurable (already in Settings notification preferences).

### 2. Product Announcements (to build)
| Type | Examples | Recipient | Consent |
|------|----------|-----------|---------|
| Feature launch | "New: approval thresholds now available" | All or segmented | Explicit opt-in |
| Pricing change | "Subscription price changes on [date]" | All or subscribers only | Explicit (TOS requires 30-day notice) |
| Security incident | "Your data was affected by a security incident" | Affected users only | Implicit (legal requirement) |
| Maintenance window | "TallyDuo will be down on [date]" | All | Implicit (service announcement) |
| New blog/guide | "How to split co-parenting expenses" | Opt-in subscribers | Explicit opt-in (marketing) |

**Implementation:**
- In-app banner (dismissible) — read by all users on next visit
- Email blast (for important announcements only — pricing, security)
- In-app notification bell (for feature launches)

### 3. Customer Support (to build)

**How enterprise companies handle it:**

| Company | Tool | How it works |
|---------|------|--------------|
| Stripe | Intercom | Support chat + email ticketing; user's email + account data pulled into the support tool |
| Linear | Front | Email-based support; shared inbox; user emails stored in the tool |
| YNAB | Help Scout | Email ticketing; user's name + email stored in the help desk |
| Monarch | Zendesk | Support tickets; user email + household details visible to agents |
| Copilot | Crisp | Chat + email; PII stored in the tool |

**Common pattern:** All use a third-party support tool (Intercom, Help Scout, Zendesk, Front, Crisp) that stores the user's email, name, and support history. The user's PII lives in the support tool's database.

**What we should do (solo-dev appropriate):**

1. **Phase 1 (now): Email-based support**
   - Support email: `support@tallyduo.com` (already set up)
   - User emails support directly; we respond manually
   - We store the email thread in our email client (Gmail/Outlook)
   - **Consent:** TOS must state: "When you contact support at support@tallyduo.com, we may collect and store your email address, name, and the contents of your support request in our email system to provide and improve our support services."

2. **Phase 2 (growth): Lightweight help desk**
   - Use a shared inbox tool (Front, Help Scout, or Crisp — $15-35/month)
   - User emails are stored in the tool's database
   - Support agent (us) sees: user email, name, support history
   - **Consent:** TOS updated: "When you contact support, we store your email address, name, and message history in our customer support system to assist you and track your requests."

3. **Phase 3 (scale): Full support suite**
   - Intercom or Zendesk ($50+/month)
   - Chat widget + email + knowledge base
   - User data synced from TallyDuo to the support tool
   - **Consent:** TOS updated with data processing details

**Key legal consideration:** When a user contacts support, they're voluntarily sharing their PII with us for the purpose of support. Under PIPEDA/GDPR, this is "legitimate interest" or "contractual necessity" — we don't need explicit consent to store their email for support purposes. However, the TOS should disclose that we store support communications.

**What NOT to do (early stage):**
- Don't set up Intercom/Zendesk ($50+/month) until you have 200+ paying users
- Don't build a custom support system — use an off-the-shelf tool
- Don't sync user financial data into the support tool — support agents don't need to see expense amounts

### 4. In-App Notifications (partially built)

| Type | Display | Recipient |
|------|---------|-----------|
| Expense pending | Notification bell | Partner |
| OCR needs review | Notification bell + dashboard | User |
| Settlement pending | Notification bell + dashboard | Partner |
| New feature | App banner (dismissible) | All users |
| Security incident | App banner + email | Affected users |
| Trial expiring | App banner + email | Trial users |

**Notification system (to complete):**
- `notifications` table: `userId`, `type`, `message`, `readAt`, `createdAt`
- Notification bell badge count (already exists — `NotificationBell.vue`)
- Admin tool: send notification to individual, segment, or all users
- Email version: send the same notification via email for important types

## User Information Collection for Support

### What we collect when a user contacts support:
- Email address (to reply)
- Name (if they include it in their email)
- Support request content (their message)
- Any attachments they include (screenshots, etc.)
- Date and time of the request
- Resolution notes (our response, what we did)

### What we do NOT collect:
- Financial data (expense amounts, stores)
- Receipt images
- Partner's information
- Household details

### Where it's stored:
- Phase 1: Email client (Gmail/Outlook)
- Phase 2: Support tool (Help Scout/Front/Crisp)
- Phase 3: Support CRM (Intercom/Zendesk)

### Consent in TOS:
"When you contact TallyDuo support at support@tallyduo.com, we collect and store your email address and the contents of your communication to provide support services. We do not access or store your financial data, receipt images, or household details as part of support unless you voluntarily share them with us. Support communications are retained for [12-24 months] for quality and training purposes."

## Segmentation Tools (to build)

| Segment | How to reach | Use case |
|---------|-------------|---------|
| All users | Email + app banner | Product announcements, security |
| Affected users | Email + in-app | Breach notification |
| Admins only | Email | Admin-specific updates |
| Subscribers | Email | Subscriber-only features |
| Trial users | Email | Trial conversion reminders |
| Churned users | Email | Win-back campaigns |
| By household type | Email | Co-parenting-specific features |
| By region | Email | Regional compliance updates |

**Implementation:**
- Admin tool: "Send message" page
- Selects audience: all / segment / individual
- Composes message (text + optional link)
- Sends via Resend (email) + creates `notifications` record (in-app)
- Logs: who sent, when, to whom

## TOS Additions Needed

1. **Support data collection:** "When you contact support, we store your email and message contents for [N] months."
2. **Transactional emails:** "We send verification, password reset, and settle-up reminder emails as necessary for the service."
3. **Product announcements:** "We may send occasional product updates and feature announcements. You can opt out of non-essential emails in Settings."
4. **Security incident notification:** "In the event of a security incident affecting your data, we will notify you within 72 hours via email."
5. **AI processing disclosure:** "Receipt scanning uses AI by Google Gemini. See our AI Privacy section for details."
6. **Export verification:** "Data exports require email verification to protect your financial information."
7. **Analytics:** "We collect aggregate, anonymised usage metrics. We do not collect individual user financial data for analytics."

## Open Questions (further research/decisions needed)

1. **Email marketing tool:** Resend handles transactional email. For marketing campaigns (newsletters, win-back), should we use:
   - Resend (broadcasts) — simplest, already integrated
   - ConvertKit/Mailchimp — purpose-built for marketing
   - Beehiiv/Substack — if we build a blog/newsletter
   - **Decision needed:** Will we send newsletters? If yes, what tool?

2. **Support tool selection:** When we outgrow email-only support, which tool?
   - Front ($19/mo) — shared inbox, good for solo
   - Help Scout ($20/mo) — email ticketing, clean UI
   - Crisp ($25/mo) — chat + email + knowledge base
   - Intercom ($74/mo) — full suite, expensive for solo
   - **Decision needed:** Not urgent, revisit at 200+ users

3. **SMS for critical alerts:** Should we add SMS for breach notifications?
   - Twilio (~$0.01/SMS) — low cost, high deliverability
   - Useful for: "Your account was accessed from a new device" or "Security incident detected"
   - **Decision needed:** Is SMS necessary, or is email sufficient?

4. **In-app chat:** Should we add a chat widget for support?
   - Adds complexity + cost (Intercom/Crisp)
   - Or: redirect to support@tallyduo.com email (simpler)
   - **Decision needed:** Not urgent, revisit at 500+ users

5. **Data processing agreement (DPA):** If we get EU users, we need a DPA template:
   - Standard DPA template (available from GDPR templates)
   - Covers: data controller (us), data processor (Google, Resend, Convex)
   - **Decision needed:** Not urgent until we have EU users or Stripe charges us for compliance

6. **Cyber insurance:** Should we get cyber insurance for breach liability?
   - Cost: ~$500-2000/year for a small SaaS
   - Covers: legal costs, notification costs, data recovery
   - **Decision needed:** Revisit at 100+ paying users

7. **Privacy policy generator:** Should we use a generator (Termly, Iubenda) or write our own?
   - Generators: $10-50/month, always up to date with regulations
   - Custom: Free but manual maintenance
   - **Decision needed:** Before launch

8. **Cookie consent:** Do we need a cookie consent banner?
   - If we use analytics (Sentry, PostHog) — yes
   - If we only use first-party cookies — maybe not (check Canadian law)
   - **Decision needed:** Before adding any third-party analytics

9. **Right to access / GDPR data request:** How do users request their data?
   - Currently: they can export CSV/JSON from Settings
   - Should we have a "request my data" form?
   - **Decision needed:** Export from Settings is sufficient for now